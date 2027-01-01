import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/worker.js';
import {createVaultSync,accountCacheKey} from '../public/sync.js';
import {emptyState,validateState} from '../public/schema.js';

const origin='https://finance.example',password='very-strong-test-password-123';
const memory=()=>{const items={};return {getItem:k=>items[k]??null,setItem:(k,v)=>{items[k]=v},removeItem:k=>delete items[k]}};
const opening=amount=>({...emptyState(),opening:amount});
function dbEnv(){
  const sql=new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys=ON;');
  for(const f of ['0001_create_vault.sql','0002_multiuser.sql'])sql.exec(readFileSync(new URL('../migrations/'+f,import.meta.url),'utf8'));
  function prepare(query){
    let values=[];
    const statement={bind(...v){values=v;return statement},async first(){return sql.prepare(query).get(...values)??null;},async run(){const r=sql.prepare(query).run(...values);return{meta:{changes:Number(r.changes)}};},exec(){return sql.prepare(query).run(...values)}};
    return statement;
  }
  const db={prepare,async batch(statements){
    sql.exec('BEGIN');
    try{const result=statements.map(s=>s.exec());sql.exec('COMMIT');return result;}
    catch(e){sql.exec('ROLLBACK');throw e;}
  }};
  return {sql,VAULT_DB:db,AUTH_PEPPER:'21'.repeat(32),REGISTRATION_OPEN:'true',ASSETS:{fetch:()=>new Response('<html>app</html>')}};
}
function req(path,method='GET',payload,headers={}){
  return new Request(origin+path,{method,headers:{...(method!=='GET'?{'Origin':origin,'Content-Type':'application/json'}:{}),...headers},...(method!=='GET'?{body:JSON.stringify(payload??{})}:{})});
}
async function register(env,username,displayName=username){
  const r=await worker.fetch(req('/api/auth/register','POST',{username,password,displayName}),env);
  const data=await r.json();assert.equal(r.status,201,JSON.stringify(data));
  return {...data,cookie:r.headers.get('Set-Cookie').split(';')[0]};
}
const authHeader=a=>({Cookie:a.cookie,'X-ZF-Account':a.account.id});
const getVault=(env,a)=>worker.fetch(req('/api/vault','GET',undefined,authHeader(a)),env);
const putVault=(env,a,state,revision,token='token-'+revision)=>worker.fetch(req('/api/vault','PUT',{revision,token,state},authHeader(a)),env);
const wait=async(fn)=>{for(let i=0;i<500;i++){if(fn())return;await new Promise(r=>setTimeout(r,4));}throw Error('Timed out');};

test('whole rupiah and record validation',()=>{
  assert(validateState(opening(1200000)));assert(!validateState(opening(12.2)));
  assert(!validateState({...emptyState(),currency:'USD'}));
  assert(!validateState({...emptyState(),tx:[{id:'<script>',name:'x',cat:'Food',type:'expense',amount:2,date:'2027-01-01'}]}));
});
test('public app shell; authenticated API only; no default secret',async()=>{
  const e=dbEnv(),page=await worker.fetch(req('/'),e);
  assert.equal(page.status,200);assert.equal(page.headers.get('Cache-Control'),'no-store');
  assert.equal((await worker.fetch(req('/api/vault'),e)).status,401);
  assert.equal((await worker.fetch(req('/api/auth/me'),e)).status,401);
  assert.equal((await worker.fetch(req('/api/auth/me'),{...e,AUTH_PEPPER:''})).status,503);
});
test('registration, cookie, stored salted hashes, case-insensitive username uniqueness, and login',async()=>{
  const e=dbEnv();const a=await register(e,'alice','Alice');
  assert.match(a.recoveryCode,/^[a-f0-9]{64}$/);
  const stored=e.sql.prepare('SELECT * FROM users WHERE username=?').get('alice');
  assert.notEqual(stored.password_hash,password);assert.notEqual(stored.recovery_hash,a.recoveryCode);
  assert.equal(stored.salt.length,32);
  assert.equal((await worker.fetch(req('/api/auth/register','POST',{username:'ALICE',displayName:'X',password}),e)).status,409);
  assert.equal((await worker.fetch(req('/api/auth/login','POST',{username:'alice',password:'incorrect'}),e)).status,401);
  const login=await worker.fetch(req('/api/auth/login','POST',{username:'ALICE',password}),e);
  assert.equal(login.status,200);
  assert.match(login.headers.get('Set-Cookie'),/HttpOnly; Secure; SameSite=Strict/);
  const me=await worker.fetch(req('/api/auth/me','GET',undefined,{Cookie:login.headers.get('Set-Cookie').split(';')[0]}),e);
  assert.equal((await me.json()).account.id,a.account.id);
});
test('two accounts are isolated; forged owner and cross-origin writes fail',async()=>{
  const e=dbEnv(),a=await register(e,'alice'),b=await register(e,'bob');
  assert.equal((await getVault(e,a)).status,200);
  assert.equal((await putVault(e,a,opening(1200000),0)).status,200);
  assert.equal((await putVault(e,b,opening(850000),0)).status,200);
  assert.equal((await (await getVault(e,a)).json()).state.opening,1200000);
  assert.equal((await (await getVault(e,b)).json()).state.opening,850000);
  // Stale tab A with B cookie cannot read B or upload A state to B.
  const wrong={Cookie:b.cookie,'X-ZF-Account':a.account.id};
  assert.equal((await worker.fetch(req('/api/vault','GET',undefined,wrong),e)).status,403);
  assert.equal((await worker.fetch(req('/api/vault','PUT',{revision:1,token:'bad',state:opening(90)},wrong),e)).status,403);
  assert.equal((await worker.fetch(req('/api/vault','PUT',{revision:1,token:'bad',state:opening(90)},{...authHeader(a),Origin:'https://evil.example'}),e)).status,403);
  // A client-supplied user ID is not used as a DB locator.
  assert.equal((await worker.fetch(req('/api/vault','PUT',{userId:b.account.id,revision:1,token:'a-only',state:opening(222)},authHeader(a)),e)).status,200);
  assert.equal((await (await getVault(e,b)).json()).state.opening,850000);
});
test('revision conflicts, replay, and account-specific logout',async()=>{
  const e=dbEnv(),a=await register(e,'alice'),b=await register(e,'bob');
  assert.equal((await putVault(e,a,opening(1200),0,'a1')).status,200);
  const replay=await putVault(e,a,opening(1200),0,'a1');
  assert.equal((await replay.json()).revision,1);
  const conflict=await putVault(e,a,opening(1400),0,'a2');
  assert.equal(conflict.status,409);assert.equal((await conflict.json()).state.opening,1200);
  const logout=await worker.fetch(req('/api/auth/logout','POST',{},authHeader(a)),e);
  assert.equal(logout.status,200);assert.match(logout.headers.get('Set-Cookie'),/Max-Age=0/);
  assert.equal((await getVault(e,a)).status,401);assert.equal((await getVault(e,b)).status,200);
});
test('recovery code rotates, revokes old sessions, retains user finances',async()=>{
  const e=dbEnv(),a=await register(e,'alice');
  await putVault(e,a,opening(450000),0,'save');
  const rotate=await worker.fetch(req('/api/auth/recovery-code','POST',{password},authHeader(a)),e);
  assert.equal(rotate.status,200);const fresh=(await rotate.json()).recoveryCode;assert.notEqual(fresh,a.recoveryCode);
  const invalid=await worker.fetch(req('/api/auth/recover','POST',{username:'alice',password:'another-strong-password',recoveryCode:a.recoveryCode}),e);
  assert.equal(invalid.status,400);
  const reset=await worker.fetch(req('/api/auth/recover','POST',{username:'alice',password:'another-strong-password',recoveryCode:fresh}),e);
  assert.equal(reset.status,200);
  const data=await reset.json();assert.notEqual(data.recoveryCode,fresh);
  const next={...data,cookie:reset.headers.get('Set-Cookie').split(';')[0]};
  assert.equal((await getVault(e,a)).status,401);
  assert.equal((await (await getVault(e,next)).json()).state.opening,450000);
  assert.equal((await worker.fetch(req('/api/auth/recover','POST',{username:'alice',password,recoveryCode:fresh}),e)).status,400);
});
test('rate limiting and private registration switch',async()=>{
  const e=dbEnv();e.REGISTRATION_OPEN='false';
  assert.equal((await worker.fetch(req('/api/auth/register','POST',{username:'alice',password,displayName:'Alice'}),e)).status,403);
  // Seed the same throttle counter using invalid recovery attempts; next attempts block.
  for(let i=0;i<6;i++)assert.equal((await worker.fetch(req('/api/auth/recover','POST',{username:'unknown',password,recoveryCode:'0'.repeat(64)}),e)).status,400);
  assert.equal((await worker.fetch(req('/api/auth/recover','POST',{username:'unknown',password,recoveryCode:'0'.repeat(64)}),e)).status,429);
});
test('account-scoped browser cache, offline retry, and cloud reload',async()=>{
  const e=dbEnv(),a=await register(e,'alice'),b=await register(e,'bob'),store=memory();let offline=true;
  const fetcher=account=>(path,opts)=>{
    if(offline)return Promise.reject(Error('Offline'));
    const headers={...opts.headers,...authHeader(account),...(opts.method==='PUT'?{Origin:origin}:{})};
    return worker.fetch(new Request(origin+path,{...opts,headers}),e);
  };
  const keyA=accountCacheKey(a.account.id),keyB=accountCacheKey(b.account.id);
  let s=createVaultSync({storage:store,cacheKey:keyA,fetcher:fetcher(a)});
  await s.cycle();s.update(opening(2350000));await wait(()=>s.getStatus().message.includes('Offline'));
  assert.equal(JSON.parse(store.getItem(keyA)).state.opening,2350000);
  const other=createVaultSync({storage:store,cacheKey:keyB,fetcher:fetcher(b)});
  assert.equal(other.getState().opening,0);
  s=createVaultSync({storage:store,cacheKey:keyA,fetcher:fetcher(a)});
  assert.equal(s.getState().opening,2350000);offline=false;await s.cycle();
  assert.equal(s.getStatus().kind,'saved');assert.equal((await (await getVault(e,a)).json()).state.opening,2350000);
  await other.cycle();assert.equal(other.getState().opening,0);
});
test('session expiry and conflict do not silently replace pending account data',async()=>{
  const e=dbEnv(),a=await register(e,'alice'),store=memory(),key=accountCacheKey(a.account.id);
  const fetcher=(path,opts)=>worker.fetch(new Request(origin+path,{...opts,headers:{...opts.headers,...authHeader(a),...(opts.method==='PUT'?{Origin:origin}:{})}}),e);
  const s=createVaultSync({storage:store,cacheKey:key,fetcher});await s.cycle();
  await putVault(e,a,opening(900),0,'remote');
  s.update(opening(600));await wait(()=>s.getStatus().kind==='conflict');
  assert.equal(s.getState().opening,600);
  assert.equal((await (await getVault(e,a)).json()).state.opening,900);
  assert(s.resolve('local'));await wait(()=>s.getStatus().kind==='saved');
  assert.equal((await (await getVault(e,a)).json()).state.opening,600);
});

test('expired server session cannot access saved data; pending cache is retained',async()=>{
  const e=dbEnv(),a=await register(e,'alice'),store=memory(),key=accountCacheKey(a.account.id);
  const fetcher=(path,opts)=>worker.fetch(new Request(origin+path,{...opts,headers:{...opts.headers,...authHeader(a),...(opts.method==='PUT'?{Origin:origin}:{})}}),e);
  const s=createVaultSync({storage:store,cacheKey:key,fetcher});await s.cycle();
  e.sql.prepare('UPDATE sessions SET expires_at=0 WHERE user_id=?').run(a.account.id);
  assert.equal((await getVault(e,a)).status,401);
  s.update(opening(99999));await wait(()=>s.getStatus().message.includes('Sign in again'));
  assert(s.hasPending());assert.equal(JSON.parse(store.getItem(key)).state.opening,99999);
});
