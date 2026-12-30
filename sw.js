// Makes the app open without internet.
// After changing any file, raise this number, or phones keep the old version.
const CACHE = 'my-money-v11';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'charts.js', 'manifest.webmanifest',
  'icon-180.png', 'icon-192.png', 'icon-512.png'];
const DEV = location.hostname === 'localhost'; // on my PC, always show the newest files

self.addEventListener('install', (e) => { // all files or none, straight from the site
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('my-money-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const saved = () => caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true }));
  e.respondWith(DEV
    ? fetch(e.request).catch(async () => (await saved()) ?? Response.error())
    : saved().then((res) => res ?? fetch(e.request)));
});
