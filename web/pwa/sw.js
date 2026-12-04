/* Zar Masası service worker: siteyi telefona "uygulama" olarak eklenebilir kılar (PWA).
   Bilerek çok az iş yapar:
   - Uygulama kodunu ÖNBELLEĞE ALMAZ. Her sayfa ve betik her zaman sunucudan gelir; zm-guncelle'den sonra
     herkes yeni sürümü hemen görür, eski sürüm telefonda takılı kalmaz.
   - Canlı oyun (WebSocket), /api istekleri, yüklenen dosyalar ve sesler hiç ellenmez: service worker
     WebSocket'i zaten göremez, diğerleri için respondWith çağrılmaz, tarayıcı her zamanki gibi yapar.
   - Yalnızca sayfa açılışında (navigation) bağlantı yoksa küçük bir "Bağlantı yok" sayfası gösterir.
   - Anlık bildirimler (Web Push): sunucunun gönderdiği şifreli iletiyi bildirim olarak gösterir, dokununca
     ilgili sayfayı açar (server/anlik.js). Uygulama kapalıyken de çalışır. */
const SURUM = "zm-pwa-2";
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

/* ---------------- Anlık bildirimler ---------------- */
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { metin: e.data ? e.data.text() : "" }; }
  const baslik = d.baslik || "Zar Masası";
  e.waitUntil(self.registration.showNotification(baslik, {
    body: d.metin || "",
    tag: d.etiket || undefined, // aynı konuşma / masa için yeni bildirim eskisinin yerine geçer
    renotify: !!d.etiket,
    icon: "/mobil/ikon-192.png",
    data: { url: d.url || "/mobil" },
  }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const hedef = new URL((e.notification.data && e.notification.data.url) || "/mobil", self.location.origin).href;
  e.waitUntil((async () => {
    const pencereler = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // Açık bir Zar Masası penceresi varsa onu öne getir ve hedefe götür; yoksa yeni pencere aç.
    const w = pencereler.find(c => c.url === hedef) || pencereler.find(c => new URL(c.url).origin === self.location.origin);
    if (w) { try { await w.focus(); } catch (x) {} if (w.url !== hedef && w.navigate) { try { await w.navigate(hedef); return; } catch (x) {} } else if (w.url === hedef) return; }
    await self.clients.openWindow(hedef);
  })());
});
