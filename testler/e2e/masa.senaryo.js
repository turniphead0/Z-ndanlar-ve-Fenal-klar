// Rol yapma masası: DM sihirbazla oyun kurar, zar atar; ikinci tarayıcıdaki oyuncu lobiden katılır,
// sohbet mesajları iki tarafta da anında görünür. İngilizce arayüze geçiş.
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { hedefHazirla } = require("../ortak/hedef");
const { Hesaplar, baglan } = require("../ortak/istemci");
const T = require("../ortak/tarayici");

let H, hesaplar, dm, oyuncu, dDm, dOy, oyunId;
const OYUN = "Selenium Masası " + Date.now().toString(36).slice(-4);
const senaryo = T.senaryoSarici(() => [dDm, dOy].filter(Boolean));
before(async () => {
  H = await hedefHazirla(); hesaplar = new Hesaplar(H);
  dm = await hesaplar.yeni("dm"); oyuncu = await hesaplar.yeni("oyuncu");
  dDm = await T.tarayiciAc(); dOy = await T.tarayiciAc();
});
after(async () => { for (const d of [dDm, dOy]) if (d) await d.quit(); await hesaplar?.kapat(); await H?.kapat(); });
const gerekli = t => { if (!dm || !oyuncu) { t.skip("en az 2 test hesabı gerekli (ZM_TEST_HESAPLARI)"); return false; } return true; };

test("[UI-02] DM kurulum sihirbazıyla 5e oyunu kurar ve masaya girer", senaryo("dm-sihirbaz", async t => {
  if (!gerekli(t)) return;
  await T.oturumAc(dDm, H.url, dm);
  await T.tikla(dDm, '[data-lobby="new"]');
  await T.tikla(dDm, '#zkWiz [data-zkw="ileri"]'); // Neler gerekir? → Başlayalım
  await T.yaz(dDm, "#zkAd", OYUN);
  for (let i = 0; i < 4; i++) { await T.tikla(dDm, '#zkWiz [data-zkw="ileri"]'); await dDm.sleep(150); } // Ad, Sistem, Başlangıç, Oyuncular
  await T.metinBekle(dDm, "#zkWiz", OYUN); // Özet adımı adı gösterir
  await T.tikla(dDm, '#zkWiz [data-zkw="kur"]');
  await T.adresBekle(dDm, /#g-/);
  oyunId = (await dDm.getCurrentUrl()).split("#")[1];
  await T.bul(dDm, "#dice [data-die]");
}));

test("[UI-03] DM d20 atar; sonuç zar geçmişine düşer", senaryo("dm-zar", async t => {
  if (!gerekli(t) || !oyunId) return t.skip("oyun kurulmadı");
  await T.pencereleriKapat(dDm);
  await T.tikla(dDm, '#dice [data-die="20"]');
  await T.metinBekle(dDm, "#log", /\d/);
  const toplam = +(await T.metinAl(dDm, "#log .le .t"));
  assert.ok(toplam >= 1 && toplam <= 20, "d20 sonucu 1-20 arasında olmalı: " + toplam);
}));

test("[UI-22] oyuncu lobide oyunu görür, katılır ve masaya girer", senaryo("oyuncu-katil", async t => {
  if (!gerekli(t) || !oyunId) return t.skip("oyun kurulmadı");
  await T.oturumAc(dOy, H.url, oyuncu);
  await T.metinBekle(dOy, "body", OYUN);
  await T.tikla(dOy, `[data-lobby="join"][data-id="${oyunId}"]`);
  await T.adresBekle(dOy, new RegExp("#" + oyunId));
  // Katılım sunucuya yazıldı mı? (Arayüz katıldı gösterip sunucu kaydetmezse sohbet "üyesi değilsin" der.)
  const b = await baglan(H.url, oyuncu);
  try {
    let g; const son = Date.now() + 5000;
    do { g = (await b.call("get", { path: "games/" + oyunId })).data; if (g && g.players && g.players[oyuncu.userId]) break; await new Promise(r => setTimeout(r, 250)); } while (Date.now() < son);
    assert.ok(g && g.players && g.players[oyuncu.userId], "oyuncu sunucudaki oyun kaydına eklenmedi: " + JSON.stringify(g && g.players));
  } finally { await b.kapat(); }
}));

test("[SOH-01, UI-08] sohbet: oyuncunun mesajı DM'in ekranında anında görünür (WebSocket)", senaryo("sohbet", async t => {
  if (!gerekli(t) || !oyunId) return t.skip("oyun kurulmadı");
  const mesaj = "Selenium merhaba " + Math.random().toString(36).slice(2, 7);
  for (const d of [dOy, dDm]) { await T.pencereleriKapat(d); }
  await T.tikla(dOy, '#zmChat .zc-fab');
  await T.yaz(dOy, "#zmChat .zc-in", mesaj);
  await T.tikla(dOy, '#zmChat .zc-form button[type="submit"]');
  await T.metinBekle(dOy, "#zmChat .zc-feed", mesaj);
  await T.tikla(dDm, '#zmChat .zc-fab');
  await T.metinBekle(dDm, "#zmChat .zc-feed", mesaj);
}));

test("[UI-08] sohbette /r 1d20 komutu zar atar", senaryo("sohbet-zar", async t => {
  if (!gerekli(t) || !oyunId) return t.skip("oyun kurulmadı");
  const once = (await dOy.findElements(T.By.css("#zmChat .zc-feed > *"))).length;
  await T.yaz(dOy, "#zmChat .zc-in", "/r 1d20");
  await T.tikla(dOy, '#zmChat .zc-form button[type="submit"]');
  await dOy.wait(async () => (await dOy.findElements(T.By.css("#zmChat .zc-feed > *"))).length > once, 10000, "zar sonucu sohbete düşmedi");
}));

test("[UI-14] arayüz İngilizceye geçer ve geri döner", senaryo("dil", async t => {
  if (!gerekli(t)) return;
  await T.oturumAc(dOy, H.url, oyuncu);
  await T.tikla(dOy, "[data-lang-toggle]");
  await T.metinBekle(dOy, "body", "New game");
  await T.tikla(dOy, "[data-lang-toggle]");
  await T.metinBekle(dOy, "body", "Yeni oyun");
}));
