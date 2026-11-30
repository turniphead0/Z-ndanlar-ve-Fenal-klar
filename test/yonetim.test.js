// Hata kaydı (server/hatalar.js) ve yönetim paneli işlemleri (server/yonetim.js).
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), os = require("os"), path = require("path");
const WebSocket = require("ws");
const { createServer } = require("../server");

function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`); let n = 0; const wait = new Map(), events = [];
  ws.on("message", raw => { const m = JSON.parse(raw); if (m.ev) return events.push(m); const w = wait.get(m.re); if (!w) return console.log("BEKLENMEYEN", JSON.stringify(m).slice(0,300)); wait.delete(m.re); m.error ? w.rej(Object.assign(new Error(m.error.message), m.error)) : w.res(m.result); });
  const call = (op, a) => new Promise((res, rej) => { const id = ++n; wait.set(id, { res, rej }); ws.send(JSON.stringify({ id, op, ...a })); });
  const kapandi = new Promise(r => ws.once("close", (kod, neden) => r({ kod, neden: String(neden) })));
  return { ws, call, events, kapandi, opened: new Promise(r => ws.once("open", r)) };
}
const post = async (port, p, body, headers = {}) => fetch(`http://127.0.0.1:${port}${p}`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });

async function kur() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  const srv = createServer({ dataDir: dir, hesap: "zorunlu", admin: "Kral" });
  const port = await srv.listen(0, "127.0.0.1");
  const acik = [];
  const baglan = async (userId, secret) => { const c = client(port); await c.opened; acik.push(c); const r = await c.call("hello", { userId, secret }); c.me = r.me; c.token = r.token; c.secret = r.secret; return c; };
  const gir = async ad => { const r = await (await post(port, "/api/hesap/kayit", { kullanici: ad, sifre: "ejderha42x" })).json(); const c = await baglan(r.userId, r.secret); c.kimlik = r; return c; };
  const bitir = async () => { for (const c of acik) c.ws.close(); await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); };
  return { srv, dir, port, gir, baglan, bitir };
}

test("hata kaydı: tarayıcı ve sunucu hataları toplanır, gruplanır; yalnızca admin görür", async () => {
  const k = await kur();
  try {
    const kral = await k.gir("Kral"), ali = await k.gir("Ali");
    // Tarayıcıdan gelen hata (aynı hata iki kez → tek kayıt, sayı 2); kim olduğu oturum anahtarından bulunur.
    const hata = { tur: "hata", ad: "TypeError", mesaj: "Cannot read properties of undefined (reading 'x')", yigin: "TypeError: Cannot read…\n    at ciz (http://x/ext/harita.js?v=abc:12:5)", sayfa: "/" };
    for (let i = 0; i < 2; i++) assert.equal((await post(k.port, "/api/hata", { token: ali.token, hatalar: [hata] })).status, 204);
    // Gürültü (tarayıcı eklentisi) kayda girmez.
    await post(k.port, "/api/hata", { hatalar: [{ mesaj: "x", yigin: "at chrome-extension://abc/x.js:1:1" }] });
    // Bozuk istek reddedilir.
    assert.equal((await post(k.port, "/api/hata", "{bozuk")).status, 400);
    // Sunucuda beklenmeyen hata (olağan hata kodları kayda girmez).
    k.srv.hatalar.kaydet("sunucu", "islem", new Error("bir şey patladı"), { uid: ali.me.id, islem: "deneme" });
    await assert.rejects(ali.call("rolVer", { kisi: ali.me.id, rol: "admin" }), { code: "permission_denied" });

    await assert.rejects(ali.call("hataListe", {}), { code: "permission_denied" });
    const l = await kral.call("hataListe", {});
    assert.equal(l.gruplar.length, 2, JSON.stringify(l.gruplar.map(g => g.mesaj)));
    const t = l.gruplar.find(g => g.kaynak === "tarayici");
    assert.equal(t.sayi, 2); assert.equal(t.ornekler[0].kisi, "Ali"); assert.equal(t.ornekler[0].sayfa, "/");
    assert.equal(l.ozet.acik, 2);
    assert.equal((await kral.call("hataListe", { kaynak: "sunucu" })).gruplar[0].mesaj, "bir şey patladı");
    assert.equal((await kral.call("hataListe", { q: "patladı" })).gruplar.length, 1);

    // Çözüldü → açık listeden çıkar; yeniden olursa kendiliğinden açılır.
    await kral.call("hataCozuldu", { hata: t.id });
    assert.equal((await kral.call("hataListe", {})).gruplar.length, 1);
    assert.equal((await kral.call("hataListe", { durum: "cozuldu" })).gruplar[0].id, t.id);
    await post(k.port, "/api/hata", { hatalar: [hata] });
    const y = (await kral.call("hataListe", {})).gruplar.find(g => g.id === t.id);
    assert.ok(y && !y.cozuldu && y.yeniden && y.sayi === 3);

    // Dosyaya yazılır ve sunucu yeniden açılınca geri gelir.
    k.srv.hatalar.flush();
    const kayit = JSON.parse(fs.readFileSync(path.join(k.dir, "hatalar.json"), "utf8"));
    assert.equal(kayit.gruplar.length, 2);

    assert.equal((await kral.call("hataSil", { hata: t.id })).silinen, 1);
    assert.equal((await kral.call("hataSil", { hepsi: true })).silinen, 1);
    assert.equal((await kral.call("hataListe", { durum: "hepsi" })).gruplar.length, 0);
  } finally { await k.bitir(); }
});

test("hata kaydı: tarayıcıdan gelen istekler adres başına sınırlanır, sayılar gruplamayı bozmaz", async () => {
  const k = await kur();
  try {
    const kral = await k.gir("Kral");
    let reddedilen = 0;
    for (let i = 0; i < 25; i++) if ((await post(k.port, "/api/hata", { mesaj: "Oyun bulunamadı: " + (1000 + i) })).status === 429) reddedilen++;
    assert.equal(reddedilen, 5); // dakikada en çok 20
    const l = await kral.call("hataListe", {});
    assert.equal(l.gruplar.length, 1);
    assert.equal(l.gruplar[0].sayi, 20);
  } finally { await k.bitir(); }
});

test("yönetim: özet, çevrimiçi, hesap listesi, askıya alma ve oturum kapatma", async () => {
  const k = await kur();
  try {
    const kral = await k.gir("Kral"), ali = await k.gir("Ali");
    await assert.rejects(ali.call("yonetimOzet", {}), { code: "permission_denied" });
    const o = await kral.call("yonetimOzet", {});
    assert.equal(o.sayilar.hesap, 2); assert.equal(o.sayilar.cevrimici, 2); assert.equal(o.yeniHesaplar.length, 14); assert.equal(o.yeniHesaplar[13], 2);
    assert.ok(o.bellek.sunucu > 0 && o.surum);

    const cv = await kral.call("cevrimici", {});
    assert.deepEqual(cv.map(x => x.kullanici).sort(), ["Ali", "Kral"]);

    const hl = await kral.call("hesapListe", {});
    assert.equal(hl.length, 2); assert.ok(hl.find(x => x.kullanici === "Kral").sabit);

    // Kendini ve ZM_ADMIN'i askıya alamaz.
    await assert.rejects(kral.call("hesapAskiya", { kisi: kral.me.id, aski: true }), { code: "failed_precondition" });
    // Ali askıya alınınca bağlantısı kapanır ve yeniden giremez; nedeni görür.
    await kral.call("hesapAskiya", { kisi: ali.me.id, aski: true, neden: "Küfür" });
    assert.equal((await ali.kapandi).kod, 4003);
    const tekrar = client(k.port); await tekrar.opened;
    await assert.rejects(tekrar.call("hello", { userId: ali.kimlik.userId, secret: ali.kimlik.secret }), e => e.code === "askida" && /Küfür/.test(e.message));
    tekrar.ws.close();
    assert.equal((await kral.call("yonetimOzet", {})).sayilar.askida, 1);
    // Askıdan çıkınca aynı oturumla yeniden girer.
    await kral.call("hesapAskiya", { kisi: ali.me.id, aski: false });
    const ali2 = await k.baglan(ali.kimlik.userId, ali.kimlik.secret);
    assert.equal(ali2.me.kullanici, "Ali");

    // Oturumları kapat: bağlantı kapanır ve eski oturum anahtarı artık geçmez.
    const r = await kral.call("oturumKapat", { kisi: ali.me.id });
    assert.ok(r.oturum >= 1);
    assert.equal((await ali2.kapandi).kod, 4001);
    const son = client(k.port); await son.opened;
    await assert.rejects(son.call("hello", { userId: ali.kimlik.userId, secret: ali.kimlik.secret }), { code: "login_required" });
    son.ws.close();
  } finally { await k.bitir(); }
});

test("yönetim sayfası sunulur", async () => {
  const k = await kur();
  try {
    const r = await fetch(`http://127.0.0.1:${k.port}/yonetim`);
    assert.equal(r.status, 200); assert.match(await r.text(), /yonetim\.js/);
    assert.equal((await fetch(`http://127.0.0.1:${k.port}/yonetim/yonetim.js`)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${k.port}/yonetim/yok.js`)).status, 404);
  } finally { await k.bitir(); }
});
