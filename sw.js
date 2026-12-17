'use strict';
// Fleet Inspection only; no changes to IndexedDB or localStorage.
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'xtreme-fleet-inspection:' + SCOPE.pathname + ':';
const CACHE = PREFIX + 'v3.2.0';
const FILES = ['index.html','fleet.js','cloud-config.js','manifest.json','logo.png','icon-192.png','icon-512.png'];
const ASSETS = new Map(FILES.map(file => [new URL(file,SCOPE).pathname,new URL(file,SCOPE).href]));
const INDEX = new URL('index.html',SCOPE).href;
const LEGACY = new Set(['fleet-v2','fleet-v2.1','fleet-v3.0']);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache = await caches.open(CACHE);
    // Revalidate every asset rather than copying the browser HTTP cache.
    await cache.addAll(FILES.map(file=>new Request(new URL(file,SCOPE),{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys()){
      if(name===CACHE) continue;
      if(name.startsWith(PREFIX)){await caches.delete(name);continue;}
      if(LEGACY.has(name)){
        // Legacy cache names were global: delete only if all entries belong here.
        const old=await caches.open(name);
        const keys=await old.keys();
        if(keys.length && keys.every(r=>{const u=new URL(r.url);return u.origin===SCOPE.origin&&u.pathname.startsWith(SCOPE.pathname)})) await caches.delete(name);
      }
    }
    await self.clients.claim();
  })());
});
// Serve the installed app immediately. New versions are fetched atomically
// during worker installation, not by replacing individual cached files.
async function offlineFirst(request,key,isNavigation){
  const cache=await caches.open(CACHE);
  const stored=await cache.match(key);
  if(stored)return stored;
  try{
    const response=await fetch(request,{cache:'no-store'});
    if(response.ok && response.status===200 && !response.redirected){
      try{await cache.put(key,response.clone());}catch(e){console.warn('Caché Fleet:',e);}
    }
    return response;
  }catch(e){
    if(isNavigation)return new Response('Fleet Inspection requiere una primera apertura con Internet para preparar el modo offline.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
    return new Response('Recurso no disponible sin conexión',{status:503});
  }
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==SCOPE.origin||!url.pathname.startsWith(SCOPE.pathname))return;
  // Only known app resources; never intercept Firebase or other applications.
  const navigation=request.mode==='navigate'&&(url.pathname===SCOPE.pathname||url.pathname===new URL('index.html',SCOPE).pathname);
  const key=navigation?INDEX:ASSETS.get(url.pathname);
  if(!key)return;
  event.respondWith(offlineFirst(request,key,navigation));
});
