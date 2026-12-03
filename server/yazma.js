// İstemcinin doğrudan belge yazmaları (set / update / delete) için sunucu tarafı kurallar.
//
// Uygulama (web/app.html) masaları ve masadaki her şeyi doğrudan belge olarak yazar; yetkiyi eskiden
// yalnızca tarayıcı denetliyordu. Burada sunucu da denetler:
//
// - Masa belgesi games/<oyun>: yeni masayı yalnızca kendini DM yazan kişi açar. Var olan masada DM'ler
//   her alanı değiştirebilir; geri kalanlar yalnızca kendi players.<kimlik> (katıl, karakter seç,
//   ayrıl) ve pending.<kimlik> (katılma isteği) alanlarına dokunabilir. Kapalı masaya kendini oyuncu
//   yazmak olmaz; istek gönderilir, DM onaylar. Masayı yalnızca kuran (createdBy) siler.
// - Masanın içi games/<oyun>/<bölüm>/<belge> (karakterler, haritalar, notlar, savaş, zarlar…): yalnızca
//   o masanın DM'leri ve oyuncuları yazar. Karakteri yalnızca DM ya da sahibi siler.
// - Kişinin kendi gizli alanı data/users/<kendisi>/…: yalnızca kendisi (canWrite zaten denetler).
// - Bunların dışındaki yollara istemci yazamaz (canWrite).
// - Belge başına boyut sınırı (ZM_BELGE_MAX, varsayılan 1 MB), kişi başına belge alanı (ZM_BELGE_KOTA,
//   varsayılan 50 MB: kendi gizli alanı + kurduğu masalar) ve dakikada yazma sınırı.
// Adminler ve sunucu sahibi (sahip bağlantısı) masa kurallarından muaftır; boyut sınırı herkese uygulanır.
const { deepMerge, clone } = require("./store");

const GAME_ID = /^[A-Za-z0-9_-]{1,80}$/;
const MB = 1024 * 1024;
const hata = (code, message) => Object.assign(new Error(message), { code });

// Anahtar sırasından bağımsız karşılaştırma.
function esit(a, b) { return kanonik(a) === kanonik(b); }
function kanonik(v) {
  if (v === undefined) return "u";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(kanonik).join(",") + "]";
  return "{" + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + kanonik(v[k])).join(",") + "}";
}
const bos = v => v === null || v === undefined || v === false;

function kurYazma({ store, adminMi, opts = {} }) {
  const BELGE_MAX = (+opts.belgeMax || +process.env.ZM_BELGE_MAX || 1) * MB;
  const KOTA = (+opts.belgeKota || +process.env.ZM_BELGE_KOTA || 50) * MB;
  const DAKIKA_SINIR = +opts.yazmaSiniri || 1200; // kişi başına dakikada en çok yazma

  const uye = (g, uid) => !!g && (!bos(g.dms && g.dms[uid]) || !bos(g.players && g.players[uid]));
  const dmMi = (g, uid) => !!g && !bos(g.dms && g.dms[uid]);
  const muaf = c => !!(c.isOwner || (adminMi && adminMi(c)));

  /* ---- Kişi başına belge alanı ---- */
  // Bir belgenin "sahibi": data/users/<kişi>/… o kişi; games/<oyun> ve içi masayı kuran kişi.
  const alanOnbellek = new Map(); // uid -> { bayt, t }
  function sahibi(p) {
    const s = p.split("/");
    if (s[0] === "data" && s[1] === "users") return s[2] || null;
    if (s[0] === "games") { const g = store.get("games/" + s[1]); return (g && g.createdBy) || null; }
    return null;
  }
  function alanHesapla(uid) {
    const benimMasalar = new Set();
    for (const p of store.paths("games")) { const g = store.get(p); if (g && g.createdBy === uid) benimMasalar.add(p.split("/")[1]); }
    let bayt = 0;
    const onek = "data/users/" + uid + "/";
    for (const [p, j] of store.json) {
      if (p.startsWith(onek)) { bayt += j.length; continue; }
      if (p.startsWith("games/") && benimMasalar.has(p.split("/")[1])) bayt += j.length;
    }
    return bayt;
  }
  function alan(uid) {
    const o = alanOnbellek.get(uid), now = Date.now();
    if (o && now - o.t < 60000) return o.bayt;
    const bayt = alanHesapla(uid); alanOnbellek.set(uid, { bayt, t: now }); return bayt;
  }

  /* ---- Yazma hızı ---- */
  const hiz = new Map(); // uid -> [zamanlar]
  function hizDenetle(uid) {
    const now = Date.now(), a = (hiz.get(uid) || []).filter(t => now - t < 60000);
    if (a.length >= DAKIKA_SINIR) { hiz.set(uid, a); throw hata("rate_limited", "Çok hızlı kayıt yapılıyor; biraz bekle."); }
    a.push(now); hiz.set(uid, a);
  }
  const supurge = setInterval(() => { const now = Date.now(); for (const [u, a] of hiz) if (!a.some(t => now - t < 60000)) hiz.delete(u); for (const [u, o] of alanOnbellek) if (now - o.t > 120000) alanOnbellek.delete(u); }, 120000);
  supurge.unref();

  /* ---- Masa belgesi kuralları ---- */
  // DM olmayan biri masa belgesinde yalnızca kendi players / pending alanına dokunabilir.
  function masaDegisikligi(c, eski, yeni) {
    const uid = c.uid;
    const anahtarlar = new Set([...Object.keys(eski), ...Object.keys(yeni)]);
    for (const k of anahtarlar) {
      if (k === "updated") continue;
      if (k === "players" || k === "pending") {
        const a = eski[k] || {}, b = yeni[k] || {};
        for (const kim of new Set([...Object.keys(a), ...Object.keys(b)])) {
          if (kim === uid) continue;
          if (!esit(a[kim], b[kim])) throw hata("permission_denied", "Bu masada yalnızca DM başkalarını değiştirebilir");
        }
        continue;
      }
      if (!esit(eski[k], yeni[k])) throw hata("permission_denied", "Bu masanın ayarlarını yalnızca DM değiştirebilir");
    }
    // Kapalı masaya kendini oyuncu yazmak yok (katılma isteği gönderilir, DM onaylar).
    const oyuncuydu = !bos(eski.players && eski.players[uid]), oyuncu = !bos(yeni.players && yeni.players[uid]);
    if (!oyuncuydu && oyuncu && eski.open === false) throw hata("permission_denied", "Bu masaya katılmak için DM'in onayı gerekiyor");
  }

  // Yazmadan önce denetler. op: set | update | delete. Geçerse yazılacak belgenin JSON uzunluğunu döner.
  function denetle(c, op, p, data) {
    const s = String(p).split("/");
    let yeni;
    if (op === "set") yeni = data;
    else if (op === "update") {
      if (!store.has(p)) return 0; // store.update "bulunamadı" hatasını kendisi verir
      if (!data || typeof data !== "object" || Array.isArray(data)) throw hata("permission_denied", "Geçersiz güncelleme");
      yeni = deepMerge(store.get(p), clone(data));
    }
    const json = op === "delete" ? "" : JSON.stringify(yeni);
    if (op !== "delete" && json === undefined) return 0; // store.set geçersiz belgeyi kendisi reddeder
    if (json.length > BELGE_MAX) throw hata("too_large", `Belge çok büyük (en çok ${Math.round(BELGE_MAX / MB)} MB)`);

    if (s[0] === "games") {
      const gid = s[1];
      if (!GAME_ID.test(gid || "")) throw hata("permission_denied", "Geçersiz masa");
      const g = store.get("games/" + gid);
      if (!muaf(c)) {
        if (s.length === 2) {
          if (!g) {
            if (op === "delete") return 0;
            if (!yeni || typeof yeni !== "object" || (yeni.createdBy != null && yeni.createdBy !== c.uid) || bos(yeni.dms && yeni.dms[c.uid])) throw hata("permission_denied", "Yeni masayı yalnızca kendini DM olarak yazan kişi açabilir");
          } else if (op === "delete") {
            if (g.createdBy ? g.createdBy !== c.uid : !dmMi(g, c.uid)) throw hata("permission_denied", "Masayı yalnızca kuran kişi silebilir");
          } else if (!dmMi(g, c.uid)) masaDegisikligi(c, g, yeni || {});
        } else {
          // Masa silindikten sonra geride kalan içerik temizlenebilir.
          if (!g) { if (op === "delete") return 0; throw hata("permission_denied", "Böyle bir masa yok"); }
          if (!uye(g, c.uid)) throw hata("permission_denied", "Bu masanın üyesi değilsin");
          if (op === "delete" && s[2] === "chars" && !dmMi(g, c.uid)) {
            const k = store.get(p);
            if (k && k.owner !== c.uid) throw hata("permission_denied", "Bu karakteri yalnızca DM ya da sahibi silebilir");
          }
        }
      }
    }

    if (op !== "delete") {
      hizDenetle(c.uid);
      const kim = s[0] === "games" && s.length === 2 && !store.has(p) ? c.uid : sahibi(p);
      if (kim) {
        const fark = json.length - ((store.jsonOf(p) || "").length);
        if (fark > 0 && alan(kim) + fark > KOTA) throw hata("quota_exceeded", `Masa verileri için ayrılan alan doldu (${Math.round(KOTA / MB)} MB). Eski masaları yedekleyip sunucudan kaldırarak yer açabilirsin.`);
        const o = alanOnbellek.get(kim); if (o) o.bayt += fark;
      }
    }
    return json.length;
  }

  return { denetle, alan, BELGE_MAX, KOTA };
}

module.exports = { kurYazma, esit };
