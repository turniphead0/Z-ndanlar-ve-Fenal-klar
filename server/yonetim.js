// Yönetim paneli (/yonetim) için sunucu işlemleri. Yalnızca adminler kullanır.
//
//   yonetimOzet   sunucunun durumu (sürüm, çalışma süresi, bellek, disk), sayılar (hesap, etkin kişi, oyun,
//                 masa, forum), son 14 günde açılan hesaplar, açık şikâyet ve hata sayısı, son yedek
//   cevrimici     şu an bağlı olanlar ve hangi oyunda oldukları
//   hesapListe    hesaplar: rol, kayıt ve son giriş, e-posta var mı, yükleme kullanımı, askıda mı
//   hesapAskiya   hesabı askıya al ya da geri aç: askıdaki hesap giriş yapamaz, açık bağlantıları kapanır
//   oturumKapat   kişinin bütün cihazlardaki oturumlarını kapatır (yeniden şifresiyle girer)
//
// Veri: _sys/aski/<kişi> { neden, veren, t }   (yalnızca sunucu okur ve yazar)
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const hata = (code, message) => Object.assign(new Error(message), { code });
const KISI_ID = /^u-[0-9a-f]{8,}$/;
const GUN = 86400000;
const BASLANGIC = Date.now();

function kurYonetim({ store, conns, roller, hatalar, dosyalar, dataDir, assetDir, surum }) {
  const OPS = new Set(["yonetimOzet", "cevrimici", "hesapListe", "hesapAskiya", "oturumKapat"]);
  const askida = uid => { const a = uid && store.get("_sys/aski/" + uid); return a ? { neden: a.neden || "", t: a.t } : null; };
  const kisi = uid => store.get("_sys/users/" + uid) || null;
  const boyut = f => { try { return fs.statSync(f).size; } catch (e) { return 0; } };

  function disk() {
    try {
      const s = fs.statfsSync(dataDir);
      return { toplam: s.blocks * s.bsize, bos: s.bavail * s.bsize };
    } catch (e) { return null; }
  }
  function yedekDurum() { try { return JSON.parse(fs.readFileSync(path.join(dataDir, "yedek-durum.json"), "utf8")); } catch (e) { return null; } }

  function ozet() {
    const now = Date.now();
    let hesapSayi = 0, etkin24 = 0, etkin7 = 0, yeni7 = 0, askidaSayi = 0;
    const gunluk = new Array(14).fill(0); // son 14 günde açılan hesaplar (bugün en sonda)
    const bugun = new Date(); bugun.setHours(0, 0, 0, 0);
    for (const p of store.paths("_sys/hesap")) {
      const h = store.get(p); if (!h || !h.uid) continue;
      hesapSayi++;
      const u = kisi(h.uid) || {};
      if (u.seen > now - GUN) etkin24++;
      if (u.seen > now - 7 * GUN) etkin7++;
      if (h.created > now - 7 * GUN) yeni7++;
      const g = Math.floor((bugun.getTime() + GUN - (h.created || 0)) / GUN);
      if (h.created && g >= 0 && g < 14) gunluk[13 - g]++;
      if (store.has("_sys/aski/" + h.uid)) askidaSayi++;
    }
    let dosyaSayi = 0, dosyaBoyut = 0;
    for (const p of store.paths("_sys/assets")) { const a = store.get(p); if (a) { dosyaSayi++; dosyaBoyut += a.size || 0; } }
    let tahta = 0, kart = 0;
    for (const p of store.paths("boards")) { const b = store.get(p); if (b && b.oyun === "kart") kart++; else if (b) tahta++; }
    let sikayetAcik = 0;
    for (const p of store.paths("_sys/sikayet")) { const s = store.get(p); if (s && s.durum === "acik") sikayetAcik++; }
    const kisiler = new Set(); for (const c of conns) if (c.uid) kisiler.add(c.uid);
    const mem = process.memoryUsage();
    return {
      surum, node: process.version, baslangic: BASLANGIC, calisma: Math.round(process.uptime()),
      bellek: { sunucu: mem.rss, yigin: mem.heapUsed, toplam: os.totalmem(), bos: os.freemem() },
      yuk: os.loadavg().map(x => Math.round(x * 100) / 100), cekirdek: os.cpus().length,
      disk: disk(),
      veri: { veritabani: boyut(path.join(dataDir, "db.json")), belge: store.json ? store.json.size : null, dosyaSayi, dosyaBoyut },
      sayilar: { hesap: hesapSayi, etkin24, etkin7, yeni7, askida: askidaSayi, cevrimici: kisiler.size, baglanti: conns.size,
        rpg: store.count("games"), tahta, kart, forum: store.count("forum") },
      yeniHesaplar: gunluk,
      sikayetAcik, hatalar: hatalar.ozet(), yedek: yedekDurum(),
    };
  }

  function cevrimici() {
    const kisiler = new Map();
    for (const c of conns) {
      if (!c.uid) continue;
      const u = kisi(c.uid) || {};
      let k = kisiler.get(c.uid);
      if (!k) { k = { id: c.uid, kullanici: u.username || null, ad: u.name || "Oyuncu", renk: u.color || null, foto: u.foto || null, rol: roller.rolu(c.uid), sahip: !!c.isOwner, cihaz: 0, baglandi: c.baglandi || null, oyunlar: [] }; kisiler.set(c.uid, k); }
      k.cihaz++;
      if (c.baglandi && (!k.baglandi || c.baglandi < k.baglandi)) k.baglandi = c.baglandi;
      const gid = c.presence && c.presence.g;
      if (gid && !k.oyunlar.some(o => o.id === gid)) { const g = store.get("games/" + gid); if (g) k.oyunlar.push({ id: gid, ad: g.name || g.ad || gid }); }
    }
    return [...kisiler.values()].sort((a, b) => String(a.kullanici || a.ad).localeCompare(String(b.kullanici || b.ad), "tr"));
  }

  function hesapListe() {
    const acik = new Map(); for (const c of conns) if (c.uid) acik.set(c.uid, (acik.get(c.uid) || 0) + 1);
    const out = [];
    for (const p of store.paths("_sys/hesap")) {
      const h = store.get(p); if (!h || !h.uid) continue;
      const u = kisi(h.uid) || {};
      out.push({
        id: h.uid, kullanici: h.ad, foto: u.foto || null, renk: u.color || null, rol: roller.rolu(h.uid), sabit: roller.envAdminMi(h.uid),
        created: h.created || null, seen: u.seen || null, eposta: !!h.eposta, cevrimici: acik.get(h.uid) || 0,
        kullanilan: dosyalar.kullanilan ? dosyalar.kullanilan(h.uid) : null, askida: askida(h.uid), acan: h.acan ? ((kisi(h.acan) || {}).username || null) : null,
      });
    }
    out.sort((a, b) => (b.seen || 0) - (a.seen || 0));
    return out.slice(0, 5000);
  }

  function baglantilariKapat(uid, kod, neden) { let n = 0; for (const o of conns) if (o.uid === uid) { n++; try { o.ws.close(kod, neden); } catch (e) {} } return n; }

  function op(c, m) {
    if (!roller.admin(c)) throw hata("permission_denied", "Bunu yalnızca adminler yapabilir");
    switch (m.op) {
      case "yonetimOzet": return ozet();
      case "cevrimici": return cevrimici();
      case "hesapListe": return hesapListe();
      case "hesapAskiya": { // { kisi, aski: true|false, neden }
        const uid = String(m.kisi || ""), u = KISI_ID.test(uid) && kisi(uid);
        if (!u || !u.username) throw hata("not_found", "Böyle bir hesap yok");
        if (m.aski) {
          if (uid === c.uid) throw hata("failed_precondition", "Kendi hesabını askıya alamazsın");
          if (roller.envAdminMi(uid)) throw hata("failed_precondition", "Bu hesap sunucu ayarıyla (ZM_ADMIN) admin; askıya alınamaz");
          if (roller.rolu(uid) === "admin") throw hata("failed_precondition", "Önce bu hesabın admin rolünü kaldır");
          store.set("_sys/aski/" + uid, { neden: String(m.neden || "").replace(/\s+/g, " ").trim().slice(0, 300), veren: c.uid, t: Date.now() });
          // Yanıt gittikten sonra kişinin bağlantıları kapanır; yeniden bağlanınca giriş ekranında nedeni görür.
          setTimeout(() => baglantilariKapat(uid, 4003, "hesap askıya alındı"), 50);
        } else store.delete("_sys/aski/" + uid);
        return { askida: askida(uid) };
      }
      case "oturumKapat": {
        const uid = String(m.kisi || "");
        if (!KISI_ID.test(uid) || !kisi(uid)) throw hata("not_found", "Böyle bir hesap yok");
        if (uid === c.uid) throw hata("failed_precondition", "Kendi oturumunu buradan kapatamazsın");
        // Girişte verilen oturum anahtarları silinir: kişi yeniden kullanıcı adı ve şifresiyle girer.
        let oturum = 0;
        for (const p of store.paths("_sys/oturum")) { const o = store.get(p); if (o && o.uid === uid) { store.delete(p); oturum++; } }
        return { kapanan: baglantilariKapat(uid, 4001, "oturum kapandı"), oturum };
      }
    }
    throw hata("unknown_op", "Bilinmeyen işlem");
  }

  return { OPS, op, askida, ozet };
}

module.exports = { kurYonetim };
