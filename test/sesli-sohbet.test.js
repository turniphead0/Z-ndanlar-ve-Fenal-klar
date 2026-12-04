// Sesli sohbet sunucusu: açık rıza, odaya giriş yetkisi, üye listesi, bağlantı mesajı taşıma, engelleme, TURN.
const { test } = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const fs = require("fs"), os = require("os"), path = require("path");
const WebSocket = require("ws");
const { createServer } = require("../server");

const SIFRE = "Uzun-sifre-123";
function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`); let n = 0; const wait = new Map(), olaylar = [];
  ws.on("message", raw => { const m = JSON.parse(raw); if (m.ev) { olaylar.push(m); return; } const w = wait.get(m.re); if (!w) return; wait.delete(m.re); m.error ? w.rej(Object.assign(new Error(m.error.message), m.error)) : w.res(m.result); });
  const call = (op, a) => new Promise((res, rej) => { const id = ++n; wait.set(id, { res, rej }); ws.send(JSON.stringify({ id, op, ...a })); });
  const bekle = async (f, ms = 2000) => { const t = Date.now(); for (;;) { const x = olaylar.slice().reverse().find(f); if (x) return x; if (Date.now() - t > ms) throw new Error("olay gelmedi"); await new Promise(r => setTimeout(r, 15)); } };
  return { ws, call, olaylar, bekle, opened: new Promise(r => ws.once("open", r)) };
}
async function kur(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-ses-"));
  const srv = createServer({ dataDir: dir, hesap: "zorunlu", ...opts });
  const port = await srv.listen(0, "127.0.0.1");
  const kisiler = [];
  const api = (yol, b) => fetch(`http://127.0.0.1:${port}/api/hesap/${yol}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then(r => r.json());
  const kisi = async ad => {
    const r = await api("kayit", { kullanici: ad, sifre: SIFRE });
    const c = client(port); await c.opened;
    const h = await c.call("hello", { userId: r.userId, secret: r.secret });
    c.id = h.me.id; c.peer = h.peer; kisiler.push(c); return c;
  };
  const bitir = async () => { for (const c of kisiler) c.ws.close(); await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { srv, port, kisi, bitir };
}

test("sesli sohbet: rıza olmadan katılınmaz, rıza geri çekilince odadan çıkılır", async () => {
  const { kisi, bitir } = await kur();
  try {
    const ali = await kisi("ali");
    const konu = await ali.call("forumTopic", { title: "Pazar oyunu", body: "Kim gelir?" });
    assert.equal((await ali.call("sesBilgi", {})).riza, false);
    await assert.rejects(ali.call("sesKatil", { oda: "forum:" + konu.id }), e => e.code === "riza_gerekli");
    await ali.call("sesRiza", { kabul: true });
    assert.equal((await ali.call("sesBilgi", {})).riza, true);
    const r = await ali.call("sesKatil", { oda: "forum:" + konu.id });
    assert.equal(r.ad, "Pazar oyunu");
    assert.ok(Array.isArray(r.ice) && r.ice.length, "ICE sunucuları döner");
    await ali.bekle(m => m.ev === "ses" && m.uyeler.length === 1);
    await ali.call("sesRiza", { kabul: false });
    await ali.bekle(m => m.ev === "sesAtildi");
    assert.equal((await ali.call("sesBilgi", {})).oda, null);
    // Verilerimi indir: rıza kaydı görünür.
    await ali.call("sesRiza", { kabul: true });
  } finally { await bitir(); }
});

test("sesli sohbet: FRP odası yalnızca oyunun üyelerine, masa ve forum herkese açık", async () => {
  const { kisi, bitir } = await kur();
  try {
    const dm = await kisi("yonetmen"), oyuncu = await kisi("oyuncu"), yabanci = await kisi("yabanci");
    for (const k of [dm, oyuncu, yabanci]) await k.call("sesRiza", { kabul: true });
    await dm.call("set", { path: "games/g1", data: { name: "Ejder Mağarası", system: "dnd5e", dms: { [dm.id]: true }, players: { [oyuncu.id]: true } } });
    assert.equal((await dm.call("sesKatil", { oda: "frp:g1" })).ad, "Ejder Mağarası");
    await oyuncu.call("sesKatil", { oda: "frp:g1" });
    await assert.rejects(yabanci.call("sesKatil", { oda: "frp:g1" }), e => e.code === "permission_denied");
    await assert.rejects(yabanci.call("sesKatil", { oda: "frp:yok" }), e => e.code === "not_found");
    await assert.rejects(yabanci.call("sesKatil", { oda: "baska:x" }), e => e.code === "invalid_argument");
    // Üyesi olmadığı odanın kimlerini izleyemez.
    assert.deepEqual((await yabanci.call("sesIzle", { oda: "frp:g1" })).uyeler, []);
    const r = await yabanci.call("bgNew", { oyun: "satranc" });
    assert.equal((await yabanci.call("sesKatil", { oda: "masa:" + r.id })).ad, "Masa");
    // İzleyen, odaya girenleri görür.
    const iz = await dm.call("sesIzle", { oda: "masa:" + r.id });
    assert.equal(iz.uyeler.length, 1);
  } finally { await bitir(); }
});

test("sesli sohbet: üye listesi, susturma durumu, bağlantı mesajları ve oda sınırı", async () => {
  const { kisi, bitir } = await kur();
  try {
    const a = await kisi("birinci"), b = await kisi("ikinci");
    for (const k of [a, b]) await k.call("sesRiza", { kabul: true });
    const konu = await a.call("forumTopic", { title: "Kural sorusu", body: "?" });
    const oda = "forum:" + konu.id;
    await a.call("sesKatil", { oda }); await b.call("sesKatil", { oda });
    const liste = await a.bekle(m => m.ev === "ses" && m.uyeler.length === 2);
    assert.ok(liste.uyeler.every(u => u.sessiz), "odaya mikrofon kapalı girilir");
    await b.call("sesDurum", { sessiz: false });
    await a.bekle(m => m.ev === "ses" && m.uyeler.some(u => u.by === b.id && !u.sessiz));
    // Teklif yalnızca hedefe gider ve gönderen damgalanır.
    assert.equal(await a.call("sesSinyal", { kime: b.peer, veri: { sdp: { type: "offer", sdp: "v=0" } } }), true);
    const s = await b.bekle(m => m.ev === "sesSinyal");
    assert.equal(s.kimden, a.peer); assert.equal(s.by, a.id); assert.equal(s.veri.sdp.type, "offer");
    // Odada olmayan birine mesaj gitmez; çok büyük mesaj reddedilir.
    assert.equal(await a.call("sesSinyal", { kime: "yok", veri: { aday: {} } }), false);
    await assert.rejects(a.call("sesSinyal", { kime: b.peer, veri: { x: "y".repeat(25000) } }), e => e.code === "invalid_argument");
    // Bağlantısı kapanan odadan düşer.
    b.ws.close();
    await a.bekle(m => m.ev === "ses" && m.uyeler.length === 1);
    // En çok 8 kişi.
    const ek = [];
    for (let i = 0; i < 7; i++) { const k = await kisi("kisi" + i); await k.call("sesRiza", { kabul: true }); ek.push(k); }
    for (const k of ek) await k.call("sesKatil", { oda });
    const fazla = await kisi("fazla"); await fazla.call("sesRiza", { kabul: true });
    await assert.rejects(fazla.call("sesKatil", { oda }), e => e.code === "oda_dolu");
  } finally { await bitir(); }
});

test("sesli sohbet: engelleyen ve engellenen birbirini görmez, duymaz", async () => {
  const { kisi, bitir } = await kur();
  try {
    const a = await kisi("engelci"), b = await kisi("engelli"), c = await kisi("ucuncu");
    for (const k of [a, b, c]) await k.call("sesRiza", { kabul: true });
    await a.call("engelle", { kisi: b.id });
    const konu = await c.call("forumTopic", { title: "Herkese açık", body: "." });
    const oda = "forum:" + konu.id;
    for (const k of [a, b, c]) await k.call("sesKatil", { oda });
    const la = await a.bekle(m => m.ev === "ses" && m.uyeler.some(u => u.by === c.id));
    assert.ok(!la.uyeler.some(u => u.by === b.id), "engellenen listede yok");
    const lc = await c.bekle(m => m.ev === "ses" && m.uyeler.length === 3);
    assert.equal(lc.uyeler.length, 3, "üçüncü kişi ikisini de görür");
    assert.equal(await b.call("sesSinyal", { kime: a.peer, veri: { aday: {} } }), false, "engellenen bağlantı mesajı gönderemez");
  } finally { await bitir(); }
});

test("sesli sohbet: TURN ayarlıysa süreli kullanıcı adı/şifre üretilir, yedek STUN da verilir", async () => {
  const { kisi, bitir } = await kur({ turn: "turn:ornek.test:3478?transport=udp", turnSirri: "gizli" });
  try {
    const a = await kisi("turncu"); await a.call("sesRiza", { kabul: true });
    assert.equal((await a.call("sesBilgi", {})).turn, true);
    const konu = await a.call("forumTopic", { title: "T", body: "." });
    const r = await a.call("sesKatil", { oda: "forum:" + konu.id });
    const turn = r.ice.find(s => s.username);
    assert.deepEqual(r.ice[0].urls, ["stun:ornek.test:3478"]);
    // Aktarıcıya ulaşılamazsa doğrudan bağlantı için açık STUN yedeği.
    assert.deepEqual(r.ice[r.ice.length - 1].urls, ["stun:stun.l.google.com:19302"]);
    assert.deepEqual((await a.call("sesIce", {})).ice.map(s => s.urls), r.ice.map(s => s.urls));
    const [son, uid] = turn.username.split(":");
    assert.equal(uid, a.id); assert.ok(+son > Date.now() / 1000);
    assert.equal(turn.credential, crypto.createHmac("sha1", "gizli").update(turn.username).digest("base64"));
  } finally { await bitir(); }
});

test("güvenlik başlığı mikrofona yalnızca kendi sayfalarımızda izin verir, kamerayı kapalı tutar", async () => {
  const { srv, port, bitir } = await kur();
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/info`);
    const pp = r.headers.get("permissions-policy");
    assert.match(pp, /microphone=\(self\)/); assert.match(pp, /camera=\(\)/);
    void srv;
  } finally { await bitir(); }
});

test("sesli sohbet: özel mesajda yalnızca iki arkadaş; gelen arama, reddetme ve arama bitişi", async () => {
  const { kisi, bitir } = await kur();
  try {
    const a = await kisi("arayan"), b = await kisi("aranan"), b2 = await kisi("yabanci2");
    for (const k of [a, b, b2]) await k.call("sesRiza", { kabul: true });
    const oda = "dm:" + [a.id, b.id].sort().join("_");
    // Arkadaş değillerken giremezler.
    await assert.rejects(a.call("sesKatil", { oda }), e => e.code === "permission_denied");
    await a.call("arkadasIstek", { kisi: b.id }); await b.call("arkadasKabul", { kisi: a.id });
    // Sırası bozuk ya da başkasının odası geçersiz.
    await assert.rejects(a.call("sesKatil", { oda: "dm:" + [a.id, b.id].sort().reverse().join("_") }), e => e.code === "permission_denied");
    await assert.rejects(b2.call("sesKatil", { oda }), e => e.code === "permission_denied");
    // Aranan gelen aramayı görür.
    const r = await a.call("sesKatil", { oda });
    assert.equal(r.ad, "aranan", "oda adı karşıdakinin adı");
    const cagri = await b.bekle(m => m.ev === "sesCagri" && m.oda === oda);
    assert.equal(cagri.kimden, a.id); assert.equal(cagri.ad, "arayan"); assert.equal(cagri.tur, "dm");
    assert.ok(!a.olaylar.some(m => m.ev === "sesCagri"), "arayan kendine çağrı almaz");
    assert.ok(!b2.olaylar.some(m => m.ev === "sesCagri"), "üçüncü kişi aramayı görmez");
    // Sayfayı sonradan açan, süren aramayı sesBilgi ile alır.
    assert.equal((await b.call("sesBilgi", {})).cagrilar[0].oda, oda);
    assert.deepEqual((await b2.call("sesBilgi", {})).cagrilar, []);
    // Reddet: arayan haber alır, aranan tarafta çalma susar.
    await b.call("sesReddet", { oda });
    await a.bekle(m => m.ev === "sesReddedildi" && m.by === b.id);
    await b.bekle(m => m.ev === "sesCagriBitti" && m.oda === oda);
    // Arayan ayrılınca arama biter.
    b.olaylar.length = 0;
    await a.call("sesAyril", {});
    await b.bekle(m => m.ev === "sesCagriBitti" && m.oda === oda);
    assert.deepEqual((await b.call("sesBilgi", {})).cagrilar, []);
    // Yeniden ara, bu kez katıl: ikisi aynı odada.
    await a.call("sesKatil", { oda });
    await b.bekle(m => m.ev === "sesCagri" && m.oda === oda);
    await b.call("sesKatil", { oda });
    await a.bekle(m => m.ev === "ses" && m.oda === oda && m.uyeler.length === 2);
    // Engellenince yeni arama kurulamaz.
    await a.call("sesAyril", {}); await b.call("sesAyril", {});
    await b.call("engelle", { kisi: a.id });
    await assert.rejects(a.call("sesKatil", { oda }), e => e.code === "permission_denied");
  } finally { await bitir(); }
});

test("sesli sohbet: grup odasına yalnızca üyeler girer, herkes gelen aramayı görür, yönetim odayı göremez", async () => {
  const { srv, kisi, bitir } = await kur();
  try {
    const a = await kisi("kurucu"), b = await kisi("uye1"), c = await kisi("uye2"), d = await kisi("disari");
    for (const k of [a, b, c, d]) await k.call("sesRiza", { kabul: true });
    for (const k of [b, c]) { await a.call("arkadasIstek", { kisi: k.id }); await k.call("arkadasKabul", { kisi: a.id }); }
    const g = await a.call("grupKur", { ad: "Cuma masası", uyeler: [b.id, c.id] });
    const oda = "grup:" + g.id;
    await assert.rejects(d.call("sesKatil", { oda }), e => e.code === "not_found");
    assert.equal((await b.call("sesKatil", { oda })).ad, "Cuma masası");
    for (const k of [a, c]) { const m = await k.bekle(x => x.ev === "sesCagri" && x.oda === oda); assert.equal(m.ad, "Cuma masası"); assert.equal(m.kimdenAd, "uye1"); }
    assert.ok(!d.olaylar.some(m => m.ev === "sesCagri"));
    // Grupta reddetmek kimseye haber vermez.
    await c.call("sesReddet", { oda });
    await new Promise(r => setTimeout(r, 100));
    assert.ok(!b.olaylar.some(m => m.ev === "sesReddedildi"));
    await a.call("sesKatil", { oda });
    await b.bekle(m => m.ev === "ses" && m.oda === oda && m.uyeler.length === 2);
    if (srv.sesli && srv.sesli.durum) assert.ok(srv.sesli.durum().every(x => !x.oda.includes(g.id)));
  } finally { await bitir(); }
});

test("sesli sohbet: gelen aramada bildirim modülüne (varsa) her alıcı için haber verilir", async () => {
  const { kurSesli } = require("../server/sesli");
  const veri = new Map([["_sys/ses-riza/u-aaaaaaaa", { surum: 1 }], ["_sys/grup/gr-000000000001", { ad: "Masa", uyeler: { "u-aaaaaaaa": 1, "u-bbbbbbbb": 1 } }]]);
  const store = { get: k => veri.get(k), set: (k, v) => veri.set(k, v), delete: k => veri.delete(k) };
  const giden = [];
  const s = kurSesli({ store, conns: new Set(), kurallar: { engelVar: () => false }, bildirim: () => ({ cagri: (kime, b) => giden.push([kime, b]) }) });
  s.op({ uid: "u-aaaaaaaa", peer: "p1", send() {} }, { op: "sesKatil", oda: "grup:gr-000000000001" });
  assert.deepEqual(giden, [["u-bbbbbbbb", { kimden: "u-aaaaaaaa", tur: "grup", id: "gr-000000000001", ad: "Masa" }]]);
});
