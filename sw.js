'use strict';

// 由 tools/release.py 更新本機資源的內容版本。
const RELEASE = '71388da6e1d9';
const SHELL = [
  "index.html",
  "offline.html",
  "manifest.webmanifest",
  "assets/favicon.svg",
  "assets/app-192.png",
  "assets/app-512.png",
  "assets/apple-touch.png",
  "design-system.css?v=b4a839d484",
  "style.css?v=d834d2f4a8",
  "activities.css?v=c12e8bb605",
  "entry.css?v=d74ebfaaa7",
  "poster.css?v=21085d7b97",
  "fleet.css?v=3fd7bd4525",
  "fleet-sync.js?v=b44510f579",
  "fleet-map.js?v=40c11fc849",
  "fleet.js?v=6e0c730dd9",
  "whispers.css?v=5c385fc201",
  "whispers.js?v=4cf4a30d0c",
  "member-data.js?v=99b185d890",
  "boarding.js?v=31af7e083c",
  "coordination.css?v=294df5bde0",
  "coordination.js?v=eccaf38247",
  "entry.js?v=4285f54625",
  "trip-data.js?v=b2db22e872",
  "guide-data.js?v=f6c2b2a537",
  "travel-core.js?v=82ad542c67",
  "field-guide.js?v=1b0d748202",
  "menu-reader.js?v=ca1d6fb3dc",
  "activities.js?v=32b16af03f",
  "app.js?v=7f1a0c6b68",
  "personal.js?v=22a48217cd",
  "guide-ui.js?v=2a11ddbd44",
  "weather.js?v=04d5060c59"
];
const ART = [
  "assets/christmas/whispers.svg?v=41fbe84a76",
  "assets/christmas/bough.svg?v=01cff8738a",
  "assets/christmas/invitation.svg?v=ff6ed2b557",
  "assets/christmas/cast.svg?v=1c8ccd158f",
  "assets/christmas/lake-poster.svg?v=b70b61aaaa",
  "assets/christmas/lights.svg?v=4b12dff27c",
  "assets/christmas/night.svg?v=6c15f8971b",
  "assets/christmas/park.js?v=1c3871e366",
  "assets/lakeside.webp",
  "assets/fonts/TripLettering.woff2?v=bc076281a4",
  "assets/fonts/TripScript.woff2?v=d5c8776659",
  "assets/fonts/TripText.woff2?v=54b3d93e2f",
  "assets/fonts/TripNumbers.woff2?v=57a134485a",
  "assets/guide/christmas-tree-wood-carving.webp",
  "assets/guide/traveler-bike-cycling-map.webp"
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
  } else if (request.destination === 'image' && (request.url.startsWith(url('assets/menus/')) || request.url.startsWith(url('assets/guide/rental-')))) {
    // Keep the restaurant and rental pictures people open for offline viewing.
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
