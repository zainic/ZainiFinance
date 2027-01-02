import {emptyState,validateState,validToken,VAULT_VERSION} from './schema.js';

export const CACHE_KEY='zainifinance-account-v2';
export const accountCacheKey=id=>CACHE_KEY+':'+id;
const clone=s=>JSON.parse(JSON.stringify(s));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const token=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const revisionOK=v=>Number.isSafeInteger(v)&&v>=0;

export function createVaultSync({storage,cacheKey=CACHE_KEY,fetcher=globalThis.fetch,onState=()=>{},onStatus=()=>{},makeToken=token}={}){
  let state=emptyState(),revision=null,dirty=false,pending=null,busy=false,blocked=null,lastError='',localOK=true,connected=false,updatedAt=null;
  try{
    storage=storage||globalThis.localStorage;
    const raw=storage.getItem(cacheKey);
    if(raw){
      const cache=JSON.parse(raw);
      if(!validateState(cache.state)||!(cache.revision===null||revisionOK(cache.revision)))throw Error('Invalid local cache');
      state=clone(cache.state);revision=cache.revision;dirty=cache.dirty===true;
      if(dirty&&cache.pending&&validToken(cache.pending.token)&&revisionOK(cache.pending.revision)&&validateState(cache.pending.state))pending=cache.pending;
      updatedAt=typeof cache.updatedAt==='string'?cache.updatedAt:null;
    }
  }catch{localOK=false;lastError='Browser cache unavailable or invalid.';}
  function persist(){
    try{
      storage.setItem(cacheKey,JSON.stringify({state,revision,dirty,pending,updatedAt}));
      localOK=true;
    }catch{localOK=false;}
  }
  function getStatus(){
    if(blocked)return {kind:'conflict',message:'Sync conflict — another device has newer cloud records. Your local changes have not been uploaded.',conflict:true};
    if(busy)return {kind:'pending',message:(dirty?(localOK?'Saved on device · uploading to cloud…':'Uploading · local storage unavailable…'):'Checking cloud vault…')};
    if(dirty)return {kind:'pending',message:(localOK?'Saved on device · cloud sync pending. ':'Unsaved locally · keep this page open. ')+(lastError||'Will retry automatically.')};
    if(connected)return {kind:'saved',message:'Saved to cloud'+(localOK?' · local copy ready':' · browser cache unavailable')};
    return {kind:'offline',message:(localOK?'Local copy available. ':'Browser cache unavailable. ')+(lastError||'Connecting to cloud…')};
  }
  function report(){onStatus(getStatus());}
  function remoteState(r){if(!r||!revisionOK(r.revision)||!validateState(r.state))throw Error('Invalid cloud response.');return r;}
  async function request(method,body){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
      const res=await fetcher('/api/vault',{method,credentials:'same-origin',cache:'no-store',signal:controller.signal,
        ...(body?{headers:{'Content-Type':'application/json','X-ZF-Vault-Version':VAULT_VERSION},body:JSON.stringify(body)}:{})});
      if(res.status===401)throw Error('Sign in again to sync.');
      let data;try{data=await res.json()}catch{throw Error('Cloud endpoint unavailable. Check your Worker deployment.');}
      if(!res.ok&&res.status!==409)throw Error(typeof data.error==='string'?data.error:'Cloud sync unavailable.');
      return {status:res.status,data};
    }finally{clearTimeout(timer);}
  }
  const conflict=r=>{blocked=remoteState(r);connected=true;lastError='';persist();};
  function adopt(r){r=remoteState(r);state=clone(r.state);revision=r.revision;dirty=false;pending=null;blocked=null;updatedAt=r.updatedAt||null;connected=true;lastError='';persist();onState(clone(state));}
  async function cycle(){
    if(busy||blocked)return;
    busy=true;report();
    try{
      // Reads are necessary at first use and when no browser edits need uploading.
      if(!dirty||revision===null){
        const {data}=await request('GET');
        const r=remoteState(data);connected=true;lastError='';
        if(!dirty)adopt(r);
        else if(revision===null){
          if(r.revision!==0){conflict(r);return;}
          revision=r.revision;pending=null;persist();
        }else if(r.revision!==revision){conflict(r);return;}
      }
      while(dirty&&!blocked){
        if(!pending||pending.revision!==revision)pending={revision,state:clone(state),token:makeToken()};
        persist();
        const sent=pending;
        const {status,data}=await request('PUT',sent);
        if(status===409){conflict(data);return;}
        if(!revisionOK(data.revision)||data.revision!==sent.revision+1)throw Error('Invalid save response.');
        revision=data.revision;updatedAt=data.updatedAt||null;pending=null;connected=true;lastError='';
        // An edit during an in-flight upload stays dirty and is sent next.
        dirty=!same(state,sent.state);
        persist();
      }
    }catch(e){connected=false;lastError=e?.name==='AbortError'?'Cloud connection timed out.':(e?.message||'Cloud temporarily unavailable.');persist();}
    finally{busy=false;report();}
  }
  function update(next){
    if(!validateState(next))return false;
    state=clone(next);dirty=true;persist();report();void cycle();return true;
  }
  function resolve(choice){
    if(!blocked)return false;
    if(choice==='cloud'){adopt(blocked);report();}
    else if(choice==='local'){
      revision=blocked.revision;blocked=null;pending=null;dirty=true;persist();report();void cycle();
    }else return false;
    return true;
  }
  return {getState:()=>clone(state),getStatus,update,resolve,cycle,hasPending:()=>dirty||!!pending,report};
}
