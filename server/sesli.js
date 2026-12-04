// Sesli sohbet: FRP masalarında, masa oyunlarında ve forum başlıklarında.
//
// Ses sunucudan geçmez. Odadaki herkes birbirine tarayıcıdan tarayıcıya (WebRTC, eşler arası) bağlanır;
// sunucu yalnızca kimin hangi odada olduğunu tutar ve bağlantı kurulurken gereken kısa mesajları
// (teklif, yanıt, ağ adayları) iki kişi arasında taşır. Doğrudan bağlanamayanlar için sunucudaki TURN
// aktarıcısı (coturn) kullanılır; aktarıcı da sesi çözemez (DTLS-SRTP ile şifreli).
//
// Odalar:  frp:<oyun>    yalnızca o oyunun DM'leri ve oyuncuları
//          masa:<masa>   masa oyunu (tahta, kart, okey…): masayı açan, oturanlar ve izleyenler
//          forum:<konu>  forum başlığı: giriş yapmış herkes
//          dm:<a>_<b>    özel mesaj (iki arkadaş; kimlikler sıralı). Birbirini engellemiş ya da arkadaş olmayanlar giremez
//          grup:<grup>   sohbet grubu: yalnızca grubun üyeleri
// Özel mesaj ve grup odalarında ilk kişi girince ötekilerin açık bağlantılarına "sesCagri" gider (gelen arama);
// oda boşalınca ya da kişi katılınca/reddedince "sesCagriBitti". Reddedilen özel aramada arayana "sesReddedildi".
// Bir bağlantı aynı anda tek odadadır. Mesh bağlantıda herkes herkese ses gönderdiği için oda en çok
// ODA_SINIRI kişidir.
//
// Açık rıza: sesli sohbete ilk katılmadan önce kişi bilgilendirme metnini onaylar. Onay sunucuda
// _sys/ses-riza/<kişi> { t, surum } olarak saklanır (KVKK: verilerimi indir'de görünür, hesapla silinir);
// metin değişirse RIZA_SURUM artırılır ve yeniden onay istenir. Onay geri çekilebilir.
//
// Engelleme: birbirini engellemiş iki kişi aynı odada olsa da birbirini görmez ve duymaz (sunucu ikisi
// arasında bağlantı mesajı taşımaz, üye listesinde göstermez).
//
// TURN: ZM_TURN (virgülle adresler, ör. "turn:alan.adi:3478?transport=udp,turn:alan.adi:3478?transport=tcp")
// ve ZM_TURN_SECRET (coturn'ün static-auth-secret'ı) verilirse her katılımda süreli kullanıcı adı/şifre
// üretilir (coturn "REST API" yöntemi). Bunun yanında her zaman açık bir STUN sunucusu da verilir (ZM_STUN,
// varsayılan Google; "yok" ile kapatılır): aktarıcıya ulaşılamazsa (port kapalı, coturn çalışmıyor) çoğu ev
// ağında doğrudan bağlantı yine kurulur.
"use strict";
const crypto = require("crypto");

const ODA_SINIRI = 8;
const RIZA_SURUM = 1;
const ODA = /^(frp|masa|forum|dm|grup):([A-Za-z0-9_-]{1,80})$/;
const DM_ODA = /^(u-[0-9a-f]{8,})_(u-[0-9a-f]{8,})$/, GRUP_ID = /^gr-[0-9a-f]{12}$/;
const ARAMA = /^(dm|grup):/;
const hata = (code, message) => Object.assign(new Error(message), { code });

function kurSesli({ store, conns, kurallar, bildirim, opts = {} }) {
  const OPS = new Set(["sesBilgi", "sesRiza", "sesKatil", "sesAyril", "sesDurum", "sesSinyal", "sesIzle", "sesIce", "sesReddet"]);
  const odalar = new Map(); // oda -> Set<bağlantı>
  const izleyenler = new Map(); // oda -> Set<bağlantı> (odaya girmeden kimlerin konuştuğunu görenler)

  const turnAdresleri = String(opts.turn ?? process.env.ZM_TURN ?? "").split(",").map(s => s.trim()).filter(s => /^turns?:/.test(s));
  const turnSirri = String(opts.turnSirri ?? process.env.ZM_TURN_SECRET ?? "");
  const stunAdresleri = String(opts.stun ?? process.env.ZM_STUN ?? "stun:stun.l.google.com:19302").split(",").map(s => s.trim()).filter(s => /^stuns?:/.test(s));
  const turnVar = !!(turnAdresleri.length && turnSirri);

  function iceSunuculari(uid) {
    const out = [];
    if (turnVar) {
      // Aktarıcı sunucu STUN olarak da kullanılır.
      const stun = [...new Set(turnAdresleri.filter(a => a.startsWith("turn:")).map(a => a.replace(/^turn:/, "stun:").replace(/\?.*$/, "")))];
      const kullanici = `${Math.floor(Date.now() / 1000) + 12 * 3600}:${uid}`;
      const sifre = crypto.createHmac("sha1", turnSirri).update(kullanici).digest("base64");
      if (stun.length) out.push({ urls: stun });
      out.push({ urls: turnAdresleri, username: kullanici, credential: sifre });
    }
    if (stunAdresleri.length) out.push({ urls: stunAdresleri });
    return out;
  }

  const kisiAdi = uid => { const u = store.get("_sys/users/" + uid) || {}; return u.username || u.name || "Oyuncu"; };
  const rizaVar = uid => { const r = store.get("_sys/ses-riza/" + uid); return !!(r && r.surum === RIZA_SURUM); };

  // Odaya kim girebilir; oda adı (arayüzde gösterilir).
  function odaDenetle(c, oda) {
    const m = ODA.exec(String(oda || ""));
    if (!m) throw hata("invalid_argument", "Geçersiz oda");
    const [, tur, id] = m;
    if (tur === "frp") {
      const g = store.get("games/" + id);
      if (!g) throw hata("not_found", "Böyle bir oyun yok");
      if (!((g.dms && g.dms[c.uid]) || (g.players && g.players[c.uid]))) throw hata("permission_denied", "Sesli sohbete yalnızca bu oyunun üyeleri katılabilir");
      return g.name || "FRP masası";
    }
    if (tur === "masa") {
      const b = store.get("boards/" + id);
      if (!b) throw hata("not_found", "Böyle bir masa yok");
      return b.ad || (b.tanim && b.tanim.ad) || "Masa";
    }
    if (tur === "dm") {
      const d = DM_ODA.exec(id);
      if (!d || d[1] >= d[2] || (c.uid !== d[1] && c.uid !== d[2])) throw hata("permission_denied", "Bu sesli aramaya katılamazsın");
      const o = c.uid === d[1] ? d[2] : d[1];
      if ((store.get(`data/users/${c.uid}/arkadas/${o}`) || {}).durum !== "arkadas" || (kurallar && kurallar.engelVar(c.uid, o)))
        throw hata("permission_denied", "Yalnızca arkadaşlarınla sesli konuşabilirsin");
      return kisiAdi(o);
    }
    if (tur === "grup") {
      const g = GRUP_ID.test(id) && store.get("_sys/grup/" + id);
      if (!g || !g.uyeler || !g.uyeler[c.uid]) throw hata("not_found", "Böyle bir grup yok ya da üyesi değilsin");
      return g.ad || "Grup";
    }
    const t = store.get("forum/" + id);
    if (!t) throw hata("not_found", "Böyle bir forum başlığı yok");
    return t.baslik || "Forum";
  }

  const engelli = (a, b) => a.uid !== b.uid && kurallar && kurallar.engelVar(a.uid, b.uid);
  const uyeOzet = o => ({ peer: o.peer, by: o.uid, ad: kisiAdi(o.uid), sessiz: !!(o.ses && o.ses.sessiz) });

  // Odadakilere (ve izleyenlere) güncel üye listesini gönder; herkes yalnızca engellemediği kişileri görür.
  function duyur(oda) {
    const uyeler = [...(odalar.get(oda) || [])];
    for (const o of uyeler) o.send({ ev: "ses", oda, uyeler: uyeler.filter(x => !engelli(o, x)).map(uyeOzet) });
    for (const o of izleyenler.get(oda) || []) o.send({ ev: "sesOda", oda, uyeler: uyeler.filter(x => !engelli(o, x)).map(uyeOzet) });
  }

  /* ---- Gelen arama (özel mesaj ve grup odaları) ---- */
  const cagrilar = new Map(); // oda -> { kimden, t }  (oda açıkken; ilk giren arayandır)
  // Odaya girebilecek kişiler (arayan hariç).
  function aranacaklar(oda, kimden) {
    const [tur, id] = [oda.slice(0, oda.indexOf(":")), oda.slice(oda.indexOf(":") + 1)];
    let uidler = [];
    if (tur === "dm") uidler = (DM_ODA.exec(id) || []).slice(1, 3);
    else { const g = store.get("_sys/grup/" + id); uidler = g && g.uyeler ? Object.keys(g.uyeler) : []; }
    return uidler.filter(u => u !== kimden && !(kurallar && kurallar.engelVar(u, kimden)));
  }
  const odadaMi = (oda, uid) => [...(odalar.get(oda) || [])].some(o => o.uid === uid);
  function cagriOzet(oda, alici) {
    const k = cagrilar.get(oda); if (!k) return null;
    let ad; try { ad = odaDenetle({ uid: alici }, oda); } catch (e) { return null; }
    return { oda, tur: oda.slice(0, oda.indexOf(":")), ad, kimden: k.kimden, kimdenAd: kisiAdi(k.kimden), t: k.t };
  }
  function cagriBaslat(oda, c) {
    cagrilar.set(oda, { kimden: c.uid, t: Date.now() });
    const alicilar = new Set(aranacaklar(oda, c.uid));
    for (const o of conns) if (o.uid && alicilar.has(o.uid) && !odadaMi(oda, o.uid)) { const oz = cagriOzet(oda, o.uid); if (oz) o.send({ ev: "sesCagri", ...oz }); }
    // Telefon/tarayıcı bildirimi (server/bildirim.js; açık sayfası olana push gitmez, orada zil kartı çalar).
    const bil = typeof bildirim === "function" ? bildirim() : bildirim;
    if (bil && typeof bil.cagri === "function") {
      const tur = oda.slice(0, oda.indexOf(":")), id = oda.slice(oda.indexOf(":") + 1);
      const g = tur === "grup" ? store.get("_sys/grup/" + id) : null;
      for (const u of alicilar) try { bil.cagri(u, { kimden: c.uid, tur, id: tur === "dm" ? c.uid : id, ad: g ? g.ad : undefined }); } catch (e) {}
    }
  }
  function cagriBitir(oda) {
    const k = cagrilar.get(oda); if (!k) return;
    cagrilar.delete(oda);
    const alicilar = new Set(aranacaklar(oda, k.kimden));
    for (const o of conns) if (o.uid && alicilar.has(o.uid)) o.send({ ev: "sesCagriBitti", oda });
  }
  // Bu kişinin öteki cihazlarında/sekmelerinde çalan aramayı sustur.
  function cagriSustur(uid, oda, haric) { for (const o of conns) if (o.uid === uid && o !== haric) o.send({ ev: "sesCagriBitti", oda }); }

  function ayril(c) {
    const oda = c.ses && c.ses.oda;
    if (!oda) return;
    const s = odalar.get(oda);
    if (s) { s.delete(c); if (!s.size) odalar.delete(oda); }
    c.ses = null;
    if (!odalar.has(oda)) cagriBitir(oda);
    duyur(oda);
  }
  function izlemeyiBirak(c) {
    const oda = c.sesIzlenen; if (!oda) return;
    const s = izleyenler.get(oda); if (s) { s.delete(c); if (!s.size) izleyenler.delete(oda); }
    c.sesIzlenen = null;
  }

  // Bağlantı kapanınca odadan ve izlemeden çık (server/index.js çağırır).
  function kapandi(c) { ayril(c); izlemeyiBirak(c); }

  function op(c, m) {
    switch (m.op) {
      case "sesBilgi": {
        // Süren aramalar (bağlanınca ya da sayfa açılınca "gelen arama" olarak gösterilir).
        const surenler = [];
        for (const oda of cagrilar.keys()) if (!odadaMi(oda, c.uid) && aranacaklar(oda, cagrilar.get(oda).kimden).includes(c.uid)) { const oz = cagriOzet(oda, c.uid); if (oz) surenler.push(oz); }
        return { riza: rizaVar(c.uid), rizaSurum: RIZA_SURUM, turn: turnVar, sinir: ODA_SINIRI, oda: (c.ses && c.ses.oda) || null, cagrilar: surenler };
      }
      case "sesReddet": {
        const oda = String(m.oda || "");
        if (!ARAMA.test(oda)) throw hata("invalid_argument", "Geçersiz oda");
        odaDenetle(c, oda);
        cagriSustur(c.uid, oda, null);
        // Özel aramada arayan "reddedildi" görür; grupta kimse haber almaz.
        if (oda.startsWith("dm:")) for (const o of odalar.get(oda) || []) if (o.uid !== c.uid) o.send({ ev: "sesReddedildi", oda, by: c.uid, ad: kisiAdi(c.uid) });
        return true;
      }
      case "sesRiza": {
        if (m.kabul === true) { store.set("_sys/ses-riza/" + c.uid, { t: Date.now(), surum: RIZA_SURUM }); return { riza: true }; }
        // Rıza geri çekilince kişinin açık bağlantıları sesli sohbetten çıkar.
        store.delete("_sys/ses-riza/" + c.uid);
        for (const o of conns) if (o.uid === c.uid && o.ses) { ayril(o); o.send({ ev: "sesAtildi", neden: "riza" }); }
        return { riza: false };
      }
      case "sesKatil": {
        if (!rizaVar(c.uid)) throw hata("riza_gerekli", "Sesli sohbete katılmadan önce bilgilendirme metnini onaylamalısın");
        const oda = String(m.oda || ""), ad = odaDenetle(c, oda);
        if (c.ses && c.ses.oda === oda) return { oda, ad, ice: iceSunuculari(c.uid), turn: turnVar };
        const s = odalar.get(oda) || new Set();
        if (s.size >= ODA_SINIRI) throw hata("oda_dolu", `Sesli sohbet dolu (en çok ${ODA_SINIRI} kişi)`);
        ayril(c);
        const ilk = !s.size;
        s.add(c); odalar.set(oda, s);
        c.ses = { oda, sessiz: m.sessiz !== false, sinyal: [] };
        duyur(oda);
        if (ARAMA.test(oda)) { if (ilk) cagriBaslat(oda, c); else cagriSustur(c.uid, oda, c); }
        return { oda, ad, ice: iceSunuculari(c.uid), turn: turnVar };
      }
      case "sesAyril": ayril(c); return true;
      // Bağlantı testi sayfası (/baglanti): adres öğrenme (STUN) ve aktarıcı (TURN) çalışıyor mu.
      case "sesIce": return { ice: iceSunuculari(c.uid), turn: turnVar };
      case "sesDurum": {
        if (!c.ses) throw hata("not_found", "Sesli sohbette değilsin");
        c.ses.sessiz = !!m.sessiz; duyur(c.ses.oda); return true;
      }
      case "sesSinyal": {
        if (!c.ses) throw hata("not_found", "Sesli sohbette değilsin");
        // Sel koruması: bağlantı kurulurken ağ adayları hızlı gelir, ama 10 saniyede 300'ü geçmez.
        const now = Date.now(); c.ses.sinyal = c.ses.sinyal.filter(t => now - t < 10000);
        if (c.ses.sinyal.length >= 300) throw hata("rate_limited", "Çok fazla bağlantı mesajı");
        c.ses.sinyal.push(now);
        const veri = m.veri, metin = JSON.stringify(veri ?? null);
        if (!veri || typeof veri !== "object" || metin.length > 20000) throw hata("invalid_argument", "Geçersiz bağlantı mesajı");
        const hedef = [...(odalar.get(c.ses.oda) || [])].find(o => o.peer === m.kime);
        if (!hedef || hedef === c || engelli(c, hedef)) return false; // ayrılmış ya da görünmeyen kişi: sessizce yok say
        hedef.sendRaw(`{"ev":"sesSinyal","oda":${JSON.stringify(c.ses.oda)},"kimden":${JSON.stringify(c.peer)},"by":${JSON.stringify(c.uid)},"veri":${metin}}`);
        return true;
      }
      case "sesIzle": {
        izlemeyiBirak(c);
        if (!m.oda) return true;
        const oda = String(m.oda);
        try { odaDenetle(c, oda); } catch (e) { return { uyeler: [] }; } // erişemediği odanın kimlerini görmez
        const s = izleyenler.get(oda) || new Set(); s.add(c); izleyenler.set(oda, s); c.sesIzlenen = oda;
        return { uyeler: [...(odalar.get(oda) || [])].filter(x => !engelli(c, x)).map(uyeOzet) };
      }
    }
  }

  // Yönetim paneli ve testler için: şu an hangi odada kaç kişi var.
  // Özel mesaj ve grup odalarının kimliği gösterilmez (kimin kiminle konuştuğu yöneticiyi ilgilendirmez).
  const durum = () => [...odalar].map(([oda, s]) => ({ oda: ARAMA.test(oda) ? oda.slice(0, oda.indexOf(":")) : oda, kisi: s.size }));

  return { OPS, op, kapandi, durum, RIZA_SURUM, ODA_SINIRI };
}

module.exports = { kurSesli, ODA_SINIRI, RIZA_SURUM };
