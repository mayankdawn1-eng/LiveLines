const CACHE='livelines-v26',ASSETS=['./','./index.html','./app.js','./fingerprint.js','./fingerprint-worker.js','./local-catalog.js','./style.css','./cover.svg','./icon.svg','./logo.png','./logo-512.png','./manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>{
 e.waitUntil(caches.keys()
  .then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))
  .then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
 let u=new URL(e.request.url);
 if(e.request.method!=='GET'||(u.protocol!=='http:'&&u.protocol!=='https:')||u.origin!==location.origin||u.pathname.includes('/api/'))return;
 if(e.request.mode==='navigate'){
  e.respondWith(fetch(e.request).then(r=>r.ok?r:caches.match('./index.html').then(c=>c||r)).catch(()=>caches.match('./index.html').then(c=>c||Response.error())));
  return;
 }
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(cached=>{
  let net=fetch(e.request).then(r=>{if(r&&r.ok&&r.type==='basic'&&!r.redirected){let copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>cached||Response.error());
  if(cached)e.waitUntil(net);
  return cached||net;
 }));
});
