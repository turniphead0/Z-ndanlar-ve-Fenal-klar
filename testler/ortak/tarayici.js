// Selenium WebDriver yardımcıları: tarayıcıyı açar, sık yapılan adımları (bekle, tıkla, yaz, giriş) kısaltır,
// hata olunca ekran görüntüsü ve tarayıcı konsolunu raporlar/ klasörüne kaydeder.
//
// Tarayıcı seçimi:
//   - Varsayılan: bu bilgisayardaki Chrome. Selenium Manager uygun chromedriver'ı kendisi indirir.
//   - ZM_TARAYICI=firefox → Firefox (geckodriver'ı yine Selenium Manager bulur).
//   - SELENIUM_REMOTE_URL=http://localhost:4444/wd/hub → Selenium Grid (docker-compose.yml içindeki "selenium").
//   - CHROME_BIN / CHROMEDRIVER: özel Chrome ve sürücü yolu (internetsiz makineler için).
//   - ZM_GORUNUR=1 → tarayıcı penceresi görünür açılır (testi izlemek için).
const { Builder, By, until, Key, logging } = require("selenium-webdriver");
const chrome = require("selenium-webdriver/chrome");
const firefox = require("selenium-webdriver/firefox");
const fs = require("fs"), path = require("path");
const { evet } = require("./hedef");

const RAPOR = path.resolve(__dirname, "..", "raporlar");
const BEKLE = +process.env.ZM_BEKLEME_MS || 15000;

async function tarayiciAc({ genislik = 1400, yukseklik = 900, telefon = false } = {}) {
  const gorunur = evet(process.env.ZM_GORUNUR);
  const tur = (process.env.ZM_TARAYICI || "chrome").toLowerCase();
  const prefs = new logging.Preferences(); prefs.setLevel(logging.Type.BROWSER, logging.Level.ALL);
  let b = new Builder().forBrowser(tur).setLoggingPrefs(prefs);
  if (tur === "firefox") {
    const o = new firefox.Options(); if (!gorunur) o.addArguments("-headless");
    o.addArguments(`--width=${genislik}`, `--height=${yukseklik}`);
    b = b.setFirefoxOptions(o);
  } else {
    const o = new chrome.Options().addArguments("--no-sandbox", "--disable-dev-shm-usage", `--window-size=${genislik},${yukseklik}`, "--lang=tr-TR");
    if (!gorunur) o.addArguments("--headless=new");
    if (telefon) o.setMobileEmulation({ deviceMetrics: { width: genislik, height: yukseklik, pixelRatio: 2 }, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36" });
    if (process.env.CHROME_BIN) o.setChromeBinaryPath(process.env.CHROME_BIN);
    b = b.setChromeOptions(o);
    if (process.env.CHROMEDRIVER) b = b.setChromeService(new chrome.ServiceBuilder(process.env.CHROMEDRIVER));
  }
  if (process.env.SELENIUM_REMOTE_URL) b = b.usingServer(process.env.SELENIUM_REMOTE_URL);
  const d = await b.build();
  await d.manage().setTimeouts({ implicit: 0, pageLoad: 30000, script: 15000 });
  return d;
}

// Tarayıcının gideceği adres. Selenium Grid Docker içindeyse sunucuya "zar-masasi" adıyla ulaşır:
// ZM_TARAYICI_HEDEF=http://zar-masasi:7373 (testlerin kendisi ZM_HEDEF ile localhost'a bağlanır).
const tarayiciAdresi = taban => (process.env.ZM_TARAYICI_HEDEF || taban).replace(/\/+$/, "");

const css = s => By.css(s);
// Görünen yazısıyla düğme ya da bağlantı (ör. metinli("Oyun seçenekleri")).
const metinli = (yazi, etiket = "*[self::button or self::a]") => By.xpath(`//${etiket}[contains(normalize-space(.), ${JSON.stringify(yazi)})]`);
async function bul(d, secici, ms = BEKLE) {
  const el = await d.wait(until.elementLocated(typeof secici === "string" ? css(secici) : secici), ms, `Bulunamadı: ${secici}`);
  return el;
}
// Uygulama sık sık yeniden çizer; bulunan öğe bu arada "bayatlarsa" (stale) iş baştan denenir.
async function bayatsa(fn, kez = 4) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) { if (!/stale/i.test(e.name + " " + e.message) || i >= kez) throw e; await new Promise(r => setTimeout(r, 200)); }
  }
}
// Seçiciye uyan öğelerden ilk görüneni bekler (aynı düğme hem lobide hem gizli bir panelde olabilir).
async function gorunurBul(d, secici, ms = BEKLE) {
  let bulunan = null;
  await d.wait(async () => {
    try {
      const els = await d.findElements(typeof secici === "string" ? css(secici) : secici);
      for (const el of els) if (await el.isDisplayed()) { bulunan = el; return true; }
    } catch (e) {}
    return false;
  }, ms).catch(() => { throw new Error(`Görünmedi: ${secici}`); });
  return bulunan;
}
const metinAl = (d, secici) => bayatsa(async () => (await bul(d, secici)).getText());
// Önce gerçek tıklama denenir; üstünde açılır pencere, tur balonu gibi bir şey varsa JavaScript ile tıklanır.
async function tikla(d, secici, ms = BEKLE) {
  // Sayfa yeniden çizilirse öğe "bayatlar" (stale); seçiciyle verildiyse yeniden bulunup tekrar denenir.
  for (let deneme = 0; ; deneme++) {
    const el = typeof secici === "object" && secici.click ? secici : await gorunurBul(d, secici, ms);
    try { await el.click(); return el; } catch (e) {
      if (/stale/i.test(e.name + e.message) && !secici.click && deneme < 3) { await d.sleep(200); continue; }
      if (!/intercepted|not interactable|obscured/i.test(e.message)) throw e;
      await d.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", el);
      return el;
    }
  }
}
async function yaz(d, secici, metin, { temizle = true } = {}) {
  const el = await gorunurBul(d, secici);
  if (temizle) await el.clear();
  await el.sendKeys(metin);
  return el;
}
// Sayfadaki (ya da bir öğedeki) metin, verilen metni ya da düzenli ifadeyi içerene kadar bekler.
async function metinBekle(d, secici, aranan, ms = BEKLE) {
  let son = "";
  await d.wait(async () => {
    try {
      const els = await d.findElements(css(secici));
      for (const el of els) { son = await el.getText(); if (aranan instanceof RegExp ? aranan.test(son) : son.includes(aranan)) return true; }
    } catch (e) {}
    return false;
  }, ms).catch(() => { throw new Error(`"${secici}" içinde ${aranan} görünmedi. Son metin: ${son.slice(0, 300)}`); });
}
async function adresBekle(d, desen, ms = BEKLE) {
  await d.wait(async () => desen.test(await d.getCurrentUrl()), ms).catch(async () => { throw new Error(`Adres ${desen} olmadı: ${await d.getCurrentUrl()}`); });
}
// Hesapla giriş: kullanıcı arayüzünden geçmeden oturum bilgisi yerleştirilir (giriş ekranını ayrıca hesap.senaryo.js dener).
async function oturumAc(d, taban, hesap, yol = "/") {
  await d.get(tarayiciAdresi(taban) + "/baglanti");
  await d.executeScript("localStorage.setItem('zm-uid', arguments[0]); localStorage.setItem('zm-secret', arguments[1]); localStorage.setItem('zm-lang', 'tr');", hesap.userId, hesap.secret);
  await d.get(tarayiciAdresi(taban) + yol);
}
// Öğretici, Destek turu, bildirim gibi kendiliğinden açılan pencereleri kapatır (testin tıklayacağı yeri örtmesinler).
async function pencereleriKapat(d) {
  await d.executeScript(`
    for (const s of ['[data-zk-spot="kapat"]', '.zm-bil [data-kapat]', '[data-ogr="kapat"]']) document.querySelectorAll(s).forEach(b => { try { b.click(); } catch (e) {} });
    document.querySelectorAll('button').forEach(b => { const t = (b.textContent || '').trim(); if (t === 'Anladım' || t === '×' && b.closest('[role=dialog], .zk-kart, .zm-bil, .ogr')) { try { b.click(); } catch (e) {} } });
  `);
  await d.actions().sendKeys(Key.ESCAPE).perform().catch(() => {});
}

// Tarayıcı konsolundaki ciddi hatalar (SEVERE). Favicon ve kasıtlı ağ reddi gibi gürültü ayıklanır.
async function konsolHatalari(d) {
  try {
    const l = await d.manage().logs().get(logging.Type.BROWSER);
    return l.filter(x => x.level.name === "SEVERE" && !/favicon|ERR_INTERNET_DISCONNECTED|net::ERR_ABORTED/i.test(x.message)).map(x => x.message);
  } catch (e) { return []; } // Firefox konsol günlüğü vermez
}

function dosyaAdi(s) { return String(s).normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").slice(0, 80); }
async function ekranGoruntusu(d, ad) {
  fs.mkdirSync(path.join(RAPOR, "ekran"), { recursive: true });
  const f = path.join(RAPOR, "ekran", dosyaAdi(ad) + ".png");
  try { fs.writeFileSync(f, await d.takeScreenshot(), "base64"); return f; } catch (e) { return null; }
}

// node:test içinde bir senaryo: hata olursa açık tarayıcıların ekran görüntüsü ve konsolu kaydedilir.
function senaryoSarici(tarayicilar) {
  return (ad, fn) => async t => {
    try { await fn(t); } catch (e) {
      const dosyalar = [];
      for (const [i, d] of tarayicilar().entries()) {
        const f = await ekranGoruntusu(d, `HATA-${ad}-${i + 1}`); if (f) dosyalar.push(path.relative(process.cwd(), f));
        const k = await konsolHatalari(d); if (k.length) fs.writeFileSync(path.join(RAPOR, "ekran", dosyaAdi(`HATA-${ad}-${i + 1}`) + ".konsol.txt"), k.join("\n"));
      }
      if (dosyalar.length) e.message += `\n  Ekran görüntüsü: ${dosyalar.join(", ")}`;
      throw e;
    }
  };
}

module.exports = { metinli, bayatsa, metinAl, tarayiciAc, tarayiciAdresi, bul, gorunurBul, tikla, yaz, metinBekle, adresBekle, oturumAc, pencereleriKapat, konsolHatalari, ekranGoruntusu, senaryoSarici, By, Key, until, RAPOR };
