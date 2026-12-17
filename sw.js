// Cache del app shell para que Napo abra sin conexión.
const CACHE = 'napo-v2';
const SHELL = ['./', 'index.html', 'css/styles.css', 'js/app.js', 'js/store.js', 'js/data.js', 'js/ai.js', 'js/run.js', 'js/sync.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.hostname === 'api.anthropic.com' || url.hostname === 'api.github.com' || url.hostname === 'gist.githubusercontent.com') return;
  const isTile = url.hostname.endsWith('basemaps.cartocdn.com');
  e.respondWith(
    caches.match(e.request).then((hit) => {
      const net = fetch(e.request).then((res) => {
        if (res.ok && (url.origin === location.origin || isTile || url.hostname === 'unpkg.com' || url.hostname === 'esm.sh')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }).catch(() => hit);
      return url.origin === location.origin ? net.then((r) => r || hit) : hit || net;
    }),
  );
});
