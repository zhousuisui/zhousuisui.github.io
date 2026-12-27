const CACHE = 'qingwu-shell-v6';
const CORE = [
  './',
  './index.html',
  './teacher.html',
  './geometry3d.html',
  './extra.css',
  './extra.js',
  './extra-owner.css',
  './extra-owner.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(CORE.map(url => cache.add(new Request(url, { cache: 'reload' }))));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)));
    self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return;
  if (req.headers.has('range')) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const pageKey = url.pathname.endsWith('/geometry3d.html') ? './geometry3d.html'
        : url.pathname.endsWith('/teacher.html') ? './teacher.html'
        : './index.html';
      try {
        const fresh = new Request(req, { cache: 'no-store' });
        const res = await fetch(fresh);
        if (res && res.ok) {
          const cache = await caches.open(CACHE);
          cache.put(pageKey, res.clone()).catch(() => {});
        }
        return res;
      } catch (err) {
        const cache = await caches.open(CACHE);
        return (await cache.match(pageKey)) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req);
    const network = fetch(req).then(res => {
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    }).catch(() => null);
    return cached || (await network) || Response.error();
  })());
});
