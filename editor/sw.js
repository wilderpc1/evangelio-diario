// Guarda la app para abrirla sin internet. Primero la red, para recibir siempre la última versión.
const CACHE = 'editor-3';
const BASE = ['./', 'index.html', 'estilos.css', 'icono.svg', 'icono-192.png', 'manifest.webmanifest', 'js/app.js', 'js/config.js', 'js/cuenta.js', 'js/dibujo.js', 'js/musica.js', 'js/plantillas.js', 'js/proyectos.js', 'js/ia.js', 'js/motor.js', 'js/texto.js',
  'lib/mediabunny.min.mjs', 'fuentes/anton.woff2', 'fuentes/dm-sans.woff2', 'fuentes/space-grotesk.woff2'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('editor-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
