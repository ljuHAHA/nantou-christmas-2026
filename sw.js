'use strict';

// 由 tools/release.py 更新本機資源的內容版本。
const RELEASE = 'ae6987ad17e1';
const SHELL = [
  "index.html",
  "offline.html",
  "manifest.webmanifest",
  "assets/favicon.svg",
  "assets/app-192.png",
  "assets/app-512.png",
  "assets/apple-touch.png",
  "design-system.css?v=9707b5d06b",
  "style.css?v=09e0b655ca",
  "activities.css?v=76f11dc928",
  "entry.css?v=ce2dab7997",
  "poster.css?v=b0d5ad9570",
  "entry.js?v=e62c21922f",
  "trip-data.js?v=a9824f04c2",
  "member-data.js?v=49569f8551",
  "guide-data.js?v=1c64a4ea50",
  "travel-core.js?v=785cfe9e17",
  "field-guide.js?v=3b9a6982e6",
  "menu-reader.js?v=3c503df05b",
  "activities.js?v=cc943ed2d1",
  "app.js?v=f558a3551a",
  "personal.js?v=ae82af76e0",
  "guide-ui.js?v=e04f3cf376",
  "weather.js?v=04d5060c59"
];
const ART = [
  "assets/christmas/bough.svg?v=01cff8738a",
  "assets/christmas/invitation.svg?v=ff6ed2b557",
  "assets/christmas/cast.svg?v=1c8ccd158f",
  "assets/christmas/lake-poster.svg?v=b70b61aaaa",
  "assets/christmas/lights.svg?v=4b12dff27c",
  "assets/christmas/night.svg?v=6c15f8971b",
  "assets/christmas/park.js?v=1c3871e366",
  "assets/lakeside.webp",
  "assets/fonts/TripLettering.woff2?v=d42102fd59",
  "assets/fonts/TripScript.woff2?v=0d39389bb5",
  "assets/fonts/TripText.woff2?v=aaeba07b67",
  "assets/fonts/TripNumbers.woff2?v=57a134485a",
  "assets/guide/christmas-tree-wood-carving.webp",
  "assets/guide/models/01.webp",
  "assets/guide/models/02.webp",
  "assets/guide/models/03.webp",
  "assets/guide/models/04.webp",
  "assets/guide/models/05.webp",
  "assets/guide/models/06.webp",
  "assets/guide/models/07.webp",
  "assets/guide/models/08.webp",
  "assets/guide/models/09.webp",
  "assets/guide/models/10.webp",
  "assets/guide/models/11.webp",
  "assets/guide/models/12.webp",
  "assets/guide/models/13.webp",
  "assets/guide/models/14.webp",
  "assets/guide/models/15.webp",
  "assets/guide/models/16.webp",
  "assets/guide/models/17.webp",
  "assets/guide/traveler-bike-cycling-map.webp",
  "assets/guide/traveler-bike-models.webp",
  "assets/guide/traveler-bike-prices.webp"
];
const base = self.registration.scope;
const prefix = 'nantou-handbook:' + base + ':';
const cacheName = prefix + RELEASE;
const url = path => new URL(path, base).href;
const allowed = new Set([...SHELL, ...ART].map(url));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(SHELL.map(path => new Request(url(path), {cache:'reload'})));
    // Missing decorative art must not prevent the offline handbook from installing.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      await Promise.allSettled(ART.map(path => cache.add(new Request(url(path), {cache:'reload', signal:controller.signal}))));
    } finally { clearTimeout(timeout); }
  })());
});
self.addEventListener('message', event => {
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(base)) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try { return await fetch(request, {cache:'no-cache'}); }
      catch {
        const cache = await caches.open(cacheName);
        const path = new URL(request.url).pathname;
        const home = [new URL(base).pathname, new URL('index.html',base).pathname].includes(path);
        return (home && await cache.match(url('index.html'))) || await cache.match(url('offline.html')) || Response.error();
      }
    })());
  } else if (request.destination === 'image' && request.url.startsWith(url('assets/menus/'))) {
    // Fetch only the pages people actually open. Menu images share the release cache.
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request, {cache:'reload'});
      if (response.ok) {
        try { await cache.put(request, response.clone()); } catch { /* Browsing still works when storage is full. */ }
      }
      return response;
    })());
  } else if (allowed.has(request.url)) {
    event.respondWith((async () => (await (await caches.open(cacheName)).match(request)) || fetch(request))());
  }
});
