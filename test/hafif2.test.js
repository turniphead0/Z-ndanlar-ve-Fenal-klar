// Hafif sistemler 2 (Demir Yemin, PbtA Zindan, 4dF Aspekt): kayıt ve zar kuralları.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), vm = require("vm");

function load(dice) {
  const logs = [], saved = [];
  const ctx = {
    S: { chars: {}, monsters: {} }, TIPS: { karakterler: {}, savas: {} }, document: { addEventListener() {}, getElementById: () => null },
    $: () => null, esc: s => String(s ?? ""), uid: p => p + Math.random(), getPath: (o, p) => p.split(".").reduce((a, k) => a == null ? a : a[k], o),
    rnd: () => dice.shift(), pushRoll: e => logs.push(e), isDM: () => true, canEditChar: () => true, save: (col, o, p) => saved.push(p), render() {}, toast() {}, monRollLabel: (m, w) => m.name + " · " + w, sysKey: () => "isw",
  };
  ctx.window = ctx; vm.createContext(ctx);
  for (const f of ["hafif.js", "hafif2.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "web/ext", f), "utf8"), ctx);
  return { Z: ctx.ZSYS, H: ctx.HAFIF2, logs, saved };
}

test("üç sistem de kaydolur ve kağıtları çizilir", () => {
  const { Z } = load([]);
  for (const k of ["isw", "dw", "fate"]) {
    for (const f of ["newChar", "sheet", "statBlock", "newMonster", "action", "tray", "initChar", "initMon"]) assert.strictEqual(typeof Z[k][f], "function", k + "." + f);
    const c = Z[k].newChar(); assert.ok(Z[k].sheet(c).includes(c.name)); assert.ok(Z[k].statBlock(Z[k].newMonster()).includes("stname"));
  }
});

test("Demir Yemin eylem zarı: iki zarı geçmek güçlü vuruş, eşitlik geçmez, negatif momentum eylem zarını siler", () => {
  const { H } = load([]);
  assert.strictEqual(H.isAction(2, 0, 2, [5, 3, 7]).band, "weak");
  assert.strictEqual(H.isAction(2, 0, 2, [5, 7, 8]).band, "miss");
  assert.strictEqual(H.isAction(3, 1, 2, [6, 9, 2]).band, "strong");
  const neg = H.isAction(2, 0, -4, [4, 3, 1]); assert.ok(neg.cancel); assert.strictEqual(neg.score, 2); assert.strictEqual(neg.band, "weak");
  assert.strictEqual(H.isAction(1, 0, 8, [1, 5, 6]).burn, "strong");
  assert.strictEqual(H.isAction(4, 3, 2, [6, 9, 10]).score, 10);
  assert.strictEqual(H.isProgress(20, [4, 6]).band, "weak");
  assert.ok(H.IS_ACTION.length === 100 && H.IS_THEME.length === 100);
});

test("PbtA Zindan: düzeltmeler, sonuç bantları ve ıskada deneyim", () => {
  const L = load([]);
  assert.deepStrictEqual([3, 5, 8, 12, 15, 17, 18].map(L.H.dwMod), [-3, -2, -1, 0, 1, 2, 3]);
  assert.strictEqual(L.H.dwRoll(1, [5, 4]).band, "full");
  assert.strictEqual(L.H.dwRoll(0, [3, 4]).band, "partial");
  assert.strictEqual(L.H.dwRoll(-1, [3, 4]).band, "miss");
  const M = load([1, 2]); const c = M.Z.dw.newChar(); M.Z.dw.action("dw-move", { dataset: { m: "hack", s: "str" } }, null, c, null);
  assert.strictEqual(c.xp, 1);
  const D = load([3, 5]); assert.strictEqual(D.H.dwDice("b[2d8]+1").t, 6);
});

test("4dF Aspekt: zarlar toplanır, kayma ve beraberlik", () => {
  const { H } = load([]);
  assert.strictEqual(H.ftRoll(2, [1, 0, -1, 1]).t, 3);
  assert.match(H.ftOutcome(5, 2), /üstünlük/);
  assert.match(H.ftOutcome(2, 2), /berabere/);
  assert.match(H.ftOutcome(1, 2), /başarısız/);
});

test("d100 Evrensel: başarı düzeyleri ve hasar değiştiricisi; Eski Okul sistemi kaydolur", () => {
  const { H, Z } = load([]);
  assert.deepStrictEqual([3, 10, 40, 61, 99, 100].map(r => H.brLevel(60, r)), ["crit", "special", "success", "fail", "fumble", "fumble"]);
  assert.strictEqual(H.brLevel(10, 4), "success"); // 01-05 hep başarı
  assert.strictEqual(H.brLevel(99, 97), "fail"); // 96-00 hep başarısız
  assert.strictEqual(H.brDb({ str: 10, siz: 10 }), ""); assert.strictEqual(H.brDb({ str: 16, siz: 16 }), "+1d4"); assert.strictEqual(H.brDb({ str: 5, siz: 6 }), "-1d6");
  for (const k of ["brp", "bfrpg"]) { const c = Z[k].newChar(); assert.ok(Z[k].sheet(c).includes(c.name)); assert.ok(Z[k].statBlock(Z[k].newMonster()).includes("stname")); }
});
