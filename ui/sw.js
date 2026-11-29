const V='masar-v3';
const FILES=['./','index.html','css/style.css','js/util.js','js/core.js','js/diff.js','js/graph.js','js/files.js','js/folder-upload.js','js/native.js','js/responsive.js','css/responsive.css','js/actions.js','js/extras.js','js/extras2.js','js/i18n.js','js/i18n-data.js','js/views.js','js/main.js','icons/icon-192.png','icons/icon-512.png','manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin||e.request.method!=='GET')return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r;}).catch(()=>caches.match(e.request)));
});
