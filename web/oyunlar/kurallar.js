/* Masa oyunları: kurallar. Hem tarayıcıda (window.ZM_OYUNLAR) hem sunucuda (require) çalışır.
   Sunucu bir hamleyi kabul etmeden önce burada üretilen yasal hamleler listesinde olup olmadığına bakar,
   böylece kimse kuralları atlayamaz.

   Her oyun aynı biçimi uygular:
     yeni(rng)              → başlangıç durumu (düz JSON)
     hamleler(durum)        → sıradaki oyuncunun yasal hamleleri; her hamle bir "kare anahtarları" dizisidir
     uygula(durum, hamle, rng) → yeni durum (hamlenin yasal olduğu varsayılır)
   Ortak alanlar: durum.sira (0 ya da 1), durum.bitti (null ya da { kazanan: 0|1|null, neden }), durum.son (son hamle).
   Arayüz hamleyi tıklanan karelerden kurar: tıklananlar bir hamlenin başına uyduğu sürece devam eder,
   tam bir hamleye denk gelince gönderir. Böylece taş koyma, taş sürme, çoklu alma ve "değirmen kurunca taş al"
   hepsi aynı tıklama mantığıyla oynanır. */
(function (root) {
  "use strict";
  const kopya = v => JSON.parse(JSON.stringify(v));
  const ayni = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  /* ------------------------------------------------------------------ Mangala
     Türk mangalası: iki sıra altışar kuyu, her kuyuda 4 taş, iki hazine.
     Kareler: 0–5 birinci oyuncunun kuyuları, 6 hazinesi; 7–12 ikinci oyuncunun kuyuları, 13 hazinesi. */
  const MANGALA = {
    ad: "Mangala",
    kisa: "Türk mangalası: taşları dağıt, hazineni doldur.",
    kurallar: [
      "Sıra sendeyse kendi tarafındaki dolu bir kuyuyu seç. Kuyudaki bütün taşları alırsın; ilk taşı aldığın kuyuya bırakıp kalanları saatin tersi yönünde birer birer dağıtırsın (kuyuda tek taş varsa doğrudan yandaki kuyuya geçer).",
      "Kendi hazinene taş bırakırsın, rakibin hazinesini atlarsın.",
      "Son taş kendi hazinene düşerse bir kez daha oynarsın.",
      "Son taş rakibin kuyusundaki taş sayısını çift yaparsa o kuyudaki bütün taşları alırsın.",
      "Son taş kendi tarafındaki boş bir kuyuya düşerse ve karşısındaki kuyu doluysa iki kuyudaki taşların hepsini alırsın.",
      "Bir oyuncunun tarafındaki kuyular boşalınca oyun biter: tarafını ilk boşaltan, rakibin tarafında kalan taşları da alır. Hazinesinde çok taş olan kazanır.",
    ],
    yeni() {
      const a = Array(14).fill(4); a[6] = 0; a[13] = 0;
      return { a, sira: 0, bitti: null, son: null, n: 0 };
    },
    hazine: p => (p === 0 ? 6 : 13),
    kuyular: p => (p === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]),
    hamleler(d) {
      if (d.bitti) return [];
      return MANGALA.kuyular(d.sira).filter(i => d.a[i] > 0).map(i => [i]);
    },
    uygula(d0, [i]) {
      const d = kopya(d0), a = d.a, p = d.sira, q = 1 - p;
      const hz = MANGALA.hazine(p), rakipHz = MANGALA.hazine(q);
      const sonraki = k => { k = (k + 1) % 14; return k === rakipHz ? (k + 1) % 14 : k; };
      let n = a[i], k = i; a[i] = 0;
      if (n === 1) { k = sonraki(k); a[k]++; }
      else { a[i] = 1; n--; while (n--) { k = sonraki(k); a[k]++; } }
      let tekrar = false;
      const kendi = MANGALA.kuyular(p), rakip = MANGALA.kuyular(q);
      if (k === hz) tekrar = true;
      else if (rakip.includes(k) && a[k] % 2 === 0) { a[hz] += a[k]; a[k] = 0; }
      else if (kendi.includes(k) && a[k] === 1 && a[12 - k] > 0) { a[hz] += a[k] + a[12 - k]; a[k] = 0; a[12 - k] = 0; }
      d.son = [i]; d.n++;
      const bos = s => MANGALA.kuyular(s).every(j => a[j] === 0);
      if (bos(p) || bos(q)) {
        // Tarafını boşaltan, öbür taraftaki taşları alır.
        const alan = bos(p) ? p : q, veren = 1 - alan;
        for (const j of MANGALA.kuyular(veren)) { a[MANGALA.hazine(alan)] += a[j]; a[j] = 0; }
        const x = a[6], y = a[13];
        d.bitti = { kazanan: x > y ? 0 : y > x ? 1 : null, neden: `${x}–${y}` };
        return d;
      }
      if (!tekrar) d.sira = q;
      return d;
    },
  };

  /* ------------------------------------------------------------------ Türk daması
     8×8, kareler 0–63 (satır*8 + sütun; 0. satır üstte). Birinci oyuncu (beyaz) altta, yukarı yürür.
     Taş değerleri: 0 boş, 1 beyaz taş, 2 beyaz dama, 3 siyah taş, 4 siyah dama. */
  const sahip = v => (v === 0 ? -1 : v <= 2 ? 0 : 1);
  const damaMi = v => v === 2 || v === 4;
  const YONLER = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const DAMA = {
    ad: "Türk daması",
    kisa: "Taşlar düz ve yana yürür, alma zorunludur.",
    kurallar: [
      "Taşlar bir kare ileri ya da yana yürür; geri gidemez, çapraz hareket yoktur.",
      "Rakip taşın hemen arkasındaki kare boşsa üstünden atlayıp alırsın. Alabiliyorsan almak zorundasın ve en çok taşı alan yolu seçmelisin. Alınan taş hemen kalkar.",
      "Taşın son sıraya ulaşırsa dama olur: dört yöne istediği kadar kare gider, uzaktaki bir taşı da üstünden atlayarak alabilir (art arda alırken geldiği yöne dönemez).",
      "Rakibinin taşı kalmazsa ya da oynayacak hamlesi kalmazsa kazanırsın. İki tek dama kalırsa berabere.",
      "Çoklu almada atlayacağın kareleri sırayla tıkla.",
    ],
    yeni() {
      const b = Array(64).fill(0);
      for (let c = 0; c < 8; c++) { b[8 + c] = 3; b[16 + c] = 3; b[40 + c] = 1; b[48 + c] = 1; }
      return { b, sira: 0, bitti: null, son: null, n: 0, sessiz: 0 };
    },
    // Bir taşın yapabileceği bütün en uzun alma yolları: [[başlangıç, iniş1, iniş2…], alınanlar]
    almalar(b, from, p) {
      const kral = damaMi(b[from]), ileri = p === 0 ? -1 : 1, out = [];
      const yonler = kral ? YONLER : YONLER.filter(([dr]) => dr !== -ileri);
      const ara = (b, pos, yol, onceki) => {
        let devam = false;
        const r = Math.floor(pos / 8), c = pos % 8;
        for (const [dr, dc] of yonler) {
          if (onceki && dr === -onceki[0] && dc === -onceki[1]) continue; // geldiği yöne dönemez
          let rr = r + dr, cc = c + dc;
          if (kral) while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === 0) { rr += dr; cc += dc; }
          if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
          const ortaK = rr * 8 + cc;
          if (sahip(b[ortaK]) !== 1 - p) continue;
          let lr = rr + dr, lc = cc + dc;
          while (lr >= 0 && lr < 8 && lc >= 0 && lc < 8 && b[lr * 8 + lc] === 0) {
            const inis = lr * 8 + lc, nb = b.slice();
            nb[inis] = nb[pos]; nb[pos] = 0; nb[ortaK] = 0;
            devam = true;
            ara(nb, inis, yol.concat(inis), [dr, dc]);
            if (!kral) break;
            lr += dr; lc += dc;
          }
        }
        if (!devam && yol.length > 1) out.push(yol);
      };
      ara(b, from, [from], null);
      return out;
    },
    hamleler(d) {
      if (d.bitti) return [];
      const b = d.b, p = d.sira, ileri = p === 0 ? -1 : 1;
      let al = [];
      for (let i = 0; i < 64; i++) if (sahip(b[i]) === p) al = al.concat(DAMA.almalar(b, i, p));
      if (al.length) { const enCok = Math.max(...al.map(y => y.length)); return al.filter(y => y.length === enCok); }
      const out = [];
      for (let i = 0; i < 64; i++) {
        if (sahip(b[i]) !== p) continue;
        const r = Math.floor(i / 8), c = i % 8, kral = damaMi(b[i]);
        for (const [dr, dc] of YONLER) {
          if (!kral && dr === -ileri) continue;
          let rr = r + dr, cc = c + dc;
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === 0) {
            out.push([i, rr * 8 + cc]);
            if (!kral) break;
            rr += dr; cc += dc;
          }
        }
      }
      return out;
    },
    uygula(d0, yol) {
      const d = kopya(d0), b = d.b, p = d.sira;
      let alindi = 0;
      for (let k = 1; k < yol.length; k++) {
        const a = yol[k - 1], z = yol[k];
        const dr = Math.sign(Math.floor(z / 8) - Math.floor(a / 8)), dc = Math.sign((z % 8) - (a % 8));
        let x = a + dr * 8 + dc;
        while (x !== z) { if (b[x] !== 0) { b[x] = 0; alindi++; } x += dr * 8 + dc; }
        b[z] = b[a]; b[a] = 0;
      }
      const son = yol[yol.length - 1], sonSira = p === 0 ? 0 : 7;
      if (!damaMi(b[son]) && Math.floor(son / 8) === sonSira) b[son] = p === 0 ? 2 : 4;
      d.son = yol; d.n++;
      d.sessiz = alindi ? 0 : d.sessiz + 1;
      d.sira = 1 - p;
      const taslar = s => b.filter(v => sahip(v) === s);
      const benim = taslar(p), onun = taslar(1 - p);
      if (!onun.length) d.bitti = { kazanan: p, neden: "Rakibin taşı kalmadı" };
      else if (!DAMA.hamleler(d).length) d.bitti = { kazanan: p, neden: "Rakibin hamlesi kalmadı" };
      else if (benim.length === 1 && onun.length === 1 && damaMi(benim[0]) && damaMi(onun[0])) d.bitti = { kazanan: null, neden: "İki tek dama" };
      else if (d.sessiz >= 80) d.bitti = { kazanan: null, neden: "40 tur boyunca taş alınmadı" };
      return d;
    },
  };

  /* ------------------------------------------------------------------ Dokuz taş
     Değirmen (Nine Men's Morris). 24 nokta; koordinatlar 7×7 ızgarada. */
  const DT_XY = [[0,0],[3,0],[6,0],[1,1],[3,1],[5,1],[2,2],[3,2],[4,2],[0,3],[1,3],[2,3],[4,3],[5,3],[6,3],[2,4],[3,4],[4,4],[1,5],[3,5],[5,5],[0,6],[3,6],[6,6]];
  const DT_KOMSU = [[1,9],[0,2,4],[1,14],[4,10],[1,3,5,7],[4,13],[7,11],[4,6,8],[7,12],[0,10,21],[3,9,11,18],[6,10,15],[8,13,17],[5,12,14,20],[2,13,23],[11,16],[15,17,19],[12,16],[10,19],[16,18,20,22],[13,19],[9,22],[19,21,23],[14,22]];
  const DT_DIZI = [[0,1,2],[3,4,5],[6,7,8],[9,10,11],[12,13,14],[15,16,17],[18,19,20],[21,22,23],[0,9,21],[3,10,18],[6,11,15],[1,4,7],[16,19,22],[8,12,17],[5,13,20],[2,14,23]];
  const degirmende = (b, i) => b[i] >= 0 && DT_DIZI.some(m => m.includes(i) && m.every(j => b[j] === b[i]));
  const DOKUZTAS = {
    ad: "Dokuz taş",
    kisa: "Üç taşı bir hizaya getir, rakibin taşını al.",
    xy: DT_XY, komsu: DT_KOMSU,
    kurallar: [
      "Önce sırayla dokuzar taşı boş noktalara koyarsınız. Sonra taşlar çizgi boyunca komşu boş noktaya kayar.",
      "Bir çizgi üzerinde üç taşını yan yana getirirsen (değirmen) rakibin bir taşını alırsın; önce koyacağın/süreceğin yeri, sonra alacağın taşı tıkla. Değirmendeki taşlar, başka taş yoksa alınabilir.",
      "Üç taşın kalınca uçarsın: taşını herhangi bir boş noktaya götürebilirsin.",
      "Rakibinin taşı ikiye düşerse ya da hiç hamlesi kalmazsa kazanırsın.",
    ],
    yeni() { return { b: Array(24).fill(-1), elde: [9, 9], sira: 0, bitti: null, son: null, n: 0 }; },
    hamleler(d) {
      if (d.bitti) return [];
      const b = d.b, p = d.sira, q = 1 - p, out = [];
      const alinabilir = bb => {
        const onun = bb.map((v, i) => (v === q ? i : -1)).filter(i => i >= 0);
        const serbest = onun.filter(i => !degirmende(bb, i));
        return serbest.length ? serbest : onun;
      };
      const ekle = (bb, hedef, bas) => {
        if (degirmende(bb, hedef)) for (const r of alinabilir(bb)) out.push(bas.concat(r));
        else out.push(bas);
      };
      if (d.elde[p] > 0) {
        for (let i = 0; i < 24; i++) if (b[i] < 0) { const bb = b.slice(); bb[i] = p; ekle(bb, i, [i]); }
        return out;
      }
      const ucar = b.filter(v => v === p).length === 3;
      for (let f = 0; f < 24; f++) {
        if (b[f] !== p) continue;
        const hedefler = ucar ? b.map((v, i) => (v < 0 ? i : -1)).filter(i => i >= 0) : DT_KOMSU[f].filter(i => b[i] < 0);
        for (const t of hedefler) { const bb = b.slice(); bb[f] = -1; bb[t] = p; ekle(bb, t, [f, t]); }
      }
      return out;
    },
    uygula(d0, h) {
      const d = kopya(d0), b = d.b, p = d.sira, q = 1 - p;
      const koyma = d.elde[p] > 0;
      if (koyma) { b[h[0]] = p; d.elde[p]--; if (h.length > 1) b[h[1]] = -1; }
      else { b[h[0]] = -1; b[h[1]] = p; if (h.length > 2) b[h[2]] = -1; }
      d.son = h; d.n++; d.sira = q;
      const sayi = s => b.filter(v => v === s).length + d.elde[s];
      if (sayi(q) < 3) d.bitti = { kazanan: p, neden: "Rakibin iki taşı kaldı" };
      else if (!DOKUZTAS.hamleler(d).length) d.bitti = { kazanan: p, neden: "Rakibin hamlesi kalmadı" };
      else if (d.n >= 300) d.bitti = { kazanan: null, neden: "Hamle sınırı" };
      return d;
    },
  };

  /* ------------------------------------------------------------------ Ur
     Ur Kraliyet Oyunu (Irving Finkel'in kurallarıyla). 3×8 tahta; 4 dörtyüzlü zar (her biri 0 ya da 1).
     Kare anahtarları: satır*8 + sütun; 100+oyuncu = taş havuzu, 200+oyuncu = çıkış. */
  const UR_ROZET = [4, 8, 14];
  const urKare = (p, k) => {
    const kendi = p === 0 ? 2 : 0;
    if (k <= 4) return kendi * 8 + (4 - k);
    if (k <= 12) return 8 + (k - 5);
    return kendi * 8 + (7 - (k - 13));
  };
  const UR = {
    ad: "Ur Kraliyet Oyunu",
    kisa: "4500 yıllık zar ve yarış oyunu.",
    kare: urKare, rozetler: [0, 6, 11, 16, 22], yok: [4, 5, 20, 21], // ekran için: çiçekli ve olmayan kareler
    kurallar: [
      "Her oyuncunun 7 taşı var. Sıra sana gelince dört zar atılır; çıkan sayı (0–4) kadar bir taşını ilerletirsin. 0 gelirse sıra geçer.",
      "Yol: kendi sıranın dört karesi, ortadaki ortak sıranın sekiz karesi, sonra kendi sırana dönüp iki kare ve çıkış. Çıkış için sayının tam tutması gerekir.",
      "Çiçekli kareye (rozet) gelirsen bir kez daha oynarsın. Ortadaki rozetteki taş alınamaz.",
      "Ortak sırada rakibin taşının üstüne gelirsen onu başa gönderirsin. Kendi taşının üstüne gelemezsin.",
      "Yedi taşını önce çıkaran kazanır. Oynatacak taşın yoksa sıra geçer.",
    ],
    zarAt(d, rng) {
      // Sıra kimdeyse onun için zar atar; 0 ya da hamlesizlikte sırayı geçirir.
      for (let g = 0; g < 50 && !d.bitti; g++) {
        d.zarlar = [0, 1, 2, 3].map(() => (rng() < 0.5 ? 0 : 1));
        d.zar = d.zarlar.reduce((x, y) => x + y, 0);
        if (UR.hamleler(d).length) return d;
        d.pas = (d.pas || []).concat([{ p: d.sira, zar: d.zar }]).slice(-4);
        d.sira = 1 - d.sira;
      }
      return d;
    },
    yeni(rng = Math.random) {
      return UR.zarAt({ t: [Array(7).fill(0), Array(7).fill(0)], sira: 0, bitti: null, son: null, n: 0, zar: 0, zarlar: [0, 0, 0, 0], pas: [] }, rng);
    },
    hamleler(d) {
      if (d.bitti || !d.zar) return [];
      const p = d.sira, q = 1 - p, out = [], gorulen = new Set();
      for (const k of d.t[p]) {
        if (k === 15 || gorulen.has(k)) continue;
        gorulen.add(k);
        const z = k + d.zar;
        if (z > 15) continue;
        if (z < 15 && d.t[p].includes(z)) continue;
        if (z === 8 && d.t[q].includes(8)) continue; // ortadaki rozet güvenli
        out.push([k === 0 ? 100 + p : urKare(p, k), z === 15 ? 200 + p : urKare(p, z)]);
      }
      return out;
    },
    uygula(d0, h, rng = Math.random) {
      const d = kopya(d0), p = d.sira, q = 1 - p;
      const k = h[0] >= 100 ? 0 : [...Array(15).keys()].find(x => x > 0 && urKare(p, x) === h[0]);
      const z = k + d.zar, i = d.t[p].indexOf(k);
      d.t[p][i] = z;
      if (z >= 5 && z <= 12) { const j = d.t[q].indexOf(z); if (j >= 0) d.t[q][j] = 0; }
      d.son = h; d.n++; d.pas = [];
      if (d.t[p].every(x => x === 15)) { d.bitti = { kazanan: p, neden: "Yedi taşın hepsi çıktı" }; d.zar = 0; return d; }
      if (!UR_ROZET.includes(z)) d.sira = q;
      return UR.zarAt(d, rng);
    },
  };


  /* ------------------------------------------------------------------ Hnefatafl
     Viking satrancı, 11×11 (Kopenhag kurallarına göre, birkaç basitleştirmeyle). Kareler: satır*11 + sütun.
     Taş değerleri: 0 boş, 1 saldıran, 2 savunan, 3 kral. Birinci oyuncu saldıranlar (önce oynar), ikinci savunanlar. */
  const HN = 11, TAHT = 60, KOSELER = [0, 10, 110, 120];
  const hnYasak = i => i === TAHT || KOSELER.includes(i);
  const hnSahip = v => (v === 0 ? -1 : v === 1 ? 0 : 1);
  const HN_YON = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const HNEFATAFL = {
    ad: "Hnefatafl",
    kisa: "Viking satrancı: kral köşeye kaçmaya, saldıranlar kuşatmaya çalışır.",
    taraflar: ["Saldıranlar", "Savunanlar"],
    renk: [1, 0], // saldıranlar koyu, savunanlar açık taşlarla çizilir
    tahta: HN, taht: TAHT, koseler: KOSELER,
    kurallar: [
      "Saldıranlar (24 koyu taş) önce oynar. Savunanlar 12 açık taş ve ortadaki kraldan oluşur.",
      "Her taş kale gibi düz hareket eder: istediği kadar boş kare, ama başka taşın üstünden atlayamaz. Önce taşını, sonra gideceği kareyi tıkla.",
      "Ortadaki taht ile dört köşeye yalnızca kral durabilir. Taht boşken diğer taşlar üstünden geçebilir.",
      "Bir rakip taşı iki taşının arasına (yatay ya da dikey) sıkıştırırsan alırsın. Köşeler ve boş taht da sıkıştırmada senin taşın sayılır. Kral da almaya katılır. Kendi isteğinle iki taşın arasına girersen alınmazsın.",
      "Kral bir köşeye ulaşırsa savunanlar kazanır. Saldıranlar kralı dört yandan (ya da üç yandan ve tahtla) çevirirse saldıranlar kazanır. Tahta kenarındaki kral alınamaz.",
      "Hamlesi kalmayan taraf kaybeder.",
    ],
    yeni() {
      const b = Array(HN * HN).fill(0), k = (r, c) => r * HN + c;
      for (let i = 3; i <= 7; i++) { b[k(0, i)] = 1; b[k(10, i)] = 1; b[k(i, 0)] = 1; b[k(i, 10)] = 1; }
      b[k(1, 5)] = 1; b[k(9, 5)] = 1; b[k(5, 1)] = 1; b[k(5, 9)] = 1;
      for (const [r, c] of [[3, 5], [4, 4], [4, 5], [4, 6], [5, 3], [5, 4], [5, 6], [5, 7], [6, 4], [6, 5], [6, 6], [7, 5]]) b[k(r, c)] = 2;
      b[TAHT] = 3;
      return { b, sira: 0, bitti: null, son: null, n: 0 };
    },
    hamleler(d) {
      if (d.bitti) return [];
      const b = d.b, p = d.sira, out = [];
      for (let i = 0; i < HN * HN; i++) {
        if (hnSahip(b[i]) !== p) continue;
        const kral = b[i] === 3, r = Math.floor(i / HN), c = i % HN;
        for (const [dr, dc] of HN_YON) {
          let rr = r + dr, cc = c + dc;
          while (rr >= 0 && rr < HN && cc >= 0 && cc < HN && b[rr * HN + cc] === 0) {
            const j = rr * HN + cc;
            if (!hnYasak(j) || kral) out.push([i, j]);
            else if (j !== TAHT) break; // köşe: kral olmayan duramaz, öteye de geçilemez
            rr += dr; cc += dc;
          }
        }
      }
      return out;
    },
    uygula(d0, [a, z]) {
      const d = kopya(d0), b = d.b, p = d.sira, q = 1 - p;
      b[z] = b[a]; b[a] = 0;
      const r = Math.floor(z / HN), c = z % HN;
      const kare = (rr, cc) => (rr >= 0 && rr < HN && cc >= 0 && cc < HN ? rr * HN + cc : -1);
      // Sıkıştırmada "dost" sayılan kare: kendi taşın, köşe ya da (alınan taşa göre) taht.
      const dost = (j, alinan) => {
        if (j < 0) return false;
        if (hnSahip(b[j]) === p) return true;
        if (KOSELER.includes(j)) return true;
        if (j === TAHT) return alinan === 1 || b[TAHT] === 0; // taht saldırana her zaman, savunana boşken düşman
        return false;
      };
      for (const [dr, dc] of HN_YON) {
        const n = kare(r + dr, c + dc), f = kare(r + 2 * dr, c + 2 * dc);
        if (n < 0 || hnSahip(b[n]) !== q || b[n] === 3) continue;
        if (dost(f, b[n])) b[n] = 0;
      }
      d.son = [a, z]; d.n++; d.sira = q;
      const kralYer = b.indexOf(3);
      if (KOSELER.includes(kralYer)) { d.bitti = { kazanan: 1, neden: "Kral köşeye kaçtı" }; return d; }
      if (p === 0) {
        const kr = Math.floor(kralYer / HN), kc = kralYer % HN;
        const kenarda = kr === 0 || kc === 0 || kr === HN - 1 || kc === HN - 1;
        if (!kenarda && HN_YON.every(([dr, dc]) => { const j = kare(kr + dr, kc + dc); return b[j] === 1 || (j === TAHT && b[j] === 0); })) {
          d.bitti = { kazanan: 0, neden: "Kral kuşatıldı" }; return d;
        }
      }
      if (!HNEFATAFL.hamleler(d).length) d.bitti = { kazanan: p, neden: "Rakibin hamlesi kalmadı" };
      else if (d.n >= 400) d.bitti = { kazanan: null, neden: "Hamle sınırı" };
      return d;
    },
  };


  /* ------------------------------------------------------------------ Satranç
     8×8, kareler 0–63 (satır*8 + sütun; 0. satır üstte). Birinci oyuncu (beyaz) altta.
     Taşlar harfle: büyük harf beyaz, küçük harf siyah (p piyon, n at, b fil, r kale, q vezir, k şah); "" boş kare.
     Hamle: [nereden, nereye] ya da terfide [nereden, nereye, 100+i] (i: 0 vezir, 1 kale, 2 fil, 3 at). */
  const S_TERFI = ["q", "r", "b", "n"];
  const S_AT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const S_KRAL = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const S_FIL = [[-1, -1], [-1, 1], [1, -1], [1, 1]], S_KALE = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const sRenk = v => (!v ? -1 : v === v.toUpperCase() ? 0 : 1);
  const sIc = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  // sq karesi "by" rengindeki bir taşın saldırısı altında mı?
  function sTehdit(b, sq, by) {
    const r = sq >> 3, c = sq & 7;
    const tas = (rr, cc, t) => { if (!sIc(rr, cc)) return false; const v = b[rr * 8 + cc]; return !!v && sRenk(v) === by && v.toLowerCase() === t; };
    const pr = by === 0 ? r + 1 : r - 1;
    if (tas(pr, c - 1, "p") || tas(pr, c + 1, "p")) return true;
    for (const [dr, dc] of S_AT) if (tas(r + dr, c + dc, "n")) return true;
    for (const [dr, dc] of S_KRAL) if (tas(r + dr, c + dc, "k")) return true;
    for (const [yonler, t] of [[S_FIL, "b"], [S_KALE, "r"]]) for (const [dr, dc] of yonler) {
      let rr = r + dr, cc = c + dc;
      while (sIc(rr, cc)) {
        const v = b[rr * 8 + cc];
        if (v) { if (sRenk(v) === by && (v.toLowerCase() === t || v.toLowerCase() === "q")) return true; break; }
        rr += dr; cc += dc;
      }
    }
    return false;
  }
  const sSahYeri = (b, p) => b.indexOf(p === 0 ? "K" : "k");
  const sSahta = (b, p) => { const k = sSahYeri(b, p); return k >= 0 && sTehdit(b, k, 1 - p); };
  // Tahtada yalnızca taşları oynatır (rok, geçerken alma, terfi dahil); yeni tahtayı döndürür.
  function sOynat(b0, h, ep) {
    const b = b0.slice(), [a, z] = h, v = b[a], t = v.toLowerCase();
    b[z] = v; b[a] = "";
    if (t === "p" && z === ep && (a & 7) !== (z & 7)) b[(a & ~7) | (z & 7)] = "";
    if (t === "p" && h.length > 2) { const y = S_TERFI[h[2] - 100]; b[z] = sRenk(v) === 0 ? y.toUpperCase() : y; }
    if (t === "k" && Math.abs((z & 7) - (a & 7)) === 2) { const sag = (z & 7) === 6, kA = (a & ~7) | (sag ? 7 : 0), kZ = (a & ~7) | (sag ? 5 : 3); b[kZ] = b[kA]; b[kA] = ""; }
    return b;
  }
  function sSozde(d, p) {
    const b = d.b, out = [];
    for (let i = 0; i < 64; i++) {
      const v = b[i]; if (sRenk(v) !== p) continue;
      const t = v.toLowerCase(), r = i >> 3, c = i & 7;
      if (t === "p") {
        const ileri = p === 0 ? -1 : 1, bas = p === 0 ? 6 : 1, son = p === 0 ? 0 : 7;
        const ekle = j => { if ((j >> 3) === son) for (let k = 0; k < 4; k++) out.push([i, j, 100 + k]); else out.push([i, j]); };
        const j1 = i + ileri * 8;
        if (sIc(r + ileri, c) && !b[j1]) { ekle(j1); const j2 = i + ileri * 16; if (r === bas && !b[j2]) out.push([i, j2]); }
        for (const dc of [-1, 1]) {
          if (!sIc(r + ileri, c + dc)) continue;
          const j = (r + ileri) * 8 + c + dc;
          if ((b[j] && sRenk(b[j]) === 1 - p) || j === d.ep) ekle(j);
        }
      } else if (t === "n" || t === "k") {
        for (const [dr, dc] of t === "n" ? S_AT : S_KRAL) { if (!sIc(r + dr, c + dc)) continue; const j = (r + dr) * 8 + c + dc; if (sRenk(b[j]) !== p) out.push([i, j]); }
        if (t === "k") {
          const ev = p === 0 ? 60 : 4, R = p === 0 ? "R" : "r", q = 1 - p;
          if (i === ev && !sTehdit(b, ev, q)) {
            if (d.rok.includes(p === 0 ? "K" : "k") && b[ev + 3] === R && !b[ev + 1] && !b[ev + 2] && !sTehdit(b, ev + 1, q) && !sTehdit(b, ev + 2, q)) out.push([ev, ev + 2]);
            if (d.rok.includes(p === 0 ? "Q" : "q") && b[ev - 4] === R && !b[ev - 1] && !b[ev - 2] && !b[ev - 3] && !sTehdit(b, ev - 1, q) && !sTehdit(b, ev - 2, q)) out.push([ev, ev - 2]);
          }
        }
      } else {
        const yonler = t === "b" ? S_FIL : t === "r" ? S_KALE : S_FIL.concat(S_KALE);
        for (const [dr, dc] of yonler) {
          let rr = r + dr, cc = c + dc;
          while (sIc(rr, cc)) { const j = rr * 8 + cc; if (b[j]) { if (sRenk(b[j]) !== p) out.push([i, j]); break; } out.push([i, j]); rr += dr; cc += dc; }
        }
      }
    }
    return out;
  }
  const sAnahtar = d => d.b.map(v => v || ".").join("") + d.sira + d.rok + d.ep;
  function sYetersiz(b) {
    const kalan = b.filter(v => v && v.toLowerCase() !== "k").map(v => v.toLowerCase());
    if (!kalan.length) return true;
    if (kalan.length === 1 && (kalan[0] === "b" || kalan[0] === "n")) return true;
    if (kalan.every(t => t === "b")) { const renk = new Set(); b.forEach((v, i) => { if (v && v.toLowerCase() === "b") renk.add(((i >> 3) + (i & 7)) % 2); }); return renk.size === 1; }
    return false;
  }
  const SATRANC = {
    ad: "Satranç",
    kisa: "Klasik satranç: rok, geçerken alma ve terfi dahil.",
    taraflar: ["Beyaz", "Siyah"],
    terfi: S_TERFI,
    kurallar: [
      "Beyaz önce oynar. Önce taşını, sonra gideceği kareyi tıkla.",
      "Şahını tehdit altında bırakan hamle yapılamaz. Rakibin şahını kaçamayacağı biçimde tehdit edersen (mat) kazanırsın.",
      "Rok: şah ve kale hiç oynamamışsa, aradaki kareler boşsa ve şah tehdit altından geçmiyorsa şahı iki kare kaleye doğru sür; kale kendiliğinden yanına geçer.",
      "Geçerken alma: rakibin piyonu iki kare ilerleyip senin piyonunun yanına gelirse, hemen ardından onu çapraz bir kare ilerleyerek alabilirsin.",
      "Son sıraya ulaşan piyon terfi eder: vezir, kale, fil ya da at seç.",
      "Berabere: sıradakinin yasal hamlesi yok ama şahı tehditte değilse (pat), aynı konum üç kez gelirse, 50 hamle boyunca piyon oynamaz ve taş alınmazsa ya da mat için yeterli taş kalmazsa.",
    ],
    yeni() {
      const b = Array(64).fill(""), arka = "rnbqkbnr";
      for (let c = 0; c < 8; c++) { b[c] = arka[c]; b[8 + c] = "p"; b[48 + c] = "P"; b[56 + c] = arka[c].toUpperCase(); }
      const d = { b, sira: 0, rok: "KQkq", ep: -1, yarim: 0, bitti: null, son: null, n: 0, sah: false, gecmis: [] };
      d.gecmis.push(sAnahtar(d));
      return d;
    },
    sahta: (d, p) => sSahta(d.b, p),
    hamleler(d) {
      if (d.bitti) return [];
      const p = d.sira;
      return sSozde(d, p).filter(h => !sSahta(sOynat(d.b, h, d.ep), p));
    },
    uygula(d0, h) {
      const d = kopya(d0), p = d.sira, q = 1 - p, [a, z] = h, v = d.b[a], t = v.toLowerCase();
      const alma = !!d.b[z] || (t === "p" && z === d.ep && (a & 7) !== (z & 7));
      d.b = sOynat(d.b, h, d.ep);
      // Rok hakları: şah ya da kale oynayınca, köşedeki kale alınınca gider.
      const sil = x => { d.rok = d.rok.replace(x, ""); };
      if (t === "k") { sil(p === 0 ? "K" : "k"); sil(p === 0 ? "Q" : "q"); }
      for (const [kare, hak] of [[63, "K"], [56, "Q"], [7, "k"], [0, "q"]]) if (a === kare || z === kare) sil(hak);
      d.ep = t === "p" && Math.abs(z - a) === 16 ? (a + z) / 2 : -1;
      d.yarim = t === "p" || alma ? 0 : d.yarim + 1;
      if (t === "p" || alma) d.gecmis = [];
      d.sira = q; d.son = h.slice(0, 2); d.n++;
      const anahtar = sAnahtar(d);
      d.gecmis = d.gecmis.concat(anahtar).slice(-120);
      d.sah = sSahta(d.b, q);
      if (!SATRANC.hamleler(d).length) d.bitti = d.sah ? { kazanan: p, neden: "Şah mat" } : { kazanan: null, neden: "Pat" };
      else if (sYetersiz(d.b)) d.bitti = { kazanan: null, neden: "Mat için yeterli taş yok" };
      else if (d.gecmis.filter(k => k === anahtar).length >= 3) d.bitti = { kazanan: null, neden: "Aynı konum üç kez geldi" };
      else if (d.yarim >= 100) d.bitti = { kazanan: null, neden: "50 hamle kuralı" };
      return d;
    },
  };

  /* ------------------------------------------------------------------ Tavla
     24 hane (0–23). t[i] > 0: birinci oyuncunun (açık) taşları, t[i] < 0: ikincinin (koyu). Birinci oyuncu 23'ten 0'a doğru
     ilerler, evi 0–5; ikinci 0'dan 23'e, evi 18–23. Kırılan taşlar bar[p]'de, toplananlar off[p]'de.
     Kare anahtarları: 0–23 haneler, 100+p kırık taşlar (bar), 200+p toplama yeri. Her hamle tek taşın tek zarla gidişidir
     [nereden, nereye]; zarlar bitene ya da oynanacak taş kalmayana kadar sıra aynı oyuncuda kalır. */
  const tSay = (d, p, i) => (p === 0 ? Math.max(d.t[i], 0) : Math.max(-d.t[i], 0));
  const tEvde = (d, p) => d.bar[p] === 0 && d.t.every((v, i) => (p === 0 ? v <= 0 || i <= 5 : v >= 0 || i >= 18));
  // Tek zarla yapılabilecek taş hareketleri: [nereden, nereye]
  function tAdimlar(d, p, zar) {
    const out = [], q = 1 - p, acik = i => tSay(d, q, i) < 2;
    if (d.bar[p] > 0) { const z = p === 0 ? 24 - zar : zar - 1; if (acik(z)) out.push([100 + p, z]); return out; }
    const evde = tEvde(d, p);
    for (let i = 0; i < 24; i++) {
      if (!tSay(d, p, i)) continue;
      const z = p === 0 ? i - zar : i + zar;
      if (z >= 0 && z < 24) { if (acik(z)) out.push([i, z]); continue; }
      if (!evde) continue;
      const uzak = p === 0 ? i + 1 : 24 - i;
      if (zar === uzak) out.push([i, 200 + p]);
      else if (zar > uzak && !d.t.some((v, j) => (p === 0 ? v > 0 && j > i : v < 0 && j < i))) out.push([i, 200 + p]);
    }
    return out;
  }
  function tOynat(d, p, [a, z]) {
    const s = p === 0 ? 1 : -1;
    if (a >= 100) d.bar[p]--; else d.t[a] -= s;
    if (z >= 200) { d.off[p]++; return false; }
    let kirdi = false;
    if (tSay(d, 1 - p, z) === 1) { d.t[z] = 0; d.bar[1 - p]++; kirdi = true; }
    d.t[z] += s;
    return kirdi;
  }
  const tKopya = d => ({ t: d.t.slice(), bar: d.bar.slice(), off: d.off.slice() });
  // Kalan zarlardan en çok kaçı kullanılabilir (hepsi kullanılabiliyorsa erken döner).
  function tEnCok(d, p, kalan, memo) {
    if (!kalan.length || d.off[p] === 15) return 0;
    const key = d.t.join(",") + "|" + d.bar + "|" + kalan.join("");
    if (memo.has(key)) return memo.get(key);
    let en = 0;
    for (const zar of [...new Set(kalan)]) {
      const geri = kalan.slice(); geri.splice(geri.indexOf(zar), 1);
      for (const h of tAdimlar(d, p, zar)) {
        const y = tKopya(d); tOynat(y, p, h);
        en = Math.max(en, 1 + tEnCok(y, p, geri, memo));
        if (en === kalan.length) break;
      }
      if (en === kalan.length) break;
    }
    memo.set(key, en);
    return en;
  }
  // Yasal adımlar: [nereden, nereye, zar]. Zarların olabildiğince çoğu kullanılmalı; yalnızca biri oynanabiliyorsa büyüğü.
  function tYasal(d) {
    if (d.bitti || !d.kalan || !d.kalan.length) return [];
    const p = d.sira, memo = new Map(), en = tEnCok(d, p, d.kalan, memo);
    if (!en) return [];
    let out = [];
    for (const zar of [...new Set(d.kalan)]) {
      const geri = d.kalan.slice(); geri.splice(geri.indexOf(zar), 1);
      for (const h of tAdimlar(d, p, zar)) {
        const y = tKopya(d); tOynat(y, p, h);
        if (1 + tEnCok(y, p, geri, memo) === en) out.push([h[0], h[1], zar]);
      }
    }
    if (en === 1 && d.kalan.length === 2 && d.kalan[0] !== d.kalan[1]) {
      const buyuk = Math.max(...d.kalan);
      if (out.some(h => h[2] === buyuk)) out = out.filter(h => h[2] === buyuk);
    }
    return out.sort((x, y) => x[2] - y[2]);
  }
  const TAVLA = {
    ad: "Tavla",
    kisa: "İki zarla yarış: taşlarını evine getir ve ilk sen topla.",
    taraflar: ["Beyaz", "Siyah"],
    kurallar: [
      "Her oyuncunun 15 taşı var. Açılışta ikiniz birer zar atarsınız; büyük atan bu iki zarla başlar. Sonra sıra sende olunca iki zar kendiliğinden atılır.",
      "Her zar için bir taşını o kadar hane ilerletirsin (önce taşı, sonra gideceği haneyi tıkla). İki zarı aynı taşla da oynayabilirsin. Çift gelirse (ör. 4-4) dört kez oynarsın.",
      "Rakibin iki ya da daha çok taşı olan haneye giremezsin. Rakibin tek taşı (açık taş) olan haneye gelirsen onu kırarsın: kırılan taş bara çıkar.",
      "Barda taşın varsa önce onu rakibin evine sokmalısın; giremiyorsan oynayamazsın.",
      "Zarların olabildiğince çoğunu oynamak zorundasın; yalnızca biri oynanabiliyorsa büyük olanı oynarsın. Hiç oynayamıyorsan sıra geçer.",
      "Bütün taşların evindeyse toplamaya başlarsın: zar kadar uzaktaki taşı çıkarırsın, zar daha büyükse ve geride taşın yoksa en uzaktakini çıkarırsın.",
      "Taşlarını önce toplayan kazanır. Rakip hiç taş toplayamadan bitirirsen mars olur (iki oyun sayılır).",
    ],
    adimlar: tAdimlar, evde: tEvde,
    zarAt(d, rng) {
      for (let g = 0; g < 50 && !d.bitti; g++) {
        const a = 1 + Math.floor(rng() * 6), b = 1 + Math.floor(rng() * 6);
        d.zar = [a, b]; d.kalan = a === b ? [a, a, a, a] : [a, b];
        if (tYasal(d).length) return d;
        d.pas = (d.pas || []).concat([{ p: d.sira, zar: [a, b] }]).slice(-4);
        d.sira = 1 - d.sira;
      }
      return d;
    },
    yeni(rng = Math.random) {
      const t = Array(24).fill(0);
      t[23] = 2; t[12] = 5; t[7] = 3; t[5] = 5;
      t[0] = -2; t[11] = -5; t[16] = -3; t[18] = -5;
      let a = 0, b = 0;
      while (a === b) { a = 1 + Math.floor(rng() * 6); b = 1 + Math.floor(rng() * 6); }
      const d = { t, bar: [0, 0], off: [0, 0], sira: a > b ? 0 : 1, zar: [a, b], kalan: [a, b], acilis: [a, b], bitti: null, son: null, n: 0, pas: [], tur: [] };
      // Açılış zarı oynanamıyorsa (olmaz ama) sıradaki oyuncuya geç.
      if (!tYasal(d).length) { d.sira = 1 - d.sira; TAVLA.zarAt(d, rng); }
      return d;
    },
    hamleler(d) {
      const out = [], gorulen = new Set();
      for (const [a, z] of tYasal(d)) { const k = a + ":" + z; if (!gorulen.has(k)) { gorulen.add(k); out.push([a, z]); } }
      return out;
    },
    uygula(d0, h, rng = Math.random) {
      const d = kopya(d0), p = d.sira, q = 1 - p;
      const adim = tYasal(d0).find(x => x[0] === h[0] && x[1] === h[1]);
      const zar = adim ? adim[2] : d.kalan[0];
      const kirdi = tOynat(d, p, h);
      d.kalan.splice(d.kalan.indexOf(zar), 1);
      d.son = [h[0], h[1]]; d.n++; d.pas = [];
      d.tur = (d.tur || []).concat([{ a: h[0], z: h[1], zar, ...(kirdi ? { kirdi: true } : {}) }]);
      if (d.off[p] === 15) {
        const mars = d.off[q] === 0;
        d.bitti = { kazanan: p, neden: mars ? "Mars! İki oyun sayılır" : "Bütün taşlar toplandı", ...(mars ? { mars: true } : {}) };
        d.kalan = [];
        return d;
      }
      if (d.kalan.length && tYasal(d).length) return d;
      d.sira = q; d.tur = []; d.kalan = [];
      return TAVLA.zarAt(d, rng);
    },
  };

  const OYUNLAR = { mangala: MANGALA, dama: DAMA, dokuztas: DOKUZTAS, ur: UR, hnefatafl: HNEFATAFL, satranc: SATRANC, tavla: TAVLA };

  // Sunucu tarafı denetim: hamle yasal mı?
  function yasal(oyun, durum, hamle) {
    const g = OYUNLAR[oyun];
    return !!g && Array.isArray(hamle) && g.hamleler(durum).some(h => ayni(h, hamle));
  }

  // Masanın oyun adı: tahta oyunları burada, kâğıt ve taş oyunları (okey, batak…) kagit.js'te.
  const kagitlar = () => { try { return (typeof module === "object" && module.exports ? require("./kagit") : root.ZM_KAGIT || {}).KAGIT || {}; } catch (e) { return {}; } };
  const oyunAdi = k => (OYUNLAR[k] || kagitlar()[k] || {}).ad;

  const api = { OYUNLAR, yasal, ayni, oyunAdi };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ZM_OYUNLAR = api;
})(typeof window !== "undefined" ? window : globalThis);
