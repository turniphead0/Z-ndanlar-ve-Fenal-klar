// Anlık bildirimler (Web Push): abonelik, şifreleme (RFC 8291), VAPID imzası, mesaj/bildirim türleri, görünürken susma.
const { test } = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const WebSocket = require("ws");
const { createServer } = require("../server");
const { sifrele, adres } = require("../server/anlik");

const b64u = b => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uCoz = s => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");
const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();

// Tarayıcının yaptığını yapan alıcı: kendi anahtarları ve çözme (RFC 8291).
function alici() {
  const ecdh = crypto.createECDH("prime256v1"); const pub = ecdh.generateKeys(); const auth = crypto.randomBytes(16);
  return {
    keys: { p256dh: b64u(pub), auth: b64u(auth) },
    coz(govde) {
      const salt = govde.subarray(0, 16), rs = govde.readUInt32BE(16), idlen = govde[20], asPub = govde.subarray(21, 21 + idlen), sif = govde.subarray(21 + idlen);
      assert.equal(rs, 4096); assert.equal(idlen, 65);
      const ortak = ecdh.computeSecret(asPub);
      const ikm = hmac(hmac(auth, ortak), Buffer.concat([Buffer.from("WebPush: info\0"), pub, asPub, Buffer.from([1])]));
      const prk = hmac(salt, ikm);
      const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16);
      const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12);
      const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce); d.setAuthTag(sif.subarray(sif.length - 16));
      const acik = Buffer.concat([d.update(sif.subarray(0, sif.length - 16)), d.final()]);
      assert.equal(acik[acik.length - 1], 2); // son kayıt ayıracı
      return JSON.parse(acik.subarray(0, acik.length - 1).toString());
    },
  };
}

function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`); let n = 0; const wait = new Map();
  ws.on("message", raw => { const m = JSON.parse(raw); if (m.ev) return; const w = wait.get(m.re); wait.delete(m.re); m.error ? w.rej(Object.assign(new Error(m.error.message), m.error)) : w.res(m.result); });
  const call = (op, a) => new Promise((res, rej) => { const id = ++n; wait.set(id, { res, rej }); ws.send(JSON.stringify({ id, op, ...a })); });
  return { ws, call, opened: new Promise(r => ws.once("open", r)) };
}
async function kur() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  const giden = []; let durum = 201;
  const srv = createServer({ dataDir: dir, hesap: "zorunlu", pushGonderici: async (endpoint, govde, basliklar) => { giden.push({ endpoint, govde, basliklar }); return { status: durum }; } });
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
  return { srv, kisi, bitir, giden, durumYap: s => (durum = s) };
}
const bekle = ms => new Promise(r => setTimeout(r, ms));
async function arkadasYap(a, b) { await a.call("arkadasIstek", { kisi: b.id }); await b.call("arkadasIstek", { kisi: a.id }); }

test("şifreleme: alıcı çözebilir", () => {
  const r = alici();
  const govde = sifrele(JSON.stringify({ baslik: "Merhaba ğüşiöç 🎲" }), r.keys.p256dh, r.keys.auth);
  assert.deepEqual(r.coz(govde), { baslik: "Merhaba ğüşiöç 🎲" });
});

test("adres: hedef türleri doğru sayfaya gider", () => {
  assert.equal(adres({ tur: "tahta", id: "babc1234" }), "/oyunlar#babc1234");
  assert.equal(adres({ tur: "oyun", id: "g1" }), "/#g1");
  assert.equal(adres({ tur: "dm", id: "u-12345678" }), "/mobil#mesaj/u-12345678");
  assert.equal(adres({ tur: "grup", id: "gr-abc" }), "/mobil#grup/gr-abc");
  assert.equal(adres({ tur: "takvim", id: "g1" }), "/takvim?oyun=g1");
  assert.equal(adres({ tur: "etkinlik" }), "/profil#takvim");
  assert.equal(adres(null), "/mobil");
});

test("anlık: abone ol, özel mesaj ve bildirim gelir, görünürken susar, türü kapatınca gelmez", async () => {
  const { srv, kisi, bitir, giden, durumYap } = await kur();
  const a = await kisi("ayse"), b = await kisi("burak");
  const { anahtar } = await b.call("anlikAnahtar", {});
  assert.match(anahtar, /^[A-Za-z0-9_-]{87}$/);
  // Bilinmeyen push hizmeti ve bozuk anahtar reddedilir (sunucu rastgele adrese istek atmasın).
  const r = alici();
  await assert.rejects(b.call("anlikAbone", { abonelik: { endpoint: "https://kotu.example.com/x", keys: r.keys } }), { code: "invalid_argument" });
  await assert.rejects(b.call("anlikAbone", { abonelik: { endpoint: "http://fcm.googleapis.com/fcm/send/x", keys: r.keys } }), { code: "invalid_argument" });
  await assert.rejects(b.call("anlikAbone", { abonelik: { endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "kisa", auth: r.keys.auth } } }), { code: "invalid_argument" });
  const endpoint = "https://fcm.googleapis.com/fcm/send/abc123";
  assert.deepEqual(await b.call("anlikAbone", { abonelik: { endpoint, keys: r.keys }, cihaz: "Android" }), { cihaz: 1 });

  // Özel mesaj -> anlık bildirim (şifreli, VAPID imzalı).
  await arkadasYap(a, b);
  giden.length = 0;
  await a.call("dmGonder", { to: b.id, text: "Bu akşam oynuyor muyuz?" });
  await bekle(30);
  assert.equal(giden.length, 1);
  const g = giden[0];
  assert.equal(g.endpoint, endpoint);
  assert.equal(g.basliklar["Content-Encoding"], "aes128gcm");
  assert.equal(g.basliklar.Urgency, "high");
  const yuk = r.coz(g.govde);
  assert.equal(yuk.baslik, "ayse"); assert.equal(yuk.metin, "Bu akşam oynuyor muyuz?"); assert.equal(yuk.url, "/mobil#mesaj/" + a.id); assert.equal(yuk.tur, "dm");
  // VAPID: JWT ES256 imzası sunucunun açık anahtarıyla doğrulanır, aud push hizmetinin kökeni.
  const [, t, k] = g.basliklar.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(k, anahtar);
  const [h64, c64, i64] = t.split(".");
  const iddia = JSON.parse(b64uCoz(c64));
  assert.equal(iddia.aud, "https://fcm.googleapis.com"); assert.ok(iddia.exp > Date.now() / 1000); assert.match(iddia.sub, /^(https:|mailto:)/);
  const pub = b64uCoz(anahtar);
  const pk = crypto.createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) } });
  assert.ok(crypto.verify("sha256", Buffer.from(h64 + "." + c64), { key: pk, dsaEncoding: "ieee-p1363" }, b64uCoz(i64)));

  // Kendi gönderdiği mesaj için gönderene bildirim gitmez.
  await a.call("anlikAbone", { abonelik: { endpoint: "https://updates.push.services.mozilla.com/wpush/v2/aaa", keys: alici().keys } });
  giden.length = 0;
  await a.call("dmGonder", { to: b.id, text: "ikinci" });
  await bekle(30);
  assert.deepEqual(giden.map(x => x.endpoint), [endpoint]);
  assert.match(r.coz(giden[0].govde).metin, /ikinci\s+\(\+1\)/);

  // Grup mesajı.
  const { id: gid } = await a.call("grupKur", { ad: "Cuma ekibi", uyeler: [b.id] });
  giden.length = 0;
  await a.call("grupMesaj", { grup: gid, text: "Selam grup" });
  await bekle(30);
  assert.equal(giden.length, 1);
  assert.deepEqual((({ baslik, url }) => ({ baslik, url }))(r.coz(giden[0].govde)), { baslik: "Cuma ekibi", url: "/mobil#grup/" + gid });

  // Kutuya yazılan bildirimler (ör. davet) de gider.
  giden.length = 0;
  await a.call("bildirimGonder", { kime: [b.id], metin: "not" });
  await bekle(30);
  assert.equal(giden.length, 1);
  assert.match(r.coz(giden[0].govde).baslik, /not gönderdi/);

  // Sayfası önünde açıkken (görünür) telefona ayrıca gitmez.
  await b.call("anlikDurum", { gorunur: true });
  giden.length = 0;
  await a.call("dmGonder", { to: b.id, text: "görüyor musun" });
  await bekle(30);
  assert.equal(giden.length, 0);
  await b.call("anlikDurum", { gorunur: false });

  // Türü kapatınca gelmez.
  await b.call("set", { path: `data/users/${b.id}/ayar/bildirim`, data: { kapali: { dm: true } } });
  giden.length = 0;
  await a.call("dmGonder", { to: b.id, text: "sessiz" });
  await bekle(30);
  assert.equal(giden.length, 0);
  await b.call("set", { path: `data/users/${b.id}/ayar/bildirim`, data: { kapali: {} } });

  // Deneme bildirimi görünürken de gider.
  await b.call("anlikDurum", { gorunur: true });
  giden.length = 0;
  assert.deepEqual(await b.call("anlikDene", {}), { cihaz: 1 });
  await bekle(30);
  assert.equal(r.coz(giden[0].govde).tur, "deneme");

  // Push hizmeti 410 (abonelik bitmiş) derse kayıt silinir.
  await b.call("anlikDurum", { gorunur: false });
  durumYap(410);
  await a.call("dmGonder", { to: b.id, text: "son" });
  await bekle(30);
  assert.equal(srv.store.list("_sys/anlik").filter(d => d.data.uid === b.id).length, 0);
  await bitir();
});

test("anlık: aynı cihaz başka hesaba geçer, çıkışta bırakılır, hesap silinince gider; _sys/anlik okunamaz", async () => {
  const { srv, kisi, bitir } = await kur();
  const a = await kisi("ayse"), b = await kisi("burak");
  const abonelik = { endpoint: "https://web.push.apple.com/QGx", keys: alici().keys };
  await a.call("anlikAbone", { abonelik });
  await b.call("anlikAbone", { abonelik });
  const kayit = () => srv.store.list("_sys/anlik").map(d => d.data.uid);
  assert.deepEqual(kayit(), [b.id]);
  await assert.rejects(b.call("get", { path: "_sys/vapid" }));
  await b.call("cikis", {});
  assert.deepEqual(kayit(), []);
  await a.call("anlikAbone", { abonelik });
  await a.call("anlikBirak", { endpoint: abonelik.endpoint });
  assert.deepEqual(kayit(), []);
  // Kişi başına en çok 10 cihaz.
  for (let i = 0; i < 12; i++) await a.call("anlikAbone", { abonelik: { endpoint: "https://fcm.googleapis.com/fcm/send/c" + i, keys: alici().keys } });
  assert.equal(kayit().length, 10);
  await bitir();
});

test("anlık: VAPID anahtarı yeniden açılışta aynı kalır", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  let srv = createServer({ dataDir: dir }); await srv.listen(0, "127.0.0.1");
  const v1 = srv.store.get("_sys/vapid"); await srv.close();
  srv = createServer({ dataDir: dir }); await srv.listen(0, "127.0.0.1");
  assert.deepEqual(srv.store.get("_sys/vapid"), v1); await srv.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("anlık: gelen sesli arama bildirimi (server/sesli.js için bildirim.cagri)", async () => {
  const { srv, kisi, bitir, giden } = await kur();
  const a = await kisi("ayse"), b = await kisi("burak");
  const r = alici();
  await b.call("anlikAbone", { abonelik: { endpoint: "https://fcm.googleapis.com/fcm/send/z", keys: r.keys } });
  assert.equal(srv.bildirim.cagri(b.id, { kimden: a.id, tur: "dm", id: a.id }), 1);
  await bekle(30);
  const y = r.coz(giden[0].govde);
  assert.equal(y.baslik, "ayse seni arıyor"); assert.equal(y.url, "/mobil#mesaj/" + a.id);
  assert.equal(srv.bildirim.cagri(a.id, { kimden: a.id }), 0); // kendine değil
  await bitir();
});
