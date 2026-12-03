// Forum (konu açma, HTML kaçışı), masa oyunları (oda açma, iki kişi oturma) ve yönetim paneli (yalnızca admin).
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { hedefHazirla } = require("../ortak/hedef");
const { Hesaplar, baglan } = require("../ortak/istemci");
const T = require("../ortak/tarayici");

let H, hesaplar, a, b, d;
const senaryo = T.senaryoSarici(() => (d ? [d] : []));
before(async () => { H = await hedefHazirla(); hesaplar = new Hesaplar(H); a = await hesaplar.yeni("forum"); b = await hesaplar.yeni("rakip"); d = await T.tarayiciAc(); });
after(async () => { if (d) await d.quit(); await hesaplar?.kapat(); await H?.kapat(); });

test("[FOR-01, FOR-03] forum: yeni konu açılır, kendi adresinde görünür; HTML kod olarak çalışmaz", senaryo("forum-konu", async t => {
  if (!a) return t.skip("ZM_TEST_HESAPLARI verilmedi");
  if (H.canli) return t.skip("canlı forumda kalıcı konu açılmaz");
  const baslik = `Selenium konusu <img src=x onerror="window.__xss=1"> ${Date.now().toString(36)}`;
  await T.oturumAc(d, H.url, a, "/forum/yeni");
  await T.yaz(d, "#fBaslik", baslik);
  await T.yaz(d, "#fGovde", "Otomasyon testi tarafından açıldı. <script>window.__xss=2</script>");
  await T.tikla(d, '#yenif button[type="submit"]');
  await T.adresBekle(d, /\/forum\/t[0-9a-z]+/);
  await T.metinBekle(d, "#ana", "Selenium konusu");
  await d.navigate().refresh(); // sunucunun ürettiği sayfa (paylaşım önizlemesi başlıkları) da denensin
  await T.metinBekle(d, "#ana", "Otomasyon testi");
  assert.equal(await d.executeScript("return window.__xss || null"), null, "forum içeriği sayfada kod olarak çalıştı (XSS)");
}));

test("[MOY-03, UI-16] masa oyunları: tavla odası açılır, ikinci oyuncu oturur, tahta görünür", senaryo("tavla-oda", async t => {
  if (!a || !b) return t.skip("en az 2 test hesabı gerekli");
  await T.oturumAc(d, H.url, a, "/oyunlar");
  await T.tikla(d, T.metinli("Oyun seçenekleri"));
  await T.tikla(d, '[data-yeni="tavla"]');
  await T.yaz(d, "#odaAdi", "Selenium tavla");
  await T.tikla(d, ".pencere-ic button.pri");
  // "Oyun seçenekleri" sekmesi adresi #secenekler yapar; odanın kendi adresini (#b…) bekle, yoksa sekme adresi
  // oda kimliği sanılır ("Böyle bir tahta yok").
  await T.adresBekle(d, /#(?!secenekler$|acik$)[^#]+$/);
  const oda = (await d.getCurrentUrl()).split("#")[1];
  const rakip = await baglan(H.url, b);
  try { await rakip.call("bgSit", { board: oda, koltuk: 1 }); } finally { await rakip.kapat(); }
  await T.metinBekle(d, "#ana", /Zar|Sıra|sıra/);
  await T.ekranGoruntusu(d, "tavla-odasi");
}));

test("[UI-19] yönetim paneli: admin olmayan kişi içeri giremez", senaryo("yonetim-red", async t => {
  if (!a) return t.skip("ZM_TEST_HESAPLARI verilmedi");
  await T.oturumAc(d, H.url, a, "/yonetim");
  await T.metinBekle(d, "body", /yalnızca adminler/i);
}));

test("[YON-02] yönetim paneli: admin özet, hatalar ve hesaplar sekmelerini görür", senaryo("yonetim-admin", async t => {
  if (H.canli) return t.skip("canlı sunucuda testler admin hesabı kullanmaz");
  const yon = await hesaplar.yonetici();
  await T.oturumAc(d, H.url, yon, "/yonetim");
  await T.gorunurBul(d, '[data-sekme="hesaplar"]');
  await T.tikla(d, '[data-sekme="hesaplar"]');
  await T.metinBekle(d, "body", a ? a.ad : yon.ad);
  await T.tikla(d, '[data-sekme="hatalar"]');
  await T.adresBekle(d, /#hatalar/);
}));
