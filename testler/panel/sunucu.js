#!/usr/bin/env node
// Test paneli: testleri listeleyen, çalıştıran, sonuçlarını saklayıp gösteren küçük bir yerel web sunucusu.
//
//   npm run panel        (ya da Windows'ta testler\panel.cmd dosyasına çift tıkla)
//
// Yalnızca bu bilgisayardan açılır (127.0.0.1). Ek paket gerektirmez. Çalıştırmaların sonuçları
// testler/raporlar/gecmis/ klasöründe saklanır; panel kapanıp açılsa da geçmiş kaybolmaz.
const http = require("http"), fs = require("fs"), path = require("path"), { spawn } = require("child_process");

const TESTLER = path.resolve(__dirname, ".."), KOK = path.resolve(TESTLER, ".."), RAPOR = path.join(TESTLER, "raporlar");
const GECMIS = path.join(RAPOR, "gecmis");
const PORT = +process.env.ZM_PANEL_PORT || 7480;
fs.mkdirSync(GECMIS, { recursive: true });

/* ---------------- Test kataloğu: kaynak dosyalardaki test("…") adları ---------------- */
const TURLER = {
  e2e: { ad: "Uçtan uca (Selenium)", klasor: "e2e", desen: /\.senaryo\.js$/, cwd: TESTLER, aciklama: "Gerçek Chrome'da bir insan gibi tıklayarak" },
  guvenlik: { ad: "Sızma (güvenlik)", klasor: "guvenlik", desen: /\.kontrol\.js$/, cwd: TESTLER, aciklama: "Kimlik, yetki, HTTP, kötü niyetli girdi" },
  birim: { ad: "Birim ve sunucu", klasor: "../test", desen: /\.test\.js$/, cwd: KOK, aciklama: "Depodaki npm test" },
};
const DOSYA_ACIKLAMA = {
  "sayfalar.senaryo.js": "Bütün sayfalar açılıyor mu, konsol hatası var mı, telefon görünümü",
  "hesap.senaryo.js": "Kayıt, zayıf şifre, yanlış şifre, giriş ve çıkış",
  "masa.senaryo.js": "Kurulum sihirbazı, zar, oyuncunun katılması, sohbet, İngilizce",
  "forum-oyunlar-yonetim.senaryo.js": "Forum, tavla odası, yönetim paneli",
  "arama.senaryo.js": "Ctrl+K genel arama",
  "kimlik.kontrol.js": "Oturum, şifre kuralları, kaba kuvvet",
  "yetki.kontrol.js": "Başkasının verisi, admin işlemleri, fısıltılar",
  "http.kontrol.js": "Güvenlik başlıkları, yol geçişi, dosya yükleme",
  "girdi.kontrol.js": "Bozuk mesajlar, XSS, sel, dev yük",
};
function katalog() {
  const liste = [];
  for (const [tur, t] of Object.entries(TURLER)) {
    const dir = path.resolve(TESTLER, t.klasor);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter(x => t.desen.test(x)).sort()) {
      const kaynak = fs.readFileSync(path.join(dir, f), "utf8");
      const re = /\btest\(\s*(["`])((?:\\.|(?!\1).)*)\1\s*,\s*(\{[^}]*todo:\s*"([^"]*)"[^}]*\})?/g;
      let m;
      while ((m = re.exec(kaynak))) {
        const ad = m[2].replace(/\\(["`\\])/g, "$1");
        if (/\$\{/.test(ad)) { // şablonlu ad (ör. sayfa listesi): dosyadaki { yol: "…", ad: "…" } satırlarıyla açılır
          for (const s of kaynak.matchAll(/\{\s*yol:\s*"([^"]+)"[^}]*?\bad:\s*"([^"]+)"/g))
            liste.push({ tur, dosya: f, ad: ad.replace("${s.ad}", s[2]).replace("${s.yol}", s[1]), uat: [], todo: null });
          continue;
        }
        const u = /^\[([^\]]+)\]\s*/.exec(ad);
        liste.push({ tur, dosya: f, ad, uat: u ? u[1].split(/\s*,\s*/) : [], todo: m[4] || null });
      }
    }
  }
  return liste;
}

/* ---------------- Geçmiş ---------------- */
const gecmisListe = () => fs.readdirSync(GECMIS).filter(f => f.endsWith(".json")).sort().reverse()
  .map(f => { try { const j = JSON.parse(fs.readFileSync(path.join(GECMIS, f), "utf8")); delete j.cikti; delete j.sonuclar; return j; } catch (e) { return null; } }).filter(Boolean);
const gecmisOku = id => { const f = path.join(GECMIS, path.basename(String(id)) + ".json"); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null; };
// Her testin son sonucu ve bütün geçmişteki sayıları (analiz için).
function testIstatistik() {
  const ist = {};
  for (const f of fs.readdirSync(GECMIS).filter(f => f.endsWith(".json")).sort()) {
    let j; try { j = JSON.parse(fs.readFileSync(path.join(GECMIS, f), "utf8")); } catch (e) { continue; }
    for (const s of j.sonuclar || []) {
      const k = s.tur + "|" + s.ad, x = ist[k] || (ist[k] = { tur: s.tur, ad: s.ad, dosya: s.dosya, n: 0, gecti: 0, kaldi: 0, risk: 0, atlandi: 0, sureler: [], son: null, sonTarih: null, gecis: [] });
      x.n++; x[{ "Geçti": "gecti", "Kaldı": "kaldi", "Bilinen risk": "risk", "Atlandı": "atlandi" }[s.sonuc]]++;
      if (s.sonuc === "Geçti") x.sureler.push(s.sure);
      x.gecis.push(s.sonuc); x.son = s.sonuc; x.sonTarih = j.basla; x.sonMesaj = s.mesaj || ""; x.sonCalistirma = j.id;
    }
  }
  for (const x of Object.values(ist)) {
    x.ortSure = x.sureler.length ? x.sureler.reduce((a, b) => a + b, 0) / x.sureler.length : null;
    // Kararsız: hem geçtiği hem kaldığı çalıştırmalar var
    x.kararsiz = x.gecti > 0 && x.kaldi > 0;
    x.gecis = x.gecis.slice(-12); delete x.sureler;
  }
  return Object.values(ist);
}

/* ---------------- JUnit XML okuma (node:test'in junit raporu) ---------------- */
const xmlCoz = s => String(s || "").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
function junitOku(f, tur, kat) {
  if (!fs.existsSync(f)) return [];
  const x = fs.readFileSync(f, "utf8"), out = [];
  const re = /<testcase\s((?:"[^"]*"|[^>"])*?)(\/>|>([\s\S]*?)<\/testcase>)/g; // değerlerde ">" olabilir let m;
  while ((m = re.exec(x))) {
    const at = {}; m[1].replace(/(\w+)="([^"]*)"/g, (_, k, v) => { at[k] = xmlCoz(v); });
    const ic = m[3] || "";
    const sk = /<skipped(?:\s+type="([^"]*)")?(?:\s+message="([^"]*)")?/.exec(ic), fl = /<failure[^>]*message="([^"]*)"/.exec(ic);
    let sonuc = "Geçti", mesaj = "";
    if (sk && sk[1] === "todo") { sonuc = "Bilinen risk"; mesaj = xmlCoz(sk[2]) + (fl ? " · Kanıt: " + xmlCoz(fl[1]) : ""); }
    else if (sk) { sonuc = "Atlandı"; mesaj = xmlCoz(sk[2] || ""); }
    else if (fl || /<failure/.test(ic)) { sonuc = "Kaldı"; mesaj = fl ? xmlCoz(fl[1]) : xmlCoz(ic.replace(/<[^>]+>/g, " ")).trim().slice(0, 600); }
    const k = kat.find(t => t.tur === tur && t.ad === at.name);
    out.push({ tur, ad: at.name, dosya: k ? k.dosya : "", uat: k ? k.uat : [], sonuc, sure: +(+at.time || 0).toFixed(3), mesaj });
  }
  return out;
}

/* ---------------- Çalıştırma ---------------- */
let calisan = null; // { id, cocuk, kayit }
let kuyruk = []; // sırada bekleyen çalıştırmalar ("Hepsini çalıştır")
const dinleyiciler = new Set();
function yayinla(olay) { const s = `data: ${JSON.stringify(olay)}\n\n`; for (const r of dinleyiciler) r.write(s); }
// Çalıştırmayı alt süreçleriyle (tarayıcı, test sunucusu) birlikte kapat.
function oldur(c) {
  if (process.platform === "win32") { try { spawn("taskkill", ["/pid", String(c.pid), "/T", "/F"], { windowsHide: true }).on("error", () => c.kill()); } catch (e) { c.kill(); } }
  else c.kill("SIGTERM");
}
const kacisRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function calistir(istek) {
  if (calisan) throw new Error("Şu an başka bir çalıştırma sürüyor. Bitmesini bekle ya da durdur.");
  const kat = katalog();
  const id = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "").replace("T", "-") + "-" + Math.random().toString(36).slice(2, 5);
  const klasor = path.join(GECMIS, id); fs.mkdirSync(klasor, { recursive: true });
  const env = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" };
  const h = istek.hedef || {};
  if (h.url) { // canlı hedef: ağır yük ve etkin tarama burada da reddedilir (araçların kendi kontrolüne ek olarak)
    if (!/^https?:\/\//.test(h.url)) throw new Error("Hedef adres https:// ile başlamalı");
    if (istek.tur === "yuk" && !/^(duman|yuk)$/.test(istek.profil || "duman")) throw new Error("Canlı sitede yalnızca duman ve normal yük profilleri çalışır");
    if (istek.tur === "zap" && istek.tam) throw new Error("Etkin ZAP taraması canlı siteye yapılmaz");
  }
  if (h.url) { env.ZM_HEDEF = h.url; if (h.canliOnay) env.ZM_CANLI_ONAY = "evet"; if (h.hesaplar) env.ZM_TEST_HESAPLARI = h.hesaplar; }
  if (istek.gorunur) env.ZM_GORUNUR = "1";
  let arg, cwd = TESTLER, tur = istek.tur, aciklama;
  if (TURLER[tur]) {
    const t = TURLER[tur];
    cwd = t.cwd;
    const dosyalar = istek.dosya ? [path.basename(istek.dosya)] : fs.readdirSync(path.resolve(TESTLER, t.klasor)).filter(x => t.desen.test(x)).sort();
    const dosyaYol = dosyalar.map(f => path.relative(cwd, path.resolve(TESTLER, t.klasor, f)));
    arg = ["--test", "--test-concurrency=1", "--test-reporter=spec", "--test-reporter-destination=stdout", "--test-reporter=junit", `--test-reporter-destination=${path.join(klasor, "junit.xml")}`];
    if (istek.ad) {
      // Uçtan uca senaryolar bir dosyada zincir gibidir (önce oyun kurulur, sonra zar atılır). Tek test seçilince
      // aynı dosyada ondan önceki senaryolar da çalışır; yoksa "oyun kurulmadı" diye atlanır.
      let adlar = [istek.ad];
      if (tur === "e2e") {
        const dosyada = kat.filter(t => t.tur === tur && t.dosya === path.basename(istek.dosya || "")).map(t => t.ad), i = dosyada.indexOf(istek.ad);
        if (i > 0) adlar = dosyada.slice(0, i + 1);
      }
      arg.push(`--test-name-pattern=^(${adlar.map(kacisRegex).join("|")})$`);
    }
    arg.push(...dosyaYol);
    aciklama = t.ad + (istek.ad ? ` · ${istek.ad}` : istek.dosya ? ` · ${istek.dosya}` : " · hepsi");
  } else if (tur === "yuk") {
    const profil = /^(duman|yuk|stres|ani|uzun)$/.test(istek.profil) ? istek.profil : "duman";
    arg = [path.join("yuk", "yuk.js"), "--profil", profil];
    for (const k of ["vu", "sure"]) if (+istek[k] > 0) arg.push("--" + k, String(+istek[k]));
    aciklama = `Yük testi · ${profil}`;
  } else if (tur === "zap") {
    arg = [path.join("guvenlik", "zap.js"), ...(istek.tam ? ["--tam"] : [])];
    aciklama = istek.tam ? "OWASP ZAP · etkin tarama" : "OWASP ZAP · pasif tarama";
  } else throw new Error("Bilinmeyen test türü");
  if (h.url) aciklama += ` · hedef ${h.url}`;

  const kayit = { id, tur, aciklama, istek: { ...istek, hedef: h.url ? { url: h.url, canliOnay: !!h.canliOnay } : null }, basla: new Date().toISOString(), bitis: null, kod: null, durum: "çalışıyor", ilerleme: { gecti: 0, kaldi: 0, diger: 0 }, cikti: "" };
  const baslaMs = Date.now();
  const cocuk = spawn(process.execPath, arg, { cwd, env, windowsHide: true });
  calisan = { id, cocuk, kayit };
  yayinla({ tur: "basla", kayit: { ...kayit, cikti: undefined } });
  const satir = parca => {
    const s = String(parca);
    kayit.cikti += s; if (kayit.cikti.length > 400000) kayit.cikti = kayit.cikti.slice(-300000);
    for (const l of s.split("\n")) {
      if (/^\s*✔ /.test(l)) kayit.ilerleme.gecti++;
      else if (/^\s*✖ /.test(l) && !/failing tests/.test(l)) kayit.ilerleme.kaldi++;
      else if (/^\s*﹣ /.test(l)) kayit.ilerleme.diger++;
    }
    yayinla({ tur: "cikti", metin: s, ilerleme: kayit.ilerleme });
  };
  cocuk.stdout.on("data", satir); cocuk.stderr.on("data", satir);
  cocuk.on("error", e => satir("\nÇalıştırılamadı: " + e.message + "\n"));
  cocuk.on("close", kod => {
    kayit.kod = kod; kayit.bitis = new Date().toISOString(); kayit.sureSn = Math.round((Date.now() - baslaMs) / 1000);
    // Node --test spec raporu "✖ failing tests" bölümünü ikinci kez yazdığı için sayılar junit'ten düzeltilir.
    if (TURLER[tur]) {
      kayit.sonuclar = junitOku(path.join(klasor, "junit.xml"), tur, kat);
      // Kalan senaryoların ekran görüntülerini bu çalıştırmanın klasörüne kopyala (bir sonraki çalıştırma üzerine yazmasın).
      for (const s of kayit.sonuclar) {
        const ekran = [...s.mesaj.matchAll(/raporlar[\\/]ekran[\\/]([^\s,]+\.png)/g)].map(m => m[1]);
        s.ekran = [];
        for (const e of ekran) { const kaynak = path.join(RAPOR, "ekran", e); if (fs.existsSync(kaynak)) { fs.copyFileSync(kaynak, path.join(klasor, e)); s.ekran.push(`gecmis/${id}/${e}`); } }
      }
    } else if (tur === "yuk") {
      const json = fs.readdirSync(RAPOR).filter(f => /^yuk-.*\.json$/.test(f)).map(f => ({ f, t: fs.statSync(path.join(RAPOR, f)).mtimeMs })).filter(x => x.t >= baslaMs - 1000).sort((a, b) => b.t - a.t)[0];
      if (json) { kayit.yuk = JSON.parse(fs.readFileSync(path.join(RAPOR, json.f), "utf8")); kayit.yukRapor = json.f.replace(/\.json$/, ".html"); delete kayit.yuk.seri; kayit.yukSeri = JSON.parse(fs.readFileSync(path.join(RAPOR, json.f), "utf8")).seri; }
      kayit.sonuclar = [];
    } else if (tur === "zap") {
      const f = path.join(RAPOR, istek.tam ? "zap-tam.json" : "zap-pasif.json");
      if (fs.existsSync(f) && fs.statSync(f).mtimeMs >= baslaMs - 1000) {
        const j = JSON.parse(fs.readFileSync(f, "utf8")), ad = { 3: "Yüksek", 2: "Orta", 1: "Düşük", 0: "Bilgi" };
        kayit.zap = []; for (const s of j.site || []) for (const a of s.alerts || []) kayit.zap.push({ risk: ad[a.riskcode], ad: a.name, sayi: +(a.count || (a.instances || []).length), cozum: String(a.solution || "").replace(/<[^>]+>/g, "").slice(0, 400) });
        kayit.zapRapor = path.basename(f).replace(/\.json$/, ".html");
      }
      kayit.sonuclar = [];
    }
    const s = kayit.sonuclar || [];
    kayit.ozet = { toplam: s.length, gecti: s.filter(x => x.sonuc === "Geçti").length, kaldi: s.filter(x => x.sonuc === "Kaldı").length, risk: s.filter(x => x.sonuc === "Bilinen risk").length, atlandi: s.filter(x => x.sonuc === "Atlandı").length };
    kayit.durum = kod === 0 ? "geçti" : calisan && calisan.durduruldu ? "durduruldu" : "kaldı";
    fs.writeFileSync(path.join(GECMIS, id + ".json"), JSON.stringify(kayit));
    const durduruldu = calisan && calisan.durduruldu;
    calisan = null;
    if (durduruldu) kuyruk = [];
    yayinla({ tur: "bitti", kayit: { ...kayit, cikti: undefined }, kuyruk: kuyruk.length });
    if (kuyruk.length) setTimeout(() => { try { calistir(kuyruk.shift()); } catch (e) { kuyruk = []; } }, 300);
  });
  return { id };
}

/* ---------------- HTTP ---------------- */
const TIPLER = { ".html": "text/html; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".js": "text/javascript" };
function gonder(res, kod, govde, tip = "application/json; charset=utf-8") {
  res.writeHead(kod, { "Content-Type": tip, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(typeof govde === "string" || Buffer.isBuffer(govde) ? govde : JSON.stringify(govde));
}
function govdeOku(req) {
  return new Promise((res, rej) => { let s = ""; req.on("data", c => { s += c; if (s.length > 1e5) req.destroy(); }); req.on("end", () => { try { res(s ? JSON.parse(s) : {}); } catch (e) { rej(e); } }); });
}

const sunucu = http.createServer(async (req, res) => {
  let u; try { u = new URL(req.url, "http://x"); } catch (e) { return gonder(res, 400, { hata: "Geçersiz adres" }); }
  const p = u.pathname;
  // Başka sitelerin tarayıcı üzerinden bu paneli çalıştırmasını engelle (yalnızca kendi sayfası istek atabilir).
  if (req.method === "POST") {
    const kaynak = req.headers.origin || "";
    if (kaynak && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(kaynak)) return gonder(res, 403, { hata: "Yalnızca panelin kendi sayfasından" });
  }
  try {
    if (req.method === "GET" && (p === "/" || p === "/index.html")) return gonder(res, 200, fs.readFileSync(path.join(__dirname, "index.html")), TIPLER[".html"]);
    if (req.method === "GET" && p === "/api/durum") {
      const ist = testIstatistik();
      return gonder(res, 200, { katalog: katalog(), turler: Object.fromEntries(Object.entries(TURLER).map(([k, t]) => [k, { ad: t.ad, aciklama: t.aciklama }])), dosyaAciklama: DOSYA_ACIKLAMA, istatistik: ist, gecmis: gecmisListe(), calisan: calisan ? { ...calisan.kayit, cikti: calisan.kayit.cikti.slice(-60000) } : null, kuyruk: kuyruk.length, hazir: fs.existsSync(path.join(KOK, "node_modules")) && fs.existsSync(path.join(TESTLER, "node_modules")) });
    }
    if (req.method === "GET" && p.startsWith("/api/gecmis/")) { const g = gecmisOku(p.slice(12)); return g ? gonder(res, 200, g) : gonder(res, 404, { hata: "Bulunamadı" }); }
    if (req.method === "POST" && p === "/api/calistir") {
      const b = await govdeOku(req);
      if (Array.isArray(b.kuyruk)) {
        if (calisan) throw new Error("Şu an başka bir çalıştırma sürüyor. Bitmesini bekle ya da durdur.");
        if (!b.kuyruk.length) throw new Error("Boş liste");
        kuyruk = b.kuyruk.slice(1, 10).map(x => ({ ...x, hedef: b.hedef, gorunur: b.gorunur }));
        return gonder(res, 200, calistir({ ...b.kuyruk[0], hedef: b.hedef, gorunur: b.gorunur }));
      }
      return gonder(res, 200, calistir(b));
    }
    if (req.method === "POST" && p === "/api/durdur") { kuyruk = []; if (calisan) { calisan.durduruldu = true; oldur(calisan.cocuk); } return gonder(res, 200, { ok: true }); }
    if (req.method === "POST" && p === "/api/sil") {
      const b = await govdeOku(req), id = path.basename(String(b.id || ""));
      if (!id || (calisan && calisan.id === id)) return gonder(res, 400, { hata: "Silinemez" });
      fs.rmSync(path.join(GECMIS, id + ".json"), { force: true }); fs.rmSync(path.join(GECMIS, id), { recursive: true, force: true });
      return gonder(res, 200, { ok: true });
    }
    if (req.method === "GET" && p === "/api/akis") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
      res.write(": bağlandı\n\n"); dinleyiciler.add(res);
      const t = setInterval(() => res.write(": canlı\n\n"), 20000);
      req.on("close", () => { clearInterval(t); dinleyiciler.delete(res); });
      return;
    }
    // Rapor dosyaları (ekran görüntüleri, yük ve ZAP raporları): yalnızca raporlar/ klasörünün içinden.
    if (req.method === "GET" && p.startsWith("/rapor/")) {
      const f = path.resolve(RAPOR, decodeURIComponent(p.slice(7)));
      if (!f.startsWith(RAPOR + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return gonder(res, 404, { hata: "Bulunamadı" });
      return gonder(res, 200, fs.readFileSync(f), TIPLER[path.extname(f)] || "application/octet-stream");
    }
    gonder(res, 404, { hata: "Bulunamadı" });
  } catch (e) { gonder(res, 400, { hata: e.message }); }
});

sunucu.on("error", e => {
  if (e.code === "EADDRINUSE") { console.log(`Panel zaten açık görünüyor: http://127.0.0.1:${PORT}/`); tarayiciAc(); setTimeout(() => process.exit(0), 500); }
  else { console.error(e); process.exit(1); }
});
function tarayiciAc() {
  if (/^(0|hayir|no)$/i.test(process.env.ZM_PANEL_AC || "")) return;
  const adres = `http://127.0.0.1:${PORT}/`;
  const [k, a] = process.platform === "win32" ? ["cmd", ["/c", "start", "", adres]] : process.platform === "darwin" ? ["open", [adres]] : ["xdg-open", [adres]];
  try { spawn(k, a, { stdio: "ignore", detached: true }).on("error", () => {}).unref(); } catch (e) {}
}
sunucu.listen(PORT, "127.0.0.1", () => {
  console.log(`\nZar Masası test paneli açıldı: http://127.0.0.1:${PORT}/`);
  console.log("Tarayıcı kendiliğinden açılmazsa bu adresi kopyala. Kapatmak için bu pencereyi kapat (ya da Ctrl+C).\n");
  tarayiciAc();
});
process.on("SIGINT", () => { if (calisan) oldur(calisan.cocuk); process.exit(0); });
