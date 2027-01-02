/* ZainiFinance PWA - public entry point only.
 * Never cache or intercept authentication, vault API requests, exports, or file uploads.
 * All authenticated app content remains governed by the existing Worker and sync engine.
 */
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

const offlinePage=()=>new Response(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#080f17">
<title>ZainiFinance - Connection required</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:radial-gradient(ellipse at 15% 10%,#143541,#080f17 58%);color:#e8f4fa;font:16px/1.6 system-ui,sans-serif;padding:max(20px,env(safe-area-inset-top)) max(20px,env(safe-area-inset-right)) max(20px,env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left))}
main{position:relative;width:min(100%,440px);padding:32px;background:linear-gradient(145deg,#162b39,#0e1b27);border:1px solid #315061;box-shadow:0 12px 48px #0005}
main:before{content:"";position:absolute;top:0;left:0;background:#00e5f7;width:80px;height:3px}
.brand{font-size:24px;line-height:1.25;font-weight:800;letter-spacing:-1px;color:#e8f4fa}.brand span{color:#00e5f7}
h1{font-size:27px;line-height:1.2;margin:30px 0 10px}p{margin:0 0 25px;color:#afc4d5}
a{display:inline-flex;min-height:45px;padding:10px 18px;align-items:center;justify-content:center;background:#00e5f7;color:#06141e;text-decoration:none;font-weight:700}
a:focus-visible{outline:2px solid white;outline-offset:4px}
</style>
</head>
<body><main><div class="brand">Zaini<span>Finance</span></div><h1>You're offline</h1><p>Connect to the internet to open your private workspace and verify your account. Your cloud records remain unchanged.</p><a href="/">Try again</a></main></body>
</html>`,{
 status:503,
 headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}
});

self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 // Restrict interception to the same-origin, public startup navigation.
 if(request.method!=='GET'||request.mode!=='navigate'||url.origin!==self.location.origin||
    (url.pathname!=='/'&&url.pathname!=='/index.html'))return;
 // No Cache Storage, no stale app shell, no private offline snapshots.
 // Real server errors are passed through; only a failed connection gets this public screen.
 event.respondWith(fetch(request).catch(()=>offlinePage()));
});
