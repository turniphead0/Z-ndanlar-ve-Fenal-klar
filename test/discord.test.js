// Discord webhook: DM bağlar; zarlar, katılanlar ve duyurular kanala gider; oyuncu adresi göremez.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), os = require("os"), path = require("path");
const WebSocket = require("ws");
const { createServer } = require("../server");
const { WEBHOOK, maskele } = require("../server/discord");

function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`); let n = 0; const wait = new Map();
  ws.on("message", raw => { const m = JSON.parse(raw); if (m.ev) return; const w = wait.get(m.re); if (!w) return; wait.delete(m.re); m.error ? w.rej(Object.assign(new Error(m.error.message), m.error)) : w.res(m.result); });
  const call = (op, a) => new Promise((res, rej) => { const id = ++n; wait.set(id, { res, rej }); ws.send(JSON.stringify({ id, op, ...a })); });
  return { ws, call, opened: new Promise(r => ws.once("open", r)) };
}
const post = async (port, p, body) => (await fetch(`http://127.0.0.1:${port}${p}`, { method: "POST", body: JSON.stringify(body) })).json();
const bekle = (f, ms = 3000) => new Promise((res, rej) => { const t0 = Date.now(); const i = setInterval(() => { let v; try { v = f(); } catch (e) {} if (v) { clearInterval(i); res(v); } else if (Date.now() - t0 > ms) { clearInterval(i); rej(new Error("zaman aşımı")); } }, 10); });
const URL1 = "https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_ABCDEF-123";

async function kur(cevap = () => ({ ok: true, status: 204 }), ek = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  const giden = [], sorgular = [];
  // Discord API taklidi: webhook'un kanalını sorunca kanal kimliği, komut kaydında 200 döner.
  const discordSorgu = async (url, o = {}) => { sorgular.push({ url, ...o }); const m = /webhooks\/(\d+)\//.exec(url); return m ? { ok: true, status: 200, json: { channel_id: "k" + m[1], guild_id: "s1" } } : { ok: true, status: 200, json: [] }; };
  const srv = createServer({ dataDir: dir, hesap: "zorunlu", discordToplaMs: 20, discordSorgu, discordGonder: async (url, govde) => { giden.push({ url, govde }); return cevap(url, govde); }, ...ek });
  const port = await srv.listen(0, "127.0.0.1");
  const acik = [];
  const gir = async ad => { const r = await post(port, "/api/hesap/kayit", { kullanici: ad, sifre: "ejderha42x" }); const c = client(port); await c.opened; acik.push(c); c.me = (await c.call("hello", { userId: r.userId, secret: r.secret })).me; return c; };
  const bitir = async () => { for (const c of acik) c.ws.close(); await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { srv, port, giden, sorgular, gir, bitir };
}

test("webhook adresi denetimi ve maskeleme", () => {
  assert.ok(WEBHOOK.test(URL1));
  assert.ok(WEBHOOK.test(URL1.replace("discord.com", "canary.discord.com")));
  assert.ok(!WEBHOOK.test("https://evil.example/api/webhooks/1234567/abcdefghijklmnopqrstuvwxyz"));
  assert.ok(!WEBHOOK.test("http://discord.com/api/webhooks/123456789/abcdefghijklmnopqrstuvwxyz"));
  assert.ok(!maskele(URL1).includes("abcdefghij"));
});

test("DM bağlar, zarlar ve katılanlar kanala gider, oyuncu adresi göremez", async () => {
  const t = await kur();
  try {
    const dm = await t.gir("Cal"), oy = await t.gir("Ayse"), yabanci = await t.gir("Mert");
    await dm.call("set", { path: "games/g1", data: { name: "Ejder Mağarası", dms: { [dm.me.id]: true }, players: { [oy.me.id]: { joined: 1, charId: null } } } });

    await assert.rejects(oy.call("discordKaydet", { game: "g1", url: URL1 }), { code: "permission_denied" });
    await assert.rejects(dm.call("discordKaydet", { game: "g1", url: "https://example.com/x" }), { code: "invalid_argument" });
    await assert.rejects(yabanci.call("discordAl", { game: "g1" }), { code: "permission_denied" });

    const r = await dm.call("discordKaydet", { game: "g1", url: URL1 + "?wait=true", site: "https://zarmasasi.space/", dil: "tr" });
    assert.equal(r.bagli, true); assert.ok(!JSON.stringify(r).includes("abcdefghij"));
    const o = await oy.call("discordAl", { game: "g1" });
    assert.deepStrictEqual(o, { bagli: true, kapali: false, zar: true, katilim: true });

    // Deneme mesajı: masa bağlantısı içerir; hemen ikinci deneme sınırlanır.
    await dm.call("discordTest", { game: "g1" });
    assert.equal(t.giden.length, 1); assert.equal(t.giden[0].url, URL1);
    assert.match(t.giden[0].govde.embeds[0].description, /https:\/\/zarmasasi\.space\/#g1/);
    assert.deepStrictEqual(t.giden[0].govde.allowed_mentions, { parse: [] });
    await assert.rejects(dm.call("discordTest", { game: "g1" }), { code: "resource_exhausted" });

    // Oyuncunun zarları tek mesajda toplanır; gizli ve eski atışlar gitmez.
    const now = Date.now();
    await oy.call("set", { path: "games/g1/rolls/l1", data: { id: "l1", t: now, label: "Algı @everyone", expr: "1d20+4", total: 17, detail: "[13] +4", crit: null, by: oy.me.id } });
    await oy.call("set", { path: "games/g1/rolls/l2", data: { id: "l2", t: now, label: "Saldırı", expr: "1d20", total: 20, detail: "[20]", crit: "20", by: oy.me.id } });
    await dm.call("set", { path: "games/g1/rolls/l3", data: { id: "l3", t: now, label: "Gizli", total: 3, secret: true, by: dm.me.id } });
    await oy.call("set", { path: "games/g1/rolls/l4", data: { id: "l4", t: now - 3600e3, label: "Eski", total: 1, by: oy.me.id } });
    await bekle(() => t.giden.length === 2);
    await new Promise(r => setTimeout(r, 80));
    assert.equal(t.giden.length, 2);
    const em = t.giden[1].govde.embeds;
    assert.equal(em.length, 2);
    assert.equal(em[0].title, "🎲 Ayse: Algı @​everyone");
    assert.match(em[0].description, /\*\*17\*\*/);
    assert.match(em[1].description, /Doğal 20/);
    assert.equal(em[0].footer.text, "Ejder Mağarası");

    // Yeni katılan duyurulur; ayar kapatılınca duyurulmaz.
    await dm.call("update", { path: "games/g1", data: { players: { [yabanci.me.id]: { joined: 2, charId: null } } } });
    await bekle(() => t.giden.length === 3);
    assert.match(t.giden[2].govde.embeds[0].title, /Mert oyuna katıldı/);

    // Zar gönderimini kapat: zar gitmez.
    await dm.call("discordKaydet", { game: "g1", zar: false });
    await oy.call("set", { path: "games/g1/rolls/l5", data: { id: "l5", t: Date.now(), label: "x", total: 2, by: oy.me.id } });
    await new Promise(r => setTimeout(r, 80));
    assert.equal(t.giden.length, 3);

    // Duyuru (@here isteğe bağlı).
    await dm.call("discordDuyur", { game: "g1", metin: "Bu akşam 21:00", herkes: true });
    const d = t.giden[3].govde;
    assert.equal(d.content, "@here"); assert.deepStrictEqual(d.allowed_mentions, { parse: ["everyone"] });
    assert.match(d.embeds[0].title, /Oturum başlıyor: Ejder Mağarası/);
    assert.match(d.embeds[0].description, /Bu akşam 21:00/);

    // Kaldır.
    await dm.call("discordSil", { game: "g1" });
    assert.equal(t.srv.store.get("_sys/discord/g1"), undefined);
    assert.equal((await oy.call("discordAl", { game: "g1" })).bagli, false);
  } finally { await t.bitir(); }
});

test("silinen webhook gönderimi durdurur, oyun silinince ayar da silinir", async () => {
  let durum = 404;
  const t = await kur(() => ({ ok: durum < 300, status: durum }));
  try {
    const dm = await t.gir("Cal");
    await dm.call("set", { path: "games/g2", data: { name: "M", dms: { [dm.me.id]: true }, players: {} } });
    await dm.call("discordKaydet", { game: "g2", url: URL1, dil: "en" });
    await assert.rejects(dm.call("discordTest", { game: "g2" }), { code: "not_found" });
    assert.equal((await dm.call("discordAl", { game: "g2" })).hata, "silindi");
    await dm.call("set", { path: "games/g2/rolls/a", data: { id: "a", t: Date.now(), label: "x", total: 1, by: dm.me.id } });
    await new Promise(r => setTimeout(r, 80));
    assert.equal(t.giden.length, 1); // durdu

    // Yeni adres hatayı temizler.
    durum = 204;
    const r = await dm.call("discordKaydet", { game: "g2", url: URL1.replace("123456789012345678", "999999999999999999") });
    assert.equal(r.hata, null);
    await dm.call("set", { path: "games/g2/rolls/b", data: { id: "b", t: Date.now(), label: "Stealth", total: 1, crit: "1", by: dm.me.id } });
    await bekle(() => t.giden.length === 2);
    assert.match(t.giden[1].govde.embeds[0].description, /Natural 1/);

    await dm.call("delete", { path: "games/g2" });
    assert.equal(t.srv.store.get("_sys/discord/g2"), undefined);
  } finally { await t.bitir(); }
});

test("hız sınırında (429) bekleyip yeniden gönderir", async () => {
  let ilk = true;
  const t = await kur(() => { if (ilk) { ilk = false; return { ok: false, status: 429, retryAfter: 50 }; } return { ok: true, status: 204 }; });
  try {
    const dm = await t.gir("Cal");
    await dm.call("set", { path: "games/g3", data: { name: "M", dms: { [dm.me.id]: true }, players: {} } });
    await dm.call("discordKaydet", { game: "g3", url: URL1 });
    await dm.call("set", { path: "games/g3/rolls/a", data: { id: "a", t: Date.now(), label: "x", total: 5, by: dm.me.id } });
    await bekle(() => t.giden.length === 2);
    assert.equal(t.giden[1].govde.embeds[0].title, "🎲 Cal: x");
  } finally { await t.bitir(); }
});

/* ---------------- Discord içinden komutlar (/api/discord) ---------------- */
const crypto = require("crypto");
function anahtarCifti() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const hex = publicKey.export({ format: "der", type: "spki" }).subarray(12).toString("hex");
  return { hex, privateKey };
}
async function etkilesim(port, privateKey, govde, imzaBoz) {
  const metin = JSON.stringify(govde), zaman = String(Math.floor(Date.now() / 1000));
  let imza = crypto.sign(null, Buffer.from(zaman + metin), privateKey).toString("hex");
  if (imzaBoz) imza = (imza[0] === "a" ? "b" : "a") + imza.slice(1);
  const r = await fetch(`http://127.0.0.1:${port}/api/discord`, { method: "POST", headers: { "Content-Type": "application/json", "X-Signature-Ed25519": imza, "X-Signature-Timestamp": zaman }, body: metin });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const komut = (name, options = [], kanal = "k123456789012345678", locale = "tr") => ({ type: 2, application_id: "1577032795614875839", channel_id: kanal, locale, member: { nick: null, user: { id: "9", username: "ayse_d", global_name: "Ayşe" } }, data: { name, options } });

test("Discord komutları: imza, PING, /zar masaya yazar, /masa, /karakter, /kimler, bağlı olmayan kanal", async () => {
  const { hex, privateKey } = anahtarCifti();
  const t = await kur(undefined, { discordUygulama: "1577032795614875839", discordAcikAnahtar: hex, discordToken: "gizli-token", discordKayitYok: true });
  try {
    // İmzasız ya da bozuk imzalı istek reddedilir (Discord bunu adres kaydederken dener).
    assert.equal((await etkilesim(t.port, privateKey, { type: 1 }, true)).status, 401);
    const ping = await etkilesim(t.port, privateKey, { type: 1, application_id: "1577032795614875839" });
    assert.equal(ping.status, 200); assert.deepStrictEqual(ping.json, { type: 1 });

    // Kanal bağlı değilse yalnızca komutu yazana görünen bir uyarı.
    const yok = await etkilesim(t.port, privateKey, komut("zar", [{ name: "ifade", value: "1d20" }]));
    assert.equal(yok.json.data.flags, 64); assert.match(yok.json.data.content, /bağlı değil/);

    const dm = await t.gir("Cal"), oy = await t.gir("Ayse");
    await dm.call("set", { path: "games/g1", data: { name: "Ejder Mağarası", desc: "Değirmen", dms: { [dm.me.id]: true }, players: { [oy.me.id]: { joined: 1, charId: null } } } });
    await dm.call("set", { path: "games/g1/chars/c1", data: { id: "c1", name: "Thalia Rüzgârgülü", cls: "Korucu", level: 4, hp: 29, hpMax: 36, ac: 15, owner: oy.me.id } });
    const r = await dm.call("discordKaydet", { game: "g1", url: URL1, site: "https://zarmasasi.space", dil: "tr" });
    assert.equal(r.komutlar, true); assert.match(r.davet, /client_id=1577032795614875839&scope=applications\.commands/);
    assert.equal(t.srv.store.get("_sys/discord/g1").kanal, "k123456789012345678");

    // /zar: yanıt kanala gider, masanın zar geçmişine yazılır ama webhook'tan ikinci kez gönderilmez.
    const z = await etkilesim(t.port, privateKey, komut("zar", [{ name: "ifade", value: "2d6+3" }, { name: "neden", value: "Hasar" }]));
    assert.equal(z.json.type, 4);
    assert.equal(z.json.data.embeds[0].title, "🎲 Ayşe: Hasar");
    assert.match(z.json.data.embeds[0].description, /^\*\*\d+\*\*/);
    const kayit = t.srv.store.list("games/g1/rolls").map(x => x.data);
    assert.equal(kayit.length, 1); assert.equal(kayit[0].label, "Ayşe (Discord) · Hasar"); assert.equal(kayit[0].kaynak, "discord");
    await new Promise(res => setTimeout(res, 80));
    assert.equal(t.giden.length, 0);
    const kotu = await etkilesim(t.port, privateKey, komut("zar", [{ name: "ifade", value: "rm -rf" }]));
    assert.equal(kotu.json.data.flags, 64);

    const m = await etkilesim(t.port, privateKey, komut("masa"));
    assert.equal(m.json.data.embeds[0].url, "https://zarmasasi.space/#g1");
    assert.equal(m.json.data.embeds[0].fields[0].value, "Cal"); assert.equal(m.json.data.embeds[0].fields[1].value, "Ayse");

    const k = await etkilesim(t.port, privateKey, komut("karakter", [{ name: "ad", value: "thal" }]));
    const e = k.json.data.embeds[0];
    assert.equal(e.title, "Thalia Rüzgârgülü");
    assert.deepStrictEqual(e.fields.map(f => [f.name, f.value]), [["Can", "29/36"], ["ZS", "15"], ["Seviye", "4"], ["Sınıf", "Korucu"], ["Oyuncu", "Ayse"]]);
    const hepsi = await etkilesim(t.port, privateKey, komut("karakter", [], undefined, "en-US"));
    assert.match(hepsi.json.data.embeds[0].description, /Thalia Rüzgârgülü\*\* · HP 29\/36 · AC 15/);

    await oy.call("presence", { data: { g: "g1" } });
    const kim = await etkilesim(t.port, privateKey, komut("kimler"));
    assert.match(kim.json.data.embeds[0].description, /Ayse/);
    assert.doesNotMatch(kim.json.data.embeds[0].description, /Cal/);

    const y = await etkilesim(t.port, privateKey, komut("yardim", [], "baska"));
    assert.match(y.json.data.embeds[0].description, /\/zar/);
  } finally { await t.bitir(); }
});

test("komutlar Discord'a bir kez kaydedilir; ayar yoksa uç kapalıdır", async () => {
  const { hex } = anahtarCifti();
  const t = await kur(undefined, { discordUygulama: "1577032795614875839", discordAcikAnahtar: hex, discordToken: "gizli-token", discordKayitYok: true });
  try {
    const { kurDiscordKomut } = require("../server/discord-komut");
    const sorgu = async (url, o) => { t.sorgular.push({ url, ...o }); return { ok: true, status: 200, json: [] }; };
    const k = kurDiscordKomut({ store: t.srv.store, conns: new Set(), discord: {}, uygulama: "1577032795614875839", acikAnahtar: hex, token: "gizli-token", sorgu });
    assert.equal((await k.kaydet()).ok, true);
    const put = t.sorgular.filter(x => x.method === "PUT");
    assert.equal(put.length, 1); assert.equal(put[0].headers.Authorization, "Bot gizli-token");
    assert.match(put[0].url, /applications\/1577032795614875839\/commands$/);
    assert.deepStrictEqual(put[0].body.map(c => c.name), ["zar", "masa", "karakter", "kimler", "yardim"]);
    assert.equal((await k.kaydet()).ayni, true);
    assert.equal(t.sorgular.filter(x => x.method === "PUT").length, 1);
  } finally { await t.bitir(); }
  const t2 = await kur();
  try { assert.equal((await fetch(`http://127.0.0.1:${t2.port}/api/discord`, { method: "POST", body: "{}" })).status, 404); } finally { await t2.bitir(); }
});
