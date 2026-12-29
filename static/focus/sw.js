/* Quiet Hour service worker: keeps the whole page available offline. */
var CACHE = "quiet-hour-v3";
var ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./lines.js",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png",
  "./fonts/PatrickHand-Regular.ttf",
  "./img/background.webp",
  "./img/tree.webp",
  "./img/cloud1.webp",
  "./img/cloud2.webp",
  "./img/cloud4.webp",
  "./img/bluebird.webp",
  "./img/bunny.webp",
  "./img/duck.webp",
  "./img/cat.webp",
  "./img/fox.webp",
  "./img/bear.webp",
  "./img/hedgehog.webp",
  "./img/mouse.webp",
  "./img/raccoon.webp"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf("quiet-hour-") === 0 && k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* Serve from the cache straight away (works offline), then refresh the
   cached copy in the background so updates show up on the next visit. */
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  var key = req.mode === "navigate" ? "./index.html" : req;
  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(key, { ignoreSearch: true }).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok && res.type === "basic") cache.put(key, res.clone());
          return res;
        }).catch(function () { return hit; });
        if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
        return net;
      });
    })
  );
});
