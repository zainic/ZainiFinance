import { randomBytes, randomUUID, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { validateState, validToken, MAX_BYTES, emptyState, VAULT_VERSION } from '../public/schema.js';

const ITERATIONS=600000, SESSION_SECONDS=60*60*24*14;
const COOKIE='__Host-zf_session';
const COMMON={
  'Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'X-Frame-Options':'DENY',
  'Strict-Transport-Security':'max-age=31536000',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'"
};
const json=(value,status=200,extra={})=>new Response(JSON.stringify(value),{status,headers:{...COMMON,'Content-Type':'application/json; charset=utf-8',...extra}});
const plain=(message,status)=>new Response(message,{status,headers:{...COMMON,'Content-Type':'text/plain; charset=utf-8'}});
const sha=v=>createHash('sha256').update(v).digest('hex');
const secretHash=(v,pepper)=>createHmac('sha256',pepper).update(v).digest('hex');
const validUsername=v=>typeof v==='string'&&/^[a-z0-9_]{3,30}$/.test(v);
const usernameOf=v=>typeof v==='string'?v.trim().toLowerCase():'';
const validPassword=v=>typeof v==='string'&&[...v].length>=10&&[...v].length<=128&&Buffer.byteLength(v)<=512;
const validName=v=>typeof v==='string'&&v.trim().length>=1&&v.trim().length<=50&&!/[\u0000-\u001f\u007f]/.test(v);
const account=u=>({id:u.id,username:u.username,displayName:u.display_name});
const sessionCookie=token=>COOKIE+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+SESSION_SECONDS;
const clearCookie=COOKIE+'=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0';
const rawSession=request=>{
  const part=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));
  const token=part?.slice(COOKIE.length+1);
  return typeof token==='string'&&/^[a-f0-9]{64}$/.test(token)?token:null;
};
async function passwordHash(password,salt,pepper){
  const pre=createHmac('sha256',pepper).update(password,'utf8').digest();
  // The native workerd PBKDF2 implementation may reject more than 100,000 iterations.
  // Noble derives exactly the same bytes without reducing the work factor.
  const derived=await pbkdf2Async(sha256,pre,Buffer.from(salt,'hex'),{c:ITERATIONS,dkLen:32});
  return Buffer.from(derived).toString('hex');
}
const equalsHash=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===64&&b.length===64&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
const getSession=async(request,db)=>{
  const token=rawSession(request);
  if(!token)return null;
  return db.prepare('SELECT u.id, u.username, u.display_name, u.auth_version, s.token_hash FROM sessions s JOIN users u ON u.id=s.user_id AND u.auth_version=s.auth_version WHERE s.token_hash=? AND s.expires_at>?').bind(sha(token),Math.floor(Date.now()/1000)).first();
};
async function newSession(db,user,request){
  const token=randomBytes(32).toString('hex'), old=rawSession(request);
  const statements=[];
  if(old)statements.push(db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(sha(old)));
  statements.push(db.prepare('INSERT INTO sessions(token_hash,user_id,auth_version,expires_at) VALUES(?,?,?,?)').bind(sha(token),user.id,user.auth_version,Math.floor(Date.now()/1000)+SESSION_SECONDS));
  await db.batch(statements);
  return sessionCookie(token);
}
async function readLimited(request,max){
  if(Number(request.headers.get('Content-Length')||0)>max)return null;
  if(!request.body)return '';
  const reader=request.body.getReader(),chunks=[];let total=0;
  while(true){
    const {done,value}=await reader.read();if(done)break;
    total+=value.byteLength;
    if(total>max){await reader.cancel();return null;}
    chunks.push(value);
  }
  const all=new Uint8Array(total);let at=0;
  for(const chunk of chunks){all.set(chunk,at);at+=chunk.byteLength;}
  return new TextDecoder('utf-8',{fatal:true}).decode(all);
}
async function parseJson(request,limit){
  try{
    const raw=await readLimited(request,limit);
    if(raw===null)return {response:json({error:'Request too large.'},413)};
    const data=JSON.parse(raw);
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid JSON');
    return {data};
  }catch{return {response:json({error:'Invalid JSON.'},400)};}
}
function guard(request,url){
  const site=request.headers.get('Sec-Fetch-Site');
  if(request.headers.get('Origin')!==url.origin||(site&&site!=='same-origin'&&site!=='none'))return json({error:'Cross-origin request blocked.'},403);
  if(!(request.headers.get('Content-Type')||'').toLowerCase().startsWith('application/json'))return json({error:'JSON required.'},415);
  return null;
}
async function throttle(db,pepper,kind,value,seconds,max){
  const bucket=secretHash('throttle:'+kind+':'+value,pepper), now=Math.floor(Date.now()/1000), window=Math.floor(now/seconds)*seconds;
  const row=await db.prepare('INSERT INTO auth_throttle(bucket,window_start,attempts) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN auth_throttle.window_start=excluded.window_start THEN auth_throttle.attempts+1 ELSE 1 END, window_start=excluded.window_start RETURNING attempts').bind(bucket,window).first();
  return row.attempts<=max;
}
async function allowedAuth(db,env,request,kind,username){
  const ip=request.headers.get('CF-Connecting-IP')||'local';
  const limits=kind==='register'?[3600,8,0]:kind==='recover'?[900,15,6]:[600,30,10];
  if(!await throttle(db,env.AUTH_PEPPER,kind+':ip',ip,limits[0],limits[1]))return false;
  if(limits[2]&&!await throttle(db,env.AUTH_PEPPER,kind+':username',username,limits[0],limits[2]))return false;
  return true;
}
const readVault=(db,id)=>db.prepare('SELECT revision,data,last_write_token,updated_at FROM user_vaults WHERE user_id=?').bind(id).first();
const present=row=>({revision:row.revision,state:JSON.parse(row.data),updatedAt:row.updated_at});
const expired=()=>json({error:'Sign in to access your account.',code:'SESSION_EXPIRED'},401);
function ownerGuard(request,user){
  return request.headers.get('X-ZF-Account')===user.id?null:json({error:'This tab belongs to another account. Sign in again.',code:'ACCOUNT_CHANGED'},403);
}
async function authRoute(request,env,url){
  const db=env.VAULT_DB,path=url.pathname;
  if(path==='/api/auth/me'){
    if(request.method!=='GET')return json({error:'Method not allowed.'},405);
    const user=await getSession(request,db);
    return user?json({account:account(user)}):expired();
  }
  if(!['/api/auth/register','/api/auth/login','/api/auth/recover','/api/auth/logout','/api/auth/recovery-code'].includes(path))return json({error:'Not found.'},404);
  if(request.method!=='POST')return json({error:'Method not allowed.'},405);
  const rejected=guard(request,url);if(rejected)return rejected;
  const parsed=await parseJson(request,8192);if(parsed.response)return parsed.response;
  const payload=parsed.data;
  if(path==='/api/auth/logout'){
    const user=await getSession(request,db);
    if(user){const invalid=ownerGuard(request,user);if(invalid)return invalid;await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(user.token_hash).run();}
    return json({ok:true},200,{'Set-Cookie':clearCookie});
  }
  if(path==='/api/auth/recovery-code'){
    const session=await getSession(request,db);if(!session)return expired();
    const invalid=ownerGuard(request,session);if(invalid)return invalid;
    if(typeof payload.password!=='string'||payload.password.length>512)return json({error:'Enter your current password.'},400);
    if(!await allowedAuth(db,env,request,'login',session.username))return json({error:'Too many attempts. Try again later.'},429);
    const user=await db.prepare('SELECT id,password_hash,salt,auth_version FROM users WHERE id=?').bind(session.id).first();
    if(!user||!equalsHash(await passwordHash(payload.password,user.salt,env.AUTH_PEPPER),user.password_hash))return json({error:'Incorrect password.'},400);
    const nextCode=randomBytes(32).toString('hex');
    const updated=await db.prepare('UPDATE users SET recovery_hash=? WHERE id=? AND auth_version=? RETURNING id').bind(sha(nextCode),session.id,session.auth_version).first();
    if(!updated)return expired();
    return json({recoveryCode:nextCode});
  }
  const username=usernameOf(payload.username), password=payload.password;
  if(!validUsername(username)||typeof password!=='string'||password.length>512)return json({error:'Enter a valid username and password.'},400);
  const kind=path.split('/').at(-1);
  if(kind==='register'&&env.REGISTRATION_OPEN==='false')return json({error:'New registrations are currently closed.'},403);
  if(kind!=='login'&&!validPassword(password))return json({error:'Choose a password of 10–128 characters.'},400);
  if(!await allowedAuth(db,env,request,kind,username))return json({error:'Too many attempts. Try again later.'},429,{'Retry-After':'600'});
  if(kind==='register'){
    if(!validName(payload.displayName))return json({error:'Enter a display name (1–50 characters).'},400);
    const existing=await db.prepare('SELECT id FROM users WHERE username=?').bind(username).first();
    if(existing)return json({error:'That username is unavailable.'},409);
    const id=randomUUID(),salt=randomBytes(16).toString('hex'),recovery=randomBytes(32).toString('hex');
    const hashed=await passwordHash(password,salt,env.AUTH_PEPPER);
    const user={id,username,display_name:payload.displayName.trim(),auth_version:1};
    try{
      await db.batch([
        db.prepare('INSERT INTO users(id,username,display_name,password_hash,salt,recovery_hash) VALUES(?,?,?,?,?,?)').bind(id,username,user.display_name,hashed,salt,sha(recovery)),
        db.prepare('INSERT INTO user_vaults(user_id,data) VALUES(?,?)').bind(id,JSON.stringify(emptyState()))
      ]);
    }catch(e){
      if(await db.prepare('SELECT id FROM users WHERE username=?').bind(username).first())return json({error:'That username is unavailable.'},409);
      throw e;
    }
    // Account creation and its recovery code remain valid even if session creation fails.
    // Generate the initial session in a separate response only after account data is committed.
    try{return json({account:account(user),recoveryCode:recovery},201,{'Set-Cookie':await newSession(db,user,request)});}
    catch{return json({account:account(user),recoveryCode:recovery,signInRequired:true},201);}
  }
  if(kind==='login'){
    const user=await db.prepare('SELECT id,username,display_name,password_hash,salt,auth_version FROM users WHERE username=?').bind(username).first();
    const computed=await passwordHash(password,user?.salt||'00000000000000000000000000000000',env.AUTH_PEPPER);
    if(!user||!equalsHash(computed,user.password_hash))return json({error:'Incorrect username or password.'},401);
    return json({account:account(user)},200,{'Set-Cookie':await newSession(db,user,request)});
  }
  // Recovery codes are random, single-use secrets. Reset invalidates all older sessions.
  const recovery=typeof payload.recoveryCode==='string'?payload.recoveryCode.trim().toLowerCase():'';
  if(!/^[a-f0-9]{64}$/.test(recovery))return json({error:'Invalid username or recovery code.'},400);
  const oldHash=sha(recovery);
  const existing=await db.prepare('SELECT id FROM users WHERE username=? AND recovery_hash=?').bind(username,oldHash).first();
  if(!existing)return json({error:'Invalid username or recovery code.'},400);
  const salt=randomBytes(16).toString('hex'),nextCode=randomBytes(32).toString('hex');
  const hashed=await passwordHash(password,salt,env.AUTH_PEPPER);
  const user=await db.prepare('UPDATE users SET password_hash=?,salt=?,recovery_hash=?,auth_version=auth_version+1 WHERE username=? AND recovery_hash=? RETURNING id,username,display_name,auth_version').bind(hashed,salt,sha(nextCode),username,oldHash).first();
  if(!user)return json({error:'Invalid username or recovery code.'},400);
  try{return json({account:account(user),recoveryCode:nextCode},200,{'Set-Cookie':await newSession(db,user,request)});}
  catch{return json({account:account(user),recoveryCode:nextCode,signInRequired:true});}
}
async function vaultRoute(request,env,url){
  const db=env.VAULT_DB;
  const user=await getSession(request,db);
  if(!user)return expired();
  const invalid=ownerGuard(request,user);if(invalid)return invalid;
  if(request.method==='GET'){
    const row=await readVault(db,user.id);
    return row?json(present(row)):json({error:'Account vault missing. Contact the site operator.'},503);
  }
  if(request.method!=='PUT')return json({error:'Method not allowed.'},405);
  const rejected=guard(request,url);if(rejected)return rejected;
  // Prevent old cached tabs from overwriting details they cannot understand. Their local drafts remain intact.
  if(request.headers.get('X-ZF-Vault-Version')!==VAULT_VERSION)return json({error:'ZainiFinance has been updated. Refresh this page before syncing your changes.'},426);
  const parsed=await parseJson(request,MAX_BYTES+2048);if(parsed.response)return parsed.response;
  const payload=parsed.data;
  if(!Number.isSafeInteger(payload.revision)||payload.revision<0||!validToken(payload.token)||!validateState(payload.state))return json({error:'Invalid rupiah vault records or capacity exceeded.'},400);
  const data=JSON.stringify(payload.state);
  // Only the authenticated account's row is considered; user IDs from payloads are ignored.
  const row=await db.prepare('UPDATE user_vaults SET data=?,revision=revision+1,last_write_token=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND revision=? RETURNING revision,updated_at').bind(data,payload.token,user.id,payload.revision).first();
  if(row)return json({revision:row.revision,updatedAt:row.updated_at});
  const current=await readVault(db,user.id);
  if(!current)return json({error:'Account vault missing.'},503);
  if(current.last_write_token===payload.token&&current.data===data&&current.revision===payload.revision+1)return json({revision:current.revision,updatedAt:current.updated_at});
  return json({error:'Revision conflict',...present(current)},409);
}
export default {
  async fetch(request,env){
    const url=new URL(request.url),path=url.pathname;
    if(path.startsWith('/api/')){
      if(typeof env.AUTH_PEPPER!=='string'||!(/^[a-fA-F0-9]{64}$/.test(env.AUTH_PEPPER)))return json({error:'Site setup incomplete: configure AUTH_PEPPER.'},503);
      if(!env.VAULT_DB)return json({error:'D1 binding missing.'},503);
      try{
        if(path.startsWith('/api/auth/'))return await authRoute(request,env,url);
        if(path==='/api/vault')return await vaultRoute(request,env,url);
        return json({error:'Not found.'},404);
      }catch(error){
        // Report only a bounded error category to operator logs; never emit request bodies,
        // user records, passwords, authentication secrets, or raw database errors.
        const detail=String(error?.message||'');
        const category=/no such table|no such column/i.test(detail)?'D1_SCHEMA_MISSING':
          /D1_ERROR|D1_EXEC_ERROR|database unavailable|database is locked/i.test(detail)?'D1_QUERY_FAILED':
          /pbkdf2|crypto|hash/i.test(detail)?'HASHING_FAILED':'API_INTERNAL_ERROR';
        console.error('ZainiFinance API failure', {route:path,category});
        return json({error:'Service temporarily unavailable. Try again later.'},503);
      }
    }
    if(request.method!=='GET'&&request.method!=='HEAD')return plain('Method not allowed',405);
    try{
      const response=await env.ASSETS.fetch(request);
      const secured=new Response(response.body,response);
      for(const [key,value] of Object.entries(COMMON))secured.headers.set(key,value);
      return secured;
    }catch{return plain('Unable to load the app',503);}
  },
  async scheduled(_event,env,ctx){
    const now=Math.floor(Date.now()/1000);
    ctx.waitUntil(env.VAULT_DB.batch([
      env.VAULT_DB.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(now),
      env.VAULT_DB.prepare('DELETE FROM auth_throttle WHERE window_start<?').bind(now-86400)
    ]));
  }
};
