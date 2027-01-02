// Guarda el juego en el dispositivo para jugar sin conexión.
// Responde con la copia guardada y la renueva por detrás: un cambio publicado se ve al abrir el juego la vez siguiente.
const PREFIJO='azulejos2048-',CACHE=PREFIJO+'v6';
const ARCHIVOS=['./','azulejos.js','reglas.js','privacidad.html','manifest.json','icons/icono-192.png','icons/icono-512.png','icons/icono-adaptable-512.png',
'fonts/caprasimo-latin-400-normal.woff2','fonts/figtree-latin-500-normal.woff2','fonts/figtree-latin-700-normal.woff2'];
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ARCHIVOS.map(a=>new Request(a,{cache:'reload'})))))});
// github.io comparte almacenamiento con los demás proyectos: se borran solo las copias antiguas de este juego.
addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(PREFIJO)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const clave=u.origin+u.pathname.replace(/index\.html$/,'');
  const red=caches.open(CACHE).then(async c=>{const r=await fetch(clave,{cache:'no-cache'});if(r.ok)await c.put(clave,r.clone());return r});
  e.waitUntil(red.catch(()=>{}));
  e.respondWith(caches.open(CACHE).then(c=>c.match(clave)).then(r=>r||red));
});
