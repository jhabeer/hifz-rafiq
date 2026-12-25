const VERSION = "mirqah-v11";
const SHELL = ["./", "index.html", "style.css", "app.js", "lib.js", "tajweed.js", "prayer.js", "arabic.js", "native.js", "config.js", "backend.js", "surahs.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "assets/adhan_makkah.mp3", "assets/adhan_madinah.mp3", "assets/adhan_mishary.mp3", "assets/adhan_fajr.mp3"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

async function staleWhileRevalidate(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  const net = fetch(req).then((res) => { if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || Response.error();
}

async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req);
    return hit || Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "api.alquran.cloud") { e.respondWith(networkFirst(req)); return; }
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") { e.respondWith(staleWhileRevalidate(req)); return; }
  if (url.origin === self.location.origin) {
    if (req.mode === "navigate") {
      e.respondWith(networkFirst(new Request("index.html")).catch(() => caches.match("index.html")));
      return;
    }
    e.respondWith(networkFirst(req));
  }
});
