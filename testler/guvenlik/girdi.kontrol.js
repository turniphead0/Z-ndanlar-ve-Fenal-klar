// Kötü niyetli girdi: bozuk mesajlar, dev yük, prototip kirletme, HTML/betik enjeksiyonu, sel (flood) ve
// tek adresten bağlantı yığma. Sunucu çökmemeli, sınırlar devreye girmeli.
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { ortamKur, reddedilir } = require("./ortam");
const { Baglanti } = require("../ortak/istemci");

let O;
before(async () => { O = await ortamKur(); });
after(async () => { await O?.kapat(); });
const ayakta = async () => assert.equal((await O.istek("/api/info")).durum, 200, "sunucu cevap vermiyor");

test("bozuk WebSocket mesajları bağlantıyı ve sunucuyu düşürmez", async t => {
  if (!O.a) return t.skip("test hesabı yok");
  const b = await O.baglan(O.a);
  for (const ham of ["{", "null", "[]", "12", '"x"', '{"op":null}', '{"id":1,"op":"get","path":null}', '{"id":2,"op":"get","path":{"a":1}}', '{"id":3,"op":"set","path":["games","x"]}', "\u0000\u0001", '{"id":4,"op":"bilinmeyen"}']) b.gonderHam(ham);
  const r = await b.call("get", { path: `data/users/${b.uid}/yok` });
  assert.equal(r.exists, false, "bozuk mesajlardan sonra bağlantı çalışmıyor");
  await ayakta();
});

test("prototip kirletme (__proto__, constructor) denemeleri etkisiz", async t => {
  if (!O.a) return t.skip("test hesabı yok");
  const b = await O.baglan(O.a), kok = `data/users/${b.uid}/proto`;
  await b.call("set", { path: kok + "/a", data: JSON.parse('{"__proto__":{"kirli":1},"x":1}') }).catch(() => {});
  await b.call("update", { path: kok + "/a", data: { "__proto__.kirli": 1, "constructor.prototype.kirli": 1 } }).catch(() => {});
  await b.call("set", { path: kok + "/__proto__", data: { kirli: 1 } }).catch(() => {});
  const r = await b.call("get", { path: `data/users/${b.uid}/hic-yok` });
  assert.equal(r.kirli, undefined); assert.equal(({}).kirli, undefined);
  const yeni = await O.baglan(O.a); // sunucu yeni nesnelerde "kirli" görüyorsa hello cevabına da sızar
  assert.equal(yeni.hello.kirli, undefined, "sunucudaki nesneler kirlendi");
  await b.call("delete", { path: kok + "/a" }).catch(() => {});
  await ayakta();
});

test("forum: başlıktaki HTML, sunucunun ürettiği sayfada kaçışlanır (XSS)", async t => {
  if (!O.a || O.H.canli) return t.skip("canlı forumda konu açılmaz");
  const b = await O.baglan(O.a);
  const yuk = `"><script>alert(1)</script><img src=x onerror=alert(2)>`;
  const k = await b.call("forumTopic", { title: "XSS " + yuk, body: yuk, kategori: "Genel sohbet" });
  const s = await O.istek("/forum/" + k.id);
  assert.equal(s.durum, 200);
  assert.ok(!s.metin.includes("<script>alert(1)</script>"), "betik etiketi sayfaya ham girdi");
  assert.ok(!/<img src=x onerror/i.test(s.metin), "img onerror sayfaya ham girdi");
  await b.call("forumDelete", { topic: k.id });
});

test("sohbet seli: 5 saniyede 8'den çok mesaj reddedilir", async t => {
  if (!O.a || !O.yikiciSerbest) return t.skip("canlıda sel denemesi yapılmaz");
  const b = await O.baglan(O.a), gid = "g-sel" + Date.now().toString(36);
  await b.call("set", { path: "games/" + gid, data: { id: gid, name: "Sel", system: "dnd5e", dms: { [b.uid]: true }, players: {}, pending: {}, created: Date.now(), createdBy: b.uid } });
  const sonuc = await Promise.allSettled(Array.from({ length: 15 }, (_, i) => b.call("chatSend", { game: gid, text: "sel " + i })));
  const red = sonuc.filter(x => x.status === "rejected" && x.reason.code === "rate_limited").length;
  assert.ok(red >= 5, `15 mesajdan yalnızca ${red} tanesi sınırlandı`);
  await b.call("chatClear", { game: gid }); await b.call("delete", { path: "games/" + gid });
});

test("[PER-02] tek adresten 40'tan fazla eşzamanlı bağlantı reddedilir", async t => {
  if (!O.yikiciSerbest || !O.H.kendi) return t.skip("yalnızca bu aracın başlattığı sunucuda (varsayılan sınırla) denenir");
  const acik = [];
  for (let i = 0; i < 45; i++) { const b = new Baglanti(O.H.url); acik.push(b); }
  await Promise.allSettled(acik.map(b => b.acildi));
  const kapananlar = await Promise.all(acik.map(b => Promise.race([b.kapandi, new Promise(r => setTimeout(() => r(null), 1500))])));
  const reddedilen = kapananlar.filter(k => k && k.kod === 1008).length;
  for (const b of acik) b.kapat();
  assert.ok(reddedilen >= 4, `45 bağlantıdan ${reddedilen} tanesi reddedildi (en az 5 beklenir)`);
  await new Promise(r => setTimeout(r, 300)); await ayakta();
});

test("16 MB'tan büyük WebSocket çerçevesi yalnızca o bağlantıyı kapatır, sunucu ayakta kalır", async t => {
  // Bu deneme düzeltmeden önce bütün sunucuyu kapatıyordu (tek bir istekle hizmet dışı bırakma). Canlıda yapılmaz.
  if (!O.yikiciSerbest) return t.skip("canlıda denenmez: sunucu eski sürümdeyse kapanır");
  const b = new Baglanti(O.H.url); await b.acildi;
  // Yalnızca çerçeve başlığı: 64 bitlik uzunluk alanında 17 MB yazan maskeli ikili çerçeve (gerçekte 17 MB gönderilmez).
  const baslik = Buffer.alloc(14); baslik[0] = 0x82; baslik[1] = 0x80 | 127; baslik.writeBigUInt64BE(BigInt(17 * 1024 * 1024), 2);
  b.ws._socket.write(baslik);
  const k = await Promise.race([b.kapandi, new Promise(r => setTimeout(() => r(null), 10000))]);
  assert.ok(k && k.kod === 1009, "bağlantı 1009 (çok büyük) ile kapanmalıydı: " + JSON.stringify(k));
  await new Promise(r => setTimeout(r, 300));
  await ayakta();
});
