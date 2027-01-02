const CACHE_NAME = 'starrymail-shell-v3';
const MAX_CACHE_ENTRIES = 60;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function putWithLimit(request, response) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response);
    const keys = await cache.keys();
    if (keys.length > MAX_CACHE_ENTRIES) {
      await Promise.all(keys.slice(0, keys.length - MAX_CACHE_ENTRIES).map((k) => cache.delete(k)));
    }
  } catch {
    // ignore storage quota errors
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/ws' ||
    url.pathname === '/sw.js' ||
    req.headers.has('authorization')
  ) {
    return;
  }

  // Hashed immutable build assets: cache-first
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((response) => {
            const cc = (response.headers.get('cache-control') || '').toLowerCase();
            if (response.status === 200 && response.type === 'basic' && !cc.includes('no-store')) {
              const clone = response.clone();
              event.waitUntil(putWithLimit(req, clone));
            }
            return response;
          })
          .catch(() => new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }));
      })
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((response) => {
        const cc = (response.headers.get('cache-control') || '').toLowerCase();
        const ct = (response.headers.get('content-type') || '').toLowerCase();
        const isHtmlDoc =
          req.mode === 'navigate' ||
          (req.headers.get('accept') || '').includes('text/html') ||
          ct.includes('text/html');
        if (response.status === 200 && response.type === 'basic' && !isHtmlDoc && !cc.includes('no-store')) {
          const clone = response.clone();
          event.waitUntil(putWithLimit(req, clone));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(req);
        if (cached) return cached;
        if (req.mode === 'navigate') {
          return new Response(
            '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title></head><body><p>Offline. Please check your connection and reload.</p></body></html>',
            { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }
          );
        }
        return new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      })
  );
});
