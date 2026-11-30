// Discord içinden komutlar: /zar, /masa, /karakter, /kimler, /yardim.
//
// Ayrı bir bot sunucusu yoktur. Sunucu sahibi Discord Developer Portal'da bir uygulama açar ve "Interactions
// Endpoint URL" olarak https://<alan-adı>/api/discord yazar. Discord her komutu imzalı bir HTTP isteğiyle buraya
// gönderir; sunucu imzayı uygulamanın açık anahtarıyla doğrular ve hemen yanıtlar. Komut hangi kanaldan geldiyse
// o kanalın webhook'unu kullanan oyun (server/discord.js) için çalışır.
//
// Ortam değişkenleri:
//   ZM_DISCORD_UYGULAMA      uygulama kimliği (Application ID)
//   ZM_DISCORD_ACIK_ANAHTAR  açık anahtar (Public Key): istekleri doğrulamak için
//   ZM_DISCORD_TOKEN         bot token'ı: yalnızca komutların listesini Discord'a kaydetmek için (gizli tutulmalı)
"use strict";
const crypto = require("crypto");
const { zarAt } = require("./botlar");

const ED25519_DER = Buffer.from("302a300506032b6570032100", "hex");
const tek = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
const anmaKir = s => String(s).replace(/@(everyone|here)/g, "@​$1");
const ARA = s => tek(s, 80).toLocaleLowerCase("tr");
const EPHEMERAL = 64;
const RENK = { zar: 0x2f8f86, n20: 0x2e9e5b, n1: 0xc0392b, bilgi: 0x4a6fb0 };

// Discord'a kaydedilen komutlar (Türkçe adlar; İngilizce Discord kullananlara İngilizce görünür).
const KOMUTLAR = [
  { name: "zar", name_localizations: { "en-US": "roll", "en-GB": "roll" }, description: "Zar at; sonuç masanın zar geçmişine de düşer", description_localizations: { "en-US": "Roll dice; the result also goes to the table's roll log", "en-GB": "Roll dice; the result also goes to the table's roll log" }, type: 1,
    options: [
      { type: 3, name: "ifade", name_localizations: { "en-US": "dice", "en-GB": "dice" }, description: "Örn. 1d20+5, 2d6, 4d6kh3, 2d20kh1 (avantaj)", description_localizations: { "en-US": "E.g. 1d20+5, 2d6, 4d6kh3, 2d20kh1 (advantage)", "en-GB": "E.g. 1d20+5, 2d6, 4d6kh3, 2d20kh1 (advantage)" }, required: true, max_length: 60 },
      { type: 3, name: "neden", name_localizations: { "en-US": "reason", "en-GB": "reason" }, description: "Ne için? (örn. Algı)", description_localizations: { "en-US": "What for? (e.g. Perception)", "en-GB": "What for? (e.g. Perception)" }, required: false, max_length: 60 },
    ] },
  { name: "masa", name_localizations: { "en-US": "table", "en-GB": "table" }, description: "Bu kanala bağlı oyunun bağlantısı ve kimlerin oynadığı", description_localizations: { "en-US": "Link to the game connected to this channel, and who plays", "en-GB": "Link to the game connected to this channel, and who plays" }, type: 1 },
  { name: "karakter", name_localizations: { "en-US": "character", "en-GB": "character" }, description: "Karakterin kısa özeti (can, ZS, seviye)", description_localizations: { "en-US": "Short character summary (HP, AC, level)", "en-GB": "Short character summary (HP, AC, level)" }, type: 1,
    options: [{ type: 3, name: "ad", name_localizations: { "en-US": "name", "en-GB": "name" }, description: "Karakterin adı (boş bırakırsan hepsi listelenir)", description_localizations: { "en-US": "Character name (leave empty to list all)", "en-GB": "Character name (leave empty to list all)" }, required: false, max_length: 60 }] },
  { name: "kimler", name_localizations: { "en-US": "who", "en-GB": "who" }, description: "Şu an masada kimler çevrimiçi", description_localizations: { "en-US": "Who is online at the table right now", "en-GB": "Who is online at the table right now" }, type: 1 },
  { name: "yardim", name_localizations: { "en-US": "help", "en-GB": "help" }, description: "Zar Masası komutları", description_localizations: { "en-US": "Zar Masası commands", "en-GB": "Zar Masası commands" }, type: 1 },
];

const M = {
  tr: {
    bagliDegil: "Bu kanal bir Zar Masası oyununa bağlı değil. Oyunun DM'i, Zar Masası'nda **Oyun → Discord** bölümüne bu kanalın webhook adresini yapıştırmalı.",
    oyunYok: "Bu kanala bağlı oyun artık yok.",
    zar: (ad, etiket) => `🎲 ${ad}: ${etiket}`,
    zarHata: m => `Zar atılamadı: ${m}. Örnek: \`1d20+5\`, \`2d6\`, \`4d6kh3\``,
    n20: " · Doğal 20!", n1: " · Doğal 1",
    masa: "Masaya git", dm: "DM", oyuncular: "Oyuncular", yok: "yok", baglanti: "Bağlantı",
    kimlerBaslik: oyun => `Şu an masada: ${oyun}`, kimseYok: "Şu an masada kimse yok.",
    karakterYok: "Bu oyunda henüz karakter yok.", bulunamadi: ad => `"${ad}" adında bir karakter bulunamadı.`,
    can: "Can", zs: "ZS", seviye: "Seviye", sinif: "Sınıf", oyuncu: "Oyuncu", karakterler: "Karakterler",
    yardimBaslik: "Zar Masası komutları",
    yardim: "`/zar 1d20+5 [neden]`: zar at; sonuç masadaki zar geçmişine de düşer\n`/masa`: oyunun bağlantısı ve kimlerin oynadığı\n`/karakter [ad]`: karakter özeti (can, ZS, seviye)\n`/kimler`: şu an masada kimler var\n\nZar kalıpları: `1d20+5`, `2d6+1d4`, `4d6kh3` (en yüksek 3), `2d20kh1` (avantaj), `2d20kl1` (dezavantaj), `d%`",
    biri: "Biri",
  },
  en: {
    bagliDegil: "This channel isn't connected to a Zar Masası game. The game's DM should paste this channel's webhook URL into **Game → Discord** in Zar Masası.",
    oyunYok: "The game connected to this channel no longer exists.",
    zar: (ad, etiket) => `🎲 ${ad}: ${etiket}`,
    zarHata: m => `Couldn't roll: ${m}. Examples: \`1d20+5\`, \`2d6\`, \`4d6kh3\``,
    n20: " · Natural 20!", n1: " · Natural 1",
    masa: "Go to the table", dm: "DM", oyuncular: "Players", yok: "none", baglanti: "Link",
    kimlerBaslik: oyun => `At the table now: ${oyun}`, kimseYok: "Nobody is at the table right now.",
    karakterYok: "This game has no characters yet.", bulunamadi: ad => `No character named "${ad}".`,
    can: "HP", zs: "AC", seviye: "Level", sinif: "Class", oyuncu: "Player", karakterler: "Characters",
    yardimBaslik: "Zar Masası commands",
    yardim: "`/roll 1d20+5 [reason]`: roll dice; the result also goes to the table's roll log\n`/table`: game link and who plays\n`/character [name]`: character summary (HP, AC, level)\n`/who`: who is at the table right now\n\nDice: `1d20+5`, `2d6+1d4`, `4d6kh3` (keep highest 3), `2d20kh1` (advantage), `2d20kl1` (disadvantage), `d%`",
    biri: "Someone",
  },
};

function acikAnahtarNesnesi(hex) {
  if (!/^[0-9a-f]{64}$/i.test(String(hex || ""))) return null;
  try { return crypto.createPublicKey({ key: Buffer.concat([ED25519_DER, Buffer.from(hex, "hex")]), format: "der", type: "spki" }); } catch (e) { return null; }
}

function kurDiscordKomut({ store, conns, discord, uygulama = "", acikAnahtar = "", token = "", sorgu, kapali = false }) {
  uygulama = String(uygulama || "").trim(); token = String(token || "").trim();
  const anahtar = acikAnahtarNesnesi(String(acikAnahtar || "").trim());
  const acik = !kapali && /^\d{5,30}$/.test(uygulama) && !!anahtar;
  if (String(acikAnahtar || "").trim() && !anahtar) console.warn("[discord] ZM_DISCORD_ACIK_ANAHTAR geçersiz (64 karakterlik onaltılık olmalı); Discord komutları kapalı.");
  const davet = acik ? `https://discord.com/oauth2/authorize?client_id=${uygulama}&scope=applications.commands` : "";
  if (acik) discord.komutBilgisi = () => ({ davet });

  /* ---------------- Komutları Discord'a kaydet ---------------- */
  // Liste değişmediyse yeniden göndermez (her açılışta Discord'u yormamak için).
  async function kaydet() {
    if (!acik || !token) return { ok: false, neden: "token yok" };
    const ozet = crypto.createHash("sha256").update(uygulama + JSON.stringify(KOMUTLAR)).digest("hex");
    const k = store.get("_sys/config/discordKomut");
    if (k && k.ozet === ozet) return { ok: true, ayni: true };
    const r = await sorgu(`https://discord.com/api/v10/applications/${uygulama}/commands`, { method: "PUT", headers: { Authorization: "Bot " + token }, body: KOMUTLAR }).catch(e => ({ ok: false, status: 0, json: { message: e.message } }));
    if (r.ok) { store.set("_sys/config/discordKomut", { ozet, t: Date.now() }); console.log("[discord] Komutlar Discord'a kaydedildi."); }
    else console.warn(`[discord] Komutlar kaydedilemedi (${r.status}): ${(r.json && r.json.message) || ""}. ZM_DISCORD_TOKEN doğru mu?`);
    return { ok: !!r.ok, status: r.status };
  }

  /* ---------------- Komutlar ---------------- */
  const yanit = (icerik, gizli) => ({ type: 4, data: { ...icerik, allowed_mentions: { parse: [] }, ...(gizli ? { flags: EPHEMERAL } : {}) } });
  const secenek = (d, ad) => { const o = (d.options || []).find(x => x.name === ad); return o ? o.value : undefined; };
  const kisiAdi = i => { const u = (i.member && i.member.user) || i.user || {}; return tek((i.member && i.member.nick) || u.global_name || u.username, 40) || null; };
  const masaLinki = a => (a.site ? `${a.site}/#` : "");

  function zar(i, d, gid, a, L) {
    const ifade = tek(secenek(d, "ifade"), 60), neden = tek(secenek(d, "neden"), 60);
    let r;
    try { r = zarAt(ifade); } catch (e) { return yanit({ content: L.zarHata(e.message) }, true); }
    const ad = kisiAdi(i) || L.biri, t = Date.now();
    const etiket = neden || r.ifade;
    // Masanın zar geçmişine de yaz (by yok: Discord'daki kişi bir Zar Masası hesabı değil).
    const entry = { id: "l" + t.toString(36) + crypto.randomBytes(3).toString("hex"), t, label: `${ad} (Discord) · ${etiket}`.slice(0, 120), expr: r.ifade, total: r.toplam, detail: r.detay, crit: r.kritik, by: null, kaynak: "discord" };
    store.set(`games/${gid}/rolls/${entry.id}`, entry);
    return yanit({ embeds: [{
      title: L.zar(anmaKir(ad), anmaKir(etiket)).slice(0, 250),
      description: `**${r.toplam}**${r.kritik === "20" ? L.n20 : r.kritik === "1" ? L.n1 : ""}\n${anmaKir(r.ifade)} → ${anmaKir(r.detay)}`.slice(0, 1500),
      color: r.kritik === "20" ? RENK.n20 : r.kritik === "1" ? RENK.n1 : RENK.zar,
      footer: { text: discord.oyunAdi(gid) },
    }] });
  }

  function masa(gid, a, L) {
    const g = store.get("games/" + gid) || {};
    const ad = uid => anmaKir(discord.adOf(uid, a.dil || "tr"));
    const acikl = o => Object.entries(o || {}).filter(([, v]) => v).map(([k]) => k);
    const dms = acikl(g.dms), oy = acikl(g.players).filter(u => !(g.dms && g.dms[u]));
    const link = masaLinki(a) && masaLinki(a) + gid;
    return yanit({ embeds: [{
      title: discord.oyunAdi(gid), ...(link ? { url: link } : {}),
      description: [tek(g.desc, 300), link ? `**[${L.masa}](${link})**` : ""].filter(Boolean).join("\n\n") || undefined,
      color: RENK.bilgi,
      fields: [{ name: L.dm, value: dms.map(ad).join(", ") || L.yok, inline: true }, { name: L.oyuncular, value: oy.map(ad).join(", ").slice(0, 1000) || L.yok, inline: true }],
    }] });
  }

  function kimler(gid, a, L) {
    const kim = new Set();
    for (const c of conns) if (c.uid && c.presence && c.presence.g === gid) kim.add(c.uid);
    const adlar = [...kim].map(u => anmaKir(discord.adOf(u, a.dil || "tr")));
    return yanit({ embeds: [{ title: L.kimlerBaslik(discord.oyunAdi(gid)).slice(0, 250), description: adlar.length ? adlar.map(x => "🟢 " + x).join("\n") : L.kimseYok, color: RENK.bilgi }] });
  }

  function karakter(d, gid, a, L) {
    const chars = store.list(`games/${gid}/chars`).map(x => x.data).filter(c => c && !c.removed);
    if (!chars.length) return yanit({ content: L.karakterYok }, true);
    const sayi = v => (v === undefined || v === null || v === "" ? null : tek(v, 12));
    const can = c => { const h = sayi(c.hp), m = sayi(c.hpMax); return h !== null ? (m !== null ? `${h}/${m}` : h) : null; };
    const aranan = ARA(secenek(d, "ad") || "");
    if (!aranan) {
      const satir = chars.slice(0, 25).map(c => `**${anmaKir(tek(c.name, 60) || "?")}**${can(c) ? ` · ${L.can} ${can(c)}` : ""}${sayi(c.ac) !== null ? ` · ${L.zs} ${sayi(c.ac)}` : ""}`);
      return yanit({ embeds: [{ title: `${L.karakterler}: ${discord.oyunAdi(gid)}`.slice(0, 250), description: satir.join("\n").slice(0, 3500), color: RENK.bilgi }] });
    }
    const c = chars.find(x => ARA(x.name) === aranan) || chars.find(x => ARA(x.name).startsWith(aranan)) || chars.find(x => ARA(x.name).includes(aranan));
    if (!c) return yanit({ content: L.bulunamadi(anmaKir(tek(secenek(d, "ad"), 60))) }, true);
    const alan = [];
    if (can(c)) alan.push({ name: L.can, value: can(c) + (+c.hpTemp ? ` (+${tek(c.hpTemp, 6)})` : ""), inline: true });
    if (sayi(c.ac) !== null) alan.push({ name: L.zs, value: sayi(c.ac), inline: true });
    if (sayi(c.level) !== null) alan.push({ name: L.seviye, value: sayi(c.level), inline: true });
    if (tek(c.cls, 80)) alan.push({ name: L.sinif, value: anmaKir(tek(c.cls, 80)), inline: true });
    if (c.owner) alan.push({ name: L.oyuncu, value: anmaKir(discord.adOf(c.owner, a.dil || "tr")), inline: true });
    const alt = [tek(c.race, 60), tek(c.bg, 60)].filter(Boolean).join(" · ");
    return yanit({ embeds: [{ title: anmaKir(tek(c.name, 100) || "?"), description: alt ? anmaKir(alt) : undefined, fields: alan, color: RENK.bilgi, footer: { text: discord.oyunAdi(gid) } }] });
  }

  function etkilesim(i) {
    if (i.type === 1) return { type: 1 }; // PING: Discord adresi doğruluyor
    if (i.type !== 2 || !i.data) return yanit({ content: "?" }, true);
    const L = M[String(i.locale || "").startsWith("tr") ? "tr" : (String(i.locale || "") ? "en" : "tr")];
    const d = i.data;
    if (d.name === "yardim") return yanit({ embeds: [{ title: L.yardimBaslik, description: L.yardim, color: RENK.bilgi }] }, true);
    const bul = i.channel_id && discord.kanaldanOyun(i.channel_id);
    if (!bul) return yanit({ content: L.bagliDegil }, true);
    const { gid, a } = bul;
    if (!store.get("games/" + gid)) return yanit({ content: L.oyunYok }, true);
    switch (d.name) {
      case "zar": return zar(i, d, gid, a, L);
      case "masa": return masa(gid, a, L);
      case "kimler": return kimler(gid, a, L);
      case "karakter": return karakter(d, gid, a, L);
    }
    return yanit({ content: L.yardim }, true);
  }

  /* ---------------- HTTP: POST /api/discord ---------------- */
  function http(req, res, p, send) {
    if (p !== "/api/discord") return false;
    if (req.method !== "POST") { send(res, 405, { code: "method_not_allowed" }); return true; }
    if (!acik) { send(res, 404, { code: "not_found", message: "Discord komutları bu sunucuda kapalı" }); return true; }
    const parca = []; let boy = 0, kes = false;
    req.on("data", c => { if (kes) return; boy += c.length; if (boy > 64 * 1024) { kes = true; send(res, 413, { code: "too_large" }); req.destroy(); } else parca.push(c); });
    req.on("end", () => {
      if (kes) return;
      const govde = Buffer.concat(parca);
      const imza = String(req.headers["x-signature-ed25519"] || ""), zaman = String(req.headers["x-signature-timestamp"] || "");
      let gecerli = false;
      try { gecerli = /^[0-9a-f]{128}$/i.test(imza) && !!zaman && crypto.verify(null, Buffer.concat([Buffer.from(zaman), govde]), anahtar, Buffer.from(imza, "hex")); } catch (e) { gecerli = false; }
      if (!gecerli) return send(res, 401, { code: "unauthorized", message: "invalid request signature" });
      let i; try { i = JSON.parse(govde.toString("utf8")); } catch (e) { return send(res, 400, { code: "bad_request" }); }
      if (String(i.application_id || uygulama) !== uygulama) return send(res, 401, { code: "unauthorized" });
      let cevap;
      try { cevap = etkilesim(i); } catch (e) { console.error("[discord komut]", e); cevap = yanit({ content: "⚠️" }, true); }
      send(res, 200, cevap);
    });
    return true;
  }

  return { acik, davet, kaydet, http, etkilesim, KOMUTLAR };
}

module.exports = { kurDiscordKomut, KOMUTLAR };
