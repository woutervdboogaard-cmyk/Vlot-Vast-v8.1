const CACHE="vlotvast-v8-1";
const ASSETS=["./","./index.html","./numbers.html","./letters.html","./rewards.html","./parent.html","./assets/styles.css","./assets/app.js","./assets/mascot_fox.svg","./assets/icon_numbers.svg","./assets/icon_letters.svg","./manifest.json"];
self.addEventListener("install",(e)=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",(e)=>{e.waitUntil(self.clients.claim());});
self.addEventListener("fetch",(e)=>{e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});
