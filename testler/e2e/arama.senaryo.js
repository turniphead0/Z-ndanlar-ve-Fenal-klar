// Genel arama (Ctrl+K): kutu açılır, forumdaki bir konu bulunur. README'deki "yeni senaryo" örneğinin tam hâli.
const { test, before, after } = require("node:test");
const { hedefHazirla } = require("../ortak/hedef");
const { Hesaplar, baglan } = require("../ortak/istemci");
const T = require("../ortak/tarayici");

let H, hesaplar, kisi, d;
const senaryo = T.senaryoSarici(() => (d ? [d] : []));
before(async () => { H = await hedefHazirla(); hesaplar = new Hesaplar(H); kisi = await hesaplar.yeni("ara"); d = await T.tarayiciAc(); });
after(async () => { if (d) await d.quit(); await hesaplar?.kapat(); await H?.kapat(); });

test("[UI-06, FOR-04] Ctrl+K arama kutusu açılır ve forum konusunu bulur", senaryo("ctrl-k", async t => {
  if (!kisi) return t.skip("ZM_TEST_HESAPLARI verilmedi");
  let konu = null, aranan = "Aramatesti";
  if (!H.canli) { const b = await baglan(H.url, kisi); konu = await b.call("forumTopic", { title: aranan + " " + Date.now().toString(36), body: "arama senaryosu", kategori: "Genel sohbet" }); await b.kapat(); }
  try {
    await T.oturumAc(d, H.url, kisi, "/forum");
    await T.tikla(d, "[data-zo-ara]");
    await T.yaz(d, '.zo-modal input[type="search"]', H.canli ? "a" : aranan);
    if (!H.canli) await T.metinBekle(d, ".zo-modal", aranan);
    await d.actions().sendKeys(T.Key.ESCAPE).perform();
  } finally {
    if (konu) { const b = await baglan(H.url, kisi); await b.call("forumDelete", { topic: konu.id }).catch(() => {}); await b.kapat(); }
  }
}));
