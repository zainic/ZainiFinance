const $=id=>document.getElementById(id);
let mode='login',busy=true,code='';
const modeText={
  login:['Welcome back','Sign in to your personal finance dashboard.','Sign in'],
  register:['Create your account','Your own private finance workspace, starting at Rp 0.','Create account'],
  recover:['Reset your password','Use the recovery code saved when you created your account.','Reset password']
};
function showMode(next){
  if(busy)return;
  mode=next;
  const [heading,sub,button]=modeText[mode];
  $('authHeading').textContent=heading;$('authSubtitle').textContent=sub;$('authSubmit').textContent=button;
  $('authNameField').hidden=mode!=='register';$('authName').required=mode==='register';
  $('authRecoveryField').hidden=mode!=='recover';$('authRecoveryCode').required=mode==='recover';
  $('authConfirmField').hidden=mode==='login';$('authConfirm').required=mode!=='login';
  $('usernameHint').hidden=mode!=='register';
  $('authPasswordHint').hidden=mode==='login';
  $('authPasswordLabel').textContent=mode==='recover'?'New password':'Password';
  $('authPassword').minLength=mode==='login'?1:10;$('authPassword').autocomplete=mode==='login'?'current-password':'new-password';
  $('recoverLink').hidden=mode!=='login';$('returnLogin').hidden=mode!=='recover';
  document.querySelectorAll('[data-auth-mode].auth-tab').forEach(b=>{const active=b.dataset.authMode===mode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  resetPasswordVisibility();
  $('authPassword').value='';$('authConfirm').value='';$('authRecoveryCode').value='';$('authMessage').textContent='';
}
function setPasswordVisibility(button, visible){
  const input=$(button.dataset.passwordTarget);
  const name=input.id==='authConfirm'?'confirm password':'password';
  input.type=visible?'text':'password';
  button.setAttribute('aria-pressed',String(visible));
  button.setAttribute('aria-label',(visible?'Hide ':'Show ')+name);
  button.title=(visible?'Hide ':'Show ')+name;
}
function resetPasswordVisibility(){
  document.querySelectorAll('[data-password-target]').forEach(button=>setPasswordVisibility(button,false));
}
document.querySelectorAll('[data-password-target]').forEach(button=>button.addEventListener('click',()=>{
  if(!busy)setPasswordVisibility(button,button.getAttribute('aria-pressed')!=='true');
}));
function setBusy(v){
  busy=v;
  $('authForm').querySelectorAll('button,input').forEach(el=>el.disabled=v);
  $('authTabs').querySelectorAll('button').forEach(el=>el.disabled=v);
}
function showRecovery(value,signInRequired=false){
  code=value;
  $('authHeading').textContent='Save your recovery code';
  $('authSubtitle').textContent='Your account is ready.';
  $('authForm').hidden=true;$('authTabs').hidden=true;$('recoveryPanel').hidden=false;
  $('newRecoveryCode').textContent=code;$('authMessage').textContent='';
  $('enterDashboard').textContent=signInRequired?'Continue to sign in':'Open dashboard';
  $('enterDashboard').onclick=()=>location.reload();
}
document.querySelectorAll('[data-auth-mode]').forEach(b=>b.onclick=()=>showMode(b.dataset.authMode));
$('copyRecovery').onclick=async()=>{try{await navigator.clipboard.writeText(code);$('copyRecovery').textContent='Copied';}catch{$('authMessage').textContent='Select and copy the code manually.';}};
$('codeSaved').onchange=()=>{$('enterDashboard').disabled=!$('codeSaved').checked;};
$('authForm').onsubmit=async e=>{
  e.preventDefault();if(busy)return;
  const username=$('authUsername').value.trim().toLowerCase(),password=$('authPassword').value;
  if(!/^[a-z0-9_]{3,30}$/.test(username)){$('authMessage').textContent='Use 3–30 letters, numbers or underscores in your username.';return;}
  if(mode!=='login'&&password!==$('authConfirm').value){$('authMessage').textContent='Passwords must match.';return;}
  const payload={username,password};
  if(mode==='register')payload.displayName=$('authName').value.trim();
  if(mode==='recover')payload.recoveryCode=$('authRecoveryCode').value.trim();
  resetPasswordVisibility();setBusy(true);$('authMessage').textContent='Please wait…';
  try{
    const r=await fetch('/api/auth/'+mode,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const d=await r.json();
    if(!r.ok)throw Error(d.error||'Account request failed.');
    $('authPassword').value='';$('authConfirm').value='';$('authRecoveryCode').value='';
    try{localStorage.setItem('zf-session-change',crypto.randomUUID())}catch{}
    if(d.recoveryCode){showRecovery(d.recoveryCode,d.signInRequired);return;}
    location.reload();
  }catch(err){$('authMessage').textContent=err?.message||'Unable to connect. Try again.';setBusy(false);}
};
async function bootstrap(){
  setBusy(true);
  try{
    const r=await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'});
    if(r.status===401){$('authMessage').textContent='';setBusy(false);return;}
    const data=await r.json();
    if(!r.ok)throw Error(data.error||'Unable to check session.');
    if(!data.account||typeof data.account.id!=='string')throw Error('Invalid account response.');
    const {startApp}=await import('./app.js');
    $('authShell').hidden=true;$('dashboardShell').hidden=false;
    startApp(data.account);
  }catch(e){$('dashboardShell').hidden=true;$('authShell').hidden=false;$('authMessage').textContent=e?.message||'Connection unavailable.';setBusy(false);}
}
void bootstrap();
