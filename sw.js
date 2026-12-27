// Keeps the app working offline: newest version when online, saved copy when not.
const CACHE = 'cycle-tracker-app';
const FILES = ['./', 'app.css', 'config.js', 'engine.js', 'google.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'figtree.woff2', 'gabarito.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(m => m || Response.error())));
});
