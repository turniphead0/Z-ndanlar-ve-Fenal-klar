// Anlık bildirimler (Web Push): sayfa ya da uygulama kapalıyken bile telefona/bilgisayara bildirim.
//
// Ücretli ya da üçüncü taraf bir hizmet kullanılmaz. Tarayıcıların kendi push hizmetlerine (Chrome/Android:
// FCM, Firefox: Mozilla, Safari/iPhone: Apple) standart Web Push (RFC 8030) iletisi gönderilir; ileti
// RFC 8291 (aes128gcm) ile şifrelenir, sunucu kendini VAPID (RFC 8292) anahtarıyla tanıtır. Hepsi Node'un
// kendi crypto modülüyle yapılır, ek paket yoktur.
//
// VAPID anahtarı: ZM_VAPID_PUBLIC + ZM_VAPID_PRIVATE verilmişse onlar; yoksa ilk açılışta üretilip
// _sys/vapid belgesine yazılır (veri klasöründe kalır, yedeklere girer). Böylece sunucuda hiçbir kurulum gerekmez.
// İsteğe bağlı ZM_VAPID_KONU: "mailto:sen@ornek.com" ya da "https://alanadin" (yoksa ZM_ALAN_ADI'ndan üretilir).
//
// Veri:
//   _sys/anlik/<h>   { uid, endpoint, keys: { p256dh, auth }, t, cihaz }   h = endpoint'in sha256'sı (ilk 32 hane)
//   Aynı tarayıcı başka bir hesapla abone olursa kayıt yeni hesaba geçer (bir cihaz, bir hesap).
"use strict";
const crypto = require("crypto");

const b64u = b => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uCoz = s => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");
const hata = (code, message) => Object.assign(new Error(message), { code });
const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();

// Yalnızca bilinen push hizmetlerine istek gönderilir (sunucu, kullanıcının verdiği rastgele bir adrese istek atmasın).
const PUSH_HOST = /(^|\.)(googleapis\.com|mozilla\.com|mozaws\.net|push\.apple\.com|notify\.windows\.com)$/i;
const KISI_BASINA = 10; // kişi başına en çok bu kadar cihaz

/* ---------------- Şifreleme (RFC 8291, aes128gcm) ---------------- */
function sifrele(yuk, p256dh, auth) {
  const uaPub = b64uCoz(p256dh), authSecret = b64uCoz(auth);
  if (uaPub.length !== 65 || uaPub[0] !== 4 || authSecret.length < 16) throw hata("invalid_argument", "Geçersiz abonelik anahtarı");
  const ecdh = crypto.createECDH("prime256v1");
  const asPub = ecdh.generateKeys();
  const ortak = ecdh.computeSecret(uaPub);
  const salt = crypto.randomBytes(16);
  const prkKey = hmac(authSecret, ortak);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), uaPub, asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12);
  const c = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const sifreli = Buffer.concat([c.update(Buffer.concat([Buffer.from(yuk), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const bas = Buffer.alloc(21); salt.copy(bas, 0); bas.writeUInt32BE(4096, 16); bas[20] = asPub.length;
  return Buffer.concat([bas, asPub, sifreli]);
}

/* ---------------- VAPID ---------------- */
function vapidUret() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pj = publicKey.export({ format: "jwk" }), kj = privateKey.export({ format: "jwk" });
  return { public: b64u(Buffer.concat([Buffer.from([4]), b64uCoz(pj.x), b64uCoz(pj.y)])), private: kj.d };
}
function vapidAnahtari(v) {
  const pub = b64uCoz(v.public);
  return crypto.createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)), d: v.private } });
}
function vapidBaslik(v, anahtar, endpoint, konu) {
  const aud = new URL(endpoint).origin;
  const veri = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" })) + "." + b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: konu }));
  const imza = crypto.sign("sha256", Buffer.from(veri), { key: anahtar, dsaEncoding: "ieee-p1363" });
  return `vapid t=${veri}.${b64u(imza)}, k=${v.public}`;
}

// Bildirimin hedefine göre tıklanınca açılacak adres (web/ext/bildirim.js git() ile aynı yerler).
function adres(h) {
  if (!h || typeof h !== "object") return "/mobil";
  const id = encodeURIComponent(String(h.id || ""));
  switch (h.tur) {
    case "tahta": return "/oyunlar#" + id;
    case "oyun": return "/#" + id;
    case "kisi": return "/profil?kisi=" + id;
    case "dm": return "/mobil#mesaj/" + id;
    case "grup": return "/mobil#grup/" + id;
    case "takvim": return "/takvim?oyun=" + id;
    case "etkinlik": return "/profil#takvim";
  }
  return "/mobil";
}

function kurAnlik({ store, conns, log = console, gonderici = null, env = process.env }) {
  const OPS = new Set(["anlikAnahtar", "anlikAbone", "anlikBirak", "anlikDurum", "anlikDene"]);
  let vapid = null;
  if (env.ZM_VAPID_PUBLIC && env.ZM_VAPID_PRIVATE) vapid = { public: env.ZM_VAPID_PUBLIC.trim(), private: env.ZM_VAPID_PRIVATE.trim() };
  else { vapid = store.get("_sys/vapid"); if (!vapid || !vapid.public || !vapid.private) { vapid = vapidUret(); store.set("_sys/vapid", vapid); } }
  let anahtar = null;
  try { anahtar = vapidAnahtari(vapid); } catch (e) { log.error("[anlik] VAPID anahtarı okunamadı, anlık bildirimler kapalı:", e.message); }
  const alan = (env.ZM_ALAN_ADI || "").trim();
  const konu = (env.ZM_VAPID_KONU || "").trim() || (alan ? "https://" + alan : "https://github.com/turniphead0/Z-ndanlar-ve-Fenal-klar");

  // Kişi -> abonelik kimlikleri (açılışta bir kez kurulur, sonra elle güncellenir).
  const kisiden = new Map();
  const ekle = (uid, h) => { if (!kisiden.has(uid)) kisiden.set(uid, new Set()); kisiden.get(uid).add(h); };
  for (const d of store.list("_sys/anlik")) if (d.data && d.data.uid) ekle(d.data.uid, d.id);
  function birak(h) {
    const d = store.get("_sys/anlik/" + h); if (!d) return;
    store.delete("_sys/anlik/" + h);
    const s = kisiden.get(d.uid); if (s) { s.delete(h); if (!s.size) kisiden.delete(d.uid); }
  }
  const kisiyiSil = uid => { for (const h of [...(kisiden.get(uid) || [])]) birak(h); };

  // Kişinin şu an önünde açık (görünür) bir sayfası varsa telefonuna ayrıca bildirim gitmez; sayfa içinde görür.
  const gorunurMu = uid => { for (const c of conns) if (c.uid === uid && c.anlikGorunur) return true; return false; };

  const gonder = gonderici || (async (endpoint, govde, basliklar) => {
    const r = await fetch(endpoint, { method: "POST", headers: basliklar, body: govde, signal: AbortSignal.timeout(15000) });
    return { status: r.status };
  });

  async function birine(h, s, yuk, secenek) {
    let govde;
    try { govde = sifrele(JSON.stringify(yuk), s.keys.p256dh, s.keys.auth); } catch (e) { birak(h); return; }
    const basliklar = {
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
      TTL: String(secenek.ttl || 86400), Urgency: secenek.acil ? "high" : "normal",
      Authorization: vapidBaslik(vapid, anahtar, s.endpoint, konu),
    };
    if (secenek.konuBasligi) basliklar.Topic = secenek.konuBasligi;
    try {
      const r = await gonder(s.endpoint, govde, basliklar);
      if (r.status === 404 || r.status === 410) birak(h); // abonelik bitmiş (izin kaldırılmış ya da uygulama silinmiş)
      else if (r.status >= 400) log.warn("[anlik] push hizmeti reddetti:", r.status, new URL(s.endpoint).host);
    } catch (e) { log.warn("[anlik] gönderilemedi:", new URL(s.endpoint).host, e.message); }
  }

  // Bir kişinin bütün cihazlarına bildirim. b: { baslik, metin, hedef, tur, etiket }
  function kisiye(uid, b, { zorla = false } = {}) {
    const hs = kisiden.get(uid);
    if (!anahtar || !hs || !hs.size) return 0;
    if (!zorla && gorunurMu(uid)) return 0;
    const etiket = String(b.etiket || b.tur || "zm").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || "zm";
    const yuk = { baslik: String(b.baslik || "Zar Masası").slice(0, 140), metin: String(b.metin || "").slice(0, 300), url: adres(b.hedef), etiket, tur: b.tur || "" };
    let n = 0;
    for (const h of [...hs]) { const s = store.get("_sys/anlik/" + h); if (!s) { hs.delete(h); continue; } n++; birine(h, s, yuk, { acil: b.tur === "dm" || b.tur === "sira" || /^oturum/.test(b.tur || ""), konuBasligi: etiket }); }
    return n;
  }

  function op(c, m) {
    switch (m.op) {
      case "anlikAnahtar": return { anahtar: anahtar ? vapid.public : null };
      case "anlikDurum": { c.anlikGorunur = !!m.gorunur; return true; }
      case "anlikAbone": {
        const s = m.abonelik && typeof m.abonelik === "object" ? m.abonelik : {};
        const endpoint = String(s.endpoint || ""), keys = s.keys && typeof s.keys === "object" ? s.keys : {};
        let u; try { u = new URL(endpoint); } catch (e) { throw hata("invalid_argument", "Geçersiz abonelik"); }
        if (u.protocol !== "https:" || !PUSH_HOST.test(u.hostname) || endpoint.length > 1000) throw hata("invalid_argument", "Bu push hizmeti desteklenmiyor");
        const p256dh = String(keys.p256dh || ""), auth = String(keys.auth || "");
        if (!/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) || !/^[A-Za-z0-9_-]{16,40}$/.test(auth)) throw hata("invalid_argument", "Geçersiz abonelik anahtarı");
        const h = crypto.createHash("sha256").update(endpoint).digest("hex").slice(0, 32);
        const eski = store.get("_sys/anlik/" + h);
        if (eski && eski.uid !== c.uid) birak(h);
        store.set("_sys/anlik/" + h, { uid: c.uid, endpoint, keys: { p256dh, auth }, t: Date.now(), cihaz: String(m.cihaz || "").slice(0, 60) });
        ekle(c.uid, h); c.anlikH = h;
        // Kişi başına sınır: en eskiyi bırak.
        const hs = [...kisiden.get(c.uid)].map(x => [x, (store.get("_sys/anlik/" + x) || {}).t || 0]).sort((a, b) => a[1] - b[1]);
        for (const [x] of hs.slice(0, Math.max(0, hs.length - KISI_BASINA))) birak(x);
        return { cihaz: kisiden.get(c.uid).size };
      }
      case "anlikBirak": {
        const endpoint = String(m.endpoint || "");
        const h = endpoint ? crypto.createHash("sha256").update(endpoint).digest("hex").slice(0, 32) : c.anlikH;
        const d = h && store.get("_sys/anlik/" + h);
        if (d && d.uid === c.uid) birak(h);
        return true;
      }
      case "anlikDene": { // ayarlardaki "Deneme bildirimi gönder" düğmesi
        const now = Date.now(); if (c.anlikDeneT && now - c.anlikDeneT < 10000) throw hata("rate_limited", "Biraz bekle");
        c.anlikDeneT = now;
        return { cihaz: kisiye(c.uid, { tur: "deneme", baslik: "Zar Masası", metin: "Bildirimler bu cihazda çalışıyor 🎲", etiket: "deneme" }, { zorla: true }) };
      }
    }
    throw hata("unknown_op", "Bilinmeyen işlem");
  }

  // Çıkış yapan cihaz artık o hesabın bildirimlerini almasın.
  function cikti(c) { if (c.anlikH) { const d = store.get("_sys/anlik/" + c.anlikH); if (d && d.uid === c.uid) birak(c.anlikH); c.anlikH = null; } }

  return { OPS, op, kisiye, kisiyiSil, cikti, acikMi: () => !!anahtar, publicKey: () => vapid.public };
}

module.exports = { kurAnlik, sifrele, vapidUret, adres, PUSH_HOST };
