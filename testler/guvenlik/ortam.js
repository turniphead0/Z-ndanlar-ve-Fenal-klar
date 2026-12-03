// Güvenlik testlerinin ortak hazırlığı: hedef sunucu, üç sıradan test hesabı (a, b, c) ve yardımcılar.
// "Yıkıcı" denemeler (hesap kilitleme, mesaj seli, dev yük) yalnızca yerel/Docker kopyada çalışır; canlıda atlanır.
const { hedefHazirla } = require("../ortak/hedef");
const { Hesaplar, baglan, istek, post } = require("../ortak/istemci");

async function ortamKur() {
  const H = await hedefHazirla();
  const hesaplar = new Hesaplar(H);
  const [a, b, c] = [await hesaplar.yeni("ga"), await hesaplar.yeni("gb"), await hesaplar.yeni("gc")];
  const acik = [];
  const O = {
    H, hesaplar, a, b, c,
    yikiciSerbest: !H.canli,
    hesapVar: n => [a, b, c].slice(0, n).every(Boolean),
    async baglan(h) { const x = await baglan(H.url, h); acik.push(x); return x; },
    istek: (yol, o) => istek(H.url, yol, o),
    post: (yol, g, bas) => post(H.url, yol, g, bas),
    async kapat() { for (const x of acik) await x.kapat().catch(() => {}); await hesaplar.kapat(); await H.kapat(); },
  };
  return O;
}
// Bir WebSocket işleminin reddedildiğini (belirli bir hata koduyla) doğrular.
async function reddedilir(assert, p, kodlar, aciklama) {
  let sonuc;
  try { sonuc = await p; } catch (e) {
    if (kodlar) assert.ok([].concat(kodlar).includes(e.code), `${aciklama}: beklenen ${kodlar}, gelen ${e.code} (${e.message})`);
    return e;
  }
  assert.fail(`${aciklama}: işlem kabul edildi, reddedilmeliydi. Cevap: ${JSON.stringify(sonuc).slice(0, 200)}`);
}
module.exports = { ortamKur, reddedilir };
