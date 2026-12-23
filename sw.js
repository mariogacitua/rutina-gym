// Subir VERSION en cada publicación: es lo que hace llegar los cambios al teléfono.
const VERSION = '6';
const PREFIX = 'rutina-gym-'; // github.io comparte cachés entre proyectos: solo se tocan las propias
const CACHE = PREFIX + VERSION;
const IMAGES = PREFIX + 'img-1'; // aparte, para no bajar las ilustraciones en cada versión
const FILES = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'js/app.js', 'js/logic.js', 'js/catalog.js', 'js/calendar.js', 'js/progress.js', 'js/store.js', 'js/alerts.js',
  'icons/180.png', 'icons/192.png', 'icons/512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    await (await caches.open(CACHE)).addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
    const c = await caches.open(IMAGES);
    const have = new Set((await c.keys()).map((r) => r.url));
    const list = await (await fetch('img/list.json', { cache: 'reload' })).json();
    const missing = list.map((f) => new URL('img/' + f, self.registration.scope).href).filter((u) => !have.has(u));
    while (missing.length) await c.addAll(missing.splice(0, 20)); // por tandas: si se corta la red, lo bajado queda
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE && k !== IMAGES).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(async (c) =>
    (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }))
    ?? (await (await caches.open(IMAGES)).match(e.request)) ?? fetch(e.request)));
});
