/* Keeps a copy of the app on this device so it works with no internet. Only the app and blank forms - never your records. */
importScripts('version.js');
const CACHE='project-ohm-'+self.APP_VERSION;
/* Cloudflare redirects /index.html to /. A browser will not show a saved copy that came via a redirect, so make a plain one. */
const plain=r=>r&&r.redirected?new Response(r.body,{status:r.status,statusText:r.statusText,headers:r.headers}):r;
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const list=await(await fetch('files.json',{cache:'reload'})).json();
  const c=await caches.open(CACHE);
  await c.addAll(list.map(f=>new Request(f,{cache:'reload'})));
  await self.skipWaiting();
})()));
/* only ever remove our own old copies */
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('project-ohm-')&&k!==CACHE)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE);
    const hit=await c.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'?await c.match('index.html'):null);
    return plain(hit)||fetch(e.request);
  })());
});
