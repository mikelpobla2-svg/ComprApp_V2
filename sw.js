// Hace que la app funcione sin conexión guardando sus archivos en el dispositivo.
// La lista de archivos y su huella están en sw-archivos.js, que se genera con
// herramientas/preparar.ps1. No hay que tocar este archivo para publicar cambios.

importScripts('./sw-archivos.js');

const PREFIJO = 'comprapp-';
const CACHE = PREFIJO + self.HUELLA;

self.addEventListener('install', (e) => {
  // 'reload' evita guardar una copia antigua que tuviera el navegador.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(self.ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  // Solo se borran cachés de ComprApp: Nevera puede compartir la misma dirección web.
  e.waitUntil((async () => {
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith(PREFIJO) && nombre !== CACHE) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'activar') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardado = await cache.match(request.mode === 'navigate' && !/\/pruebas\/|\/comprobar\.html/.test(request.url) ? './' : request, { ignoreSearch: true });
    return guardado ?? fetch(request);
  })());
});
