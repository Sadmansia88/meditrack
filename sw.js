// Keeps MediTrack opening without internet. Newest files are used whenever there is a connection.
const CACHE='meditrack-1';
const SHELL=['./','index.html','app.js','strings.js','medicines.js','pwa.js','medicines.json','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x.startsWith('meditrack-')).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
const save=(req,res)=>{if(res&&(res.ok||res.type==='opaque')){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy))}return res};
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  if(/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))return e.respondWith(caches.match(r).then(h=>h||fetch(r).then(x=>save(r,x))));
  if(u.origin!==location.origin)return;
  if(/\.(png|json)$/.test(u.pathname))return e.respondWith(caches.match(r,{ignoreSearch:true}).then(h=>{const f=fetch(r).then(x=>save(r,x));if(h){e.waitUntil(f.catch(()=>{}));return h}return f}));
  e.respondWith(new Promise((ok,no)=>{let done=false;const cached=()=>caches.match(r,{ignoreSearch:true}).then(h=>h||(r.mode==='navigate'?caches.match('index.html'):null));
    const timer=setTimeout(()=>cached().then(h=>{if(h&&!done){done=true;ok(h)}}),4000);
    fetch(r,{cache:r.mode==='navigate'?'default':'no-cache'}).then(x=>{clearTimeout(timer);save(r,x);if(!done){done=true;ok(x)}}).catch(err=>{clearTimeout(timer);cached().then(h=>{if(!done){done=true;h?ok(h):no(err)}})})}));
});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(c=>c[0]?c[0].focus():self.clients.openWindow('./')))});
