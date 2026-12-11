const CACHE_NAME="husseiniya-school-v5";
const CORE=["./","./index.html","./style.css","./app.js","./supabase-config.js","./portal.html","./portal.css","./portal.js","./forum.html","./forum.css","./forum.js","./forum-notifications.js","./school-icon.svg","./school.webmanifest"];
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const request=event.request;
  if(request.method!=="GET")return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  if(url.pathname.includes("/rest/v1/")||url.pathname.includes("/auth/v1/")||url.pathname.includes("/functions/v1/"))return;
  if(request.mode==="navigate"){
    event.respondWith(fetch(request).then(response=>{
      const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy));return response;
    }).catch(()=>caches.match(request).then(cached=>cached||caches.match("./index.html"))));
    return;
  }
  event.respondWith(caches.match(request).then(cached=>{
    const network=fetch(request).then(response=>{
      if(response.ok)caches.open(CACHE_NAME).then(cache=>cache.put(request,response.clone()));
      return response;
    }).catch(()=>cached);
    return cached||network;
  }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const target=new URL((event.notification.data&&event.notification.data.url)||"forum.html",self.location.origin).href;
 event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>{
  for(const client of clients){if("focus"in client){client.navigate(target);return client.focus();}}
  return self.clients.openWindow(target);
 }));
});
