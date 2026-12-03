// Testlerin hangi sunucuya karşı çalışacağını belirler.
//
// Varsayılan: hiçbir şey verilmezse depodaki sunucu geçici bir veri klasörüyle bu bilgisayarda başlatılır
// (node server/cli.js). Testler bitince sunucu kapanır ve klasör silinir; gerçek veriye dokunulmaz.
//
// Başka bir sunucu: ZM_HEDEF=http://localhost:7373 (ör. Docker'daki kopya).
// Canlı sunucu (yerel olmayan her adres) yalnızca ZM_CANLI_ONAY=evet verilirse kabul edilir; o zaman yük testi
// düşük sınırlarla çalışır, sızma testinin yıkıcı denemeleri (kilit, sel, dev yük) atlanır.
const { spawn } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const KOK = path.resolve(__dirname, "..", "..");
const YEREL_AD = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0|zar-masasi|host\.docker\.internal)$/i;
const evet = v => /^(1|evet|e|yes|true)$/i.test(String(v || ""));

function hedefOku() {
  const ham = (process.env.ZM_HEDEF || "").trim().replace(/\/+$/, "");
  if (!ham) return null;
  let u; try { u = new URL(ham); } catch (e) { throw new Error(`ZM_HEDEF geçerli bir adres değil: ${ham}`); }
  if (!/^https?:$/.test(u.protocol)) throw new Error("ZM_HEDEF http:// ya da https:// ile başlamalı");
  const yerel = YEREL_AD.test(u.hostname);
  if (!yerel && !evet(process.env.ZM_CANLI_ONAY)) {
    throw new Error(`"${u.host}" yerel bir sunucu değil. Canlı sunucuya test göndermek için ZM_CANLI_ONAY=evet ekle ` +
      "(yük testi o zaman düşük sınırlarla çalışır, yıkıcı güvenlik denemeleri atlanır).");
  }
  return { url: u.origin, yerel, canli: !yerel };
}

// Depodaki sunucuyu ayrı bir süreç olarak başlatır. Port 0 = boş bir port seçilir.
function yerelSunucu(ek = {}) {
  const veri = fs.mkdtempSync(path.join(os.tmpdir(), "zm-test-"));
  const env = { ...process.env, ZM_DATA: veri, ZM_PORT: String(ek.port || 0), ZM_HESAP: "zorunlu", ZM_ADMIN: YONETICI.ad,
    ZM_DISCORD: "kapali", ZM_NAME: "Test Masası", ...(ek.env || {}) };
  for (const k of Object.keys(env)) if (/^ZM_SMTP_|^ANTHROPIC_API_KEY$|^ZM_DISCORD_/.test(k)) delete env[k];
  const cocuk = spawn(process.execPath, [path.join(KOK, "server", "cli.js")], { cwd: KOK, env, stdio: ["ignore", "pipe", "pipe"] });
  let gunluk = "";
  const hazir = new Promise((res, rej) => {
    const zaman = setTimeout(() => rej(new Error("Sunucu 20 saniyede açılmadı:\n" + gunluk)), 20000);
    const oku = b => {
      gunluk += b; if (gunluk.length > 200000) gunluk = gunluk.slice(-100000);
      const m = /port (\d+)/.exec(gunluk), s = /\?owner=([0-9a-f]+)/.exec(gunluk);
      if (m && s) { clearTimeout(zaman); res({ port: +m[1], sahipAnahtari: s[1] }); }
    };
    cocuk.stdout.on("data", oku); cocuk.stderr.on("data", oku);
    cocuk.once("exit", k => { clearTimeout(zaman); rej(new Error(`Sunucu kapandı (çıkış ${k}). Önce depo kökünde "npm ci" çalıştırdın mı?\n` + gunluk)); });
  });
  return hazir.then(({ port, sahipAnahtari }) => ({
    url: `http://127.0.0.1:${port}`, yerel: true, canli: false, kendi: true, pid: cocuk.pid, sahipAnahtari,
    gunluk: () => gunluk,
    kapat: () => new Promise(res => {
      if (cocuk.exitCode != null) return res(fs.rmSync(veri, { recursive: true, force: true }));
      cocuk.once("exit", () => { fs.rmSync(veri, { recursive: true, force: true }); res(); });
      cocuk.kill("SIGTERM"); setTimeout(() => cocuk.kill("SIGKILL"), 5000).unref();
    }),
  }));
}

// Testlerin admin hesabı. Yerel sunucuda ZM_ADMIN ile admin olur; Docker'daki kopyada da (docker-compose.yml) aynı ad verilir.
const YONETICI = { ad: process.env.ZM_TEST_YONETICI || "e2e_yonetici", sifre: process.env.ZM_TEST_YONETICI_SIFRE || "deneme-yonetici-sifre-42" };

async function hedefHazirla(ek = {}) {
  const h = hedefOku();
  if (h) return { ...h, kendi: false, kapat: async () => {} };
  return yerelSunucu(ek);
}

module.exports = { hedefHazirla, hedefOku, yerelSunucu, YONETICI, KOK, evet };
