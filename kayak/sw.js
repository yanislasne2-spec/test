// KAYAK'EAU'BéMé : fonctionne hors connexion. Change VERSION (et les ?v=) à chaque mise à jour.
const VERSION = "pagaie-7";
const FILES = ["./", "index.html", "style.css?v=7", "js/app.js?v=7", "js/data.js?v=7", "js/course.js?v=7", "js/world.js?v=7", "js/race.js?v=7", "js/board.js?v=7", "js/life.js?v=7", "js/powers.js?v=7",
  "vendor/three.module.min.js", "manifest.webmanifest", "icons/favicon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("pagaie-") && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request).then(res => { const c = res.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return res; }).catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match(e.request, { ignoreSearch: true }))));
});
