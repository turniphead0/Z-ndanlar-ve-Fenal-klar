// HTTP katmanı: güvenlik başlıkları, yol geçişi (path traversal), bilgi sızıntısı, dosya yükleme, büyük gövde.
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { ortamKur } = require("./ortam");

let O;
before(async () => { O = await ortamKur(); });
after(async () => { await O?.kapat(); });

test("[ALT-03] güvenlik başlıkları her sayfada var", async () => {
  for (const yol of ["/", "/api/info", "/forum", "/oyunlar", "/profil", "/yonetim", "/olmayan-sayfa"]) {
    const r = await O.istek(yol);
    const h = n => r.basliklar.get(n) || "";
    assert.equal(h("x-content-type-options"), "nosniff", `${yol}: X-Content-Type-Options`);
    assert.match(h("x-frame-options") + " " + h("content-security-policy"), /SAMEORIGIN|DENY|frame-ancestors/i, `${yol}: tıklama tuzağı (clickjacking) koruması`);
    assert.ok(h("referrer-policy"), `${yol}: Referrer-Policy`);
    assert.doesNotMatch(h("x-powered-by"), /express|node/i, `${yol}: sunucu sürümü sızıyor`);
  }
  if (O.H.url.startsWith("https://")) {
    const r = await O.istek("/");
    assert.match(r.basliklar.get("strict-transport-security") || "", /max-age=\d{6,}/, "HTTPS'te HSTS başlığı olmalı (Caddy ekler)");
  }
});

test("[ALT-06] yol geçişi: sunucu dosyaları ve veri deposu dışarıdan okunamaz", async () => {
  const yollar = ["/ext/..%2f..%2fserver%2findex.js", "/ext/../../package.json", "/gorsel/..%2f..%2fpackage.json", "/gorsel/%2e%2e%2f%2e%2e%2fpackage.json",
    "/assets/..%2fdb.json", "/assets/../db.json", "/assets/..%2f..%2fserver%2fhesap.js", "/ses/efekt/..%2f..%2f..%2fpackage.json", "/forum/..%2f..%2fpackage.json",
    "/oyunlar/..%2f..%2fserver%2findex.js", "/mobil/..%2f..%2fpackage.json", "/i18n/../../package.json", "/ext/maceralar/..%2f..%2f..%2fpackage.json", "//etc/passwd", "/%2e%2e/%2e%2e/etc/passwd"];
  for (const yol of yollar) {
    const r = await O.istek(yol);
    assert.ok(r.durum >= 300, `${yol} → ${r.durum} (açılmamalı)`);
    assert.doesNotMatch(r.metin, /"dependencies"|require\(|root:x:0|"_sys\//, `${yol} dosya içeriği sızdırdı`);
  }
});

test("veri deposu ve gizli yollar HTTP'den okunamaz", async () => {
  for (const yol of ["/db.json", "/data/db.json", "/zar-masasi-veri/db.json", "/_sys/hesap", "/.env", "/.git/config", "/server/index.js", "/package.json", "/Dockerfile"]) {
    const r = await O.istek(yol);
    assert.equal(r.durum, 404, `${yol} → ${r.durum}`);
  }
});

test("/api/info gizli bilgi içermez", async () => {
  const r = await O.istek("/api/info");
  assert.equal(r.durum, 200);
  assert.doesNotMatch(r.metin, /owner|secret|sifre|password"\s*:\s*"|api[_-]?key|smtp/i);
});

test("ana sayfa sahip anahtarını ya da oturum bilgisini içermez", async () => {
  const r = await O.istek("/");
  assert.doesNotMatch(r.metin, /ownerKey\s*[:=]\s*["'][0-9a-f]{16,}/);
  if (O.H.sahipAnahtari) assert.ok(!r.metin.includes(O.H.sahipAnahtari), "sahip anahtarı sayfada!");
});

test("[DOS-01] dosya yükleme: oturumsuz yüklenemez, izinsiz türler reddedilir", async () => {
  const r1 = await O.istek("/api/assets", { method: "POST", govde: "x", basliklar: { "Content-Type": "image/png" } });
  assert.equal(r1.durum, 401);
  if (!O.hesapVar(1)) return;
  const b = await O.baglan(O.a), tok = b.hello.token;
  for (const tur of ["text/html", "application/javascript", "application/x-msdownload", "text/xml"]) {
    const r = await O.istek("/api/assets", { method: "POST", govde: "<script>alert(1)</script>", basliklar: { "Content-Type": tur, "X-ZM-Token": tok } });
    assert.equal(r.durum, 415, `${tur} türü yüklenebildi`);
  }
});

test("dosya yükleme: içine betik konmuş SVG zararsız sunulur (sandbox CSP)", async t => {
  if (!O.hesapVar(2)) return t.skip("test hesabı yok");
  if (O.H.canli) return t.skip("canlı sunucuya dosya yüklenmez");
  const a = await O.baglan(O.a), b = await O.baglan(O.b);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><script>fetch('/api/info')</script><rect width="9" height="9"/></svg>`;
  const y = await O.istek("/api/assets", { method: "POST", govde: svg, basliklar: { "Content-Type": "image/svg+xml", "X-ZM-Token": a.hello.token } });
  assert.equal(y.durum, 200);
  const g = await O.istek("/assets/" + y.json.id);
  const csp = g.basliklar.get("content-security-policy") || "";
  assert.match(csp, /sandbox/, "yüklenen dosyalar sandbox CSP ile sunulmalı");
  assert.match(csp, /default-src 'none'/);
  assert.equal(g.basliklar.get("x-content-type-options"), "nosniff");
  // Başkasının dosyası silinemez
  const sil = await O.istek("/api/assets/" + y.json.id, { method: "DELETE", basliklar: { "X-ZM-Token": b.hello.token } });
  assert.equal(sil.durum, 403, "başkasının dosyası silinebildi");
  const sil2 = await O.istek("/api/assets/" + y.json.id, { method: "DELETE" });
  assert.equal(sil2.durum, 401);
  await O.istek("/api/assets/" + y.json.id, { method: "DELETE", basliklar: { "X-ZM-Token": a.hello.token } });
});

test("hesap API'si büyük ve bozuk gövdeleri reddeder, hata ayrıntısı sızdırmaz", async t => {
  const bozuk = await O.post("/api/hesap/giris", "{bozuk json");
  assert.equal(bozuk.durum, 400);
  assert.doesNotMatch(bozuk.metin, /at .*\.js:\d+|SyntaxError|stack/i, "hata yığını (stack trace) sızıyor");
  if (!O.yikiciSerbest) return t.skip("canlıda büyük gövde gönderilmez");
  const r = await fetch(O.H.url + "/api/hesap/giris", { method: "POST", body: "x".repeat(200000) }).then(r => r.status).catch(() => "kesildi");
  assert.ok(r === "kesildi" || r >= 400, "8 KB'tan büyük gövde kabul edildi: " + r);
});

test("bilinmeyen HTTP yöntemleri ve uzun adresler sunucuyu bozmaz", async () => {
  for (const method of ["PUT", "PATCH", "OPTIONS"]) {
    const r = await O.istek("/api/info", { method });
    assert.ok([404, 405, 400, 501].includes(r.durum), `${method} → ${r.durum}`);
  }
  const uzun = await O.istek("/" + "a".repeat(6000));
  assert.ok(uzun.durum >= 400);
  assert.equal((await O.istek("/api/info")).durum, 200, "sunucu cevap vermeyi bıraktı");
});

test("[ALT-05] HEAD / isteği 200 döner (izleme araçları ve bağlantı önizlemeleri için)", { todo: "sunucu HEAD isteğini yalnızca ses ve dosyalarda yanıtlıyor" }, async () => {
  const r = await O.istek("/", { method: "HEAD" });
  assert.equal(r.durum, 200);
});

test("bozuk istek adresi (GET //) sunucuyu kapatmaz, 400 döner", async t => {
  // Bu tek istek düzeltmeden önce bütün sunucuyu kapatıyordu; canlı sunucu eski sürümdeyse kapanır, o yüzden canlıda denenmez.
  if (!O.yikiciSerbest) return t.skip("canlıda denenmez: sunucu eski sürümdeyse kapanır");
  const net = require("net"), u = new URL(O.H.url);
  if (u.protocol !== "http:") return t.skip("yalnızca http hedefte ham istek gönderilir");
  for (const yol of ["//", "//[", "//a:99999"]) {
    const ilk = await new Promise((res, rej) => {
      const s = net.connect(+u.port || 80, u.hostname, () => s.write(`GET ${yol} HTTP/1.1\r\nHost: ${u.host}\r\nConnection: close\r\n\r\n`));
      let v = ""; s.on("data", d => { v += d; }); s.on("close", () => res(v.split("\r\n")[0])); s.on("error", rej);
    });
    assert.match(ilk, /^HTTP\/1\.1 4\d\d/, `${yol} → ${ilk || "cevap yok"}`);
  }
  await new Promise(r => setTimeout(r, 300));
  assert.equal((await O.istek("/api/info")).durum, 200, "sunucu kapandı");
});
