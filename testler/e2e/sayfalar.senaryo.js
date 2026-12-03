// Bütün sayfalar açılıyor mu, tarayıcı konsolunda ciddi hata var mı? Masaüstü ve telefon genişliğinde.
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { hedefHazirla } = require("../ortak/hedef");
const { Hesaplar } = require("../ortak/istemci");
const T = require("../ortak/tarayici");

let H, hesaplar, kisi, d;
const senaryo = T.senaryoSarici(() => (d ? [d] : []));
before(async () => { H = await hedefHazirla(); hesaplar = new Hesaplar(H); kisi = await hesaplar.yeni("sayfa"); d = await T.tarayiciAc(); });
after(async () => { if (d) await d.quit(); await hesaplar?.kapat(); await H?.kapat(); });

const SAYFALAR = [
  { yol: "/", bekle: "#app, body", ad: "Masalar (lobi)" },
  { yol: "/oyunlar", bekle: "#ana", ad: "Masa oyunları" },
  { yol: "/forum", bekle: "#ana", ad: "Forum" },
  { yol: "/forum/yeni", bekle: "#ana", ad: "Forum yeni konu" },
  { yol: "/profil", bekle: "body", ad: "Profil" },
  { yol: "/mobil", bekle: "body", ad: "Mobil uygulama" },
  { yol: "/baglanti", bekle: "body", ad: "Bağlantı testi" },
];

test("giriş yapmadan ana sayfa giriş penceresini gösterir", senaryo("girissiz-ana", async () => {
  await d.get(T.tarayiciAdresi(H.url) + "/");
  await d.executeScript("localStorage.clear()"); await d.navigate().refresh();
  await T.metinBekle(d, ".zm-giris", "Giriş yap");
  assert.match(await d.getTitle(), /Zar Masas/);
}));

for (const s of SAYFALAR) {
  test(`sayfa açılır: ${s.ad} (${s.yol})`, senaryo("sayfa" + s.yol, async t => {
    if (!kisi) return t.skip("ZM_TEST_HESAPLARI verilmedi");
    await T.oturumAc(d, H.url, kisi, s.yol);
    await T.bul(d, s.bekle);
    await d.sleep(1200); // eklentiler ve canlı bağlantı otursun
    const govde = await (await T.bul(d, "body")).getText();
    assert.ok(govde.trim().length > 20, "sayfa boş görünüyor");
    assert.doesNotMatch(govde, /Sunucuda bir hata oldu|internal/i);
    const hatalar = await T.konsolHatalari(d);
    assert.deepStrictEqual(hatalar, [], "tarayıcı konsolunda hata var:\n" + hatalar.join("\n"));
  }));
}

test("[UI-24, UI-25] telefon genişliğinde lobi ve mobil sayfa yatay kaydırma yapmaz", senaryo("telefon", async t => {
  if (!kisi) return t.skip("ZM_TEST_HESAPLARI verilmedi");
  const tel = await T.tarayiciAc({ genislik: 390, yukseklik: 844, telefon: true });
  try {
    for (const yol of ["/", "/mobil", "/oyunlar", "/forum"]) {
      await T.oturumAc(tel, H.url, kisi, yol); await T.bul(tel, "body"); await tel.sleep(1200);
      const [sw, cw] = await tel.executeScript("return [document.documentElement.scrollWidth, document.documentElement.clientWidth]");
      assert.ok(sw <= cw + 2, `${yol}: sayfa ${sw}px, ekran ${cw}px (yatay kaydırma var)`);
    }
    await T.ekranGoruntusu(tel, "telefon-lobi");
  } finally { await tel.quit(); }
}));
