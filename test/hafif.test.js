// Hafif sistemler (Forged in the Dark, Cairn, 24XX): kayıt ve zar kuralları.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), vm = require("vm");

function load(dice) {
  const logs = [], saved = [];
  const ctx = {
    S: { chars: {}, monsters: {} }, TIPS: { karakterler: {}, savas: {} }, document: { addEventListener() {}, getElementById: () => null },
    $: () => null, esc: s => String(s ?? ""), uid: p => p + Math.random(), getPath: (o, p) => p.split(".").reduce((a, k) => a == null ? a : a[k], o),
    rnd: () => dice.shift(), pushRoll: e => logs.push(e), isDM: () => true, canEditChar: () => true, save: (col, o, p) => saved.push(p), render() {}, toast() {}, monRollLabel: (m, w) => m.name + " · " + w, sysKey: () => "fitd",
  };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "web/ext/hafif.js"), "utf8"), ctx);
  return { Z: ctx.ZSYS, H: ctx.HAFIF, logs, saved };
}

test("üç sistem de kaydolur ve gerekli işlevleri taşır", () => {
  const { Z } = load([]);
  for (const k of ["fitd", "cairn", "s24xx"]) for (const f of ["newChar", "sheet", "statBlock", "newMonster", "action", "tray", "initChar", "initMon"]) assert.strictEqual(typeof Z[k][f], "function", k + "." + f);
  for (const k of ["fitd", "cairn", "s24xx"]) { const c = Z[k].newChar(); assert.ok(Z[k].sheet(c).includes(c.name)); assert.ok(Z[k].statBlock(Z[k].newMonster()).includes("stname")); }
});

test("Forged in the Dark zarı: en yüksek zar, iki 6 kritik, sıfır zarda düşük olan", () => {
  assert.strictEqual(load([6, 6, 2]).H.fdRoll(3).band, "crit");
  assert.strictEqual(load([5, 3]).H.fdRoll(2).band, "partial");
  assert.strictEqual(load([1, 3]).H.fdRoll(2).band, "bad");
  const z = load([6, 2]).H.fdRoll(0); assert.strictEqual(z.top, 2); assert.strictEqual(z.band, "bad");
});

test("Forged in the Dark direnci: stres 6 eksi en yüksek zar", () => {
  const L = load([4]); const c = L.Z.fitd.newChar(); c.actions.hunt = 1; c.stress = 2;
  L.Z.fitd.action("fd-resist", { dataset: { a: "insight" } }, null, c, null);
  assert.strictEqual(c.stress, 4);
});

