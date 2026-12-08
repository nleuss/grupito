// Service worker of the Vidioma reader web app: works offline after the first visit.
// App files are cached at install; the Japanese dictionary and other assets are cached on first use.
const CACHE = 'vidioma-__VERSION__';
const SHELL = ['./', 'index.html', 'reader.js', 'common.css', 'reader.css', 'manifest.webmanifest', 'icons/icon192.png', 'icons/icon512.png', 'vendor/pdf.worker.min.mjs', 'vendor/sql-wasm-browser.wasm'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('vidioma-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Only our own files; translation / AI requests always go to the network.
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        }),
    ),
  );
});
