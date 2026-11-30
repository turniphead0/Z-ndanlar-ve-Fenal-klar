// Discord bağlantısı (webhook): bir FRP masasının DM'i Discord kanalının "Webhook URL"sini yapıştırır; sunucu
// o kanala zar sonuçlarını, oyuna katılanları ve DM'in "Oturum başlıyor" duyurularını gönderir.
// Bot barındırmak gerekmez, ücretsizdir; Discord tarafında yalnızca kanalın webhook'u açılır.
//
// Veri:
//   _sys/discord/<oyun>   { url, zar, katilim, dil, site, kuran, t, hata }   yalnızca sunucu okur ve yazar
//                         (adres gizlidir: bilen herkes o kanala yazabilir; oyunculara gösterilmez)
//
// Zarlar games/<oyun>/rolls/<atış> belgelerinden okunur (gizli DM zarları zaten oraya yazılmaz). Kısa sürede
// atılan zarlar tek mesajda toplanır (en çok 10 tane); Discord'un hız sınırına (429) uyulur.
"use strict";

const WEBHOOK = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/(\d{5,30})\/([A-Za-z0-9_-]{20,120})$/;
const GAME_ID = /^[A-Za-z0-9_-]{1,80}$/;
const SITE = /^https?:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?$/;
const TOPLA_MS = 2000;     // bu süre içinde atılan zarlar tek mesajda gider
const KUYRUK = 60;         // oyun başına bekleyen en çok olay (fazlası atılır)
const ESKI_MS = 2 * 60000; // bundan eski zar belgeleri (yedekten geri yükleme gibi) gönderilmez
const ELLE_ARA_MS = 8000;  // deneme ve duyuru düğmelerine basma aralığı
const RENK = { zar: 0x2f8f86, n20: 0x2e9e5b, n1: 0xc0392b, katilim: 0x4a6fb0, duyuru: 0xd4a017, test: 0x7a7a7a };

const hata = (code, message) => Object.assign(new Error(message), { code });
const tek = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const cok = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\r\n?/g, "\n").trim().slice(0, n);
// Discord'da @everyone, rol ve kişi anmaları allowed_mentions ile kapalı; yine de görünüşü bozulmasın diye kırılır.
const anmaKir = s => s.replace(/@(everyone|here)/g, "@​$1");
const maskele = url => { const m = WEBHOOK.exec(url || ""); return m ? `discord.com/api/webhooks/${m[1].slice(0, 4)}…/${m[2].slice(0, 4)}…` : ""; };

const METIN = {
  tr: {
    zar: (ad, etiket) => `🎲 ${ad}: ${etiket}`,
    katildi: ad => `🚪 ${ad} oyuna katıldı`,
    duyuru: oyun => `📣 Oturum başlıyor: ${oyun}`,
    duyuruMetin: "Masaya gelin, zarlar hazır!",
    masayaGit: "Masaya git",
    test: oyun => `✅ Zar Masası bağlandı: ${oyun}`,
    testMetin: "Bu kanala zar sonuçları ve oturum duyuruları düşecek.",
    biri: "Biri",
  },
  en: {
    zar: (ad, etiket) => `🎲 ${ad}: ${etiket}`,
    katildi: ad => `🚪 ${ad} joined the game`,
    duyuru: oyun => `📣 Session starting: ${oyun}`,
    duyuruMetin: "Come to the table, the dice are ready!",
    masayaGit: "Go to the table",
    test: oyun => `✅ Zar Masası connected: ${oyun}`,
    testMetin: "Dice results and session announcements will appear in this channel.",
    biri: "Someone",
  },
};

// Gerçek gönderici: Discord'a JSON gönderir. { ok, status, retryAfter (ms) } döner.
async function fetchGonderici(url, govde) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url + "?wait=false", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "ZarMasasi (https://github.com/turniphead0/z-ndanlar-ve-fenal-klar)" }, body: JSON.stringify(govde), signal: ctl.signal });
    let retryAfter = 0;
    if (r.status === 429) { const j = await r.json().catch(() => ({})); retryAfter = Math.ceil((+j.retry_after || +r.headers.get("retry-after") || 2) * 1000); }
    return { ok: r.ok, status: r.status, retryAfter };
  } finally { clearTimeout(t); }
}

// Discord API'sine JSON isteği: { ok, status, json }.
async function fetchSorgu(url, { method = "GET", headers = {}, body } = {}) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(url, { method, headers: { "User-Agent": "ZarMasasi (https://github.com/turniphead0/z-ndanlar-ve-fenal-klar)", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined, signal: ctl.signal });
    const json = await r.json().catch(() => null);
    return { ok: r.ok, status: r.status, json };
  } finally { clearTimeout(t); }
}

function kurDiscord({ store, roller = null, gonderici = fetchGonderici, sorgu = fetchSorgu, kapali = false, toplaMs = TOPLA_MS }) {
  const OPS = new Set(["discordAl", "discordKaydet", "discordSil", "discordTest", "discordDuyur"]);
  const yol = gid => "_sys/discord/" + gid;
  const ayar = gid => store.get(yol(gid)) || null;
  const adOf = (uid, dil) => { const u = uid && store.get("_sys/users/" + uid); return tek(u && (u.username || u.name), 60).replace(/^🤖\s*/, "🤖 ") || METIN[dil].biri; };
  const acik = o => Object.entries(o || {}).filter(([, v]) => v).map(([k]) => k);
  const uyeler = g => new Set([...acik(g.dms), ...acik(g.players)]);
  const dmMi = (g, uid) => !!(g && g.dms && g.dms[uid]);
  const yonetici = c => !!(roller && roller.admin && roller.admin(c));

  /* ---------------- Gönderme kuyruğu ---------------- */
  // oyun -> { olaylar: [embed], zamanlayici, gonderiyor, bekle (ms, hız sınırı) }
  const kuyruk = new Map();
  let kapandi = false;
  const durum = gid => { let k = kuyruk.get(gid); if (!k) { k = { olaylar: [], zamanlayici: null, gonderiyor: false, sonraki: 0 }; kuyruk.set(gid, k); } return k; };

  function ekle(gid, embed) {
    if (kapali || kapandi) return;
    const k = durum(gid);
    if (k.olaylar.length >= KUYRUK) return; // kanal boğulmasın
    k.olaylar.push(embed);
    planla(gid, toplaMs);
  }
  function planla(gid, ms) {
    const k = durum(gid);
    if (k.zamanlayici || k.gonderiyor) return;
    k.zamanlayici = setTimeout(() => { k.zamanlayici = null; bosalt(gid); }, Math.max(ms, k.sonraki - Date.now(), 0));
    if (k.zamanlayici.unref) k.zamanlayici.unref();
  }
  async function bosalt(gid) {
    const k = durum(gid), a = ayar(gid);
    if (!a || !a.url || a.hata) { kuyruk.delete(gid); return; }
    if (!k.olaylar.length) return;
    const parti = k.olaylar.splice(0, 10);
    k.gonderiyor = true;
    let r;
    try { r = await gonder(a.url, { embeds: parti }); } catch (e) { r = { ok: false, status: 0 }; }
    k.gonderiyor = false;
    if (r.status === 429) { k.olaylar.unshift(...parti); k.sonraki = Date.now() + (r.retryAfter || 2000); }
    else if (!r.ok) hataYaz(gid, r.status);
    if (k.olaylar.length && !kapandi) planla(gid, 1000);
    else if (!k.olaylar.length) kuyruk.delete(gid);
  }
  // Webhook silinmiş ya da adres bozuksa (401/403/404) gönderim durur; DM ayarlarda görür ve yeni adres yapıştırır.
  function hataYaz(gid, status) {
    if (![401, 403, 404].includes(status)) return;
    const a = ayar(gid); if (!a) return;
    store.set(yol(gid), { ...a, hata: status === 404 ? "silindi" : "izin" });
  }
  const gonder = (url, govde) => gonderici(url, { username: "Zar Masası", allowed_mentions: { parse: [] }, ...govde });

  /* ---------------- Mesajlar ---------------- */
  const oyunAdi = gid => { const g = store.get("games/" + gid); return tek(g && (g.name || g.ad), 100) || "Zar Masası"; };
  const masaLinki = (a, gid) => (a.site && SITE.test(a.site) ? `${a.site}/#${gid}` : "");
  function zarEmbed(gid, a, e) {
    const dil = a.dil, M = METIN[dil];
    const etiket = anmaKir(tek(e.label || e.expr || "Zar", 120));
    const toplam = anmaKir(tek(e.total, 40));
    const ayrinti = anmaKir(cok([e.expr ? tek(e.expr, 120) + " →" : "", tek(e.detail, 600)].filter(Boolean).join(" "), 900));
    const kritik = e.crit === "20" ? " · Doğal 20!" : e.crit === "1" ? " · Doğal 1" : "";
    const kritikEn = e.crit === "20" ? " · Natural 20!" : e.crit === "1" ? " · Natural 1" : "";
    return {
      title: M.zar(anmaKir(adOf(e.by, dil)), etiket).slice(0, 250),
      description: `**${toplam}**${dil === "en" ? kritikEn : kritik}\n${ayrinti}`.slice(0, 1500),
      color: e.crit === "20" ? RENK.n20 : e.crit === "1" ? RENK.n1 : RENK.zar,
      footer: { text: oyunAdi(gid) },
      timestamp: new Date(+e.t || Date.now()).toISOString(),
    };
  }

  /* ---------------- Masadaki olayları izle ---------------- */
  const bilinen = new Map(); // oyun -> üye kümesi (yalnızca Discord'a bağlı oyunlar)
  for (const p of store.paths("_sys/discord")) { const gid = p.slice(13), g = store.get("games/" + gid); if (g) bilinen.set(gid, uyeler(g)); }
  const ZAR_YOLU = /^games\/([A-Za-z0-9_-]{1,80})\/rolls\/[^/]+$/, OYUN_YOLU = /^games\/([A-Za-z0-9_-]{1,80})$/;
  store.listeners.add((type, p, data) => {
    let m;
    if (type === "added" && (m = ZAR_YOLU.exec(p))) {
      const gid = m[1], a = ayar(gid);
      if (!a || !a.url || a.hata || a.zar === false || !data || data.secret || data.kaynak === "discord") return; // Discord'dan atılan zarın yanıtı zaten orada
      if (Math.abs(Date.now() - (+data.t || 0)) > ESKI_MS) return; // eski atış (geri yükleme, kopyalama)
      ekle(gid, zarEmbed(gid, a, data));
      return;
    }
    if ((m = OYUN_YOLU.exec(p))) {
      const gid = m[1];
      if (type === "removed") { bilinen.delete(gid); kuyruk.delete(gid); store.delete(yol(gid)); return; }
      const a = ayar(gid); if (!a) return;
      const simdi = uyeler(data || {}), once = bilinen.get(gid);
      bilinen.set(gid, simdi);
      if (!once || a.katilim === false || !a.url || a.hata) return;
      for (const uid of simdi) if (!once.has(uid)) ekle(gid, { title: METIN[a.dil].katildi(anmaKir(adOf(uid, a.dil))).slice(0, 250), color: RENK.katilim, footer: { text: oyunAdi(gid) }, timestamp: new Date().toISOString() });
    }
  });

  /* ---------------- İşlemler (yalnızca oyunun DM'i) ---------------- */
  const sonElle = new Map(); // oyun -> son deneme/duyuru zamanı
  function oyunAl(c, m, dmGerek = true) {
    const gid = String(m.game || ""), g = GAME_ID.test(gid) && store.get("games/" + gid);
    if (!g) throw hata("not_found", "Böyle bir oyun yok");
    const uye = dmMi(g, c.uid) || !!(g.players && g.players[c.uid]);
    if (dmGerek && !dmMi(g, c.uid)) throw hata("permission_denied", "Discord bağlantısını yalnızca oyunun DM'i değiştirebilir");
    if (!uye && !yonetici(c)) throw hata("permission_denied", "Bu oyunda değilsin");
    return [gid, g];
  }
  // Discord içindeki komutlar (server/discord-komut.js) açıksa: kanal biliniyor mu, uygulamayı ekleme bağlantısı.
  const komut = () => (api.komutBilgisi ? api.komutBilgisi() : null);
  const disari = (a, dm) => {
    if (!a) return { bagli: false, kapali };
    const k = komut(), komutlar = k ? { komutlar: !!a.kanal, ...(dm ? { davet: k.davet } : {}) } : {};
    return dm
      ? { bagli: true, kapali, adres: maskele(a.url), zar: a.zar !== false, katilim: a.katilim !== false, dil: a.dil, hata: a.hata || null, t: a.t || 0, ...komutlar }
      : { bagli: true, kapali, zar: a.zar !== false, katilim: a.katilim !== false, ...komutlar };
  };

  /* ---------------- Webhook'un kanalı ---------------- */
  // Discord komutları hangi kanaldan geldiğini söyler; o kanalı hangi oyunun kullandığını bilmek için webhook'un
  // kanalını Discord'a sorarız (webhook adresi kendi kimliğini taşıdığı için ek izin gerekmez).
  async function kanalOgren(gid) {
    const a = ayar(gid), m = a && WEBHOOK.exec(a.url || "");
    if (!m || kapali) return null;
    const r = await sorgu(`https://discord.com/api/v10/webhooks/${m[1]}/${m[2]}`).catch(() => null);
    const b = ayar(gid);
    if (!r || !r.ok || !r.json || !r.json.channel_id || !b || b.url !== a.url) return null;
    store.set(yol(gid), { ...b, kanal: String(r.json.channel_id), sunucu: r.json.guild_id ? String(r.json.guild_id) : null });
    return String(r.json.channel_id);
  }
  // Bu kanalı kullanan oyun (aynı kanala birden çok oyun bağlıysa en son bağlanan).
  function kanaldanOyun(kanal) {
    let en = null;
    for (const p of store.paths("_sys/discord")) {
      const a = store.get(p); if (!a || a.kanal !== String(kanal)) continue;
      const gid = p.slice(13); if (!store.get("games/" + gid)) continue;
      if (!en || (a.t || 0) > (en.a.t || 0)) en = { gid, a };
    }
    return en;
  }
  const baslangic = setTimeout(async () => {
    for (const p of store.paths("_sys/discord")) { const a = store.get(p); if (a && a.url && !a.kanal && !a.hata) await kanalOgren(p.slice(13)).catch(() => {}); }
  }, 3000);
  if (baslangic.unref) baslangic.unref();
  function elleSinir(gid, tur) {
    const k = gid + ":" + tur, t = sonElle.get(k) || 0;
    if (Date.now() - t < ELLE_ARA_MS) throw hata("resource_exhausted", "Biraz bekle, az önce gönderildi");
    sonElle.set(k, Date.now());
    if (sonElle.size > 2000) sonElle.clear();
  }
  async function elleGonder(gid, a, govde) {
    if (kapali) throw hata("failed_precondition", "Discord bağlantısı bu sunucuda kapalı");
    let r; try { r = await gonder(a.url, govde); } catch (e) { r = { ok: false, status: 0 }; }
    if (r.ok) { if (a.hata) store.set(yol(gid), { ...a, hata: null }); return true; }
    hataYaz(gid, r.status);
    if (r.status === 404) throw hata("not_found", "Discord bu webhook'u bulamadı. Kanalda silinmiş olabilir; yeni bir Webhook URL'si yapıştır.");
    if (r.status === 429) throw hata("resource_exhausted", "Discord şu an çok fazla mesaj aldı, birazdan yeniden dene");
    throw hata("unavailable", "Discord'a ulaşılamadı" + (r.status ? ` (${r.status})` : ""));
  }

  async function op(c, m) {
    switch (m.op) {
      case "discordAl": {
        const [gid, g] = oyunAl(c, m, false);
        return disari(ayar(gid), dmMi(g, c.uid));
      }
      case "discordKaydet": {
        const [gid, g] = oyunAl(c, m);
        const once = ayar(gid);
        let url = once && once.url;
        if (m.url != null && String(m.url).trim()) {
          url = String(m.url).trim().replace(/\?.*$/, "");
          if (!WEBHOOK.test(url)) throw hata("invalid_argument", "Bu bir Discord Webhook URL'si değil. Discord'da kanal ayarları → Entegrasyonlar → Webhook'lar bölümünden kopyala.");
        }
        if (!url) throw hata("invalid_argument", "Önce Discord'daki Webhook URL'sini yapıştır");
        const site = tek(m.site, 200).replace(/\/+$/, "");
        const yeni = {
          url,
          zar: m.zar != null ? m.zar !== false : (once ? once.zar !== false : true),
          katilim: m.katilim != null ? m.katilim !== false : (once ? once.katilim !== false : true),
          dil: m.dil === "en" ? "en" : m.dil === "tr" ? "tr" : (once && once.dil) || "tr",
          site: SITE.test(site) ? site : (once && once.site) || "",
          kuran: (once && url === once.url && once.kuran) || c.uid,
          t: url === (once && once.url) ? once.t : Date.now(),
          hata: url === (once && once.url) ? once.hata || null : null,
        };
        if (once && url === once.url && once.kanal) { yeni.kanal = once.kanal; yeni.sunucu = once.sunucu || null; }
        store.set(yol(gid), yeni);
        if (!bilinen.has(gid)) bilinen.set(gid, uyeler(g));
        if (!yeni.kanal) await kanalOgren(gid).catch(() => null);
        return disari(ayar(gid), true);
      }
      case "discordSil": {
        const [gid] = oyunAl(c, m);
        store.delete(yol(gid)); bilinen.delete(gid); kuyruk.delete(gid);
        return disari(null, true);
      }
      case "discordTest": {
        const [gid] = oyunAl(c, m), a = ayar(gid);
        if (!a) throw hata("failed_precondition", "Bu oyun Discord'a bağlı değil");
        elleSinir(gid, "test");
        const M = METIN[a.dil], link = masaLinki(a, gid);
        await elleGonder(gid, a, { embeds: [{ title: M.test(oyunAdi(gid)).slice(0, 250), description: M.testMetin + (link ? `\n[${M.masayaGit}](${link})` : ""), color: RENK.test }] });
        if (!(ayar(gid) || {}).kanal) await kanalOgren(gid).catch(() => null);
        return disari(ayar(gid), true);
      }
      case "discordDuyur": {
        const [gid] = oyunAl(c, m), a = ayar(gid);
        if (!a) throw hata("failed_precondition", "Bu oyun Discord'a bağlı değil");
        elleSinir(gid, "duyuru");
        const M = METIN[a.dil], link = masaLinki(a, gid);
        const metin = anmaKir(cok(m.metin, 1000)) || M.duyuruMetin;
        const govde = { embeds: [{ title: M.duyuru(oyunAdi(gid)).slice(0, 250), description: metin + (link ? `\n\n**[${M.masayaGit}](${link})**` : ""), color: RENK.duyuru, ...(link ? { url: link } : {}), footer: { text: adOf(c.uid, a.dil) }, timestamp: new Date().toISOString() }] };
        // Kanaldakilere haber: DM isterse @here (yalnızca bu duyuruda izin verilir).
        if (m.herkes) { govde.content = "@here"; govde.allowed_mentions = { parse: ["everyone"] }; }
        await elleGonder(gid, a, govde);
        return true;
      }
    }
    throw hata("unknown_op", "Bilinmeyen işlem");
  }

  function kapat() { kapandi = true; clearTimeout(baslangic); for (const k of kuyruk.values()) if (k.zamanlayici) clearTimeout(k.zamanlayici); kuyruk.clear(); }

  const api = { OPS, op, kapat, ayar, kanaldanOyun, kanalOgren, oyunAdi, adOf, komutBilgisi: null };
  return api;
}

module.exports = { kurDiscord, fetchSorgu, WEBHOOK, maskele, METIN };
