'use strict';

// 由 tools/release.py 更新本機資源的內容版本。
const RELEASE = 'bdadc2aff2e6';
const SHELL = [
  "index.html",
  "offline.html",
  "manifest.webmanifest",
  "assets/favicon.svg",
  "assets/app-192.png",
  "assets/app-512.png",
  "assets/apple-touch.png",
  "design-system.css?v=9316a886df",
  "style.css?v=3c73649b70",
  "activities.css?v=4b11dd8640",
  "entry.css?v=bfc4562dee",
  "poster.css?v=21085d7b97",
  "entry.js?v=e62c21922f",
  "trip-data.js?v=e489d812d1",
  "member-data.js?v=2f0e333bf4",
  "guide-data.js?v=82fedf303f",
  "travel-core.js?v=80003a0168",
  "field-guide.js?v=f73edc3e76",
  "menu-reader.js?v=3c503df05b",
  "activities.js?v=dcd56435a9",
  "app.js?v=faa633865b",
  "personal.js?v=e8cef63d6c",
  "guide-ui.js?v=7f62d84521",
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
  "assets/fonts/TripLettering.woff2?v=27d6949dc5",
  "assets/fonts/TripScript.woff2?v=d5c8776659",
  "assets/fonts/TripText.woff2?v=36589885f0",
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
