// Hata kaydı: sunucuda ve oyuncuların tarayıcılarında oluşan hatalar arka planda toplanır; adminler
// yönetim panelinden (/yonetim > Hatalar) bakar.
//
//   - Aynı hata (aynı kaynak, ileti ve yığının ilk satırı) tek kayıtta toplanır: kaç kez olduğu, ilk ve son
//     görüldüğü zaman ve son birkaç örneğin ayrıntısı (kim, hangi sayfa, hangi işlem, hangi tarayıcı).
//   - Kayıtlar veri klasöründeki hatalar.json dosyasında durur (veritabanından ayrı; en çok 300 farklı hata).
//   - Tarayıcı hataları POST /api/hata ile gelir. Adres başına dakikada 20, toplamda dakikada 300 kabul edilir.
//   - "Çözüldü" diye işaretlenen hata yeniden olursa kendiliğinden yeniden açılır.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const EN_COK_GRUP = 300;
const ORNEK = 5;
const hata = (code, message) => Object.assign(new Error(message), { code });
const kirp = (v, n) => String(v == null ? "" : v).slice(0, n);
// Oyuncuya gösterilen olağan hatalar (izin yok, bulunamadı, sınır aşıldı…) küçük harfli kod taşır; bunlar kayda girmez.
const olaganMi = e => !!(e && typeof e.code === "string" && /^[a-z][a-z_]*$/.test(e.code) && e.code !== "internal");
// Gürültü: tarayıcı eklentileri, başka sitelerin betikleri, zararsız tarayıcı uyarıları.
const GURULTU = /(chrome|moz|safari(-web)?)-extension:\/\/|ResizeObserver loop|^Script error\.?$|Non-Error promise rejection captured/;

function kurHatalar({ dataDir, roller, store, kimlik, ipOf }) {
  const dosya = dataDir ? path.join(dataDir, "hatalar.json") : null;
  let gruplar = new Map(); // id -> kayıt
  if (dosya) { try { for (const g of JSON.parse(fs.readFileSync(dosya, "utf8")).gruplar || []) if (g && g.id) gruplar.set(g.id, g); } catch (e) {} }
  const kayitli = new WeakSet(); // aynı Error nesnesi iki kez sayılmasın (hem doğrudan hem console.error ile)

  let zamanlayici = null;
  function yaz() {
    zamanlayici = null;
    if (!dosya) return;
    try {
      const tmp = dosya + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify({ surum: 1, gruplar: [...gruplar.values()] }));
      fs.renameSync(tmp, dosya);
    } catch (e) { /* hata kaydı yazılamazsa sunucu yine çalışsın */ }
  }
  const yazBekle = () => { if (!zamanlayici) { zamanlayici = setTimeout(yaz, 2000); if (zamanlayici.unref) zamanlayici.unref(); } };
  function sinirla() {
    if (gruplar.size <= EN_COK_GRUP) return;
    const l = [...gruplar.values()].sort((a, b) => (a.cozuldu === b.cozuldu ? a.son - b.son : a.cozuldu ? -1 : 1));
    for (const g of l.slice(0, gruplar.size - EN_COK_GRUP)) gruplar.delete(g.id);
  }

  // Kişinin kullanıcı adı (panelde kimde olduğunu görmek için).
  const kisiAdi = uid => { const u = uid && store && store.get("_sys/users/" + uid); return u ? (u.username || u.name || null) : null; };

  // Bir hatayı kaydet. kaynak: "sunucu" | "tarayici"; tur: "http", "islem", "yakalanmamis", "konsol", "istemci"…
  // ek: { uid, sayfa, islem, tarayici, satir }
  function kaydet(kaynak, tur, e, ek = {}) {
    try {
      if (e && typeof e === "object") { if (kayitli.has(e)) return null; kayitli.add(e); }
      const mesaj = kirp((e && (e.message || (typeof e === "string" ? e : ""))) || String(e), 500).trim() || "(iletisiz hata)";
      const yigin = kirp(e && e.stack ? e.stack : ek.yigin || "", 4000);
      if (GURULTU.test(mesaj) || GURULTU.test(yigin)) return null;
      // İlk yığın satırı hatanın yerini gösterir; satır/sütun numaraları ve sürüm ekleri (?v=…) gruplamayı bozmasın.
      const yer = (yigin.split("\n").find(l => /^\s*at |@/.test(l)) || ek.satir || "").replace(/\?v=[\w-]+/g, "").replace(/:\d+(:\d+)?\)?\s*$/, "").trim();
      const id = crypto.createHash("sha1").update(kaynak + "|" + (e && e.name || "") + "|" + mesaj.replace(/\d{3,}/g, "#") + "|" + yer).digest("hex").slice(0, 16);
      const t = Date.now();
      const ornek = { t, ...(ek.uid ? { uid: ek.uid, kisi: kisiAdi(ek.uid) } : {}), ...(ek.sayfa ? { sayfa: kirp(ek.sayfa, 200) } : {}), ...(ek.islem ? { islem: kirp(ek.islem, 80) } : {}), ...(ek.tarayici ? { tarayici: kirp(ek.tarayici, 200) } : {}), ...(ek.satir ? { satir: kirp(ek.satir, 300) } : {}) };
      let g = gruplar.get(id);
      if (!g) { g = { id, kaynak, tur, ad: kirp(e && e.name, 60) || null, mesaj, yigin, sayi: 0, ilk: t, son: t, cozuldu: false, ornekler: [] }; gruplar.set(id, g); }
      g.sayi++; g.son = t; g.tur = tur;
      if (yigin && yigin.length > (g.yigin || "").length) g.yigin = yigin;
      if (g.cozuldu) { g.cozuldu = false; g.yeniden = t; }
      g.ornekler.unshift(ornek); g.ornekler.length = Math.min(g.ornekler.length, ORNEK);
      sinirla(); yazBekle();
      return g;
    } catch (x) { return null; }
  }

  // console.error(...) ile yazılan hataları da yakala (sunucu modülleri hatalarını böyle yazıyor).
  function konsoldan(args) {
    const e = args.find(a => a instanceof Error);
    if (e) return kaydet("sunucu", "konsol", e, { islem: typeof args[0] === "string" ? args[0] : undefined });
    const metin = args.map(a => (typeof a === "string" ? a : (() => { try { return JSON.stringify(a); } catch (x) { return String(a); } })())).join(" ").trim();
    if (metin) return kaydet("sunucu", "konsol", { message: metin.slice(0, 500) }, {});
    return null;
  }

  /* ---------------- Tarayıcıdan gelen hatalar: POST /api/hata ---------------- */
  const ipSayac = new Map(); let genel = { t: 0, n: 0 };
  function izinVar(ip) {
    const now = Date.now();
    if (now - genel.t > 60000) genel = { t: now, n: 0 };
    if (++genel.n > 300) return false;
    let s = ipSayac.get(ip);
    if (!s || now - s.t > 60000) { s = { t: now, n: 0 }; ipSayac.set(ip, s); }
    if (ipSayac.size > 5000) for (const [k, v] of ipSayac) if (now - v.t > 60000) ipSayac.delete(k);
    return ++s.n <= 20;
  }
  function http(req, res, p, send) {
    if (p !== "/api/hata" || req.method !== "POST") return false;
    const ip = ipOf ? ipOf(req) : "";
    if (!izinVar(ip)) { req.resume(); send(res, 429, { code: "rate_limited" }); return true; }
    const parcalar = []; let boyut = 0, asildi = false;
    req.on("data", c => { boyut += c.length; if (boyut > 16384) { asildi = true; req.destroy(); } else parcalar.push(c); });
    req.on("end", () => {
      if (asildi) return;
      let b; try { b = JSON.parse(Buffer.concat(parcalar).toString("utf8")); } catch (e) { return send(res, 400, { code: "invalid_argument" }); }
      const liste = Array.isArray(b.hatalar) ? b.hatalar.slice(0, 10) : [b];
      const uid = kimlik ? kimlik(String(b.token || "")) : null;
      for (const x of liste) {
        if (!x || typeof x !== "object" || !x.mesaj) continue;
        kaydet("tarayici", kirp(x.tur || "istemci", 20), { name: kirp(x.ad, 60), message: kirp(x.mesaj, 500), stack: kirp(x.yigin, 4000) },
          { uid, sayfa: x.sayfa, satir: x.satir, tarayici: String(req.headers["user-agent"] || "") });
      }
      send(res, 204, "");
    });
    return true;
  }

  /* ---------------- Yönetim paneli işlemleri (yalnızca admin) ---------------- */
  const OPS = new Set(["hataListe", "hataCozuldu", "hataSil"]);
  function ozet() {
    const gun = Date.now() - 86400000; let acik = 0, son24 = 0;
    for (const g of gruplar.values()) { if (!g.cozuldu) acik++; if (g.son > gun) son24++; }
    return { acik, toplam: gruplar.size, son24 };
  }
  function op(c, m) {
    if (!roller.admin(c)) throw hata("permission_denied", "Bunu yalnızca adminler yapabilir");
    switch (m.op) {
      case "hataListe": {
        const durum = ["acik", "cozuldu", "hepsi"].includes(m.durum) ? m.durum : "acik";
        const kaynak = ["sunucu", "tarayici"].includes(m.kaynak) ? m.kaynak : null;
        const q = String(m.q || "").toLocaleLowerCase("tr").trim();
        let l = [...gruplar.values()].filter(g => (durum === "hepsi" || (durum === "acik") === !g.cozuldu) && (!kaynak || g.kaynak === kaynak)
          && (!q || (g.mesaj + "\n" + g.yigin).toLocaleLowerCase("tr").includes(q)));
        l.sort((a, b) => b.son - a.son);
        return { gruplar: l.slice(0, 200), ozet: ozet() };
      }
      case "hataCozuldu": {
        const g = gruplar.get(String(m.hata || ""));
        if (!g) throw hata("not_found", "Böyle bir hata kaydı yok");
        g.cozuldu = !m.geri; g.cozen = m.geri ? null : c.uid; g.cozulme = m.geri ? null : Date.now();
        yazBekle(); return { cozuldu: g.cozuldu };
      }
      case "hataSil": {
        if (m.hepsi) { const n = gruplar.size; gruplar = m.cozulenler ? new Map([...gruplar].filter(([, g]) => !g.cozuldu)) : new Map(); yazBekle(); return { silinen: n - gruplar.size }; }
        if (!gruplar.delete(String(m.hata || ""))) throw hata("not_found", "Böyle bir hata kaydı yok");
        yazBekle(); return { silinen: 1 };
      }
    }
    throw hata("unknown_op", "Bilinmeyen işlem");
  }

  return { OPS, op, http, kaydet, konsoldan, olaganMi, ozet, flush: () => { if (zamanlayici) { clearTimeout(zamanlayici); yaz(); } } };
}

module.exports = { kurHatalar, olaganMi };
