const CACHE='dab-agency-1796975747';
const STATIC=["manifest.webmanifest","icon-192.png","icon-512.png","vendor/jspdf.umd.min.js","forms4/dab-form4-blank.pdf","forms5/dab-form5-blank.pdf","forms6/dab-form6-blank.pdf","forms7/dab-form7-blank.pdf","forms12/dab-form12-blank.pdf","forms13/dab-form13-blank.pdf","forms14/dab-form14-blank.pdf"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(STATIC)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const url=new URL(e.request.url);
  if(url.origin!==self.location.origin)return;
  const isPage=e.request.mode==='navigate'||url.pathname.endsWith('/')||url.pathname.endsWith('/index.html')||url.pathname.endsWith('.html');
  if(isPage){
    e.respondWith(fetch(e.request).then(res=>{if(res&&res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put('index.html',copy));}return res;})
      .catch(()=>caches.match('index.html',{ignoreSearch:true})));
    return;
  }
  e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(res=>{
    if(res&&res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}
    return res;})));
});
