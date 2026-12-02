// Geleneksel kâğıt ve taş oyunları: Okey, 101 Okey, Batak, Pişti, Papaz Kaçtı (kurallar web/oyunlar/kagit.js'te).
//
// Veri yolları:
//   _sys/kagit/<masa>                  tam durum (deste, herkesin eli): yalnızca sunucu okur
//   boards/<masa>                      { oyun, kagit: true, koltuk, durum: açık görünüm, ... }   herkes okur
//   data/users/<kişi>/kagit/<masa>     o koltuğun eli { koltuk, el|raf, ... }                      yalnızca o kişi okur
// Hepsini yalnızca sunucu yazar (index.js canWrite). Her hamle kagit.js'in dogrula işleviyle denetlenir.
// Koltuklar tahta oyunlarındaki gibi boards/<masa>.koltuk'ta durur; oyun bütün koltuklar dolunca ilerler.
"use strict";
const crypto = require("crypto");
const G = require("../web/oyunlar/kagit");

const rid = (n = 3) => crypto.randomBytes(n).toString("hex");
const hata = (code, message) => Object.assign(new Error(message), { code });
const MASA_ID = /^b[a-z0-9]{6,24}$/;

function kurKagit({ store, botKisi }) {
  const OPS = new Set(["kgNew", "kgSit", "kgHamle", "kgReset", "kgDelete"]);
  const ben = c => { const u = store.get("_sys/users/" + c.uid) || {}; return { id: c.uid, name: u.username || u.name || "Oyuncu" }; };
  const oyuncuSayisi = (g, n) => { const o = g.oyuncu; n = Number(n); if (o.secenek) return o.secenek.includes(n) ? n : o.secenek[0]; return o.min; };

  // Açık görünümü ve her koltuğun gizli elini yayınla. Kalkanların gizli belgesi silinir.
  function yayinla(bid, b, d) {
    const g = G.KAGIT[b.oyun];
    const acik = g.acik(d);
    acik.koltukSayisi = b.koltuk.length;
    store.set("boards/" + bid, { ...b, kagit: true, durum: acik, updated: Date.now() });
    const simdi = [];
    b.koltuk.forEach((k, i) => {
      if (!k || k.bot) return;
      simdi.push(k.id);
      store.set(`data/users/${k.id}/kagit/${bid}`, { koltuk: i, n: d.n, ...g.gizli(d, i) });
    });
    for (const u of d._izleyen || []) if (!simdi.includes(u)) store.delete(`data/users/${u}/kagit/${bid}`);
    d._izleyen = simdi;
    store.set("_sys/kagit/" + bid, d);
  }
  function al(m) {
    const bid = String(m.board || ""), b = MASA_ID.test(bid) && store.get("boards/" + bid), d = b && b.kagit && store.get("_sys/kagit/" + bid);
    if (!d || !G.KAGIT[b.oyun]) throw hata("not_found", "Böyle bir masa yok");
    return { bid, b, d, g: G.KAGIT[b.oyun] };
  }
  // Bir hamleyi uygula (oyuncu ya da bot). Bütün koltuklar dolu olmalı (rafı dizmek hariç).
  function hamleYap(x, koltuk, h) {
    if (!h || typeof h !== "object" || Array.isArray(h)) throw hata("invalid_argument", "Geçersiz hamle");
    if (h.t !== "diz" && x.b.koltuk.includes(null)) throw hata("failed_precondition", "Bütün koltuklar dolunca oyun başlar");
    const e = x.g.dogrula(x.d, koltuk, h);
    if (e) throw hata(e === "Sıra sende değil" ? "not_your_turn" : "illegal", e);
    x.g.uygula(x.d, koltuk, h, Math.random);
    if (h.t === "diz") { // yalnızca o kişinin rafı değişti
      store.set("_sys/kagit/" + x.bid, x.d);
      const k = x.b.koltuk[koltuk];
      if (k && !k.bot) store.set(`data/users/${k.id}/kagit/${x.bid}`, { koltuk, n: x.d.n, ...x.g.gizli(x.d, koltuk) });
      return;
    }
    yayinla(x.bid, x.b, x.d);
  }

  function op(c, m) {
    if (m.op === "kgNew") {
      const g = G.KAGIT[String(m.oyun)];
      if (!g) throw hata("invalid_argument", "Bilinmeyen oyun");
      const n = oyuncuSayisi(g, m.oyuncu), bid = "b" + Date.now().toString(36) + rid(3);
      const d = g.yeni(n, Math.random), koltuk = Array(n).fill(null);
      koltuk[0] = ben(c);
      const ad = String(m.ad == null ? "" : m.ad).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
      yayinla(bid, { oyun: String(m.oyun), ...(ad ? { ad } : {}), koltuk, olusturan: c.uid, created: Date.now() }, d);
      return { id: bid };
    }
    const x = al(m), me = ben(c);
    switch (m.op) {
      case "kgSit": {
        const i = Number(m.koltuk), k = x.b.koltuk;
        if (m.kalk) {
          const j = k.findIndex(y => y && y.id === me.id);
          if (j < 0) throw hata("permission_denied", "Bu masada oturmuyorsun");
          k[j] = null;
        } else {
          if (!(i >= 0 && i < k.length)) throw hata("invalid_argument", "Böyle bir koltuk yok");
          if (k[i] && k[i].id !== me.id) throw hata("taken", "Bu koltuk dolu");
          // Eller gizli: bir kişi yalnızca bir koltukta oturabilir.
          const j = k.findIndex(y => y && y.id === me.id); if (j >= 0) k[j] = null;
          k[i] = me;
        }
        yayinla(x.bid, x.b, x.d);
        return true;
      }
      case "kgHamle": {
        let koltuk;
        if (m.bot) { botKisi(c, x.b, String(m.bot)); koltuk = x.b.koltuk.findIndex(y => y && y.id === String(m.bot)); }
        else koltuk = x.b.koltuk.findIndex(y => y && y.id === me.id);
        if (koltuk < 0) throw hata("permission_denied", "Bu masada oturmuyorsun");
        hamleYap(x, koltuk, m.hamle);
        return true;
      }
      case "kgReset": case "kgDelete": {
        const yetkili = x.b.olusturan === c.uid || c.isOwner || x.b.koltuk.some(y => y && y.id === c.uid);
        if (!yetkili) throw hata("permission_denied", "Yalnızca oyuncular ya da masayı açan yapabilir");
        if (m.op === "kgDelete") { store.delete("boards/" + x.bid); return true; } // gerisini dinleyici siler
        const d = x.g.yeni(x.b.koltuk.length, Math.random);
        d._izleyen = x.d._izleyen;
        yayinla(x.bid, x.b, d);
        return true;
      }
    }
    throw hata("unknown_op", "Bilinmeyen işlem");
  }

  // Masa nereden silinirse silinsin (kapatma, hesap silme, yedekten kaldırma) tam durum ve gizli eller de gitsin.
  store.listeners.add((type, p) => {
    if (type !== "removed" || !/^boards\/b[a-z0-9]{6,24}$/.test(p)) return;
    const bid = p.slice(7), d = store.get("_sys/kagit/" + bid);
    if (!d) return;
    for (const u of d._izleyen || []) store.delete(`data/users/${u}/kagit/${bid}`);
    store.delete("_sys/kagit/" + bid);
  });

  // Bot: sırası gelen koltuğu bir kez oynat. Oynadıysa true.
  function botOynat(bid, b, i, zorluk) {
    const x = al({ board: bid });
    if (x.d.bitti || x.d.sira !== i || x.b.koltuk.includes(null)) return false;
    const h = x.g.bot(x.d, i, zorluk || "orta", Math.random);
    if (!h || x.g.dogrula(x.d, i, h)) return false;
    x.g.uygula(x.d, i, h, Math.random);
    yayinla(x.bid, { ...x.b, ...(b ? { koltuk: b.koltuk } : {}) }, x.d);
    return true;
  }
  const durum = bid => store.get("_sys/kagit/" + bid);
  // Yedekten geri yüklenen masa: oyun baştan dağıtılır.
  function yeniDurum(oyun, n) { const g = G.KAGIT[oyun]; return g ? g.yeni(n, Math.random) : null; }

  return { OPS, op, yayinla, botOynat, durum, yeniDurum, hamleYap: (bid, koltuk, h) => hamleYap(al({ board: bid }), koltuk, h) };
}

module.exports = { kurKagit };
