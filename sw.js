/* 인터넷이 없어도 열리게 앱 파일을 보관한다. 기록은 여기에 들어가지 않는다. */
const C='gagyebu-v2',F=['./','store.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('gagyebu-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
/* 앱을 고치면 C의 숫자를 올린다. 파일은 한 벌씩 함께 바뀐다. */
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(caches.open(C).then(c=>c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
