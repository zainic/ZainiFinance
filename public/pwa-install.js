/* Install UI is intentionally independent of account sign-in and vault data. */
(()=>{
 const entries=[...document.querySelectorAll('[data-pwa-entry]')];
 const buttons=[...document.querySelectorAll('[data-pwa-install]')];
 const standalone=window.matchMedia('(display-mode: standalone)');
 let pendingPrompt=null,installedHere=false,prompting=false;
 const isInstalled=()=>standalone.matches||navigator.standalone===true||installedHere;
 const ready=()=>window.isSecureContext;
 function panelFor(button){return document.getElementById(button.getAttribute('aria-controls'));}
 function closeHelp(button){panelFor(button).hidden=true;button.setAttribute('aria-expanded','false');}
 function render(){
  for(const entry of entries)entry.hidden=!ready()||isInstalled();
  for(const button of buttons){button.disabled=prompting;if(isInstalled())closeHelp(button);}
  document.querySelectorAll('[data-pwa-installed]').forEach(node=>node.hidden=!isInstalled());
 }
 function instructions(){
  const ua=navigator.userAgent||'';
  const appleTouch=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(appleTouch)return 'Open ZainiFinance in Safari. Tap Share (or Page Menu → Share), then Add to Home Screen. Enable Open as Web App if shown, and tap Add.';
  if(/Android/i.test(ua))return 'Open ZainiFinance in Chrome. Tap the three-dot menu, then Install app or Install and create shortcut → Install. Follow the prompts.';
  return 'Open ZainiFinance in Chrome or Edge. Use the install icon in the address bar, or find Install app / Install this site as an app in the browser menu.';
 }
 function showHelp(button,message){
  const panel=panelFor(button);panel.textContent=message;panel.hidden=false;
  button.setAttribute('aria-expanded','true');
 }
 window.addEventListener('beforeinstallprompt',event=>{
  if(isInstalled())return;
  event.preventDefault();
  pendingPrompt=event;render();
 });
 window.addEventListener('appinstalled',()=>{installedHere=true;pendingPrompt=null;render();});
 const modeChanged=()=>render();
 if(standalone.addEventListener)standalone.addEventListener('change',modeChanged);
 else if(standalone.addListener)standalone.addListener(modeChanged);
 for(const button of buttons)button.addEventListener('click',async()=>{
  if(isInstalled()||prompting)return;
  if(!pendingPrompt){
   const panel=panelFor(button);
   if(panel.hidden)showHelp(button,instructions());else closeHelp(button);
   return;
  }
  const event=pendingPrompt;pendingPrompt=null;prompting=true;render();
  try{
   await event.prompt();
   const result=await event.userChoice;
   if(result?.outcome==='accepted'&&!isInstalled())showHelp(button,'Installation requested. When it finishes, open ZainiFinance from your home screen or app launcher.');
   else if(result?.outcome!=='accepted'&&!isInstalled())showHelp(button,instructions());
  }catch{if(!isInstalled())showHelp(button,instructions());}
  finally{prompting=false;render();}
 });
 render();
 if(ready()&&'serviceWorker' in navigator){
  navigator.serviceWorker.register('/service-worker.js',{scope:'/',updateViaCache:'none'}).catch(()=>{
   // Browsers may block service workers in private mode; never block sign-in.
   console.warn('ZainiFinance app installation support is unavailable in this browser.');
  });
 }
})();
