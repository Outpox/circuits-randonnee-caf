/*
 * Service worker: keeps map tiles, built files and photos on the device.
 *
 * Why: the IGN tile server sends no cache headers, so without this the
 * browser downloads every tile again on each visit. GitHub Pages keeps our
 * own files for 10 minutes only.
 *
 * Pages (HTML) always come from the network: a new deploy shows at once.
 * Change VERSION to drop all caches.
 */
const VERSION = 'v1';
const TILES = `tiles-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const MEDIA = `media-${VERSION}`;
const LIMITS = { [TILES]: 3000, [ASSETS]: 200, [MEDIA]: 300 };

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (!(key in LIMITS)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'data.geopf.fr' && url.searchParams.get('REQUEST') === 'GetTile') {
    event.respondWith(cacheFirst(event, TILES));
  } else if (url.origin === self.location.origin && url.pathname.includes('/assets/')) {
    // Hashed file names: a file never changes under the same name.
    event.respondWith(cacheFirst(event, ASSETS));
  } else if (url.origin === self.location.origin && /\.(webp|gpx|pdf)$/.test(url.pathname)) {
    // Not hashed: show the copy at once, fetch a fresh one for next time.
    event.respondWith(staleWhileRevalidate(event, MEDIA));
  }
});

async function cacheFirst(event, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (res.ok) event.waitUntil(store(cache, name, event.request, res.clone()));
  return res;
}

async function staleWhileRevalidate(event, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request).then((res) => {
    if (res.ok) event.waitUntil(store(cache, name, event.request, res.clone()));
    return res;
  });
  if (hit) {
    event.waitUntil(fresh.catch(() => {}));
    return hit;
  }
  return fresh;
}

/** Puts a response in the cache, then removes the oldest entries above the limit. */
async function store(cache, name, req, res) {
  await cache.put(req, res);
  const keys = await cache.keys(); // oldest first
  const extra = keys.length - LIMITS[name];
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
}
