/* Quiet Hour service worker: keeps the whole page available offline. */
var CACHE = "quiet-hour-v13";
/* Music is big, so it lives in its own cache that survives app updates. */
var MUSIC = "quiet-hour-music-v1";
var ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=13",
  "./app.js?v=13",
  "./lines.js?v=13",
  "./help.js?v=13",
  "./help-marks.js?v=13",
  "./img/help/earn-ring.webp",
  "./img/help/earn-start.webp",
  "./img/help/join.webp",
  "./img/help/joined.webp",
  "./img/help/music.webp",
  "./img/help/offline.webp",
  "./img/help/pin-change.webp",
  "./img/help/pin-set.webp",
  "./img/help/shop-confirm.webp",
  "./img/help/shop-open.webp",
  "./img/help/sync-code.webp",
  "./img/help/sync-on.webp",
  "./img/help/sync-tools.webp",
  "./img/help/timer.webp",
  "./img/help/use-checks.webp",
  "./img/help/use-open.webp",
  "./manifest.webmanifest",
  "./icon-32.png",
  "./icon-64.png",
  "./icon-maskable-512.png",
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
  "./img/raccoon.webp",
  "./img/musicbox.webp",
  "./img/m-lofi.webp",
  "./img/m-piano.webp",
  "./img/m-guitar.webp",
  "./img/m-harp.webp",
  "./img/m-strings.webp",
  "./img/m-jazz.webp",
  "./img/m-ambient.webp",
  "./img/m-flute.webp",
  "./img/m-kalimba.webp",
  "./img/m-celesta.webp",
  "./img/m-synth.webp",
  "./img/m-bamboo.webp",
  "./img/acorn.webp",
  "./img/s-lunch.webp",
  "./img/s-kitchen.webp",
  "./img/s-cash.webp",
  "./img/g-balloon.webp",
  "./img/g-box.webp"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // cache: "reload" skips the browser's HTTP cache, so a new page is never saved with an old style sheet
      return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: "reload" }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf("quiet-hour-") === 0 && k !== CACHE && k !== MUSIC; })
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

  if (url.pathname.indexOf("/music/") !== -1) {
    // cache-first: fetch a track once, then play it offline forever
    e.respondWith(caches.open(MUSIC).then(function (cache) {
      return cache.match(url.pathname).then(function (hit) {
        return hit || fetch(url.pathname).then(function (res) {
          if (res && res.ok && res.status === 200) cache.put(url.pathname, res.clone());
          return res;
        });
      });
    }));
    return;
  }
  var key = req.mode === "navigate" ? "./index.html" : req;
  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(key, { ignoreSearch: req.mode === "navigate" }).then(function (hit) {
        var net = fetch(req, { cache: "no-cache" }).then(function (res) {
          if (res && res.ok && res.type === "basic") cache.put(key, res.clone());
          return res;
        }).catch(function () { return hit; });
        if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
        return net;
      });
    })
  );
});
