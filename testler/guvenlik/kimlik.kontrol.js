// Kimlik doğrulama ve oturum: girişsiz işlem, uydurma oturum, çıkışın oturumu gerçekten kapatması,
// şifre kuralları, hesap kilidi ve adres başına deneme sınırı.
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { ortamKur, reddedilir } = require("./ortam");
const { Baglanti } = require("../ortak/istemci");

let O;
before(async () => { O = await ortamKur(); });
after(async () => { await O?.kapat(); });

test("[HES-01] giriş yapmadan hiçbir WebSocket işlemi çalışmaz", async () => {
  const b = new Baglanti(O.H.url); await b.acildi;
  for (const [op, arg] of [["get", { path: "games" }], ["query", { path: "games" }], ["set", { path: "games/x", data: {} }], ["yonetimOzet", {}], ["hesapAc", { kullanici: "kotu", sifre: "kotu-sifre-123" }], ["chatSend", { game: "x", text: "a" }], ["forumTopic", { title: "a" }]]) {
    await reddedilir(assert, b.call(op, arg), "unauthorized", `girişsiz ${op}`);
  }
  await b.kapat();
});

test("uydurma ya da başkasının kimliğiyle oturum açılamaz", async t => {
  const b = new Baglanti(O.H.url); await b.acildi;
  await reddedilir(assert, b.call("hello", { userId: "u-0000000000000000", secret: "0".repeat(32) }), "login_required", "uydurma oturum");
  if (O.a) await reddedilir(assert, b.call("hello", { userId: O.a.userId, secret: "yanlis-gizli-anahtar" }), "login_required", "doğru kimlik + yanlış anahtar");
  await reddedilir(assert, b.call("hello", { ownerKey: "0123456789abcdef0123456789abcdef" }), "login_required", "uydurma sahip anahtarı");
  await b.kapat();
});

test("çıkış yapınca o oturum anahtarı bir daha kullanılamaz", async t => {
  if (O.H.canli) return t.skip("canlıda hazır test hesaplarının oturumu kapatılmaz");
  const h = await O.hesaplar.yeni("cikis");
  const b1 = await O.baglan(h);
  await b1.call("cikis", {});
  await b1.kapat();
  const b2 = new Baglanti(O.H.url); await b2.acildi;
  await reddedilir(assert, b2.call("hello", { userId: h.userId, secret: h.secret }), "login_required", "çıkıştan sonra eski anahtar");
  await b2.kapat();
});

test("[HES-02] zayıf şifreyle hesap açılamaz", async t => {
  if (O.H.canli) return t.skip("canlıda hesap açma denenmez");
  for (const sifre of ["1234567", "12345678", "password", "qwertyui", "aaaaaaaa"]) {
    const r = await O.post("/api/hesap/kayit", { kullanici: "zayif" + Math.random().toString(36).slice(2, 7), sifre });
    assert.equal(r.durum, 400, `"${sifre}" kabul edildi`);
  }
});

test("kullanıcı adı numaralandırma: olmayan hesapla yanlış şifre aynı cevabı verir", async t => {
  if (!O.a) return t.skip("test hesabı yok");
  const r1 = await O.post("/api/hesap/giris", { kullanici: "boyle-biri-yok-" + Date.now(), sifre: "yanlis-sifre-1" });
  const r2 = await O.post("/api/hesap/giris", { kullanici: O.a.ad, sifre: "yanlis-sifre-1" });
  assert.equal(r1.durum, r2.durum);
  assert.equal(r1.json.message, r2.json.message, "mesajlar farklıysa hangi adların kayıtlı olduğu anlaşılır");
});

test("[HES-06] kaba kuvvet: 5 yanlış şifreden sonra hesap 15 dakika kilitlenir", async t => {
  if (!O.yikiciSerbest) return t.skip("canlıda hesap kilitlenmez (yıkıcı deneme)");
  const h = await O.hesaplar.yeni("kilit");
  for (let i = 0; i < 5; i++) await O.post("/api/hesap/giris", { kullanici: h.ad, sifre: "yanlis-" + i }, { "X-Forwarded-For": "10.9.8." + i });
  const r = await O.post("/api/hesap/giris", { kullanici: h.ad, sifre: h.sifre });
  assert.equal(r.durum, 429, "doğru şifre de kilit süresince reddedilmeli");
});

test("[HES-07] kaba kuvvet: tek adresten 10 hatalı denemeden sonra adres bekletilir (X-Forwarded-For ile aşılamaz)", async t => {
  if (!O.yikiciSerbest) return t.skip("canlıda adres engellenmez (yıkıcı deneme)");
  for (let i = 0; i < 11; i++) await O.post("/api/hesap/giris", { kullanici: "yok" + i + Date.now(), sifre: "x" }, { "X-Forwarded-For": "1.2.3." + i });
  const r = await O.post("/api/hesap/giris", { kullanici: "kimse" + Date.now(), sifre: "x" });
  assert.equal(r.durum, 429);
});
