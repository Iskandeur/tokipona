// Appli hors ligne : le réseau d'abord (pour recevoir les mises à jour), le cache si le réseau manque.
const V = "tp-v10";
const CORE = ["./", "index.html", "fiche.html", "css/style.css", "js/data.js", "js/app.js", "js/i18n/en.js", "js/i18n/fr.js", "js/i18n/es.js", "js/i18n/de.js", "js/i18n/ru.js", "fonts/nunito-cyrillic-700.woff2", "fonts/nunito-cyrillic-900.woff2",
  "fonts/nasin-nanpa.otf", "fonts/lilita-one.woff2", "fonts/nunito-700.woff2", "fonts/nunito-900.woff2", "manifest.webmanifest", "img/icon-192.png",
  "sfx/tap.mp3", "sfx/ok.mp3", "sfx/ko.mp3", "sfx/win.mp3", "sfx/hit.mp3", "sfx/boss.mp3", "sfx/star.mp3", "sfx/lose.mp3"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  const keep = (r) => { if (r && r.ok) { const copy = r.clone(); caches.open(V).then((c) => c.put(e.request, copy)); } return r; };
  if (/\/fonts\/|\/img\/|\/pdf\/|\/sfx\/|\/audio\//.test(u.pathname)) { e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then(keep))); return; }
  e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html"))));
});
