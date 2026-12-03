// Geleneksel oyunlar: satranç ve tavla kuralları, okey/101/batak/pişti/papaz kaçtı motoru, gizli eller ve botlar.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), os = require("os"), path = require("path");
const WebSocket = require("ws");
const { OYUNLAR, yasal, oyunAdi } = require("../web/oyunlar/kurallar");
const K = require("../web/oyunlar/kagit");
const { createServer } = require("../server");

const tohum = n => () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;

/* ---------------- Satranç ---------------- */
function perft(S, d, n) { if (!n) return 1; let c = 0; for (const h of S.hamleler(d)) c += n === 1 ? 1 : perft(S, S.uygula(d, h), n - 1); return c; }
function fenden(fen, sira = 0, rok = "KQkq", ep = -1) {
  const b = []; for (const row of fen.split("/")) for (const ch of row) { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) b.push(""); else b.push(ch); }
  return { b, sira, rok, ep, yarim: 0, bitti: null, son: null, n: 0, sah: false, gecmis: [] };
}

test("satranç: hamle sayıları bilinen konumlarla tutar (rok, geçerken alma, terfi)", () => {
  const S = OYUNLAR.satranc;
  assert.deepEqual([1, 2, 3].map(n => perft(S, S.yeni(), n)), [20, 400, 8902]);
  // "Kiwipete" konumu: rok, geçerken alma ve terfi hamleleri bol
  assert.deepEqual([1, 2].map(n => perft(S, fenden("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R"), n)), [48, 2039]);
});

test("satranç: mat, pat, terfi seçimi ve geçerken alma", () => {
  const S = OYUNLAR.satranc;
  // Aptal matı
  let d = S.yeni();
  for (const [a, z] of [[53, 45], [12, 28], [54, 38], [3, 39]]) d = S.uygula(d, [a, z]);
  assert.deepEqual(d.bitti, { kazanan: 1, neden: "Şah mat" });
  // Pat: siyah şah a8, beyaz vezir c7, beyaz şah c6 → siyahın hamlesi yok, şah tehditte değil
  d = fenden("k7/2Q5/2K5/8/8/8/8/8", 1, "");
  assert.equal(S.hamleler(d).length, 0);
  d = fenden("k7/8/2Q5/2K5/8/8/8/8", 0, ""); d = S.uygula(d, [18, 10]);
  assert.deepEqual(d.bitti, { kazanan: null, neden: "Pat" });
  // Terfi: dört seçenek, at seçilirse at olur
  d = fenden("8/P6k/8/8/8/8/8/K7", 0, "");
  const t = S.hamleler(d).filter(h => h[0] === 8);
  assert.deepEqual(t.map(h => h[2]).sort(), [100, 101, 102, 103]);
  assert.ok(!yasal("satranc", d, [8, 0]), "terfide taş seçmeden hamle olmaz");
  assert.equal(S.uygula(d, [8, 0, 103]).b[0], "N");
  // Geçerken alma
  d = fenden("4k3/3p4/8/4P3/8/8/8/4K3", 1, "");
  d = S.uygula(d, [11, 27]);
  assert.equal(d.ep, 19);
  d = S.uygula(d, [28, 19]);
  assert.equal(d.b[27], "", "geçerken alınan piyon kalkar");
});

/* ---------------- Tavla ---------------- */
test("tavla: dizilim, kırma, bar, zar zorunlulukları ve toplama", () => {
  const T = OYUNLAR.tavla;
  let d = T.yeni(tohum(3));
  const say = p => d.t.reduce((n, v) => n + (p ? Math.max(-v, 0) : Math.max(v, 0)), 0);
  assert.equal(say(0), 15); assert.equal(say(1), 15);
  // Kırma: beyazın 6-1 zarı; 7'deki tek siyah taş kırılır
  d = { t: Array(24).fill(0), bar: [0, 0], off: [0, 0], sira: 0, zar: [6, 1], kalan: [6, 1], bitti: null, son: null, n: 0, pas: [], tur: [] };
  d.t[13] = 2; d.t[7] = -1; d.t[0] = -14; d.t[20] = 13;
  assert.ok(yasal("tavla", d, [13, 7]));
  d = T.uygula(d, [13, 7], tohum(1));
  assert.equal(d.bar[1], 1); assert.equal(d.t[7], 1); assert.equal(d.sira, 0, "bir zar daha var");
  // Barda taş varken önce o girer
  d = { t: Array(24).fill(0), bar: [1, 0], off: [0, 0], sira: 0, zar: [3, 5], kalan: [3, 5], bitti: null, son: null, n: 0, pas: [], tur: [] };
  d.t[10] = 14; d.t[21] = -2; d.t[2] = -13;
  assert.deepEqual(T.hamleler(d), [[100, 19]], "21 kapalı, yalnızca 5 ile girilir");
  // Yalnızca biri oynanabiliyorsa büyük zar
  d = { t: Array(24).fill(0), bar: [0, 0], off: [0, 0], sira: 0, zar: [2, 5], kalan: [2, 5], bitti: null, son: null, n: 0, pas: [], tur: [] };
  d.t[12] = 1; d.t[10] = -2; d.t[5] = -2; d.t[3] = -2; d.t[0] = 14; d.t[23] = -9;
  // 12'den 5'le 7'ye gidilir, sonra 2'yle 5 kapalı; 12'den 2'yle 10 kapalı → yalnızca 5 oynanır
  assert.deepEqual(T.hamleler(d), [[12, 7], [0, 200]].filter(h => yasal("tavla", d, h)));
  // Toplama: zar büyükse en uzaktaki taş çıkar; hepsi çıkınca biter, rakip hiç toplamadıysa mars
  d = { t: Array(24).fill(0), bar: [0, 0], off: [13, 0], sira: 0, zar: [6, 6], kalan: [6, 6, 6, 6], bitti: null, son: null, n: 0, pas: [], tur: [] };
  d.t[2] = 2; d.t[23] = -15;
  assert.deepEqual(T.hamleler(d), [[2, 200]]);
  d = T.uygula(d, [2, 200], tohum(1)); d = T.uygula(d, [2, 200], tohum(1));
  assert.equal(d.bitti.kazanan, 0); assert.ok(d.bitti.mars);
});

test("tavla ve satranç: rastgele oyunlar kurallara uygun biter", () => {
  for (const oyun of ["tavla", "satranc"]) {
    const g = OYUNLAR[oyun];
    for (let i = 1; i <= 6; i++) {
      const rng = tohum(i * 101);
      let d = g.yeni(rng), adim = 0;
      while (!d.bitti && adim++ < 3000) { const hs = g.hamleler(d); assert.ok(hs.length, oyun + " hamlesiz kaldı"); d = g.uygula(d, hs[Math.floor(rng() * hs.length)], rng); }
      assert.ok(d.bitti, oyun + " bitmedi");
    }
  }
});

/* ---------------- Okey taşları ---------------- */
test("okey: per, seri (12-13-1), grup, okey ve sahte okey; bitiş kontrolü", () => {
  const okey = { c: "K", n: 5 }; // K5a/K5b okey, sahte okey K5 yerine geçer
  assert.ok(K.perKontrol(["M3a", "M4a", "M5b"], okey, true));
  assert.ok(K.perKontrol(["M12a", "M13a", "M1b"], okey, true), "12-13-1 okeyde olur");
  assert.ok(!K.perKontrol(["M12a", "M13a", "M1b"], okey, false), "101'de olmaz");
  assert.ok(!K.perKontrol(["M13a", "M1a", "M2b"], okey, true), "13-1-2 olmaz");
  assert.ok(K.perKontrol(["M7a", "S7a", "Y7b"], okey, true));
  assert.ok(!K.perKontrol(["M7a", "M7b", "Y7b"], okey, true), "grupta aynı renk iki kez olmaz");
  assert.ok(K.perKontrol(["M3a", "K5a", "M5b"], okey, true), "okey boşluğu doldurur");
  assert.ok(K.perKontrol(["K4a", "Ja", "K6b"], okey, true), "sahte okey K5 yerine geçer");
  assert.ok(!K.perKontrol(["M3a", "Ja", "M5b"], okey, true), "sahte okey joker değildir");
  assert.equal(K.perKontrol(["M8a", "K5b", "M10a"], okey, false).degerler.join(), "8,9,10");
  // Bitiş: 14 taş, iki sıradaki gruplar per
  const raf = Array(30).fill(null);
  ["M1a", "M2a", "M3a", null, "S7a", "Y7a", "K7a", null, "Y9a", "Y10a", "Y11a", "Y12a", "Y13a"].forEach((t, i) => { raf[i] = t; });
  ["S2a", "S3a", "K5a"].forEach((t, i) => { raf[15 + i] = t; });
  assert.equal(K.okeyBitisi(raf, okey), "per");
  raf[2] = null; raf[14] = "M3a";
  assert.equal(K.okeyBitisi(raf, okey), "", "M3 ayrı kaldı");
  // Yedi çift
  const cift = Array(30).fill(null); let i = 0;
  for (const p of [["M1a", "M1b"], ["S4a", "S4b"], ["Y9a", "Y9b"], ["K2a", "K2b"], ["M8a", "M8b"], ["S13a", "S13b"], ["Y3a", "K5a"]]) { cift[i++] = p[0]; cift[i++] = p[1]; i++; }
  assert.equal(K.okeyBitisi(cift, okey), "cift");
});

test("okey: çözücü perleri bulur, bitirebilen bot bitirir", () => {
  const okey = { c: "S", n: 1 };
  const el = ["K1a", "K2a", "K3a", "K4a", "M9a", "S9a", "Y9a", "Y10b", "Y11b", "Y12a", "M5a", "M6a", "S1a", "Y2a", "Y13b"];
  const r = K.coz(el, okey, { sarma: true });
  assert.equal(r.puan, 14, JSON.stringify(r)); // Y2 artar; Y10-13 seri, okey (S1) M5-M6'ya katılır
  const d = K.KAGIT.okey.yeni(4, tohum(5));
  d.raf[d.sira] = K.rafaDiz(el, okey); d.okey = okey; d.asama = "at";
  const h = K.KAGIT.okey.bot(d, d.sira, "orta", tohum(1));
  assert.equal(h.t, "bitir"); assert.equal(h.tas, "Y2a");
  assert.equal(K.KAGIT.okey.dogrula(d, d.sira, h), "");
});

/* ---------------- 101 Okey ---------------- */
// 101 durumu kur: p oyuncunun rafına verilen taşlar, okey K5 (gösterge K4).
function yuzbirDurum(taslar, { p = 0, okey = { c: "K", n: 5 } } = {}) {
  const Y = K.KAGIT.okey101, d = Y.yeni(4, tohum(3));
  d.okey = okey; d.sira = p; d.asama = "at";
  d.raf[p] = K.perlerdenRaf([], taslar, K.RAF_101);
  return d;
}
test("101: başlayan 22, diğerleri 21 taş alır; raf 2 × 18; başlayan çekmeden atar", () => {
  const Y = K.KAGIT.okey101;
  for (let i = 1; i <= 5; i++) {
    const d = Y.yeni(4, tohum(i));
    const say = d.raf.map(r => K.raftakiler(r).length);
    assert.equal(d.sira, (d.dagitan + 1) % 4, "dağıtanın sağındaki başlar");
    assert.deepEqual(say, [0, 1, 2, 3].map(k => (k === d.sira ? 22 : 21)));
    assert.ok(d.raf.every(r => r.length === K.RAF_101));
    assert.equal(d.orta.length, 106 - 1 - 85, "ortada 20 taş kalır");
    assert.equal(d.asama, "at");
  }
});
test("101: okey ve işlek taş atma cezası; bitirirken atılan taşa ceza yok", () => {
  const Y = K.KAGIT.okey101;
  let d = yuzbirDurum(["K5a", "M9a", "S2a"]);
  Y.uygula(d, 0, { t: "at", tas: "K5a" });
  assert.equal(d.toplam[0], 101, "okey atmak 101 ceza");
  d = yuzbirDurum(["M4a", "S2a"]); d.masa = [{ sahip: 1, taslar: ["M1a", "M2a", "M3a"] }];
  Y.uygula(d, 0, { t: "at", tas: "M4a" });
  assert.equal(d.toplam[0], 101, "işlek taş 101 ceza");
  // Açmış oyuncu son taşı (işlek de olsa) atarak biter: yalnızca −101
  d = yuzbirDurum(["M4a"]); d.acti[0] = true; d.masa = [{ sahip: 1, taslar: ["M1a", "M2a", "M3a"] }];
  d.acti[1] = true; d.raf[1] = K.perlerdenRaf([], ["Y13a", "K5b"], K.RAF_101); // 13 + okey 101
  d.acti[2] = false; d.acti[3] = true; d.raf[3] = K.perlerdenRaf([], ["S1a", "S2b"], K.RAF_101);
  const once = d.toplam.slice();
  Y.uygula(d, 0, { t: "at", tas: "M4a" });
  assert.deepEqual(d.toplam.map((x, i) => x - once[i]), [-101, 114, 202, 3]);
  assert.equal(d.elNo, 2, "yeni el dağıtıldı");
});
test("101: okeyle, çiftle ve elden bitirme puanları katlar", () => {
  const Y = K.KAGIT.okey101;
  const bitir = (hazirla, son) => { const d = yuzbirDurum([son]); hazirla(d); const once = d.toplam.slice(); Y.uygula(d, 0, { t: "at", tas: son }); return { fark: d.toplam.map((x, i) => x - once[i]), s: d.sonuclar[d.sonuclar.length - 1] }; };
  const digerleri = d => { d.acti[1] = true; d.raf[1] = K.perlerdenRaf([], ["M10a"], K.RAF_101); d.acti[2] = false; d.acti[3] = true; d.ciftActi[3] = true; d.raf[3] = K.perlerdenRaf([], ["S3a"], K.RAF_101); };
  let r = bitir(d => { d.acti[0] = true; digerleri(d); }, "M9a");
  assert.deepEqual(r.fark, [-101, 10, 202, 6], "normal: çiftle açanın cezası iki kat");
  r = bitir(d => { d.acti[0] = true; digerleri(d); }, "K5a");
  assert.deepEqual(r.fark, [-202, 20, 404, 12], "okey atarak bitirme iki kat");
  r = bitir(d => { d.acti[0] = true; d.ciftActi[0] = true; digerleri(d); }, "M9a");
  assert.deepEqual(r.fark, [-202, 20, 404, 12], "çiftle bitirme iki kat");
  r = bitir(d => { d.acti[0] = true; d.buTurActi = 0; digerleri(d); }, "K5a");
  assert.deepEqual(r.fark, [-404, 40, 808, 24], "elden okeyle: dört kat");
  assert.equal(r.s.nasil, "elden, okey atarak"); assert.equal(r.s.kat, 4);
});
test("101: aynı sırada açıp bitiren elden biter", () => {
  const Y = K.KAGIT.okey101;
  // Çektikten sonra 23 taş: 101'i geçen perler + 1 atılacak taş
  const perler = [["Y11a", "Y12a", "Y13a"], ["M11a", "M12a", "M13a"], ["S11a", "S12a", "S13a"], ["K10a", "K11a", "K12a"], ["Y1a", "Y2a", "Y3a"], ["M1a", "M2a", "M3a", "M4a"], ["S6a", "S7a", "S8a"]];
  const d = yuzbirDurum([]); d.raf[0] = K.rafKur(perler, ["Y9b"], K.RAF_101);
  assert.equal(K.raftakiler(d.raf[0]).length, 23);
  assert.equal(Y.dogrula(d, 0, { t: "ac", raf: d.raf[0].slice() }), "");
  Y.uygula(d, 0, { t: "ac", raf: d.raf[0].slice() });
  const once = d.toplam.slice();
  assert.equal(Y.dogrula(d, 0, { t: "at", tas: "Y9b" }), "");
  Y.uygula(d, 0, { t: "at", tas: "Y9b" });
  assert.equal(d.toplam[0] - once[0], -202);
  assert.equal(d.toplam[1] - once[1], 404, "açmayana 202 × 2");
});
test("101: botlar kurallara uygun oynar, taş sayısı korunur", () => {
  const Y = K.KAGIT.okey101;
  let bitirilen = 0, eller = 0;
  for (let oy = 1; oy <= 6; oy++) {
    const rng = tohum(oy * 7), d = Y.yeni(4, rng);
    let adim = 0;
    while (!d.bitti && adim++ < 20000) {
      const p = d.sira, h = Y.bot(d, p, ["kolay", "orta", "zor"][p % 3], rng);
      assert.equal(Y.dogrula(d, p, h), "", JSON.stringify(h));
      const n = d.sonuclar.length;
      Y.uygula(d, p, h, rng);
      if (d.sonuclar.length > n) { eller++; if (d.sonuclar[n].bitiren >= 0) bitirilen++; }
      else {
        const top = d.raf.reduce((t, r) => t + K.raftakiler(r).length, 0) + d.orta.length + d.yanlar.flat().length + d.masa.reduce((t, x) => t + x.taslar.length, 0) + 1;
        assert.equal(top, 106, "taş kayboldu ya da çoğaldı");
      }
    }
    assert.ok(d.bitti);
  }
  assert.equal(eller, 30); assert.ok(bitirilen > 0, "en az bir el bitirilmeli");
});

test("batak: renk izleme, yükseltme ve koz zorunluluğu", () => {
  const B = K.KAGIT.batak, d = B.yeni(4, tohum(9));
  d.asama = "oyun"; d.koz = "S"; d.kozAcildi = false; d.sira = 1;
  d.el = [["H5"], ["H9", "H12", "S3", "D4"], ["S9", "D2"], ["C3", "C4"]];
  d.masa = [{ k: 0, kart: "H10" }];
  assert.deepEqual(B.yasal(d, 1), ["H12"], "rengi izle ve büyüğünü at");
  assert.match(B.dogrula(d, 1, { t: "oyna", kart: "H9" }), /büyük/);
  d.masa.push({ k: 1, kart: "H12" }); d.sira = 2;
  assert.deepEqual(B.yasal(d, 2), ["S9"], "renk yoksa koz");
  d.masa = []; d.sira = 2;
  assert.deepEqual(B.yasal(d, 2), ["D2"], "koz açılmadan kozla başlanmaz");
  d.el[3] = ["S2"]; d.sira = 3;
  assert.deepEqual(B.yasal(d, 3), ["S2"], "elinde yalnızca koz varsa başlanır");
  // İhale: 4'ten küçük olmaz, verilenden büyük olmalı
  const e = B.yeni(4, tohum(2));
  assert.match(B.dogrula(e, e.sira, { t: "ihale", deger: 4 }), /5 ile 13/);
  B.uygula(e, e.sira, { t: "ihale", deger: 7 });
  assert.match(B.dogrula(e, e.sira, { t: "ihale", deger: 7 }), /yüksek/);
});

test("pişti: aynı kâğıt ve vale yeri toplar, tek kâğıtta pişti", () => {
  const P = K.KAGIT.pisti, d = P.yeni(2, tohum(4));
  d.yer = ["H7"]; d.kapali = 0; d.sira = 0; d.el = [["S7", "C2"], ["D11", "H3"]];
  P.uygula(d, 0, { t: "oyna", kart: "S7" });
  assert.equal(d.pisti[0], 10); assert.equal(d.yer.length, 0);
  P.uygula(d, 1, { t: "oyna", kart: "H3" });
  P.uygula(d, 0, { t: "oyna", kart: "C2" });
  assert.deepEqual(d.yer, ["H3", "C2"]);
  P.uygula(d, 1, { t: "oyna", kart: "D11" });
  assert.equal(d.alinan[1].length, 3, "vale yeri toplar");
  assert.equal(d.pisti[1], 0, "iki kâğıtlık yer pişti değildir");
});

test("bütün kâğıt ve taş oyunları botlarla sonuna kadar oynanır; açık görünümde eller gizli", () => {
  for (const [oyun, g] of Object.entries(K.KAGIT)) {
    for (const n of g.oyuncu.secenek || [g.oyuncu.min]) {
      const rng = tohum(n * 31 + oyun.length);
      const d = g.yeni(n, rng);
      let adim = 0;
      while (!d.bitti && adim++ < 20000) {
        const p = d.sira, h = g.bot(d, p, ["orta", "zor", "kolay"][p % 3], rng);
        assert.equal(g.dogrula(d, p, h), "", `${oyun}: bot yasal olmayan hamle seçti ${JSON.stringify(h)}`);
        g.uygula(d, p, h, rng);
        if (adim % 25 === 0) {
          const a = JSON.stringify(g.acik(d));
          const el = d.el ? d.el.flat() : d.raf.flat().filter(Boolean);
          const gizliler = el.filter(c => !(d.yer || []).includes(c));
          for (const c of gizliler.slice(0, 6)) assert.ok(!a.includes(`"${c}"`) || (d.tur !== "papaz" && d.tur !== "batak" && d.tur !== "pisti"), `${oyun}: ${c} açık görünümde`);
        }
      }
      assert.ok(d.bitti, `${oyun} (${n} kişi) bitmedi`);
    }
  }
});

/* ---------------- Sunucu ---------------- */
function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`); let n = 0; const wait = new Map();
  ws.on("message", raw => { const m = JSON.parse(raw); if (m.ev) return; const w = wait.get(m.re); wait.delete(m.re); m.error ? w.rej(Object.assign(new Error(m.error.message), m.error)) : w.res(m.result); });
  const call = (op, a) => new Promise((res, rej) => { const id = ++n; wait.set(id, { res, rej }); ws.send(JSON.stringify({ id, op, ...a })); });
  return { ws, call, opened: new Promise(r => ws.once("open", r)) };
}
const post = async (port, p, body) => (await fetch(`http://127.0.0.1:${port}${p}`, { method: "POST", body: JSON.stringify(body) })).json();

test("sunucu: okey masası, gizli raf, sıra denetimi, botlarla oyun ve masayı kapatınca temizlik", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  const srv = createServer({ dataDir: dir, hesap: "zorunlu", botGecikme: 1 });
  const port = await srv.listen(0, "127.0.0.1");
  const acik = [];
  const gir = async ad => { const r = await post(port, "/api/hesap/kayit", { kullanici: ad, sifre: "ejderha42x" }); const c = client(port); await c.opened; acik.push(c); c.me = (await c.call("hello", { userId: r.userId, secret: r.secret })).me; return c; };
  try {
    assert.equal(oyunAdi("okey101"), "101 Okey"); assert.equal(oyunAdi("tavla"), "Tavla");
    const ali = await gir("ali"), ece = await gir("ece");
    const { id } = await ali.call("kgNew", { oyun: "okey", ad: "Cuma okeyi" });
    let b = (await ali.call("get", { path: "boards/" + id })).data;
    assert.equal(b.kagit, true); assert.equal(b.koltuk.length, 4); assert.equal(b.ad, "Cuma okeyi");
    assert.ok(!("raf" in b.durum) && typeof b.durum.orta === "number", "açık görünümde raf ve orta deste yok");
    // Kendi rafını okur, başkasınınkini ve tam durumu okuyamaz
    const benim = (await ali.call("get", { path: `data/users/${ali.me.id}/kagit/${id}` })).data;
    assert.equal(benim.koltuk, 0); assert.ok(benim.raf.filter(Boolean).length >= 14);
    await assert.rejects(ece.call("get", { path: `data/users/${ali.me.id}/kagit/${id}` }), { code: "permission_denied" });
    await assert.rejects(ece.call("get", { path: "_sys/kagit/" + id }), { code: "permission_denied" });
    await assert.rejects(ali.call("set", { path: `data/users/${ali.me.id}/kagit/${id}`, data: { raf: [] } }), { code: "permission_denied" });
    // Koltuklar dolmadan oyun ilerlemez
    await assert.rejects(ali.call("kgHamle", { board: id, hamle: { t: "at", tas: benim.raf.find(Boolean) } }), { code: "failed_precondition" });
    // Rafı dizmek her zaman serbest; eldeki taşlarla uyuşmayan raf reddedilir
    const ters = benim.raf.slice().reverse();
    await ali.call("kgHamle", { board: id, hamle: { t: "diz", raf: ters } });
    assert.deepEqual((await ali.call("get", { path: `data/users/${ali.me.id}/kagit/${id}` })).data.raf, ters);
    const sahte = ters.slice(); sahte[sahte.findIndex(x => !x)] = "K1a";
    await assert.rejects(ali.call("kgHamle", { board: id, hamle: { t: "diz", raf: sahte } }), { code: "illegal" });
    // Ece oturur, kalan iki koltuğa bot; sıra kimdeyse o oynar, başkası oynayamaz
    await ece.call("kgSit", { board: id, koltuk: 2 });
    await ali.call("botEkle", { board: id, koltuk: 1, zorluk: "kolay" });
    await ali.call("botEkle", { board: id, koltuk: 3, zorluk: "kolay" });
    b = (await ali.call("get", { path: "boards/" + id })).data;
    const siradaki = b.durum.sira;
    if (siradaki === 0 || siradaki === 2) {
      const [oynayan, oynamayan] = siradaki === 0 ? [ali, ece] : [ece, ali];
      const raf = (await oynayan.call("get", { path: `data/users/${oynayan.me.id}/kagit/${id}` })).data.raf;
      await assert.rejects(oynamayan.call("kgHamle", { board: id, hamle: { t: "cek", kaynak: "orta" } }), { code: "not_your_turn" });
      if (b.durum.asama === "at") await oynayan.call("kgHamle", { board: id, hamle: { t: "at", tas: raf.find(Boolean) } });
      else await oynayan.call("kgHamle", { board: id, hamle: { t: "cek", kaynak: "orta" } });
    }
    // Botlar sırası gelince oynar: sayaç ilerler
    const n0 = (await ali.call("get", { path: "boards/" + id })).data.durum.n;
    await ali.call("kgSit", { board: id, kalk: true });
    await ece.call("kgSit", { board: id, kalk: true });
    await ali.call("botEkle", { board: id, koltuk: 0, zorluk: "kolay" });
    await ali.call("botEkle", { board: id, koltuk: 2, zorluk: "kolay" });
    let son = n0;
    for (let i = 0; i < 200 && son < n0 + 8; i++) { await new Promise(r => setTimeout(r, 20)); son = (await ali.call("get", { path: "boards/" + id })).data.durum.n; }
    assert.ok(son >= n0 + 8, "botlar oynamadı");
    // Ali kalktı: gizli rafı silindi
    assert.equal((await ali.call("get", { path: `data/users/${ali.me.id}/kagit/${id}` })).exists, false);
    // Kapatınca her şey silinir
    await ali.call("kgDelete", { board: id });
    assert.equal((await ali.call("get", { path: "boards/" + id })).exists, false);
  } finally {
    for (const c of acik) c.ws.close();
    await srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("sunucu: papaz kaçtı ve pişti oyuncu sayısı seçilir, yasal olmayan hamle reddedilir", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zm-"));
  const srv = createServer({ dataDir: dir, hesap: "zorunlu", botGecikme: 1 });
  const port = await srv.listen(0, "127.0.0.1");
  const r = await post(port, "/api/hesap/kayit", { kullanici: "ayse", sifre: "ejderha42x" });
  const c = client(port); await c.opened; c.me = (await c.call("hello", { userId: r.userId, secret: r.secret })).me;
  try {
    const p = await c.call("kgNew", { oyun: "papaz", oyuncu: 3 });
    assert.equal((await c.call("get", { path: "boards/" + p.id })).data.koltuk.length, 3);
    const q = await c.call("kgNew", { oyun: "pisti", oyuncu: 7 });
    assert.equal((await c.call("get", { path: "boards/" + q.id })).data.koltuk.length, 2, "geçersiz sayı ilk seçeneğe düşer");
    await c.call("botEkle", { board: q.id, koltuk: 1, zorluk: "orta" });
    const b = (await c.call("get", { path: "boards/" + q.id })).data;
    const el = (await c.call("get", { path: `data/users/${c.me.id}/kagit/${q.id}` })).data.el;
    assert.equal(el.length, 4);
    if (b.durum.sira === 0) await assert.rejects(c.call("kgHamle", { board: q.id, hamle: { t: "oyna", kart: "Z9" } }), { code: "illegal" });
    await assert.rejects(c.call("kgNew", { oyun: "poker" }), { code: "invalid_argument" });
  } finally {
    c.ws.close(); await srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  }
});
