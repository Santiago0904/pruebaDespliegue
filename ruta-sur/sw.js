// Deja la guía disponible aunque se vaya la señal.
// La página se pide primero a la red; sus archivos llevan el número de versión y salen de la copia, así nunca se mezclan dos versiones.
const V = 7, C = 'ruta-sur-' + V, con = f => /\.(js|css|json)$/.test(f) ? f + '?v=' + V : f;
const F = ['./', 'index.html', 'estilo.css', 'app.js', 'datos.js', 'mapa.js', 'iconos.js', 'plano.js', 'guia.js', 'plan.js', 'fotos.js', 'buscador.js', 'direcciones.json', 'red.json', 'prueba.json', 'icono.svg',
  ...['barlow-500', 'barlow-600', 'barlow-semi-600', 'barlow-semi-700', 'barlow-cond-700'].map(f => 'fuentes/' + f + '.woff2')].map(con);
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
const guarda = (q, r) => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(q, k)); } return r; };
async function pagina(q) { // red primero; si tarda más de 3,5 segundos o falla, la copia
  const red = fetch(q.url.split('#')[0], { cache: 'no-cache' }).then(r => guarda('index.html', r)), // no-cache: GitHub deja guardar la página 10 minutos y así se ve de una lo nuevo
     copia = () => caches.match('index.html');
  const lento = new Promise(ok => setTimeout(async () => { const r = await copia(); if (r) ok(r); }, 3500));
  try { return await Promise.race([red, lento]); } catch (x) { const r = await copia(); if (r) return r; throw x; }
}
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  e.respondWith(q.mode === 'navigate' ? pagina(q) : caches.match(q).then(r => r || fetch(q).then(x => guarda(q, x))));
});
