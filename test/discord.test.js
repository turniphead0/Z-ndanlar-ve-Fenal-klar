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

async function kur(cevap = () => ({ ok: true, status: 204 })) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  const giden = [];
  const srv = createServer({ dataDir: dir, hesap: "zorunlu", discordToplaMs: 20, discordGonder: async (url, govde) => { giden.push({ url, govde }); return cevap(url, govde); } });
  const port = await srv.listen(0, "127.0.0.1");
  const acik = [];
  const gir = async ad => { const r = await post(port, "/api/hesap/kayit", { kullanici: ad, sifre: "ejderha42x" }); const c = client(port); await c.opened; acik.push(c); c.me = (await c.call("hello", { userId: r.userId, secret: r.secret })).me; return c; };
  const bitir = async () => { for (const c of acik) c.ws.close(); await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { srv, giden, gir, bitir };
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
