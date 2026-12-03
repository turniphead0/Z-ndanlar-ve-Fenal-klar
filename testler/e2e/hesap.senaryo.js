// Hesap akışları gerçek giriş penceresi üzerinden: kayıt, yanlış şifre, giriş, çıkış.
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { hedefHazirla } = require("../ortak/hedef");
const { Hesaplar } = require("../ortak/istemci");
const T = require("../ortak/tarayici");

let H, hesaplar, d;
const senaryo = T.senaryoSarici(() => (d ? [d] : []));
before(async () => { H = await hedefHazirla(); hesaplar = new Hesaplar(H); d = await T.tarayiciAc(); });
after(async () => { if (d) await d.quit(); await hesaplar?.kapat(); await H?.kapat(); });

async function girisPenceresi() {
  await d.get(T.tarayiciAdresi(H.url) + "/");
  await d.executeScript("localStorage.clear()"); await d.navigate().refresh();
  await T.gorunurBul(d, '.zm-giris input[name="kullanici"]');
}
let senaryoCaptcha = false;
const ad = "ui_" + Date.now().toString(36).slice(-7), sifre = "mavi-ejder-" + Math.floor(Math.random() * 1e4);

test("[UI-01] kayıt: Hesap oluştur sekmesinden yeni hesap açılır ve lobiye girilir", senaryo("ui-kayit", async t => {
  if (H.canli) return t.skip("canlı sunucuda hesap açılmaz");
  // Not: yerel olmayan adreslerden 1 kayıttan sonra "insan mısın?" resmi çıkar; yerel sunucuda çıkmaz.
  await girisPenceresi();
  await T.tikla(d, '.zm-giris [data-gmod="kayit"]');
  await T.yaz(d, '.zm-giris input[name="kullanici"]', ad);
  await T.yaz(d, '.zm-giris input[name="sifre"]', sifre);
  await T.yaz(d, '.zm-giris input[name="sifre2"]', sifre);
  await T.tikla(d, '.zm-giris button[type="submit"], .zm-giris .btn.pri');
  // Docker'daki kopyada istekler yerel adresten gelmez; bir kayıttan sonra "insan mısın?" resmi çıkar (otomasyonla geçilmez, doğrusu bu).
  await d.wait(async () => (await d.findElements(T.By.css(".zm-giris"))).length === 0 || (await d.findElements(T.By.css(".zm-insan"))).length > 0, 15000, "giriş penceresi kapanmadı");
  if ((await d.findElements(T.By.css(".zm-insan"))).length) { senaryoCaptcha = true; return t.skip("kayıtta 'insan mısın?' resmi çıktı (yerel olmayan adres); resim otomasyonla geçilmez"); }
  await T.metinBekle(d, "body", "Yeni oyun");
  const uid = await d.executeScript("return localStorage.getItem('zm-uid')");
  assert.ok(uid, "oturum kaydedilmedi");
}));

test("[HES-02] kayıt: zayıf şifre reddedilir", senaryo("ui-zayif-sifre", async t => {
  if (H.canli) return t.skip("canlı sunucuda hesap açılmaz");
  await girisPenceresi();
  await T.tikla(d, '.zm-giris [data-gmod="kayit"]');
  await T.yaz(d, '.zm-giris input[name="kullanici"]', "zayif_" + Date.now().toString(36).slice(-5));
  await T.yaz(d, '.zm-giris input[name="sifre"]', "12345678");
  await T.yaz(d, '.zm-giris input[name="sifre2"]', "12345678");
  await T.tikla(d, '.zm-giris button[type="submit"], .zm-giris .btn.pri');
  await T.metinBekle(d, ".zm-giris .jerr", /.{5,}/);
}));

test("[HES-05] giriş: yanlış şifrede hata mesajı çıkar, pencere açık kalır", senaryo("ui-yanlis-sifre", async t => {
  const k = H.canli ? hesaplar.hazirHesaplar()[0] : { ad };
  if (!k) return t.skip("ZM_TEST_HESAPLARI verilmedi");
  await girisPenceresi();
  await T.yaz(d, '.zm-giris input[name="kullanici"]', k.ad);
  await T.yaz(d, '.zm-giris input[name="sifre"]', "kesinlikle-yanlis-sifre");
  await T.tikla(d, '.zm-giris button[type="submit"], .zm-giris .btn.pri');
  await T.metinBekle(d, ".zm-giris .jerr", /yanlış|wrong/i);
}));

test("giriş ve çıkış: profil menüsünden çıkış yapılır, oturum silinir", senaryo("ui-giris-cikis", async t => {
  const k = H.canli ? hesaplar.hazirHesaplar()[0] : senaryoCaptcha ? await hesaplar.yeni("ui") : { ad, sifre };
  if (!k) return t.skip("ZM_TEST_HESAPLARI verilmedi");
  await girisPenceresi();
  await T.yaz(d, '.zm-giris input[name="kullanici"]', k.ad);
  await T.yaz(d, '.zm-giris input[name="sifre"]', k.sifre);
  await T.tikla(d, '.zm-giris button[type="submit"], .zm-giris .btn.pri');
  await d.wait(async () => (await d.findElements(T.By.css(".zm-giris"))).length === 0, 15000, "giriş olmadı");
  await T.pencereleriKapat(d);
  await T.tikla(d, "[data-zo-ben]");
  await T.tikla(d, "[data-zo-cikis]"); // ilk tık "Emin misin?" sorar
  await T.tikla(d, "[data-zo-cikis]");
  await T.gorunurBul(d, '.zm-giris input[name="kullanici"]');
  assert.equal(await d.executeScript("return localStorage.getItem('zm-secret')"), null);
}));
