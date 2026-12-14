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
    event.respondWith(cacheFirst(event, TILES, fetchTile));
  } else if (url.origin === self.location.origin && url.pathname.includes('/assets/')) {
    // Hashed file names: a file never changes under the same name.
    event.respondWith(cacheFirst(event, ASSETS));
  } else if (url.origin === self.location.origin && /\.(webp|gpx|pdf)$/.test(url.pathname)) {
    // Not hashed: show the copy at once, fetch a fresh one for next time.
    event.respondWith(staleWhileRevalidate(event, MEDIA));
  }
});

/**
 * The IGN server sometimes fails a tile or never answers. Without a retry,
 * the map keeps a grey square.
 * - Up to 3 tries. The time limit grows with each try: a hung request
 *   stops soon (normal answers take 0.2 to 2.5 s), and a slow server still
 *   gets one long try. Worst case: 3.5 + 0.25 + 6 + 0.5 + 10 = 20.25 s.
 * - A 4xx answer (except 429) does not change on a retry: it comes back at once.
 * - Offline: no retry, the error comes back at once.
 */
const TILE_LIMITS = [3500, 6000, 10000];
const TILE_PAUSES = [0, 250, 500];

async function fetchTile(req) {
  let last;
  for (let i = 0; i < TILE_LIMITS.length; i++) {
    if (i && self.navigator.onLine === false) break;
    if (TILE_PAUSES[i]) await new Promise((r) => setTimeout(r, TILE_PAUSES[i]));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TILE_LIMITS[i]);
    try {
      const res = await fetch(req, { signal: ctrl.signal });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) return res;
      last = res;
    } catch (err) {
      last = err;
    } finally {
      clearTimeout(timer);
    }
  }
  if (last instanceof Response) return last;
  throw last;
}

async function cacheFirst(event, name, get = (req) => fetch(req)) {
  const cache = await caches.open(name);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const res = await get(event.request);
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

/**
 * Puts a response in the cache. Every 100 stores, removes the oldest entries
 * above the limit: listing 3000 keys after each tile would slow the worker.
 */
const stores = {};
async function store(cache, name, req, res) {
  await cache.put(req, res);
  stores[name] = (stores[name] ?? 0) + 1;
  if (stores[name] % 100 !== 1) return; // also trims on the first store after a start
  const keys = await cache.keys(); // oldest first
  const extra = keys.length - LIMITS[name];
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
}
