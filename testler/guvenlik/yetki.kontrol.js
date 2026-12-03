// Yetki (WebSocket): bir kişi başkasının verisini okuyup yazabiliyor mu, sunucunun yazdığı yollara yazabiliyor mu,
// admin işlemlerini yapabiliyor mu, fısıltıları görebiliyor mu?
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { ortamKur, reddedilir } = require("./ortam");

let O, A, B, C;
before(async () => {
  O = await ortamKur();
  if (O.hesapVar(3)) { A = await O.baglan(O.a); B = await O.baglan(O.b); C = await O.baglan(O.c); }
});
after(async () => { await O?.kapat(); });
const gerekli = t => { if (!A) { t.skip("3 test hesabı gerekli (canlıda ZM_TEST_HESAPLARI)"); return false; } return true; };

test("[YET-02] kişisel veri (data/users/<başkası>) okunamaz, yazılamaz, abone olunamaz", async t => {
  if (!gerekli(t)) return;
  await A.call("set", { path: `data/users/${A.uid}/notlar/gizli`, data: { metin: "A'nın gizli notu" } });
  const yol = `data/users/${A.uid}/notlar/gizli`;
  await reddedilir(assert, B.call("get", { path: yol }), "permission_denied", "başkasının notunu okuma");
  await reddedilir(assert, B.call("set", { path: yol, data: { metin: "ele geçirildi" } }), "permission_denied", "başkasının notuna yazma");
  await reddedilir(assert, B.call("delete", { path: yol }), "permission_denied", "başkasının notunu silme");
  await reddedilir(assert, B.call("query", { path: `data/users/${A.uid}/notlar` }), "permission_denied", "başkasının notlarını listeleme");
  await reddedilir(assert, B.call("sub", { sid: "x", kind: "col", path: `data/users/${A.uid}/notlar` }), "permission_denied", "başkasının notlarına abone olma");
  await A.call("delete", { path: yol });
});

test("[YET-01, YET-06] yol hileleri (.., boş parça, _sys) işe yaramaz", async t => {
  if (!gerekli(t)) return;
  for (const yol of [`data/users/${B.uid}/../${A.uid}/notlar/x`, `data/users/${B.uid}/./x`, `data/users//${A.uid}/x`, "_sys/hesap/" + O.a.ad.toLowerCase(), "_sys/oturum", "_sys/users/" + A.uid, "/_sys/rol", "_sys"]) {
    await reddedilir(assert, B.call("get", { path: yol }), "permission_denied", `okuma ${yol}`);
    await reddedilir(assert, B.call("set", { path: yol + "/y", data: { x: 1 } }), "permission_denied", `yazma ${yol}`);
  }
  await reddedilir(assert, B.call("query", { path: "_sys/hesap" }), "permission_denied", "hesap listesini okuma");
});

test("[YET-05] sunucunun yazdığı yollara (sohbet, forum, tahta, mesajlar) doğrudan yazılamaz", async t => {
  if (!gerekli(t)) return;
  for (const yol of ["chat/g-x/sahte", "forum/tsahte", "boards/sahte", "kartoyun/sahte", `data/users/${B.uid}/dm/${A.uid}/sahte`, `data/users/${B.uid}/arkadas/${A.uid}`, `data/users/${B.uid}/bildirim/sahte`, `data/users/${B.uid}/engel/${A.uid}`]) {
    await reddedilir(assert, B.call("set", { path: yol, data: { text: "sahte", by: A.uid } }), "permission_denied", `yazma ${yol}`);
  }
});

test("[YON-01] admin işlemleri sıradan hesaba kapalı", async t => {
  if (!gerekli(t)) return;
  const islemler = [["yonetimOzet", {}], ["cevrimici", {}], ["hesapListe", {}], ["hesapAskiya", { kisi: A.uid, aski: true }], ["oturumKapat", { kisi: A.uid }],
    ["rolListe", {}], ["rolVer", { kisi: B.uid, rol: "admin" }], ["hesapAc", { kullanici: "kotu_admin", sifre: "kotu-admin-sifre-1", rol: "admin" }],
    ["hataListe", {}], ["hataSil", { hata: "x" }], ["sikayetListe", {}], ["sikayetKapat", { sikayet: "x" }], ["kotaAyar", { kisi: B.uid, mb: 99999 }], ["forumPin", { topic: "tx", sabit: true }]];
  for (const [op, arg] of islemler) await reddedilir(assert, B.call(op, arg), ["permission_denied", "not_found", "invalid_argument"], `sıradan hesapla ${op}`);
  // Kendini admin yapamadı mı?
  const h = await B.call("get", { path: `data/users/${B.uid}/x` }).catch(() => null);
  assert.ok(!B.hello.me.rol, "B'nin rolü olmamalı");
});

test("tester rolü admin işlemi yapamaz ve kendini yükseltemez", async t => {
  if (!gerekli(t) || O.H.canli) return t.skip("canlıda rol verilmez");
  const tester = await O.hesaplar.yeni("tester", "tester"), T = await O.baglan(tester);
  assert.equal(T.hello.me.rol, "tester");
  await reddedilir(assert, T.call("rolVer", { kisi: T.uid, rol: "admin" }), "permission_denied", "tester kendini admin yapma");
  await reddedilir(assert, T.call("hesapAc", { kullanici: "tst_" + Date.now().toString(36).slice(-6), sifre: "uzun-bir-sifre-42" }), "permission_denied", "tester hesap açma");
  await reddedilir(assert, T.call("yonetimOzet", {}), "permission_denied", "tester yönetim özeti");
});

test("[SOH-02, SOH-04] başkalarının özel sohbet ve fısıltıları görünmez; üye olmayan masaya yazamaz", async t => {
  if (!gerekli(t)) return;
  const gid = "g-guv" + Date.now().toString(36);
  await A.call("set", { path: "games/" + gid, data: { id: gid, name: "Güvenlik masası", system: "dnd5e", dms: { [A.uid]: true }, players: { [B.uid]: { joined: Date.now() } }, pending: {}, open: false, created: Date.now(), createdBy: A.uid } });
  await A.call("chatSend", { game: gid, text: "gizli fısıltı", to: B.uid });
  await reddedilir(assert, C.call("chatSend", { game: gid, text: "üye değilim" }), "permission_denied", "üye olmayan masaya yazma");
  await reddedilir(assert, B.call("chatClear", { game: gid }), "permission_denied", "oyuncunun sohbeti temizlemesi");
  const ortak = await C.call("query", { path: "chat/" + gid });
  assert.ok(!ortak.some(d => /gizli fısıltı/.test(JSON.stringify(d))), "fısıltı ortak sohbette görünüyor");
  await reddedilir(assert, C.call("query", { path: `data/users/${B.uid}/chat/${gid}` }), "permission_denied", "başkasının fısıltı kutusu");
  const bKutu = await B.call("query", { path: `data/users/${B.uid}/chat/${gid}` });
  assert.ok(bKutu.some(d => /gizli fısıltı/.test(JSON.stringify(d))), "fısıltı alıcıya ulaşmadı");
  await A.call("chatClear", { game: gid }).catch(() => {});
  await A.call("delete", { path: "games/" + gid });
});

test("arkadaş olmayana özel mesaj gönderilemez; başkasının forum konusu silinemez", async t => {
  if (!gerekli(t)) return;
  await reddedilir(assert, C.call("dmGonder", { to: A.uid, text: "merhaba" }), "permission_denied", "arkadaş olmayana DM");
  if (O.H.canli) return;
  const k = await A.call("forumTopic", { title: "Güvenlik testi konusu", body: "silinmemeli", kategori: "Genel sohbet" });
  await reddedilir(assert, B.call("forumDelete", { topic: k.id }), "permission_denied", "başkasının konusunu silme");
  await A.call("forumDelete", { topic: k.id });
});

test("[MOY-01] masa oyunu: sırası olmayan ya da oturmayan kişi hamle yapamaz", async t => {
  if (!gerekli(t)) return;
  const r = await A.call("bgNew", { oyun: "satranc", ad: "Güvenlik" });
  await A.call("bgSit", { board: r.id, koltuk: 0 }); await B.call("bgSit", { board: r.id, koltuk: 1 });
  await reddedilir(assert, C.call("bgMove", { board: r.id, hamle: { from: 52, to: 36 } }), ["not_your_turn", "permission_denied", "illegal", "invalid_argument"], "oturmayan kişinin hamlesi");
  await reddedilir(assert, C.call("bgDelete", { board: r.id }), "permission_denied", "başkasının tahtasını silme");
  await reddedilir(assert, C.call("bgReset", { board: r.id }), "permission_denied", "başkasının tahtasını sıfırlama");
  await A.call("bgDelete", { board: r.id });
});

// BİLİNEN RİSK: oyun belgeleri (games/<oyun>) istemci tarafından yazılır. Sunucu, yazan kişinin o oyunun DM'i olup
// olmadığına bakmıyor; giriş yapmış herhangi biri başka bir oyunu değiştirebilir ya da kendini DM yapabilir.
// Düzeltilince bu testin "todo" işareti kaldırılmalı.
test("[YET-03, YET-04] BİLİNEN RİSK: üye olmayan kişi başkasının oyununu değiştirememeli", { todo: "sunucu games/* yazımında DM/üye denetimi yapmıyor" }, async t => {
  if (!gerekli(t)) return;
  const gid = "g-risk" + Date.now().toString(36);
  await A.call("set", { path: "games/" + gid, data: { id: gid, name: "A'nın oyunu", system: "dnd5e", dms: { [A.uid]: true }, players: {}, pending: {}, open: false, created: Date.now(), createdBy: A.uid } });
  try {
    await reddedilir(assert, C.call("update", { path: "games/" + gid, data: { [`dms.${C.uid}`]: true } }), "permission_denied", "yabancının kendini DM yapması");
    await reddedilir(assert, C.call("set", { path: `games/${gid}/chars/sahte`, data: { name: "yabancının karakteri" } }), "permission_denied", "yabancının o masaya karakter yazması");
    await reddedilir(assert, C.call("delete", { path: "games/" + gid }), "permission_denied", "yabancının oyunu silmesi");
  } finally { await A.call("delete", { path: "games/" + gid }).catch(() => {}); }
});

// BİLİNEN RİSK (UAT B-02): uygulamanın kullanmadığı yollara sınırsız boyut ve sayıda belge yazılabiliyor. Bütün veri
// bellekte tutulduğu için 1 GB'lık sunucuda tek bir kötü niyetli hesap belleği doldurabilir.
test("[YET-07, YET-08] BİLİNEN RİSK: bilinmeyen yollara ve çok büyük belgeler yazılamamalı", { todo: "sunucu izinli koleksiyon listesi ve belge boyutu sınırı uygulamıyor" }, async t => {
  if (!gerekli(t) || O.H.canli) return t.skip("canlıya büyük belge yazılmaz");
  const buyuk = "x".repeat(600 * 1024);
  try {
    await reddedilir(assert, B.call("set", { path: "cop/" + B.uid, data: { x: 1 } }), ["permission_denied", "invalid_argument"], "uygulamanın kullanmadığı yola yazma");
    await reddedilir(assert, B.call("set", { path: `data/users/${B.uid}/buyuk/a`, data: { x: buyuk } }), ["too_large", "invalid_argument", "quota_exceeded"], "600 KB'lık belge");
  } finally { await B.call("delete", { path: "cop/" + B.uid }).catch(() => {}); await B.call("delete", { path: `data/users/${B.uid}/buyuk/a` }).catch(() => {}); }
});
