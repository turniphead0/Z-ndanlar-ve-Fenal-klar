// İstemci belge yazmaları için sunucu kuralları (server/yazma.js): masa sahipliği, izinli yollar,
// belge boyutu, kişi başına alan ve HEAD. UAT bulguları B-01, B-02, B-03.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), os = require("os"), path = require("path");
const WebSocket = require("ws");
const { createServer, canWrite } = require("../server");

function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`); let n = 0; const wait = new Map(), events = [];
  ws.on("message", raw => { const m = JSON.parse(raw); if (m.re == null) { events.push(m); return; } const w = wait.get(m.re); wait.delete(m.re); m.error ? w.rej(Object.assign(new Error(m.error.message), m.error)) : w.res(m.result); });
  const call = (op, a) => new Promise((res, rej) => { const id = ++n; wait.set(id, { res, rej }); ws.send(JSON.stringify({ id, op, ...a })); });
  return { ws, call, events, opened: new Promise(r => ws.once("open", r)) };
}
async function kur(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-yazma-"));
  const srv = createServer({ dataDir: dir, ...opts });
  const port = await srv.listen(0, "127.0.0.1");
  const acik = [];
  const kisi = async (ad, ek = {}) => { const c = client(port); await c.opened; const h = await c.call("hello", { name: ad, ...ek }); acik.push(c); return { ...c, id: h.me.id }; };
  const bitir = async () => { for (const c of acik) c.ws.close(); await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { srv, port, kisi, bitir };
}
const masa = (dm, ek = {}) => ({ id: "g1", name: "Kayıp Kervan", system: "dnd5e", open: true, createdBy: dm.id, dms: { [dm.id]: true }, players: {}, pending: {}, ...ek });

test("izinli yollar: istemci yalnızca masalara ve kendi gizli alanına yazar", () => {
  assert.ok(canWrite("u-1", "games/g1"));
  assert.ok(canWrite("u-1", "games/g1/chars/c1"));
  assert.ok(canWrite("u-1", "data/users/u-1/g-g1/monsters/m1"));
  for (const p of ["cop/x/y", "notes/n1", "games", "data/users/u-1", "data/users/u-2/g-g1/monsters/m1", "data/x/y/z", "boards/b1", "forum/t1", "chat/g1/m1", "kartoyun/k1", "_sys/users/u-1"]) assert.ok(!canWrite("u-1", p), p);
});

test("masa sahipliği: yabancı masayı ele geçiremez, karakterlere dokunamaz (B-01)", async () => {
  const { kisi, bitir } = await kur();
  const dm = await kisi("DM"), yab = await kisi("Yabancı"), oy = await kisi("Oyuncu");
  // Başkası adına masa açılamaz; kendini DM yazmadan masa açılamaz.
  await assert.rejects(yab.call("set", { path: "games/g9", data: masa(dm, { id: "g9" }) }), { code: "permission_denied" });
  await assert.rejects(yab.call("set", { path: "games/g9", data: { name: "x", createdBy: yab.id, dms: {} } }), { code: "permission_denied" });
  await dm.call("set", { path: "games/g1", data: masa(dm) });
  await dm.call("set", { path: "games/g1/chars/c1", data: { id: "c1", name: "Elara", owner: dm.id, hp: 12 } });

  // Yabancı: adı, DM listesini değiştiremez, tüm belgeyi yazamaz, silemez.
  await assert.rejects(yab.call("update", { path: "games/g1", data: { name: "ELE GEÇİRİLDİ" } }), { code: "permission_denied" });
  await assert.rejects(yab.call("update", { path: "games/g1", data: { dms: { [yab.id]: true } } }), { code: "permission_denied" });
  await assert.rejects(yab.call("set", { path: "games/g1", data: masa(yab, { createdBy: yab.id }) }), { code: "permission_denied" });
  await assert.rejects(yab.call("delete", { path: "games/g1" }), { code: "permission_denied" });
  // Masanın içine üye olmayan yazamaz, silemez.
  await assert.rejects(yab.call("update", { path: "games/g1/chars/c1", data: { hp: 0 } }), { code: "permission_denied" });
  await assert.rejects(yab.call("delete", { path: "games/g1/chars/c1" }), { code: "permission_denied" });
  await assert.rejects(yab.call("set", { path: "games/g1/notes/n1", data: { t: "x" } }), { code: "permission_denied" });
  const g = (await dm.call("get", { path: "games/g1" })).data;
  assert.equal(g.name, "Kayıp Kervan"); assert.deepEqual(Object.keys(g.dms), [dm.id]);
  assert.equal((await dm.call("get", { path: "games/g1/chars/c1" })).data.hp, 12);

  // Açık masaya katılmak: kendi players alanı (uygulamanın yaptığı gibi update) ve tüm belgeyle (set).
  await oy.call("update", { path: "games/g1", data: { players: { [oy.id]: { joined: 1, charId: null } }, updated: 2 } });
  // Oyuncu başkasını ekleyemez, çıkaramaz; kendi karakterini seçer.
  await assert.rejects(oy.call("update", { path: "games/g1", data: { players: { [yab.id]: { joined: 1 } } } }), { code: "permission_denied" });
  await oy.call("update", { path: "games/g1", data: { players: { [oy.id]: { charId: "c1" } } } });
  const tam = (await oy.call("get", { path: "games/g1" })).data;
  tam.players[oy.id].charId = "c2"; tam.updated = 3;
  await oy.call("set", { path: "games/g1", data: tam });
  tam.sfxPlayers = true;
  await assert.rejects(oy.call("set", { path: "games/g1", data: tam }), { code: "permission_denied" });

  // Üye masanın içine yazar (zar, harita, karakter); karakteri yalnızca DM ya da sahibi siler.
  await oy.call("set", { path: "games/g1/rolls/r1", data: { by: oy.id, total: 17 } });
  await oy.call("update", { path: "games/g1/chars/c1", data: { hp: 7 } });
  await oy.call("set", { path: "games/g1/chars/c2", data: { id: "c2", name: "Bora", owner: oy.id } });
  await assert.rejects(oy.call("delete", { path: "games/g1/chars/c1" }), { code: "permission_denied" });
  await oy.call("delete", { path: "games/g1/chars/c2" });

  // Ayrılınca yazamaz.
  await oy.call("update", { path: "games/g1", data: { players: { [oy.id]: null } } });
  await assert.rejects(oy.call("set", { path: "games/g1/rolls/r2", data: { total: 1 } }), { code: "permission_denied" });

  // DM her şeyi yapar; masayı yalnızca kuran siler; silinen masanın içi temizlenebilir.
  await dm.call("update", { path: "games/g1", data: { name: "Yeni ad", dms: { [oy.id]: true } } });
  await assert.rejects(oy.call("delete", { path: "games/g1" }), { code: "permission_denied" }, "ikinci DM masayı silemez");
  await dm.call("delete", { path: "games/g1" });
  await yab.call("delete", { path: "games/g1/chars/c1" });
  await assert.rejects(yab.call("set", { path: "games/g1/chars/c1", data: {} }), { code: "permission_denied" });
  await bitir();
});

test("kapalı masa: kendini oyuncu yazamaz, istek gönderir, DM onaylar", async () => {
  const { kisi, bitir } = await kur();
  const dm = await kisi("DM"), oy = await kisi("Oyuncu");
  await dm.call("set", { path: "games/g1", data: masa(dm, { open: false }) });
  await assert.rejects(oy.call("update", { path: "games/g1", data: { players: { [oy.id]: { joined: 1 } } } }), { code: "permission_denied" });
  await oy.call("update", { path: "games/g1", data: { pending: { [oy.id]: Date.now() } } });
  await oy.call("update", { path: "games/g1", data: { pending: { [oy.id]: null } } });
  await oy.call("update", { path: "games/g1", data: { pending: { [oy.id]: Date.now() } } });
  await dm.call("update", { path: "games/g1", data: { pending: { [oy.id]: null }, players: { [oy.id]: { joined: 1, charId: null } } } });
  await oy.call("set", { path: "games/g1/chars/c1", data: { owner: oy.id } });
  await bitir();
});

test("sahip bağlantısı eski masayı sahiplenir, admin masa kurallarından muaftır", async () => {
  const { srv, kisi, bitir } = await kur({ admin: "yonetici", hesap: "istege-bagli" });
  srv.store.set("games/eski", { name: "Eski masa", createdBy: "__owner__", dms: {}, players: {} });
  const sahip = await kisi("Sahip", { ownerKey: srv.ownerKey });
  await sahip.call("update", { path: "games/eski", data: { createdBy: sahip.id, dms: { [sahip.id]: true } } });
  assert.equal(srv.store.get("games/eski").createdBy, sahip.id);
  await bitir();
});

test("belge boyutu, kişi başına alan ve yazma hızı sınırlı (B-02)", async () => {
  const { kisi, bitir } = await kur({ belgeMax: 0.01, belgeKota: 0.05, yazmaSiniri: 30 }); // 10 KB belge, 50 KB alan
  const a = await kisi("A"), b = await kisi("B");
  await a.call("set", { path: "games/g1", data: masa(a) });
  await assert.rejects(a.call("set", { path: "games/g1/notes/n0", data: { t: "x".repeat(20000) } }), { code: "too_large" });
  await assert.rejects(a.call("set", { path: `data/users/${a.id}/g-g1/dmnotes/n0`, data: { t: "x".repeat(20000) } }), { code: "too_large" });
  // update sonrası belge de sınırı aşamaz
  await a.call("set", { path: "games/g1/notes/n1", data: { t: "x".repeat(6000) } });
  await assert.rejects(a.call("update", { path: "games/g1/notes/n1", data: { u: "y".repeat(6000) } }), { code: "too_large" });
  // Alan: masa içi + gizli alan 50 KB'yi geçemez
  let hata = null;
  for (let i = 2; i < 12 && !hata; i++) await a.call("set", { path: `data/users/${a.id}/g-g1/dmnotes/n${i}`, data: { t: "z".repeat(8000) } }).catch(e => { hata = e; });
  assert.equal(hata && hata.code, "quota_exceeded");
  // Silmek ve küçültmek her zaman serbest
  await a.call("delete", { path: `data/users/${a.id}/g-g1/dmnotes/n2` });
  await a.call("set", { path: "games/g1/notes/n1", data: { t: "kısa" } });
  // Hız: dakikada 30 yazma
  let hiz = null;
  for (let i = 0; i < 40 && !hiz; i++) await b.call("set", { path: `data/users/${b.id}/g-x/dmnotes/h${i}`, data: { i } }).catch(e => { hiz = e; });
  assert.equal(hiz && hiz.code, "rate_limited");
  await bitir();
});

test("HEAD isteği GET gibi yanıtlanır, gövde gönderilmez (B-03)", async () => {
  const { port, bitir } = await kur();
  for (const p of ["/", "/oyunlar", "/api/info"]) {
    const r = await fetch(`http://127.0.0.1:${port}${p}`, { method: "HEAD" });
    assert.equal(r.status, 200, p);
    assert.equal((await r.arrayBuffer()).byteLength, 0, p);
  }
  assert.equal((await fetch(`http://127.0.0.1:${port}/yok-boyle`, { method: "HEAD" })).status, 404);
  await bitir();
});
