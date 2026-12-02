// Hazır maceralar: katalogdaki her kaydın dosyası var ve load() için gereken alanları taşıyor.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), vm = require("vm");

const ctx = { document: { addEventListener() {} }, render() {} }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "web/ext/maceralar.js"), "utf8"), ctx);
const LIST = ctx.MACERA_LIST;

test("her sistemde en az bir hazır macera var", () => {
  const sys = new Set(LIST.map(m => m.sys));
  for (const k of ["dnd5e", "pf2e", "coc7", "brp", "yze", "motw", "s24xx", "isw"]) assert.ok(sys.has(k), k);
});

test("katalog kayıtları eksiksiz ve dosyaları geçerli", () => {
  const ids = new Set();
  for (const m of LIST) {
    assert.ok(!ids.has(m.id), "yinelenen id " + m.id); ids.add(m.id);
    for (const f of ["title", "summary", "credit", "license", "licenseUrl", "source"]) assert.ok(m[f], m.id + "." + f);
    const d = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "web/ext/maceralar", m.id + ".json"), "utf8"));
    assert.ok(Array.isArray(d.pages) && d.pages.length, m.id + " sayfalar");
    assert.ok(d.scenario && d.scenario.guide && Array.isArray(d.scenario.modules), m.id + " senaryo");
    for (const col of ["chars", "monsters", "notes", "dmnotes"]) for (const [k, o] of Object.entries(d[col] || {})) assert.strictEqual(o.id, k, m.id + " " + col);
    assert.ok(Object.keys(d.monsters || {}).length, m.id + " canavar kartı yok");
  }
});
