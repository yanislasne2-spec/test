// KAYAK'EAU'BéMé : fonctionne hors connexion. Change VERSION (et les ?v=) à chaque mise à jour.
const VERSION = "pagaie-12";
const FILES = ["./", "index.html", "style.css?v=12", "js/app.js?v=12", "js/data.js?v=12", "js/course.js?v=12", "js/world.js?v=12", "js/race.js?v=12", "js/board.js?v=12", "js/life.js?v=12", "js/powers.js?v=12", "js/gfx.js?v=12", "js/boat3d.js?v=12", "js/net.js?v=12", "js/quality.js?v=12", "js/post.js?v=12",
  "manette.html", "manette.css?v=12", "js/manette.js?v=12", "vendor/peerjs.min.js", "vendor/qrcode.mjs", "vendor/three.module.min.js", "manifest.webmanifest", "icons/favicon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("pagaie-") && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  // toujours demander au site s'il y a une version plus récente (sinon le navigateur garde l'ancienne ~10 min)
  e.respondWith(fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }).then(res => { const c = res.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return res; }).catch(() => caches.match(e.request, { ignoreSearch: false }).then(r => r || caches.match(e.request, { ignoreSearch: true }))));
});
