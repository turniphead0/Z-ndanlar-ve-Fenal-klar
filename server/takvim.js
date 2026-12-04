// Takvim: FRP kampanyalarının oturumları, oyuncuların uygun saatleri ve kişisel etkinlikler.
//
// Veri:
//   _sys/takvim/<oyun>                    { oturumlar: { <id>: Oturum } }   yalnızca sunucu yazar
//       Oturum = { id, bas (ms, UTC), sure (dk), baslik, not, olusturan, t, katilim: { <kişi>: "evet"|"belki"|"hayir" },
//                  hat24, hat1 (hatırlatma gönderildi mi) }
//   data/users/<kişi>/uygunluk/<oyun>     { uygun: [saat], belki: [saat], tz, t }   kişinin o kampanyada uygun olduğu saatler
//   data/users/<kişi>/etkinlik/<id>       { id, bas, sure, baslik, not, hatirlat (dk), hatirlatildi, t }   kişisel etkinlikler
//   data/users/<kişi>/ayar/takvim         { tz }   bildirim metinlerinde saatin hangi saat diliminde yazılacağı
//
// Saatler saat dilimi gerektirmeyen tamsayılarla saklanır: "saat" = Date.UTC ms / 3 600 000 (o saatin başlangıcı).
// Her tarayıcı kendi yerel saatine çevirip gösterir; böylece İstanbul'daki DM ile Berlin'deki oyuncu aynı oturumu
// kendi saatlerinde görür. Bildirim metinleri kişinin saat diliminde (varsayılan Europe/Istanbul) yazılır.
//
// Bildirimler server/bildirim.js üzerinden gider (oturum planlandı / değişti / iptal / hatırlatma, etkinlik hatırlatma);
// başka bir katman (ör. anlık bildirim / web push) dinle(fn) ile aynı olaylara bağlanabilir.
"use strict";
const crypto = require("crypto");

const hata = (code, message) => Object.assign(new Error(message), { code });
const rid = (n = 5) => crypto.randomBytes(n).toString("hex");
const GAME_ID = /^[A-Za-z0-9_-]{1,80}$/, OTURUM_ID = /^o[a-z0-9]{6,24}$/, ETKINLIK_ID = /^e[a-z0-9]{6,24}$/;
const SAAT = 3600000, GUN = 24 * SAAT, DK = 60000;
const VARSAYILAN_TZ = "Europe/Istanbul";
const CEVAPLAR = new Set(["evet", "belki", "hayir"]);
const HATIRLAT = new Set([0, 15, 60, 180, 1440]);
const EN_COK = { saat: 3000, oturum: 120, etkinlik: 300, tekrar: 12 };
const metin = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\r\n?/g, "\n").trim().slice(0, n);
const tekSatir = (v, n) => metin(v, n * 2).replace(/\s+/g, " ").slice(0, n);
const acik = o => Object.keys(o || {}).filter(k => o[k]);
const insan = id => typeof id === "string" && !id.startsWith("bot-");

function tzGecerli(tz) {
  tz = String(tz || "");
  if (!tz || tz.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(tz)) return null;
  try { new Intl.DateTimeFormat("tr-TR", { timeZone: tz }); return tz; } catch (e) { return null; }
}
// "5 Aralık Cuma 20:00" (kişinin saat diliminde)
function saatYazi(ms, tz) {
  try {
    return new Intl.DateTimeFormat("tr-TR", { timeZone: tz || VARSAYILAN_TZ, day: "numeric", month: "long", weekday: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
  } catch (e) { return new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC"; }
}

function kurTakvim({ store, bildirim = null, simdi = () => Date.now(), aralik = 60000 }) {
  const OPS = new Set(["takvimOyun", "takvimUygunluk", "takvimOturum", "takvimOturumSil", "takvimKatilim", "takvimBenim", "etkinlikYaz", "etkinlikSil"]);
  const dinleyiciler = new Set();
  function yay(olay) { for (const f of dinleyiciler) { try { f(olay); } catch (e) { console.error("takvim dinleyici:", e); } } }

  const kisiOf = uid => store.get("_sys/users/" + uid) || null;
  const adOf = uid => { const u = kisiOf(uid); return (u && (u.username || u.name)) || "Biri"; };
  const tzOf = uid => ((store.get(`data/users/${uid}/ayar/takvim`) || {}).tz) || VARSAYILAN_TZ;
  function tzKaydet(uid, tz) {
    tz = tzGecerli(tz); if (!tz) return;
    const p = `data/users/${uid}/ayar/takvim`, d = store.get(p) || {};
    if (d.tz !== tz) store.set(p, { ...d, tz });
  }
  const hesapli = c => { const u = kisiOf(c.uid); if (!u || !u.username || u.silindi) throw hata("hesap_gerekli", "Takvim için bir hesapla giriş yapmalısın"); };

  /* ---------------- Kampanya ---------------- */
  const uyeler = g => [...new Set([...acik(g.dms), ...acik(g.players)])].filter(insan);
  const rolu = (g, uid) => (g.dms && g.dms[uid] ? "dm" : g.players && g.players[uid] ? "oyuncu" : null);
  function oyunAl(m, uid) {
    const gid = String(m.game || m.oyun || "");
    if (!GAME_ID.test(gid)) throw hata("invalid_argument", "Geçersiz oyun");
    const g = store.get("games/" + gid);
    if (!g) throw hata("not_found", "Oyun bulunamadı");
    const rol = rolu(g, uid);
    if (!rol) throw hata("permission_denied", "Yalnızca içinde olduğun bir kampanyanın takvimini görebilirsin");
    return { gid, g, rol };
  }
  const takvimYolu = gid => "_sys/takvim/" + gid;
  const oturumlarOf = gid => { const d = store.get(takvimYolu(gid)); return (d && d.oturumlar) || {}; };
  function oturumlarYaz(gid, o) {
    // Bitişinden 120 gün geçmiş oturumlar atılır.
    const sinir = simdi() - 120 * GUN;
    for (const [k, v] of Object.entries(o)) if (!v || v.bas + (v.sure || 0) * DK < sinir) delete o[k];
    if (Object.keys(o).length) store.set(takvimYolu(gid), { oturumlar: o }); else store.delete(takvimYolu(gid));
  }
  const oturumDis = (s, uid) => ({ id: s.id, bas: s.bas, sure: s.sure, baslik: s.baslik || "", not: s.not || "", olusturan: s.olusturan || null, katilim: { ...(s.katilim || {}) }, benim: (s.katilim || {})[uid] || null });

  function saatler(v) {
    if (!Array.isArray(v)) return [];
    const alt = Math.floor((simdi() - GUN) / SAAT), ust = Math.floor((simdi() + 400 * GUN) / SAAT);
    return [...new Set(v.map(Number).filter(n => Number.isInteger(n) && n >= alt && n <= ust))].sort((a, b) => a - b).slice(0, EN_COK.saat);
  }
  function uygunlukOf(uid, gid) {
    const d = store.get(`data/users/${uid}/uygunluk/${gid}`);
    if (!d) return { uygun: [], belki: [], t: 0 };
    const alt = Math.floor((simdi() - GUN) / SAAT);
    return { uygun: (d.uygun || []).filter(n => n >= alt), belki: (d.belki || []).filter(n => n >= alt), t: d.t || 0, tz: d.tz || null };
  }

  /* ---------------- Bildirimler ---------------- */
  function bildir(alicilar, b, id) {
    if (!bildirim) return;
    for (const u of alicilar) { try { bildirim.gonder(u, typeof b === "function" ? b(u) : b, id); } catch (e) { console.error("takvim bildirimi:", e); } }
  }
  const oturumAdi = (g, s) => (s.baslik ? `${s.baslik} (${g.name || "Adsız oyun"})` : g.name || "Adsız oyun");
  function oturumOlayi(tur, gid, g, s, kimden, ek = {}) {
    const kisiler = uyeler(g).filter(u => u !== kimden && !(tur === "hatirlat" && (s.katilim || {})[u] === "hayir"));
    const hedef = { tur: "takvim", id: gid };
    const ad = oturumAdi(g, s);
    if (tur === "planlandi") bildir(kisiler, u => ({ tur: "oturum-planlandi", baslik: `Yeni oturum: ${ad}`, metin: `${saatYazi(s.bas, tzOf(u))} · ${adOf(kimden)} planladı. Gelip gelemeyeceğini takvimden bildir.${ek.tekrar ? ` (${ek.tekrar} hafta boyunca her hafta)` : ""}`, hedef, kimden }));
    else if (tur === "degisti") bildir(kisiler, u => ({ tur: "oturum-degisti", baslik: `Oturum saati değişti: ${ad}`, metin: `Yeni saat: ${saatYazi(s.bas, tzOf(u))}${ek.eski ? ` (önceki: ${saatYazi(ek.eski, tzOf(u))})` : ""}`, hedef, kimden }));
    else if (tur === "iptal") bildir(kisiler, u => ({ tur: "oturum-iptal", baslik: `Oturum iptal: ${ad}`, metin: `${saatYazi(s.bas, tzOf(u))} oturumu ${adOf(kimden)} tarafından iptal edildi.`, hedef, kimden }));
    else if (tur === "hatirlat") bildir(kisiler, u => ({ tur: "oturum-hatirlat", baslik: ek.kalan === "1s" ? `Oturum bir saat sonra: ${ad}` : `Oturum yarın: ${ad}`, metin: saatYazi(s.bas, tzOf(u)), hedef: ek.kalan === "1s" ? { tur: "oyun", id: gid } : hedef }), `oturum-${s.id}`);
    yay({ tur, gid, oyun: g.name || "", oturum: { ...s }, kisiler, kimden: kimden || null, ...ek });
  }

  /* ---------------- Hatırlatmalar (dakikada bir) ---------------- */
  // Kişisel etkinlik yolları: her dakika bütün veritabanını taramamak için bir kez toplanır.
  const etkinlikYollari = new Set();
  for (const p of store.json.keys()) if (/^data\/users\/[^/]+\/etkinlik\/[^/]+$/.test(p)) etkinlikYollari.add(p);

  function tara() {
    const now = simdi();
    for (const p of store.paths("_sys/takvim")) {
      const gid = p.slice(12), g = store.get("games/" + gid);
      if (!g) { store.delete(p); continue; } // oyun silinmiş
      const o = oturumlarOf(gid); let degisti = false;
      for (const s of Object.values(o)) {
        const kalan = s.bas - now;
        if (kalan <= 0) continue;
        if (!s.hat1 && kalan <= SAAT) { s.hat1 = true; s.hat24 = true; degisti = true; oturumOlayi("hatirlat", gid, g, s, null, { kalan: "1s" }); }
        else if (!s.hat24 && kalan <= GUN) { s.hat24 = true; degisti = true; oturumOlayi("hatirlat", gid, g, s, null, { kalan: "24s" }); }
      }
      if (degisti) store.set(p, { oturumlar: o });
    }
    for (const p of [...etkinlikYollari]) {
      const e = store.get(p);
      if (!e) { etkinlikYollari.delete(p); continue; }
      if (e.hatirlatildi || !e.hatirlat || e.bas <= now - 5 * DK || e.bas - now > e.hatirlat * DK) continue;
      const uid = p.split("/")[2];
      store.set(p, { ...e, hatirlatildi: true });
      bildir([uid], { tur: "etkinlik-hatirlat", baslik: `Etkinlik: ${e.baslik}`, metin: saatYazi(e.bas, tzOf(uid)) + (e.not ? "\n" + e.not : ""), hedef: { tur: "etkinlik", id: e.id } }, "etkinlik-" + e.id);
      yay({ tur: "etkinlik-hatirlat", kisi: uid, etkinlik: { ...e } });
    }
  }
  const zamanlayici = aralik > 0 ? setInterval(() => { try { tara(); } catch (e) { console.error("takvim taraması:", e); } }, aralik) : null;
  if (zamanlayici && zamanlayici.unref) zamanlayici.unref();

  /* ---------------- İşlemler ---------------- */
  function oturumGirdisi(x) {
    x = x && typeof x === "object" ? x : {};
    const bas = Math.round(Number(x.bas) / DK) * DK, now = simdi();
    if (!Number.isFinite(bas) || bas < now - SAAT) throw hata("invalid_argument", "Oturum geçmiş bir saate konamaz");
    if (bas > now + 400 * GUN) throw hata("invalid_argument", "Oturum en çok 400 gün sonrasına konabilir");
    const sure = Math.round(Number(x.sure) || 180);
    if (sure < 15 || sure > 24 * 60) throw hata("invalid_argument", "Süre 15 dakika ile 24 saat arasında olmalı");
    return { bas, sure, baslik: tekSatir(x.baslik, 80), not: metin(x.not, 500) };
  }
  function etkinlikGirdisi(x) {
    x = x && typeof x === "object" ? x : {};
    const bas = Math.round(Number(x.bas) / DK) * DK, now = simdi();
    if (!Number.isFinite(bas) || bas < now - 400 * GUN || bas > now + 800 * GUN) throw hata("invalid_argument", "Geçersiz tarih");
    const sure = x.sure == null || x.sure === "" || !Number.isFinite(Number(x.sure)) ? 60 : Math.round(Number(x.sure));
    if (sure < 0 || sure > 14 * 24 * 60) throw hata("invalid_argument", "Geçersiz süre");
    const baslik = tekSatir(x.baslik, 80);
    if (!baslik) throw hata("invalid_argument", "Etkinliğe bir ad ver");
    const hatirlat = HATIRLAT.has(Number(x.hatirlat)) ? Number(x.hatirlat) : 0; // varsayılan: hatırlatma yok
    return { bas, sure, baslik, not: metin(x.not, 500), hatirlat, tumGun: !!x.tumGun };
  }

  function op(c, m) {
    if (!OPS.has(m.op)) throw hata("unknown_op", "Bilinmeyen işlem");
    hesapli(c);
    if (m.tz) tzKaydet(c.uid, m.tz);
    switch (m.op) {
      case "takvimOyun": {
        const { gid, g, rol } = oyunAl(m, c.uid);
        const now = simdi();
        const kisiler = uyeler(g).map(u => {
          const k = kisiOf(u) || {}, x = uygunlukOf(u, gid);
          return { id: u, ad: adOf(u), renk: k.color || null, foto: k.foto || null, rol: rolu(g, u), uygun: x.uygun, belki: x.belki, t: x.t };
        }).sort((a, b) => (a.rol === "dm" ? 0 : 1) - (b.rol === "dm" ? 0 : 1) || a.ad.localeCompare(b.ad, "tr"));
        const oturumlar = Object.values(oturumlarOf(gid)).filter(s => s.bas + s.sure * DK > now - 30 * GUN).sort((a, b) => a.bas - b.bas).map(s => oturumDis(s, c.uid));
        return { oyun: { id: gid, ad: g.name || "Adsız oyun", sistem: g.system || null }, rol, dm: rol === "dm", ben: c.uid, kisiler, oturumlar };
      }
      case "takvimUygunluk": {
        const { gid } = oyunAl(m, c.uid);
        const uygun = saatler(m.uygun), u = new Set(uygun);
        const belki = saatler(m.belki).filter(n => !u.has(n));
        const p = `data/users/${c.uid}/uygunluk/${gid}`;
        if (!uygun.length && !belki.length) store.delete(p);
        else store.set(p, { uygun, belki, tz: tzGecerli(m.tz) || tzOf(c.uid), t: simdi() });
        yay({ tur: "uygunluk", gid, kisi: c.uid });
        return { uygun, belki };
      }
      case "takvimOturum": {
        const { gid, g, rol } = oyunAl(m, c.uid);
        if (rol !== "dm") throw hata("permission_denied", "Oturumları yalnızca DM planlayabilir");
        const x = oturumGirdisi(m.oturum), o = oturumlarOf(gid), now = simdi();
        const sid = m.oturum && m.oturum.id ? String(m.oturum.id) : null;
        if (sid) {
          const s = OTURUM_ID.test(sid) && o[sid];
          if (!s) throw hata("not_found", "Oturum bulunamadı");
          const eski = s.bas, yeni = { ...s, ...x };
          if (eski !== x.bas) { yeni.hat24 = x.bas - now <= GUN; yeni.hat1 = x.bas - now <= SAAT; }
          o[sid] = yeni; oturumlarYaz(gid, o);
          if (eski !== x.bas) oturumOlayi("degisti", gid, g, yeni, c.uid, { eski });
          return oturumDis(yeni, c.uid);
        }
        const tekrar = Math.max(0, Math.min(EN_COK.tekrar, Math.floor(Number(m.tekrar) || 0)));
        const gelecek = Object.values(o).filter(s => s.bas > now).length;
        if (gelecek + tekrar + 1 > EN_COK.oturum) throw hata("resource_exhausted", `Bir kampanyada en çok ${EN_COK.oturum} gelecek oturum olabilir`);
        const yeniler = [];
        for (let i = 0; i <= tekrar; i++) {
          // Haftalık tekrar yerel saatte kalsın diye tarayıcı her haftanın başlangıcını ayrıca gönderebilir (yaz saati).
          const bas = Array.isArray(m.baslar) && Number.isFinite(Number(m.baslar[i])) ? Math.round(Number(m.baslar[i]) / DK) * DK : x.bas + i * 7 * GUN;
          const id = "o" + now.toString(36) + rid(3) + i;
          const s = { id, ...x, bas, olusturan: c.uid, t: now, katilim: { [c.uid]: "evet" }, hat24: bas - now <= GUN, hat1: bas - now <= SAAT };
          o[id] = s; yeniler.push(s);
        }
        oturumlarYaz(gid, o);
        oturumOlayi("planlandi", gid, g, yeniler[0], c.uid, { tekrar: tekrar ? tekrar + 1 : 0, hepsi: yeniler.map(s => s.id) });
        return { oturumlar: yeniler.map(s => oturumDis(s, c.uid)) };
      }
      case "takvimOturumSil": {
        const { gid, g, rol } = oyunAl(m, c.uid);
        if (rol !== "dm") throw hata("permission_denied", "Oturumları yalnızca DM silebilir");
        const o = oturumlarOf(gid), sid = String(m.oturum || ""), s = OTURUM_ID.test(sid) && o[sid];
        if (!s) throw hata("not_found", "Oturum bulunamadı");
        delete o[sid]; oturumlarYaz(gid, o);
        if (s.bas > simdi()) oturumOlayi("iptal", gid, g, s, c.uid);
        return true;
      }
      case "takvimKatilim": {
        const { gid } = oyunAl(m, c.uid);
        const o = oturumlarOf(gid), sid = String(m.oturum || ""), s = OTURUM_ID.test(sid) && o[sid];
        if (!s) throw hata("not_found", "Oturum bulunamadı");
        const cevap = m.cevap == null || m.cevap === "" ? null : String(m.cevap);
        if (cevap && !CEVAPLAR.has(cevap)) throw hata("invalid_argument", "Geçersiz yanıt");
        s.katilim = { ...(s.katilim || {}) };
        if (cevap) s.katilim[c.uid] = cevap; else delete s.katilim[c.uid];
        oturumlarYaz(gid, o);
        yay({ tur: "katilim", gid, oturum: { ...s }, kisi: c.uid, cevap });
        return oturumDis(s, c.uid);
      }
      case "takvimBenim": {
        const now = simdi();
        let bas = Number(m.bas), bit = Number(m.bit);
        if (!Number.isFinite(bas)) bas = now - 7 * GUN;
        if (!Number.isFinite(bit) || bit <= bas) bit = bas + 42 * GUN;
        if (bit - bas > 100 * GUN) bit = bas + 100 * GUN;
        const oturumlar = [], oyunlar = [], benim = new Set();
        for (const p of store.paths("games")) {
          const g = store.get(p), rol = g && rolu(g, c.uid); if (!rol) continue;
          const gid = p.slice(6); benim.add(gid);
          const hepsi = Object.values(oturumlarOf(gid)).sort((a, b) => a.bas - b.bas);
          for (const s of hepsi) if (s.bas < bit && s.bas + s.sure * DK > bas) oturumlar.push({ ...oturumDis(s, c.uid), oyun: { id: gid, ad: g.name || "Adsız oyun" }, rol });
          const sonraki = hepsi.find(s => s.bas + s.sure * DK > now);
          const u = uygunlukOf(c.uid, gid);
          oyunlar.push({ id: gid, ad: g.name || "Adsız oyun", rol, sonraki: sonraki ? sonraki.bas : null, uygunluk: u.uygun.filter(n => n * SAAT >= now).length + u.belki.filter(n => n * SAAT >= now).length, uyeler: uyeler(g).length });
        }
        // Artık içinde olmadığı kampanyaların uygunluk kayıtları temizlenir.
        for (const p of store.paths(`data/users/${c.uid}/uygunluk`)) if (!benim.has(p.split("/").pop())) store.delete(p);
        const etkinlikler = store.list(`data/users/${c.uid}/etkinlik`).map(d => d.data).filter(e => e && e.bas < bit && e.bas + Math.max(e.sure, 1) * DK > bas).sort((a, b) => a.bas - b.bas);
        oyunlar.sort((a, b) => (a.sonraki || Infinity) - (b.sonraki || Infinity) || a.ad.localeCompare(b.ad, "tr"));
        oturumlar.sort((a, b) => a.bas - b.bas);
        return { bas, bit, oturumlar, etkinlikler, oyunlar, tz: tzOf(c.uid) };
      }
      case "etkinlikYaz": {
        const x = etkinlikGirdisi(m.etkinlik), col = `data/users/${c.uid}/etkinlik`;
        const id0 = m.etkinlik && m.etkinlik.id ? String(m.etkinlik.id) : null;
        let eski = null;
        if (id0) { eski = ETKINLIK_ID.test(id0) && store.get(col + "/" + id0); if (!eski) throw hata("not_found", "Etkinlik bulunamadı"); }
        else if (store.count(col) >= EN_COK.etkinlik) {
          // Yer açmak için en eski geçmiş etkinlik silinir.
          const gecmis = store.list(col).map(d => d.data).filter(e => e && e.bas < simdi()).sort((a, b) => a.bas - b.bas)[0];
          if (!gecmis) throw hata("resource_exhausted", `En çok ${EN_COK.etkinlik} etkinlik tutulabilir`);
          store.delete(col + "/" + gecmis.id);
        }
        const id = id0 || "e" + simdi().toString(36) + rid(3);
        const hatirlatildi = eski && eski.bas === x.bas && eski.hatirlat === x.hatirlat ? !!eski.hatirlatildi : x.bas - simdi() <= x.hatirlat * DK && x.bas <= simdi();
        const e = { id, ...x, hatirlatildi, t: eski ? eski.t : simdi() };
        store.set(col + "/" + id, e); etkinlikYollari.add(col + "/" + id);
        return e;
      }
      case "etkinlikSil": {
        const id = String(m.etkinlik || ""), p = `data/users/${c.uid}/etkinlik/${id}`;
        if (!ETKINLIK_ID.test(id) || !store.get(p)) throw hata("not_found", "Etkinlik bulunamadı");
        store.delete(p); etkinlikYollari.delete(p);
        return true;
      }
    }
    throw hata("unknown_op", "Bilinmeyen işlem");
  }

  return { OPS, op, tara, dinle: f => { dinleyiciler.add(f); return () => dinleyiciler.delete(f); }, kapat: () => zamanlayici && clearInterval(zamanlayici) };
}

module.exports = { kurTakvim, saatYazi, tzGecerli };
