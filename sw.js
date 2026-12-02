'use strict';

// 由 tools/release.py 更新本機資源的內容版本。
const RELEASE = 'db3ba1841c5e';
const SHELL = [
  "index.html",
  "offline.html",
  "manifest.webmanifest",
  "assets/nantou.webp",
  "assets/favicon.svg",
  "assets/app-192.png",
  "assets/app-512.png",
  "assets/apple-touch.png",
  "style.css?v=6ed3566898",
  "trip-data.js?v=29913539ad",
  "member-data.js?v=3ec42af4bd",
  "guide-data.js?v=95cb64ac6a",
  "travel-core.js?v=d47311f39b",
  "app.js?v=fae36e9aa1",
  "personal.js?v=7c4dc39c99",
  "guide-ui.js?v=0eef0564cc",
  "weather.js?v=ddac5bdb1b"
];
const base = self.registration.scope;
const prefix = 'nantou-handbook:' + base + ':';
const cacheName = prefix + RELEASE;
const url = path => new URL(path, base).href;
const allowed = new Set(SHELL.map(url));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(SHELL.map(path => new Request(url(path), {cache:'reload'})));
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
      try { return await fetch(request); }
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
