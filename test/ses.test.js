const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createServer } = require("../server");

// Ses panosunun gerçek kayıtları: app.html'deki her liste girdisinin dosyası var, sunucu gönderir ve README'de kaynağı yazılı.
test("ses kayıtları: listedeki her dosya sunulur, atlama (Range) çalışır, README'de yazılı", async () => {
  const html = fs.readFileSync(path.join(__dirname, "../web/app.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const blok = ad => html.slice(html.indexOf(`const ${ad}=`), html.indexOf(";", html.indexOf(`const ${ad}=`)));
  const dosyalar = [
    ...[...blok("KAYIT_SFX").matchAll(/\["k_[a-z_]+","[^"]+","([a-z-]+)"\]/g)].map(m => "efekt/" + m[1]),
    ...[...blok("KAYIT_AMB").matchAll(/f:"([a-z-]+)"/g)].map(m => "ortam/" + m[1]),
    ...[...blok("KAYIT_MUZ").matchAll(/f:"([a-z-]+)"/g)].map(m => "muzik/" + m[1]),
  ];
  assert.equal(dosyalar.length, 36);
  const diskte = ["efekt", "ortam", "muzik"].flatMap(d => fs.readdirSync(path.join(__dirname, "../web/ses", d)).map(f => d + "/" + f.replace(/\.mp3$/, "")));
  assert.deepEqual([...diskte].sort(), [...dosyalar].sort(), "listede olmayan ya da diskte olmayan dosya var");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  const srv = createServer({ dataDir: dir });
  const port = await srv.listen(0, "127.0.0.1");
  try {
    for (const f of dosyalar) {
      const [klasor, ad] = f.split("/");
      assert.ok(readme.includes(ad), "README'de kaynağı yok: " + f);
      const r = await fetch(`http://127.0.0.1:${port}/ses/${f}.mp3?v=1`);
      assert.equal(r.status, 200, f); assert.equal(r.headers.get("content-type"), "audio/mpeg", f);
      assert.equal(+r.headers.get("content-length"), fs.statSync(path.join(__dirname, "../web/ses", klasor, ad + ".mp3")).size);
      await r.arrayBuffer();
    }
    const r = await fetch(`http://127.0.0.1:${port}/ses/muzik/han.mp3`, { headers: { range: "bytes=100-199" } });
    assert.equal(r.status, 206); assert.equal((await r.arrayBuffer()).byteLength, 100);
    assert.equal((await fetch(`http://127.0.0.1:${port}/ses/efekt/..%2f..%2fapp.html`)).status, 404);
    assert.equal((await fetch(`http://127.0.0.1:${port}/ses/efekt/yok.mp3`)).status, 404);
  } finally { await srv.close(); }
});
