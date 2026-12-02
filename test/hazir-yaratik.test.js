// 5e hazır yaratık kütüphanesi: veri dosyası eksiksiz mi, kartlar doğru alanlarla mı oluşuyor.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const D = JSON.parse(fs.readFileSync(path.join(ROOT, "web/veri/yaratiklar-5e.json"), "utf8"));

test("veri dosyası: her yaratığın Türkçe adı, sayıları ve saldırıları geçerli", () => {
  assert.ok(D.length >= 350, "yaratık sayısı " + D.length);
  const en = new Set();
  for (const m of D) {
    assert.ok(m.n && m.en && !en.has(m.en), m.en); en.add(m.en);
    assert.ok(Number.isInteger(m.ac) && m.ac > 0 && Number.isInteger(m.hp) && m.hp > 0, m.en);
    assert.match(String(m.cr), /^\d+(\/\d+)?$/, m.en);
    assert.ok([1, 2, 3, 4].includes(m.size), m.en);
    for (const k of ["str", "dex", "con", "int", "wis", "cha"]) assert.ok(m.ab[k] >= 1 && m.ab[k] <= 50, m.en + " " + k);
    for (const a of m.attacks) { assert.match(a.bonus, /^[+-]\d+$/, m.en); assert.match(a.dmg, /^\d+d\d+([+-]\d+)?$/, m.en + " " + a.dmg); }
  }
  const g = D.find(m => m.en === "Goblin"); assert.strictEqual(g.n, "Goblin"); assert.strictEqual(g.attacks[0].name, "Pala");
  assert.strictEqual(D.find(m => m.en === "Adult Red Dragon").n, "Yetişkin Kızıl Ejder");
});

test("seçilen yaratık canavar kartına dönüşür ve arama Türkçe/İngilizce çalışır", async () => {
  const ctx = { window: {}, fetch: async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(D)) }), newMonster: () => ({ id: "x", ab: {}, attacks: [] }), esc: s => s, $: () => null, S: {} };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "web/ext/hazir-yaratik.js"), "utf8"), ctx);
  const H = ctx.HAZIR5E; await H.load();
  assert.ok(H.list("kurt").some(m => m.en === "Wolf"));
  assert.ok(H.list("wolf").some(m => m.n === "Kurt"));
  assert.ok(H.list("", "top").every(m => !String(m.cr).includes("/") && +m.cr > 12));
  const mo = H.toCard(D.find(m => m.en === "Orc"));
  assert.strictEqual(mo.name, "Ork"); assert.strictEqual(mo.hpMax, 25); assert.strictEqual(mo.ab.str, 16); assert.match(mo.notes, /ORC License/);
});

test("veri: yarım çevrilmiş alan, sayfa altlığı ya da okunamamış yaratık kalmadı", () => {
  const TRCH = /[çğıöşüÇĞİÖŞÜ]/;
  for (const m of D) {
    const s = JSON.stringify(m);
    assert.ok(!/Black Flag Roleplaying \d/.test(s), m.en + " sayfa altlığı");
    assert.ok(m.e && m.e.type && m.e.attacks.length === m.attacks.length, m.en + " İngilizce alanlar");
    for (const k of ["type", "speed", "senses", "languages", "res", "immun", "vuln", "skills", "acNote"]) assert.ok(!TRCH.test(m.e[k]), `${m.en} e.${k}: ${m.e[k]}`);
    for (const k of ["languages", "senses", "res", "immun", "vuln", "speed"]) assert.ok(!/\b(the|of|damage|understands|can’t|from|plus)\b|\( /.test(m[k]), `${m.en} ${k}: ${m[k]}`);
    assert.ok(m.hp > 1 && m.speed, m.en + " can/hız");
    assert.ok(m.traits.trim() && m.languages.length < 120, m.en + " metin");
  }
  const s = D.find(m => m.en === "Sahuagin"); assert.strictEqual(s.languages, "Sahuagin"); assert.strictEqual(s.attacks.length, 3);
  assert.strictEqual(D.find(m => m.en === "Octopus").meta, "Küçük hayvan");
  assert.strictEqual(D.find(m => m.en === "Octopus").e.type, "Small Beast");
});

test("İngilizce arayüzde kart özgün İngilizce ad ve alanlarla oluşur", async () => {
  const ctx = { window: {}, LANG: () => "en", fetch: async () => ({ ok: true, json: async () => JSON.parse(JSON.stringify(D)) }), newMonster: () => ({ id: "x", ab: {}, attacks: [] }), esc: s => s, $: () => null, S: {} };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "web/ext/hazir-yaratik.js"), "utf8"), ctx);
  const H = ctx.HAZIR5E; await H.load();
  const mo = H.toCard(D.find(m => m.en === "Goblin"));
  assert.strictEqual(mo.name, "Goblin"); assert.strictEqual(mo.attacks[0].name, "Scimitar"); assert.strictEqual(mo.attacks[0].type, "kesici");
  assert.match(mo.meta, /^Small Humanoid/); assert.match(mo.notes, /^Source:/);
  const v = H.toCard(D.find(m => m.en === "Lich")); assert.match(v.immun, /from nonmagical attacks/);
  assert.match(H.toCard(D.find(m => m.en === "Lich"), false).immun, /büyüsüz saldırılardan/);
  assert.ok(H.list("small beast").some(m => m.en === "Octopus"));
});
