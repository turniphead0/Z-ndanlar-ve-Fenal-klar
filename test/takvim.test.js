// Takvim: kampanya oturumları, uygun saatler, katılım yanıtları, kişisel etkinlikler ve hatırlatmalar.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const WebSocket = require("ws");
const { createServer } = require("../server");
const { saatYazi, tzGecerli } = require("../server/takvim");

function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`); let n = 0; const wait = new Map();
  ws.on("message", raw => { const m = JSON.parse(raw); if (m.ev) return; const w = wait.get(m.re); wait.delete(m.re); m.error ? w.rej(Object.assign(new Error(m.error.message), m.error)) : w.res(m.result); });
  const call = (op, a) => new Promise((res, rej) => { const id = ++n; wait.set(id, { res, rej }); ws.send(JSON.stringify({ id, op, ...a })); });
  return { ws, call, opened: new Promise(r => ws.once("open", r)) };
}
async function kur() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  const srv = createServer({ dataDir: dir, hesap: "zorunlu", takvimAralik: 0 });
  const port = await srv.listen(0, "127.0.0.1");
  const kisiler = [];
  async function kisi(ad) {
    const r = await fetch(`http://127.0.0.1:${port}/api/hesap/kayit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kullanici: ad, sifre: "Zar-Kule-4471" }) }).then(r => r.json());
    const c = client(port); await c.opened;
    const h = await c.call("hello", { userId: r.userId, secret: r.secret });
    c.id = h.me.id; kisiler.push(c);
    return c;
  }
  const bitir = async () => { for (const c of kisiler) c.ws.close(); await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { srv, port, kisi, bitir };
}
const bildirimler = (srv, uid) => srv.store.list(`data/users/${uid}/bildirim`).map(d => d.data);
const SAAT = 3600000;

test("saat dilimi ve tarih yazısı", () => {
  assert.equal(tzGecerli("Europe/Istanbul"), "Europe/Istanbul");
  assert.equal(tzGecerli("Bir/Yer"), null);
  assert.equal(tzGecerli("x\"<"), null);
  const ms = Date.UTC(2026, 11, 4, 17, 0); // 20:00 İstanbul
  assert.match(saatYazi(ms, "Europe/Istanbul"), /4 Aralık.*20:00/);
  assert.match(saatYazi(ms, "Europe/Berlin"), /18:00/);
});

test("takvim: uygunluk, oturum planlama, katılım, bildirim ve profil takvimi", async () => {
  const { srv, kisi, bitir } = await kur();
  try {
  const dm = await kisi("dmci"), o1 = await kisi("oyuncu1"), dis = await kisi("disari");
  srv.store.set("games/kamp1", { name: "Ejder Dağı", system: "dnd5e", dms: { [dm.id]: true }, players: { [o1.id]: true, "bot-x": true } });
  // Üye olmayan göremez.
  await assert.rejects(dis.call("takvimOyun", { game: "kamp1" }), { code: "permission_denied" });
  // Uygun saatler: geçmiş ve çok uzak saatler atılır, belki ile çakışan uygun kalır.
  const h = Math.floor(Date.now() / SAAT) + 48;
  const r = await o1.call("takvimUygunluk", { game: "kamp1", uygun: [h, h + 1, h + 1, 5], belki: [h + 1, h + 2], tz: "Europe/Istanbul" });
  assert.deepEqual(r, { uygun: [h, h + 1], belki: [h + 2] });
  // İstemci uygunluk belgesini doğrudan yazamaz.
  await assert.rejects(o1.call("set", { path: `data/users/${o1.id}/uygunluk/kamp1`, data: { uygun: [1] } }), { code: "permission_denied" });
  const v = await dm.call("takvimOyun", { game: "kamp1" });
  assert.equal(v.dm, true);
  assert.deepEqual(v.kisiler.map(k => k.ad), ["dmci", "oyuncu1"]); // botlar yok, DM önce
  assert.deepEqual(v.kisiler[1].uygun, [h, h + 1]);
  // Yalnızca DM oturum koyar.
  await assert.rejects(o1.call("takvimOturum", { game: "kamp1", oturum: { bas: h * SAAT, sure: 180 } }), { code: "permission_denied" });
  await assert.rejects(dm.call("takvimOturum", { game: "kamp1", oturum: { bas: Date.now() - 3 * SAAT, sure: 180 } }), { code: "invalid_argument" });
  const p = await dm.call("takvimOturum", { game: "kamp1", oturum: { bas: h * SAAT, sure: 180, baslik: "Birinci bölüm" }, tekrar: 2 });
  assert.equal(p.oturumlar.length, 3);
  assert.equal(p.oturumlar[1].bas - p.oturumlar[0].bas, 7 * 24 * SAAT);
  const nb = bildirimler(srv, o1.id).filter(n => n.tur === "oturum-planlandi");
  assert.equal(nb.length, 1);
  assert.match(nb[0].baslik, /Birinci bölüm \(Ejder Dağı\)/);
  assert.deepEqual(nb[0].hedef, { tur: "takvim", id: "kamp1" });
  assert.equal(bildirimler(srv, dm.id).length, 0, "planlayan kendine bildirim almaz");
  // Katılım yanıtı
  const sid = p.oturumlar[0].id;
  const k = await o1.call("takvimKatilim", { game: "kamp1", oturum: sid, cevap: "belki" });
  assert.equal(k.benim, "belki");
  await assert.rejects(o1.call("takvimKatilim", { game: "kamp1", oturum: sid, cevap: "olur" }), { code: "invalid_argument" });
  // Saat değişince bildirim gider.
  await dm.call("takvimOturum", { game: "kamp1", oturum: { id: sid, bas: (h + 2) * SAAT, sure: 120, baslik: "Birinci bölüm" } });
  assert.ok(bildirimler(srv, o1.id).some(n => n.tur === "oturum-degisti"));
  // Profil takvimi
  const b = await o1.call("takvimBenim", { bas: Date.now(), bit: Date.now() + 30 * 24 * SAAT });
  assert.equal(b.oturumlar.length, 3);
  assert.equal(b.oturumlar[0].oyun.ad, "Ejder Dağı");
  assert.equal(b.oturumlar[0].benim, "belki");
  assert.equal(b.oyunlar[0].uygunluk, 3);
  // İptal
  await dm.call("takvimOturumSil", { game: "kamp1", oturum: p.oturumlar[2].id });
  assert.ok(bildirimler(srv, o1.id).some(n => n.tur === "oturum-iptal"));
  // Bildirim türü kapatılabilir.
  srv.store.set(`data/users/${o1.id}/ayar/bildirim`, { kapali: { oturum: true } });
  const once = bildirimler(srv, o1.id).length;
  await dm.call("takvimOturum", { game: "kamp1", oturum: { bas: (h + 30) * SAAT, sure: 60 } });
  assert.equal(bildirimler(srv, o1.id).length, once);
  } finally { await bitir(); }
});

test("takvim: hatırlatmalar (yarın, bir saat kala) ve kişisel etkinlik", async () => {
  const { srv, kisi, bitir } = await kur();
  try {
  const dm = await kisi("dmci"), o1 = await kisi("oyuncu1"), o2 = await kisi("oyuncu2");
  srv.store.set("games/kamp2", { name: "Sis", dms: { [dm.id]: true }, players: { [o1.id]: true, [o2.id]: true } });
  const { oturumlar: [s] } = await dm.call("takvimOturum", { game: "kamp2", oturum: { bas: Date.now() + 30 * SAAT, sure: 120 } });
  await o2.call("takvimKatilim", { game: "kamp2", oturum: s.id, cevap: "hayir" });
  srv.takvim.tara();
  assert.ok(!bildirimler(srv, o1.id).some(n => n.tur === "oturum-hatirlat"), "30 saat kala henüz hatırlatılmaz");
  const yaklas = ms => { const d = srv.store.get("_sys/takvim/kamp2"); d.oturumlar[s.id].bas = Date.now() + ms; srv.store.set("_sys/takvim/kamp2", d); };
  yaklas(20 * SAAT); srv.takvim.tara();
  const n1 = bildirimler(srv, o1.id).find(n => n.tur === "oturum-hatirlat");
  assert.ok(n1 && /yarın/.test(n1.baslik));
  assert.ok(!bildirimler(srv, o2.id).some(n => n.tur === "oturum-hatirlat"), "gelemem diyen hatırlatma almaz");
  srv.takvim.tara();
  assert.equal(bildirimler(srv, o1.id).filter(n => n.tur === "oturum-hatirlat").length, 1, "iki kez gönderilmez");
  // Bir saat kala (saat ileri alınmış gibi oturumu yaklaştır).
  yaklas(30 * 60000);
  srv.takvim.tara();
  const n2 = bildirimler(srv, o1.id).find(n => n.tur === "oturum-hatirlat");
  assert.match(n2.baslik, /bir saat sonra/);
  assert.deepEqual(n2.hedef, { tur: "oyun", id: "kamp2" });
  // Kişisel etkinlik: varsayılan hatırlatma yok; 15 dk seçilirse gönderilir.
  await assert.rejects(o1.call("etkinlikYaz", { etkinlik: { bas: Date.now() + SAAT } }), { code: "invalid_argument" });
  const e0 = await o1.call("etkinlikYaz", { etkinlik: { bas: Date.now() + 10 * 60000, baslik: "Zar alışverişi" } });
  assert.equal(e0.hatirlat, 0);
  const e = await o1.call("etkinlikYaz", { etkinlik: { bas: Date.now() + 10 * 60000, sure: 30, baslik: "Kitap kulübü", hatirlat: 15 } });
  srv.takvim.tara();
  const ne = bildirimler(srv, o1.id).filter(n => n.tur === "etkinlik-hatirlat");
  assert.equal(ne.length, 1);
  assert.match(ne[0].baslik, /Kitap kulübü/);
  const benim = await o1.call("takvimBenim", {});
  assert.deepEqual(benim.etkinlikler.map(x => x.baslik).sort(), ["Kitap kulübü", "Zar alışverişi"]);
  await o1.call("etkinlikSil", { etkinlik: e.id });
  await assert.rejects(o2.call("etkinlikSil", { etkinlik: e0.id }), { code: "not_found" });
  // Oyun silinince takvimi de temizlenir.
  srv.store.delete("games/kamp2"); srv.takvim.tara();
  assert.equal(srv.store.get("_sys/takvim/kamp2"), undefined);
  } finally { await bitir(); }
});
