// Telefona uygulama olarak ekleme (PWA): bildirim dosyası, service worker, iPhone simgesi ve sayfa etiketleri.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { createServer } = require("../server");

test("PWA dosyaları sunulur, her sayfa ana ekrana eklenebilir", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  const srv = createServer({ dataDir: dir, hesap: "zorunlu", smtp: null });
  const port = await srv.listen(0, "127.0.0.1");
  const B = `http://127.0.0.1:${port}`;
  try {
    const m = await fetch(B + "/manifest.webmanifest");
    assert.equal(m.status, 200); assert.match(m.headers.get("content-type"), /application\/manifest\+json/);
    const man = await m.json();
    assert.equal(man.name, "Zar Masası"); assert.equal(man.display, "standalone"); assert.equal(man.scope, "/");
    assert.ok(man.icons.some(i => i.purpose === "maskable"));
    for (const i of man.icons) assert.equal((await fetch(B + i.src)).status, 200, i.src);
    for (const s of man.shortcuts) assert.equal((await fetch(B + s.url.split("#")[0])).status, 200, s.url);

    const sw = await fetch(B + "/sw.js");
    assert.equal(sw.status, 200); assert.match(sw.headers.get("content-type"), /javascript/);
    assert.equal(sw.headers.get("cache-control"), "no-cache"); // güncelleme hemen yayılsın
    const swKod = await sw.text();
    new vm.Script(swKod); // sözdizimi geçerli
    // Uygulama kodunu önbelleğe almaz; yalnızca sayfa açılışlarına (navigate) karışır.
    assert.match(swKod, /r\.mode !== "navigate"/);
    assert.doesNotMatch(swKod, /cache\.put|\.put\(/);
    for (const yol of (/ONBELLEK = (\[[^\]]*\])/.exec(swKod)[1].match(/"[^"]+"/g)).map(JSON.parse)) assert.equal((await fetch(B + yol)).status, 200, yol);

    const ik = await fetch(B + "/apple-touch-icon.png");
    assert.equal(ik.status, 200); assert.equal(ik.headers.get("content-type"), "image/png");
    assert.equal((await fetch(B + "/apple-touch-icon-precomposed.png")).status, 200);
    const cd = await fetch(B + "/pwa/cevrimdisi.html");
    assert.equal(cd.status, 200); assert.match(await cd.text(), /Bağlantı yok/);
    // Eski adres yeni bildirim dosyasına yönlenir.
    const eski = await fetch(B + "/mobil/manifest.webmanifest", { redirect: "manual" });
    assert.equal(eski.status, 301); assert.equal(eski.headers.get("location"), "/manifest.webmanifest");

    for (const yol of ["/", "/mobil", "/forum", "/profil", "/oyunlar", "/yonetim", "/baglanti"]) {
      const r = await fetch(B + yol), html = await r.text(), bas = html.slice(0, html.indexOf("</head>"));
      assert.match(bas, /<link rel="manifest" href="\/manifest\.webmanifest">/, yol);
      assert.match(bas, /apple-mobile-web-app-capable" content="yes"/, yol);
      assert.match(bas, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png">/, yol);
      assert.equal((bas.match(/rel="manifest"/g) || []).length, 1, yol);
      // Güvenlik başlıkları bildirim dosyasını ve service worker'ı engellemez.
      const csp = r.headers.get("content-security-policy") || "";
      assert.doesNotMatch(csp, /(default|script|worker|manifest)-src/, yol);
    }
  } finally { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
