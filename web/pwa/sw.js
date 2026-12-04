/* Zar Masası service worker: siteyi telefona "uygulama" olarak eklenebilir kılar (PWA).
   Bilerek çok az iş yapar:
   - Uygulama kodunu ÖNBELLEĞE ALMAZ. Her sayfa ve betik her zaman sunucudan gelir; zm-guncelle'den sonra
     herkes yeni sürümü hemen görür, eski sürüm telefonda takılı kalmaz.
   - Canlı oyun (WebSocket), /api istekleri, yüklenen dosyalar ve sesler hiç ellenmez: service worker
     WebSocket'i zaten göremez, diğerleri için respondWith çağrılmaz, tarayıcı her zamanki gibi yapar.
   - Yalnızca sayfa açılışında (navigation) bağlantı yoksa küçük bir "Bağlantı yok" sayfası gösterir. */
const SURUM = "zm-pwa-1";
const CEVRIMDISI = "/pwa/cevrimdisi.html";
const ONBELLEK = [CEVRIMDISI, "/apple-touch-icon.png", "/mobil/ikon.svg"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SURUM).then(c => c.addAll(ONBELLEK)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith("zm-pwa-") && k !== SURUM).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || r.mode !== "navigate") return; // sayfa açılışı dışındaki her şey olduğu gibi
  if (new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(fetch(r).catch(() => caches.match(CEVRIMDISI).then(c => c || Response.error())));
});
