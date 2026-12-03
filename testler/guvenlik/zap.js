#!/usr/bin/env node
// OWASP ZAP taraması (Docker ile). ZAP, web uygulamalarında bilinen açıkları arayan ücretsiz, açık kaynak bir araçtır.
//
//   node guvenlik/zap.js            → pasif tarama (baseline): sayfaları gezer, yalnızca cevapları inceler. Zararsızdır;
//                                     canlı sunucuda da (ZM_HEDEF + ZM_CANLI_ONAY=evet) çalıştırılabilir.
//   node guvenlik/zap.js --tam      → etkin tarama (full scan): SQL enjeksiyonu, XSS, yol geçişi gibi saldırıları gerçekten
//                                     dener; binlerce istek gönderir. YALNIZCA yerel/Docker kopyada çalışır, canlıda reddedilir.
//   --dakika 5                      → tarama süresi üst sınırı (varsayılan pasif 2, etkin 10 dakika)
//
// ZM_HEDEF verilmezse depodaki sunucu geçici veriyle başlatılır. Rapor: raporlar/zap-<tür>.html ve .json
// Gereken: Docker (Windows/Mac'te Docker Desktop açık olmalı).
const { spawnSync, spawn } = require("child_process");
const fs = require("fs"), path = require("path");
const { hedefHazirla } = require("../ortak/hedef");

const RAPOR = path.resolve(__dirname, "..", "raporlar");
const IMAJ = process.env.ZM_ZAP_IMAJ || "ghcr.io/zaproxy/zaproxy:stable";

(async () => {
  const a = process.argv.slice(2), tam = a.includes("--tam");
  const dakika = +(a[a.indexOf("--dakika") + 1]) || (tam ? 10 : 2);
  if (spawnSync("docker", ["version"], { stdio: "ignore" }).status !== 0) {
    console.error("Docker bulunamadı ya da çalışmıyor. Docker Desktop'ı kurup aç (https://www.docker.com/products/docker-desktop/), sonra tekrar dene.");
    process.exit(2);
  }
  const H = await hedefHazirla();
  if (tam && H.canli) { await H.kapat(); console.error("Etkin ZAP taraması canlı sunucuya yapılmaz (sunucuya binlerce saldırı isteği gönderir). Docker'daki kopyaya karşı çalıştır."); process.exit(2); }

  // ZAP konteynerinin sunucuya ulaşacağı adres: Linux'ta ana makinenin ağı paylaşılır; Windows/Mac'te host.docker.internal.
  const u = new URL(H.url), linux = process.platform === "linux";
  if (!linux && /^(127\.|localhost$)/.test(u.hostname)) u.hostname = "host.docker.internal";
  const hedef = u.origin + "/";
  fs.mkdirSync(RAPOR, { recursive: true });
  const tur = tam ? "tam" : "pasif";
  const kurallar = path.join(__dirname, "zap-kurallar.conf");
  fs.copyFileSync(kurallar, path.join(RAPOR, "zap-kurallar.conf"));
  const betik = tam ? "zap-full-scan.py" : "zap-baseline.py";
  const zapArg = [betik, "-t", hedef, "-r", `zap-${tur}.html`, "-J", `zap-${tur}.json`, "-c", "zap-kurallar.conf", "-m", String(dakika), "-I"];
  if (tam) zapArg.push("-j"); // AJAX örümceği: sayfadaki JavaScript'in açtığı bağlantıları da gezer
  // ZAP konteynerde kendi kullanıcısıyla (zap) çalışır; rapor klasörüne yazabilsin diye Linux'ta klasör herkese yazılabilir yapılır.
  if (linux) fs.chmodSync(RAPOR, 0o777);
  const dockerArg = ["run", "--rm", "-v", `${RAPOR}:/zap/wrk:rw`, ...(linux ? ["--network", "host"] : []), IMAJ, ...zapArg];
  console.log(`ZAP ${tam ? "etkin (tam)" : "pasif"} tarama: ${hedef} · en çok ${dakika} dakika\n> docker ${dockerArg.join(" ")}\n`);
  const kod = await new Promise(res => spawn("docker", dockerArg, { stdio: "inherit" }).on("exit", res));
  await H.kapat();

  // Özet: risk düzeyine göre uyarı sayıları
  try {
    const j = JSON.parse(fs.readFileSync(path.join(RAPOR, `zap-${tur}.json`), "utf8"));
    const say = { Yüksek: 0, Orta: 0, Düşük: 0, Bilgi: 0 }, ad = { 3: "Yüksek", 2: "Orta", 1: "Düşük", 0: "Bilgi" };
    const liste = [];
    for (const s of j.site || []) for (const al of s.alerts || []) { say[ad[al.riskcode]]++; liste.push(`  [${ad[al.riskcode]}] ${al.name} (${al.count || (al.instances || []).length} yer)`); }
    console.log(`\nZAP özeti: ${Object.entries(say).map(([k, v]) => `${k} ${v}`).join(", ")}`);
    console.log(liste.sort().join("\n"));
    console.log(`Rapor: raporlar/zap-${tur}.html`);
    process.exitCode = say.Yüksek > 0 ? 1 : 0;
  } catch (e) { console.error("ZAP raporu okunamadı (çıkış kodu " + kod + ")."); process.exitCode = 2; }
})().catch(e => { console.error(e.message || e); process.exit(2); });
