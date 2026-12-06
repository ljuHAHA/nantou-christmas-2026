'use strict';

// 由 tools/release.py 更新本機資源的內容版本。
const RELEASE = '74bca9923d46';
const SHELL = [
  "index.html",
  "offline.html",
  "manifest.webmanifest",
  "assets/favicon.svg",
  "assets/app-192.png",
  "assets/app-512.png",
  "assets/apple-touch.png",
  "style.css?v=6d2ae9cc45",
  "activities.css?v=0fecd6651a",
  "entry.css?v=5cfdf23216",
  "poster.css?v=17b026f01c",
  "entry.js?v=65352c3ce1",
  "trip-data.js?v=80df1de11f",
  "member-data.js?v=64d9538c61",
  "guide-data.js?v=dfa8ddfbcf",
  "travel-core.js?v=9735ed42ef",
  "activities.js?v=b0ac27fc34",
  "app.js?v=7873a1f0d3",
  "personal.js?v=a8a9a5e888",
  "guide-ui.js?v=0ab6834216",
  "weather.js?v=0f2d240834"
];
const ART = [
  "assets/christmas/bough.svg?v=01cff8738a",
  "assets/christmas/invitation.svg?v=ff6ed2b557",
  "assets/christmas/cast.svg?v=1c8ccd158f",
  "assets/christmas/lake-poster.svg?v=b70b61aaaa",
  "assets/christmas/lights.svg?v=4b12dff27c",
  "assets/christmas/night.svg?v=6c15f8971b",
  "assets/christmas/park.js?v=ce4cca8f7b",
  "assets/lakeside.webp",
  "assets/fonts/HandbookBrush.woff",
  "assets/fonts/HandbookScript.woff"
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
