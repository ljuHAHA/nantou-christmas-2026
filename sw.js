'use strict';

// 由 tools/release.py 更新本機資源的內容版本。
const RELEASE = '99a886928dde';
const SHELL = [
  "index.html",
  "offline.html",
  "manifest.webmanifest",
  "assets/favicon.svg",
  "assets/app-192.png",
  "assets/app-512.png",
  "assets/apple-touch.png",
  "design-system.css?v=f5ac9cda7d",
  "style.css?v=6b401a7376",
  "activities.css?v=6cef63e0f9",
  "entry.css?v=ce2dab7997",
  "poster.css?v=789eee24bc",
  "entry.js?v=65352c3ce1",
  "trip-data.js?v=80df1de11f",
  "member-data.js?v=64d9538c61",
  "guide-data.js?v=a594d3c384",
  "travel-core.js?v=9735ed42ef",
  "activities.js?v=bff9411a49",
  "app.js?v=87a6499d63",
  "personal.js?v=15516dd549",
  "guide-ui.js?v=238ad24895",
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
  "assets/fonts/TripLettering.woff2?v=88466d1519",
  "assets/fonts/TripScript.woff2?v=829ff47ec9",
  "assets/fonts/TripText.woff2?v=5f886734ca",
  "assets/fonts/TripNumbers.woff2?v=57a134485a"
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
  } else if (allowed.has(request.url)) {
    event.respondWith((async () => (await (await caches.open(cacheName)).match(request)) || fetch(request))());
  }
});
