// Deja la guía disponible aunque se vaya la señal: primero la red, y si tarda o falla, la copia guardada.
const C = 'ruta-sur-2', F = ['./', 'index.html', 'buscador.js', 'guia.js', 'plan.js', 'fotos.js', 'direcciones.json', 'red.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const copia = () => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined));
  e.respondWith((async () => {
    const red = fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; });
    const lento = new Promise(ok => setTimeout(async () => { const r = await copia(); if (r) ok(r); }, 3500));
    try { return await Promise.race([red, lento]); } catch (x) { const r = await copia(); if (r) return r; throw x; }
  })());
});
