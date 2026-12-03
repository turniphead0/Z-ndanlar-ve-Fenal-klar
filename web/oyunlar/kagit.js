/* Geleneksel kâğıt ve taş oyunları: Okey, 101 Okey, Batak, Pişti, Papaz Kaçtı.
   Hem tarayıcıda (window.ZM_KAGIT) hem sunucuda (require) çalışır. Tahta oyunlarından (kurallar.js) farkı:
   oyuncuların elleri gizlidir ve 2'den çok oyuncu olabilir. Bu yüzden tam durumu yalnızca sunucu tutar, herkese
   açık görünümü (acik) ve her koltuğa kendi elini (gizli) yayınlar.

   Her oyun aynı biçimi uygular:
     oyuncu: { min, max }       oyuncu sayısı (min === max ise sabit)
     yeni(n, rng)              → tam durum (düz JSON). Ortak alanlar: sira, n (hamle sayacı), bitti (null ya da
                                 { kazanan: koltuk|null, neden, ... }), kayit (son olaylar: [{ k: koltuk|null, m: metin }])
     dogrula(d, p, h)          → "" ya da hata metni: p koltuğu h hamlesini şimdi yapabilir mi
     uygula(d, p, h, rng)      → d'yi değiştirir (dogrula geçtikten sonra çağrılır)
     acik(d)                   → herkese gösterilen görünüm (gizli kartlar sayıya dönüşür)
     gizli(d, p)               → p koltuğunun kendi eli ve yalnızca onun bildikleri
     bot(d, p, zorluk, rng)    → botun yapacağı hamle
   Kart kimlikleri: renk harfi + sayı ("S14" maça as; S maça, H kupa, D karo, C sinek; 11 vale, 12 kız, 13 papaz, 14 as).
   Okey taşları: renk harfi + sayı + kopya ("K7a"; K kırmızı, S siyah, M mavi, Y sarı), sahte okeyler "Ja" ve "Jb". */
(function (root) {
  "use strict";
  const kopya = v => JSON.parse(JSON.stringify(v));
  const karistir = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const kayitEkle = (d, k, m) => { d.kayit = (d.kayit || []).concat([{ k, m }]).slice(-8); };

  /* ================================================================== İskambil */
  const RENKLER = ["S", "H", "D", "C"];
  const RENK_AD = { S: "maça", H: "kupa", D: "karo", C: "sinek" };
  const RENK_SIMGE = { S: "♠", H: "♥", D: "♦", C: "♣" };
  const SAYI_AD = { 11: "vale", 12: "kız", 13: "papaz", 14: "as" };
  const kR = c => c[0], kS = c => +c.slice(1);
  const kartAdi = c => `${RENK_AD[kR(c)]} ${SAYI_AD[kS(c)] || kS(c)}`;
  const deste52 = () => { const out = []; for (const r of RENKLER) for (let s = 2; s <= 14; s++) out.push(r + s); return out; };
  const kartSirala = el => el.sort((a, b) => RENKLER.indexOf(kR(a)) - RENKLER.indexOf(kR(b)) || kS(a) - kS(b));
  const kartMi = c => typeof c === "string" && /^[SHDC]([2-9]|1[0-4])$/.test(c);
  const sonraki = (n, p) => (p + 1) % n;

  /* ------------------------------------------------------------------ Batak (ihaleli, 4 kişi) */
  const BATAK_EL = 5;
  function batakKazanan(masa, koz) {
    const ilk = kR(masa[0].kart);
    let en = masa[0];
    for (const x of masa.slice(1)) {
      const r = kR(x.kart), er = kR(en.kart);
      if (r === er && kS(x.kart) > kS(en.kart)) en = x;
      else if (r === koz && er !== koz) en = x;
      else if (r !== er && er === ilk && r === koz) en = x;
    }
    return en.k;
  }
  // p'nin şu an atabileceği kartlar.
  function batakYasal(d, p) {
    const el = d.el[p];
    if (!d.masa.length) {
      if (d.kozAcildi) return el.slice();
      const kozsuz = el.filter(c => kR(c) !== d.koz);
      return kozsuz.length ? kozsuz : el.slice();
    }
    const ilk = kR(d.masa[0].kart), kozVar = d.masa.some(x => kR(x.kart) === d.koz);
    const ayni = el.filter(c => kR(c) === ilk);
    if (ayni.length) {
      if (ilk !== d.koz && kozVar) return ayni; // biri koz çaktıysa yükseltmek gerekmez
      const enYuksek = Math.max(...d.masa.filter(x => kR(x.kart) === ilk).map(x => kS(x.kart)));
      const buyuk = ayni.filter(c => kS(c) > enYuksek);
      return buyuk.length ? buyuk : ayni;
    }
    const kozlar = el.filter(c => kR(c) === d.koz);
    if (kozlar.length) {
      const masadaKoz = d.masa.filter(x => kR(x.kart) === d.koz).map(x => kS(x.kart));
      if (masadaKoz.length) { const buyuk = kozlar.filter(c => kS(c) > Math.max(...masadaKoz)); return buyuk.length ? buyuk : kozlar; }
      return kozlar;
    }
    return el.slice();
  }
  function batakDagit(d, rng) {
    const deste = karistir(deste52(), rng);
    d.el = [0, 1, 2, 3].map(i => kartSirala(deste.slice(i * 13, i * 13 + 13)));
    Object.assign(d, { asama: "ihale", ihale: { en: 0, kim: -1, pas: [false, false, false, false], verdi: [null, null, null, null] }, koz: null, kozAcildi: false, masa: [], alinan: [0, 0, 0, 0], sonLeve: null });
    d.sira = sonraki(4, d.dagitan);
  }
  // Bir kart elinin kaç el alabileceğine dair kaba tahmin (bot için).
  function batakTahmin(el) {
    let t = 0; const say = {};
    for (const r of RENKLER) say[r] = el.filter(c => kR(c) === r);
    for (const r of RENKLER) {
      const s = say[r].map(kS), n = s.length;
      if (s.includes(14)) t += 1;
      if (s.includes(13) && n >= 2) t += s.includes(14) ? 0.9 : 0.6;
      if (s.includes(12) && n >= 3) t += 0.35;
    }
    const uzun = RENKLER.reduce((a, r) => (say[r].length > say[a].length ? r : a), "S");
    t += Math.max(0, say[uzun].length - 3) * 0.9;
    return { tahmin: t, koz: uzun };
  }
  const BATAK = {
    ad: "Batak",
    kisa: "İhaleli batak: en çok eli alacağını söyleyen kozu seçer.",
    tur: "kart",
    oyuncu: { min: 4, max: 4 },
    kurallar: [
      "Dört kişi oynanır, herkese 13 kâğıt dağıtılır. Kâğıtların büyükten küçüğe sırası: as, papaz, kız, vale, 10 … 2.",
      "İhale: dağıtanın sağındaki oyuncudan başlayarak herkes kaç el alacağını söyler (en az 5) ya da pas der. Pas diyen bir daha ihaleye giremez. En yüksek ihaleyi veren kozu seçer ve ilk kâğıdı o atar. Herkes pas derse dağıtan 5'le zorunlu alır.",
      "Yerdeki ilk kâğıdın rengini izlemek zorundasın. O renkten varsa yerdekinden büyüğünü atmalısın (biri koz çaktıysa büyütmek gerekmez).",
      "O renkten yoksa koz atmak zorundasın; yerde koz varsa ondan büyüğünü atmalısın. Kozun da yoksa istediğini atarsın.",
      "Koz, biri kozla kesene kadar (koz açılana kadar) ilk kâğıt olarak oynanamaz; elinde yalnızca koz kaldıysa oynayabilirsin.",
      "Eli yerdeki en büyük koz, koz yoksa ilk rengin en büyüğü alır ve bir sonraki eli o başlatır.",
      `Puan: ihaleyi tutturan aldığı el kadar puan alır, tutturamazsa ihale kadar puan kaybeder. Diğerleri aldıkları el kadar puan alır. ${BATAK_EL} el sonunda puanı en yüksek olan kazanır.`,
    ],
    yeni(n, rng = Math.random) {
      const d = { tur: "batak", oyuncuSayisi: 4, dagitan: Math.floor(rng() * 4), toplam: [0, 0, 0, 0], elNo: 1, elSayisi: BATAK_EL, sonuclar: [], n: 0, bitti: null, kayit: [] };
      batakDagit(d, rng);
      return d;
    },
    yasal: batakYasal,
    dogrula(d, p, h) {
      if (d.bitti) return "Oyun bitti";
      if (!h || typeof h !== "object") return "Geçersiz hamle";
      if (d.sira !== p) return "Sıra sende değil";
      if (d.asama === "ihale") {
        if (h.t === "pas") return "";
        if (h.t !== "ihale") return "Önce ihale ver ya da pas de";
        const v = Number(h.deger);
        if (!Number.isInteger(v) || v < 5 || v > 13) return "İhale 5 ile 13 arasında olmalı";
        if (v <= d.ihale.en) return `İhale ${d.ihale.en}'den yüksek olmalı`;
        return "";
      }
      if (d.asama === "koz") return h.t === "koz" && RENKLER.includes(h.renk) ? "" : "Kozu seç";
      if (h.t !== "oyna" || !d.el[p].includes(h.kart)) return "Bu kâğıt elinde yok";
      if (!batakYasal(d, p).includes(h.kart)) {
        if (!d.masa.length) return "Koz açılmadan koz ile başlayamazsın";
        const ilk = kR(d.masa[0].kart);
        if (d.el[p].some(c => kR(c) === ilk)) return kR(h.kart) === ilk ? "Yerdekinden büyük atmak zorundasın" : `Yerdeki rengi (${RENK_AD[ilk]}) izlemek zorundasın`;
        return kR(h.kart) === d.koz ? "Yerdeki kozdan büyük atmak zorundasın" : "Bu renk elinde yok; koz atmak zorundasın";
      }
      return "";
    },
    uygula(d, p, h, rng = Math.random) {
      d.n++;
      if (d.asama === "ihale") {
        const I = d.ihale;
        if (h.t === "pas") { I.pas[p] = true; I.verdi[p] = "pas"; kayitEkle(d, p, "pas dedi"); }
        else { I.en = Number(h.deger); I.kim = p; I.verdi[p] = I.en; kayitEkle(d, p, `${I.en} dedi`); }
        const kalan = [0, 1, 2, 3].filter(i => !I.pas[i]);
        if (!kalan.length) { I.en = 5; I.kim = d.dagitan; kayitEkle(d, d.dagitan, "herkes pas dedi, 5 ile zorunlu aldı"); }
        if (!kalan.length || (kalan.length === 1 && I.kim === kalan[0]) || I.en === 13) { d.asama = "koz"; d.sira = I.kim; return; }
        let s = p; do { s = sonraki(4, s); } while (I.pas[s]);
        d.sira = s;
        return;
      }
      if (d.asama === "koz") { d.koz = h.renk; d.asama = "oyun"; kayitEkle(d, p, `kozu ${RENK_AD[h.renk]} seçti`); return; }
      d.el[p].splice(d.el[p].indexOf(h.kart), 1);
      if (d.masa.length && kR(h.kart) === d.koz && kR(d.masa[0].kart) !== d.koz) d.kozAcildi = true;
      if (!d.masa.length && kR(h.kart) === d.koz) d.kozAcildi = true;
      d.masa.push({ k: p, kart: h.kart });
      if (d.masa.length < 4) { d.sira = sonraki(4, p); return; }
      const w = batakKazanan(d.masa, d.koz);
      d.alinan[w]++; d.sonLeve = { masa: d.masa, alan: w }; d.masa = []; d.sira = w;
      if (d.el.some(e => e.length)) return;
      // El bitti: puanlar
      const I = d.ihale, puan = d.alinan.map((a, i) => (i === I.kim ? (a >= I.en ? a : -I.en) : a));
      puan.forEach((x, i) => { d.toplam[i] += x; });
      d.sonuclar.push({ el: d.elNo, ihale: I.en, kim: I.kim, koz: d.koz, alinan: d.alinan.slice(), puan });
      kayitEkle(d, I.kim, d.alinan[I.kim] >= I.en ? `ihalesini tutturdu (${d.alinan[I.kim]}/${I.en})` : `battı (${d.alinan[I.kim]}/${I.en})`);
      if (d.elNo >= d.elSayisi) {
        const en = Math.max(...d.toplam), kim = d.toplam.map((x, i) => (x === en ? i : -1)).filter(i => i >= 0);
        d.bitti = { kazanan: kim.length === 1 ? kim[0] : null, neden: `${d.elSayisi} el sonunda en yüksek puan: ${en}`, puan: d.toplam.slice() };
        return;
      }
      d.elNo++; d.dagitan = sonraki(4, d.dagitan);
      batakDagit(d, rng);
    },
    acik(d) {
      const a = kopya(d);
      a.el = d.el.map(e => e.length);
      return a;
    },
    gizli(d, p) { return { el: d.el[p].slice(), yasal: d.sira === p && d.asama === "oyun" ? batakYasal(d, p) : [] }; },
    bot(d, p, zorluk, rng = Math.random) {
      const el = d.el[p];
      if (d.asama === "ihale") {
        const { tahmin } = batakTahmin(el), payi = zorluk === "kolay" ? (rng() - 0.3) * 3 : zorluk === "zor" ? 0.3 : 0;
        const t = Math.floor(tahmin + payi), gerek = Math.max(5, d.ihale.en + 1);
        return t >= gerek && gerek <= 13 ? { t: "ihale", deger: zorluk === "zor" ? Math.max(gerek, Math.min(t, gerek + 1)) : gerek } : { t: "pas" };
      }
      if (d.asama === "koz") return { t: "koz", renk: batakTahmin(el).koz };
      const yasal = kartSirala(batakYasal(d, p).slice());
      if (zorluk === "kolay" && rng() < 0.5) return { t: "oyna", kart: yasal[Math.floor(rng() * yasal.length)] };
      if (!d.masa.length) {
        // Başlarken: kozsuz renklerdeki as ya da papaz (as çıkmışsa) güvenli kazanır; yoksa en uzun kozsuz renkten küçük kâğıt.
        const cikan = new Set((d.cikan || []));
        const kazanir = yasal.filter(c => kR(c) !== d.koz && [...Array(14 - kS(c)).keys()].every(i => cikan.has(kR(c) + (kS(c) + 1 + i)) || el.includes(kR(c) + (kS(c) + 1 + i))));
        if (kazanir.length) return { t: "oyna", kart: kazanir[kazanir.length - 1] };
        const kozsuz = yasal.filter(c => kR(c) !== d.koz);
        const havuz = kozsuz.length ? kozsuz : yasal;
        return { t: "oyna", kart: havuz.reduce((a, c) => (kS(c) < kS(a) ? c : a)) };
      }
      // Ardından: kazanabiliyorsan en küçük kazananla, kazanamıyorsan en küçükle.
      const kazananlar = yasal.filter(c => batakKazanan(d.masa.concat({ k: p, kart: c }), d.koz) === p);
      const sonOyuncu = d.masa.length === 3;
      const deger = c => kS(c) + (kR(c) === d.koz ? 20 : 0);
      if (kazananlar.length && (sonOyuncu || zorluk !== "kolay")) return { t: "oyna", kart: kazananlar.reduce((a, c) => (deger(c) < deger(a) ? c : a)) };
      return { t: "oyna", kart: yasal.reduce((a, c) => (deger(c) < deger(a) ? c : a)) };
    },
  };
  // Çıkan kâğıtları izlemek için (bot ve ekran): oynanan her kâğıt herkese açıktır.
  const batakUygula = BATAK.uygula;
  BATAK.uygula = function (d, p, h, rng) {
    if (h.t === "oyna") d.cikan = (d.cikan || []).concat(h.kart);
    const elNo = d.elNo;
    batakUygula(d, p, h, rng);
    if (d.elNo !== elNo) d.cikan = [];
  };

  /* ------------------------------------------------------------------ Pişti (2 ya da 4 kişi, herkes kendi için) */
  const PISTI_HEDEF = 101;
  const pistiKartPuani = c => (kS(c) === 14 || kS(c) === 11 ? 1 : 0) + (c === "C2" ? 2 : 0) + (c === "D10" ? 3 : 0);
  function pistiDagit(d, rng) {
    const deste = karistir(deste52(), rng);
    // Yerdeki dört kâğıdın en üstü vale olmasın (vale destenin içine geri konur).
    let yer = deste.splice(0, 4);
    while (kS(yer[3]) === 11) { deste.splice(Math.floor(rng() * deste.length), 0, yer[3]); yer[3] = deste.shift(); }
    Object.assign(d, { deste, yer, kapali: 3, el: d.el.map(() => []), alinan: d.el.map(() => []), pisti: d.el.map(() => 0), sonAlan: -1, cikan: [yer[3]] });
    pistiElVer(d);
    d.sira = sonraki(d.oyuncuSayisi, d.dagitan);
  }
  function pistiElVer(d) { for (let t = 0; t < 4; t++) for (let i = 0; i < d.oyuncuSayisi; i++) { const s = (d.dagitan + 1 + i) % d.oyuncuSayisi; d.el[s].push(d.deste.shift()); } }
  const PISTI = {
    ad: "Pişti",
    kisa: "Yerdeki kâğıdın aynısını ya da valeyi at, yeri topla; tek kâğıdı alırsan pişti.",
    tur: "kart",
    oyuncu: { min: 2, max: 4, secenek: [2, 4] },
    kurallar: [
      "2 ya da 4 kişi oynanır, herkes kendi için oynar. Yere dört kâğıt konur (üçü kapalı, en üstteki açık), herkese dörder kâğıt dağıtılır. Eller bitince deste bitene kadar yeniden dörder dağıtılır.",
      "Sıran gelince bir kâğıt atarsın. Attığın kâğıt yerdeki en üst kâğıtla aynı sayıdaysa (ya da vale atarsan) yerdeki bütün kâğıtları alırsın.",
      "Yerde tek kâğıt varken aynısını atıp alırsan pişti olur: 10 puan. Valeyle valeyi alırsan 20 puan.",
      "Deste bitince yerde kalan kâğıtları son alan oyuncu alır.",
      "Puanlar: en çok kâğıt alan 3, her as 1, her vale 1, sinek 2 2, karo 10 3 puan; pişti puanları da eklenir.",
      `Toplamı önce ${PISTI_HEDEF}'e ulaşan kazanır (eşitlikte bir el daha oynanır).`,
    ],
    yeni(n, rng = Math.random) {
      n = n === 4 ? 4 : 2;
      const d = { tur: "pisti", oyuncuSayisi: n, dagitan: Math.floor(rng() * n), toplam: Array(n).fill(0), elNo: 1, hedef: PISTI_HEDEF, sonuclar: [], n: 0, bitti: null, kayit: [], el: Array(n).fill(0).map(() => []) };
      pistiDagit(d, rng);
      return d;
    },
    dogrula(d, p, h) {
      if (d.bitti) return "Oyun bitti";
      if (d.sira !== p) return "Sıra sende değil";
      if (!h || h.t !== "oyna" || !d.el[p].includes(h.kart)) return "Bu kâğıt elinde yok";
      return "";
    },
    uygula(d, p, h, rng = Math.random) {
      d.n++;
      const c = h.kart, n = d.oyuncuSayisi;
      d.el[p].splice(d.el[p].indexOf(c), 1);
      d.cikan.push(c);
      const ust = d.yer[d.yer.length - 1];
      if (ust && (kS(c) === kS(ust) || kS(c) === 11)) {
        const pisti = d.yer.length === 1 && kS(c) === kS(ust);
        if (pisti) { const p2 = kS(c) === 11 ? 20 : 10; d.pisti[p] += p2; kayitEkle(d, p, `PİŞTİ! (+${p2})`); }
        else kayitEkle(d, p, `${kartAdi(c)} ile ${d.yer.length + 1} kâğıt aldı`);
        d.alinan[p].push(...d.yer, c); d.yer = []; d.kapali = 0; d.sonAlan = p;
        d.sonAlinan = { k: p, kart: c, pisti };
      } else { d.yer.push(c); }
      d.sira = sonraki(n, p);
      if (d.el.some(e => e.length)) return;
      if (d.deste.length) { pistiElVer(d); return; }
      // El sonu: yerde kalan son alana, puanlar.
      if (d.yer.length && d.sonAlan >= 0) { d.alinan[d.sonAlan].push(...d.yer); d.yer = []; d.kapali = 0; }
      const sayi = d.alinan.map(a => a.length), enCok = Math.max(...sayi), cokAlan = sayi.filter(x => x === enCok).length === 1 ? sayi.indexOf(enCok) : -1;
      const puan = d.alinan.map((a, i) => a.reduce((s, k) => s + pistiKartPuani(k), 0) + d.pisti[i] + (i === cokAlan ? 3 : 0));
      puan.forEach((x, i) => { d.toplam[i] += x; });
      d.sonuclar.push({ el: d.elNo, sayi, pisti: d.pisti.slice(), puan });
      const en = Math.max(...d.toplam), kim = d.toplam.map((x, i) => (x === en ? i : -1)).filter(i => i >= 0);
      if (en >= d.hedef && kim.length === 1) { d.bitti = { kazanan: kim[0], neden: `${en} puanla ${d.hedef}'e ilk ulaştı`, puan: d.toplam.slice() }; return; }
      d.elNo++; d.dagitan = sonraki(n, d.dagitan);
      pistiDagit(d, rng);
    },
    acik(d) {
      const a = kopya(d);
      a.el = d.el.map(e => e.length); a.deste = d.deste.length;
      a.yer = d.yer.slice(d.kapali); a.yerSayi = d.yer.length;
      a.alinan = d.alinan.map(x => x.length);
      return a;
    },
    gizli(d, p) { return { el: d.el[p].slice() }; },
    bot(d, p, zorluk, rng = Math.random) {
      const el = d.el[p], ust = d.yer[d.yer.length - 1];
      if (zorluk === "kolay" && rng() < 0.5) return { t: "oyna", kart: el[Math.floor(rng() * el.length)] };
      if (ust) {
        const ayni = el.filter(c => kS(c) === kS(ust));
        if (ayni.length) return { t: "oyna", kart: ayni[0] };
        const deger = d.yer.reduce((s, k) => s + pistiKartPuani(k), 0);
        const vale = el.find(c => kS(c) === 11);
        if (vale && (d.yer.length >= 3 || deger >= 2 || kS(ust) === 11)) return { t: "oyna", kart: vale };
      }
      // Alamıyorsan: rakibe pişti ya da değerli yer vermeyecek kâğıt. En çok görülmüş sayıyı at, vale ve değerlileri tut.
      const gorulen = s => d.cikan.filter(c => kS(c) === s).length + el.filter(c => kS(c) === s).length;
      const aday = el.filter(c => kS(c) !== 11);
      const havuz = aday.length ? aday : el;
      return { t: "oyna", kart: havuz.reduce((a, c) => { const pa = gorulen(kS(a)) * 3 - pistiKartPuani(a) * 2, pc = gorulen(kS(c)) * 3 - pistiKartPuani(c) * 2; return pc > pa ? c : a; }) };
    },
  };

  /* ------------------------------------------------------------------ Papaz kaçtı (2–6 kişi) */
  function papazCiftAt(el) {
    const atilan = [];
    for (let s = 2; s <= 14; s++) {
      const ayni = el.filter(c => kS(c) === s);
      for (let i = 0; i + 1 < ayni.length; i += 2) { atilan.push(ayni[i], ayni[i + 1]); }
    }
    for (const c of atilan) el.splice(el.indexOf(c), 1);
    return atilan;
  }
  const papazAktif = d => d.el.map((e, i) => (e.length ? i : -1)).filter(i => i >= 0);
  const papazKaynak = (d, p) => { const n = d.oyuncuSayisi; for (let i = 1; i < n; i++) { const j = (p + i) % n; if (d.el[j].length) return j; } return -1; };
  const PAPAZ = {
    ad: "Papaz Kaçtı",
    kisa: "Çiftlerini at, yanındakinden kâğıt çek; papaz elinde kalan kaybeder.",
    tur: "kart",
    oyuncu: { min: 2, max: 6, secenek: [2, 3, 4, 5, 6] },
    kurallar: [
      "Desteden bir papaz çıkarılır, kalan 51 kâğıt herkese dağıtılır. Böylece bir papaz eşsiz kalır.",
      "Elindeki aynı sayıdaki kâğıtlar çift olarak kendiliğinden atılır.",
      "Sıran gelince sonraki oyuncunun kapalı elinden bir kâğıt seçip çekersin. Çift olursa atılır. Çekilen oyuncunun eli karıştırılır.",
      "Elini bitiren oyundan çıkar. Sonunda papazla tek başına kalan kaybeder; elini ilk bitiren kazanır.",
    ],
    yeni(n, rng = Math.random) {
      n = Math.max(2, Math.min(6, Number(n) || 4));
      const deste = karistir(deste52(), rng), papazlar = deste.filter(c => kS(c) === 13);
      const cikan = papazlar[Math.floor(rng() * 4)];
      deste.splice(deste.indexOf(cikan), 1);
      const el = Array(n).fill(0).map(() => []);
      deste.forEach((c, i) => el[i % n].push(c));
      const d = { tur: "papaz", oyuncuSayisi: n, el, atilan: [], bitenler: [], sira: Math.floor(rng() * n), n: 0, bitti: null, kayit: [], son: null };
      for (const e of el) { d.atilan.push(...papazCiftAt(e)); karistir(e, rng); }
      PAPAZ.duzenle(d, null);
      return d;
    },
    // Biten oyuncuları kaydet, sırayı eli olan oyuncuya ver, oyun bitti mi bak.
    duzenle(d, p) {
      for (let i = 0; i < d.oyuncuSayisi; i++) if (!d.el[i].length && !d.bitenler.includes(i)) { d.bitenler.push(i); kayitEkle(d, i, "elini bitirdi"); }
      const aktif = papazAktif(d);
      if (aktif.length <= 1) {
        const kaybeden = aktif.length ? aktif[0] : -1;
        d.bitti = { kazanan: d.bitenler.length ? d.bitenler[0] : null, kaybeden, neden: kaybeden >= 0 ? "Papaz kaldı" : "Herkes elini bitirdi" };
        return;
      }
      let s = p == null ? d.sira : sonraki(d.oyuncuSayisi, p);
      while (!d.el[s].length) s = sonraki(d.oyuncuSayisi, s);
      d.sira = s;
    },
    dogrula(d, p, h) {
      if (d.bitti) return "Oyun bitti";
      if (d.sira !== p) return "Sıra sende değil";
      const j = papazKaynak(d, p);
      if (!h || h.t !== "cek" || !Number.isInteger(h.i) || j < 0 || h.i < 0 || h.i >= d.el[j].length) return "Çekeceğin kâğıdı seç";
      return "";
    },
    uygula(d, p, h, rng = Math.random) {
      d.n++;
      const j = papazKaynak(d, p), c = d.el[j].splice(h.i, 1)[0];
      d.el[p].push(c);
      const atilan = papazCiftAt(d.el[p]);
      d.atilan.push(...atilan);
      karistir(d.el[j], rng);
      d.son = { k: p, kimden: j, cift: atilan.length > 0, kart: c };
      kayitEkle(d, p, atilan.length ? `çekti ve ${SAYI_AD[kS(atilan[0])] || kS(atilan[0])} çiftini attı` : "bir kâğıt çekti");
      PAPAZ.duzenle(d, p);
    },
    acik(d) {
      const a = kopya(d);
      a.el = d.el.map(e => e.length);
      a.kaynak = d.bitti ? -1 : papazKaynak(d, d.sira);
      if (a.son) delete a.son.kart;
      if (d.bitti && d.bitti.kaybeden >= 0) a.kalan = d.el[d.bitti.kaybeden].slice(); // oyun bitince papaz gösterilir
      return a;
    },
    gizli(d, p) {
      const s = d.son, out = { el: kartSirala(d.el[p].slice()) };
      if (s && (s.k === p || s.kimden === p)) out.sonKart = s.kart; // çeken ve çekilen hangi kâğıt olduğunu bilir
      return out;
    },
    bot(d, p, zorluk, rng = Math.random) {
      const j = papazKaynak(d, p);
      return { t: "cek", i: Math.floor(rng() * d.el[j].length) };
    },
  };

  /* ================================================================== Okey taşları */
  const TAS_RENK = ["K", "S", "M", "Y"];
  const TAS_RENK_AD = { K: "kırmızı", S: "siyah", M: "mavi", Y: "sarı" };
  const tasMi = t => typeof t === "string" && (/^[KSMY]([1-9]|1[0-3])[ab]$/.test(t) || t === "Ja" || t === "Jb");
  const okeyTaslari = () => { const out = []; for (const c of TAS_RENK) for (let n = 1; n <= 13; n++) out.push(c + n + "a", c + n + "b"); out.push("Ja", "Jb"); return out; };
  const tR = t => t[0], tN = t => +t.slice(1, -1);
  // Taşın oyundaki değeri: okey (joker) ya da renk+sayı (sahte okey, okeyin yerine geçer).
  function tasDeger(t, okey) {
    if (t[0] === "J") return { c: okey.c, n: okey.n, joker: false, sahte: true };
    if (tR(t) === okey.c && tN(t) === okey.n) return { joker: true, c: tR(t), n: tN(t) };
    return { c: tR(t), n: tN(t), joker: false };
  }
  const tasAdi = (t, okey) => (t[0] === "J" ? "sahte okey" : `${TAS_RENK_AD[tR(t)]} ${tN(t)}${okey && tasDeger(t, okey).joker ? " (okey)" : ""}`);
  /* Bir per geçerli mi? Taşlar verilen sırada okunur. Döner: null ya da { tur: "seri"|"grup", degerler: [her taşın sayısı] }.
     Seri: aynı renk, art arda sayılar; okeyde 12-13-1 olabilir (sarma), 101'de olamaz. Grup: aynı sayı, farklı renkler (3 ya da 4). */
  function perKontrol(taslar, okey, sarma) {
    if (!Array.isArray(taslar) || taslar.length < 3) return null;
    const v = taslar.map(t => tasDeger(t, okey)), gercek = v.filter(x => !x.joker);
    if (taslar.length <= 4 && gercek.length && gercek.every(x => x.n === gercek[0].n) && new Set(gercek.map(x => x.c)).size === gercek.length)
      return { tur: "grup", degerler: v.map(() => gercek[0].n) };
    if (!gercek.length) return taslar.length <= 13 ? { tur: "seri", degerler: taslar.map((_, i) => i + 1) } : null;
    if (!gercek.every(x => x.c === gercek[0].c)) return null;
    const ilk = v.findIndex(x => !x.joker);
    // Başlangıç: ilk gerçek taşın sayısı eksi konumu. Sarmada 1, 14 olarak da okunabilir.
    for (const bas of [v[ilk].n - ilk, (v[ilk].n === 1 ? 14 : -99) - ilk]) {
      if (bas < 1 || bas + taslar.length - 1 > (sarma ? 14 : 13)) continue;
      if (v.every((x, i) => x.joker || x.n === bas + i || (sarma && x.n === 1 && bas + i === 14))) return { tur: "seri", degerler: v.map((_, i) => bas + i) };
    }
    return null;
  }
  // Rafı (2 sıra) perlere böler: her sıradaki boşlukla ayrılmış taş dizileri.
  // Okey rafı 2 × 15 göz; 101'de eller 21-22 taş olduğu için raf 2 × 18 gözdür.
  const RAF = 30, RAF_SIRA = 15, RAF_101 = 36;
  function rafGruplari(raf) {
    const out = [], sira = raf.length / 2;
    for (let s = 0; s < 2; s++) {
      let g = [];
      for (let i = s * sira; i < (s + 1) * sira; i++) { if (raf[i]) g.push(raf[i]); else if (g.length) { out.push(g); g = []; } }
      if (g.length) out.push(g);
    }
    return out;
  }
  const raftakiler = raf => raf.filter(Boolean);
  // Gönderilen raf, eldeki taşların (bir taş eksik ya da tam) yeniden dizilişi mi?
  function rafAyniMi(raf, taslar, boy = RAF) {
    if (!Array.isArray(raf) || raf.length !== boy || !raf.every(x => x === null || tasMi(x))) return false;
    const a = raftakiler(raf).sort(), b = taslar.slice().sort();
    return a.length === b.length && a.every((x, i) => x === b[i]);
  }
  const ciftMi = (a, b, okey) => { const x = tasDeger(a, okey), y = tasDeger(b, okey); return x.joker || y.joker || (x.c === y.c && x.n === y.n); };
  // Taşları renk ve sayıya göre dizilmiş rafa koy.
  function rafaDiz(taslar, okey, boy = RAF) {
    const s = taslar.slice().sort((a, b) => { const x = tasDeger(a, okey), y = tasDeger(b, okey); return (x.joker - y.joker) || TAS_RENK.indexOf(x.c) - TAS_RENK.indexOf(y.c) || x.n - y.n; });
    const gruplar = [];
    for (const t of s) { const v = tasDeger(t, okey), k = v.joker ? "J" : v.c, son = gruplar[gruplar.length - 1]; if (son && son.k === k) son.t.push(t); else gruplar.push({ k, t: [t] }); }
    const raf = Array(boy).fill(null); let i = 0;
    for (const g of gruplar) {
      for (const t of g.t) { if (i >= boy) i = raf.indexOf(null); raf[i++] = t; }
      i++;
    }
    // Bir renk sıra sonuna taşarsa sorun değil: alt sıraya geçer.
    return raf;
  }
  // Perleri rafa yerleştir (aralarında boşluk), kalanları sonra.
  function perlerdenRaf(perler, kalan, boy = RAF) {
    const raf = Array(boy).fill(null), sira = boy / 2; let i = 0;
    const koy = g => { const s = Math.floor(i / sira); if (i % sira + g.length > sira) i = (s + 1) * sira; for (const t of g) raf[i++] = t; i++; };
    for (const g of perler) koy(g);
    for (const t of kalan) { if (i >= boy) { const bos = raf.indexOf(null); raf[bos] = t; continue; } raf[i++] = t; }
    return raf;
  }

  /* Grupları aralarında boşlukla rafa koy; per olmayan taşları en çok ikişerli öbekler halinde (3+ taşlı bir öbek per sayılırdı).
     ikili=false ise tek taşların iki yanı boş kalır (çiftle açarken artan taşlar çift sanılmasın). Sığmazsa null. */
  function rafKur(gruplar, tekler, boy = RAF, ikili = true) {
    const raf = Array(boy).fill(null), sira = boy / 2; let i = 0;
    for (const g of gruplar) {
      if (i % sira + g.length > sira) i = (Math.floor(i / sira) + 1) * sira;
      if (i + g.length > boy) return null;
      for (const t of g) raf[i++] = t;
      i++;
    }
    const adim = ikili ? 2 : 1;
    for (let k = 0; k < tekler.length; k += adim) {
      const obek = tekler.slice(k, k + adim);
      if (i % sira + obek.length > sira) i = (Math.floor(i / sira) + 1) * sira;
      if (i + obek.length > boy) return null;
      for (const t of obek) raf[i++] = t;
      i++;
    }
    return raf;
  }

  /* Çözücü: taşlardan en çok taşı (ya da en yüksek değeri) perlere sokan dizilişi bulur. Botlar ve "Seri diz" düğmesi kullanır.
     Döner: { puan, perler: [[taş]], kalan: [taş] } */
  function coz(taslar, okey, { sarma = true, olcu = "adet" } = {}) {
    const jokerler = [], sayi = Array(4 * 14).fill(0), havuz = {};
    for (const t of taslar) {
      const v = tasDeger(t, okey);
      if (v.joker) { jokerler.push(t); continue; }
      const k = TAS_RENK.indexOf(v.c) * 14 + v.n;
      sayi[k]++; (havuz[k] = havuz[k] || []).push(t);
    }
    const memo = new Map();
    const deger = (n, x) => (olcu === "adet" ? x : n * x);
    function ara(s, J) {
      const key = s.join("") + "|" + J;
      if (memo.has(key)) return memo.get(key);
      let i = s.findIndex(x => x > 0);
      if (i < 0) { const r = { puan: 0, perler: [] }; memo.set(key, r); return r; }
      const c = Math.floor(i / 14), n = i % 14;
      let en = null;
      const dene = (puan, per, s2, J2) => { const alt = ara(s2, J2), top = puan + alt.puan; if (!en || top > en.puan) en = { puan: top, perler: per ? [per].concat(alt.perler) : alt.perler }; };
      // 1) Bu taşı kullanma
      { const s2 = s.slice(); s2[i]--; dene(0, null, s2, J); }
      // 2) Grup: aynı sayı, diğer renklerden
      const diger = [0, 1, 2, 3].filter(x => x !== c && s[x * 14 + n] > 0);
      for (let m = 0; m < 1 << diger.length; m++) {
        const sec = diger.filter((_, b) => m & (1 << b));
        for (const boy of [3, 4]) {
          const j = boy - 1 - sec.length;
          if (j < 0 || j > J) continue;
          const s2 = s.slice(); s2[i]--; for (const x of sec) s2[x * 14 + n]--;
          dene(deger(n, boy), [{ c, n }].concat(sec.map(x => ({ c: x, n })), Array(j).fill({ j: true })), s2, J - j);
        }
      }
      // 3) Seri: bu taştan başlayarak aynı renkte yukarı (boşluklara okey)
      const ust = sarma ? 14 : 13;
      { const s2 = s.slice(); s2[i]--; let j = 0; const per = [{ c, n }];
        for (let m = n + 1; m <= ust; m++) {
          const k = c * 14 + (m === 14 ? 1 : m);
          if (s2[k] > 0) { s2[k]--; per.push({ c, n: m === 14 ? 1 : m }); } else if (j < J) { j++; per.push({ j: true }); } else break;
          if (per.length >= 3) dene(per.reduce((t, x, q) => t + deger(n + q, 1), 0), per.slice(), s2.slice(), J - j);
        }
      }
      memo.set(key, en);
      return en;
    }
    const r = ara(sayi, jokerler.length);
    // Somut taşlara çevir
    const kalanHavuz = {}; for (const k in havuz) kalanHavuz[k] = havuz[k].slice();
    const jk = jokerler.slice();
    const perler = r.perler.map(per => per.map(x => (x.j ? jk.shift() : kalanHavuz[TAS_RENK.indexOf(TAS_RENK[x.c]) * 14 + x.n].shift())));
    // Artan okeyler bir pere eklenebilir (sona ya da başa)
    for (const t of jk.slice()) {
      for (const per of perler) {
        if (perKontrol(per.concat(t), okey, sarma)) { per.push(t); jk.splice(jk.indexOf(t), 1); break; }
        if (perKontrol([t].concat(per), okey, sarma)) { per.unshift(t); jk.splice(jk.indexOf(t), 1); break; }
      }
    }
    const kalan = []; for (const k in kalanHavuz) kalan.push(...kalanHavuz[k]); kalan.push(...jk);
    const puan = olcu === "adet" ? perler.reduce((t, p) => t + p.length, 0) : perler.reduce((t, p) => t + perPuani(p, okey, sarma), 0);
    return { puan, perler, kalan };
  }
  const perPuani = (per, okey, sarma) => { const k = perKontrol(per, okey, sarma); return k ? k.degerler.reduce((a, b) => a + (b === 14 ? 1 : b), 0) : 0; };
  // Çiftler: aynı taşın iki kopyası ya da okeyle eşlenen herhangi bir taş.
  function ciftleriBul(taslar, okey) {
    const kalan = taslar.slice(), ciftler = [];
    const jok = kalan.filter(t => tasDeger(t, okey).joker);
    for (const t of jok) kalan.splice(kalan.indexOf(t), 1);
    const bak = {};
    for (const t of kalan) { const v = tasDeger(t, okey), k = v.c + v.n; (bak[k] = bak[k] || []).push(t); }
    const tek = [];
    for (const k in bak) { const l = bak[k]; while (l.length >= 2) ciftler.push([l.shift(), l.shift()]); tek.push(...l); }
    while (jok.length && tek.length) ciftler.push([tek.shift(), jok.shift()]);
    if (jok.length === 2) ciftler.push([jok.shift(), jok.shift()]);
    return { ciftler, kalan: tek.concat(jok) };
  }
  // Bir elin "iyiliği" (bot): perdeki taşlar çok, kalan taşlar perlere yakınsa iyi.
  function elPuani(taslar, okey, sarma) {
    const r = coz(taslar, okey, { sarma });
    let yakin = 0;
    const v = r.kalan.map(t => tasDeger(t, okey));
    v.forEach((a, i) => { if (a.joker) { yakin += 3; return; } if (v.some((b, j) => j !== i && !b.joker && ((b.c === a.c && Math.abs(b.n - a.n) <= 2 && b.n !== a.n) || (b.n === a.n && b.c !== a.c)))) yakin++; });
    return r.puan * 10 + yakin * 3;
  }

  /* ------------------------------------------------------------------ Okey (4 kişi, 20 puanla başlar) */
  const OKEY_PUAN = 20;
  // Dağıtım: başlayan (dağıtanın sağındaki) ilk taşları alır ve çekmeden bir taş atarak başlar.
  // Okey: başlayan 15, diğerleri 14 taş, raf 2 × 15. 101: başlayan 22, diğerleri 21 taş, raf 2 × 18.
  function okeyDagit(d, rng, { ilkSayi = 15, digerSayi = 14, boy = RAF } = {}) {
    const taslar = karistir(okeyTaslari(), rng);
    let gi = taslar.findIndex(t => t[0] !== "J");
    const gosterge = taslar.splice(gi, 1)[0];
    d.gosterge = gosterge;
    d.okey = { c: tR(gosterge), n: tN(gosterge) === 13 ? 1 : tN(gosterge) + 1 };
    const ilk = sonraki(4, d.dagitan);
    d.raf = [0, 1, 2, 3].map(i => rafaDiz(taslar.splice(0, i === ilk ? ilkSayi : digerSayi), d.okey, boy));
    d.orta = taslar; d.yanlar = [[], [], [], []]; d.sira = ilk; d.asama = "at"; d.cekilen = null; d.gosterildi = false; d.ilkTur = [true, true, true, true];
    d.sonEl = d.sonEl || null;
  }
  const elTaslari = (d, p) => raftakiler(d.raf[p]);
  const OKEY = {
    ad: "Okey",
    kisa: "Taşlarını perlere diz, son taşını atıp bitir.",
    tur: "tas",
    oyuncu: { min: 4, max: 4 },
    kurallar: [
      "106 taş: dört renkte (kırmızı, siyah, mavi, sarı) 1'den 13'e ikişer taş ve iki sahte okey. Ortadan bir taş gösterge olarak açılır; göstergenin aynı renkte bir büyüğü okeydir (13'ün okeyi 1) ve her taşın yerine geçer. Sahte okeyler okeyin yerine sayılır.",
      "Başlayan oyuncuya 15, diğerlerine 14 taş verilir. Başlayan bir taş atarak başlar.",
      "Sıran gelince ya ortadan kapalı bir taş ya da solundaki oyuncunun attığı son taşı çekersin, sonra bir taş atarsın.",
      "Taşlarını rafta dizerken aralarına boşluk bırakarak perleri ayır. Per: aynı renkte art arda en az üç sayı (12-13-1 olabilir, 13-1-2 olamaz) ya da aynı sayının farklı renklerinden üç ya da dört taş.",
      "Çektikten sonra elindeki 14 taşın hepsi perlere ya da yedi çifte dizilmişse, son taşını ortaya atarak bitirirsin.",
      "Puan: herkes 20 puanla başlar. Biri bitirince diğerleri 2 puan kaybeder; okey atarak ya da çiftlerle bitirilirse 4, ikisi birden olursa 8. İlk elinde göstergenin aynısı sende varsa gösterebilirsin: diğerleri 1 puan kaybeder.",
      "Ortada taş kalmazsa el berabere biter. Biri 0'a düşünce oyun biter; puanı en yüksek olan kazanır.",
    ],
    yeni(n, rng = Math.random) {
      const d = { tur: "okey", oyuncuSayisi: 4, dagitan: Math.floor(rng() * 4), puan: Array(4).fill(OKEY_PUAN), elNo: 1, sonuclar: [], n: 0, bitti: null, kayit: [] };
      okeyDagit(d, rng);
      return d;
    },
    dogrula(d, p, h) {
      if (d.bitti) return "Oyun bitti";
      if (!h || typeof h !== "object") return "Geçersiz hamle";
      const el = elTaslari(d, p);
      if (h.t === "diz") return rafAyniMi(h.raf, el) ? "" : "Raf eldeki taşlarla uyuşmuyor";
      if (d.sira !== p) return "Sıra sende değil";
      if (h.t === "goster") {
        if (d.gosterildi || !d.ilkTur[p]) return "Gösterge yalnızca ilk elinde gösterilebilir";
        return el.some(t => t !== d.gosterge && tR(t) === tR(d.gosterge) && tN(t) === tN(d.gosterge)) ? "" : "Göstergenin aynısı sende yok";
      }
      if (h.t === "cek") {
        if (d.asama !== "cek") return "Önce bir taş at";
        if (h.kaynak === "yan") return d.yanlar[(p + 3) % 4].length ? "" : "Solundaki oyuncu henüz taş atmadı";
        return h.kaynak === "orta" ? "" : "Nereden çekeceğini seç";
      }
      if (h.t === "at" || h.t === "bitir") {
        if (d.asama !== "at") return "Önce taş çek";
        if (!el.includes(h.tas)) return "Bu taş elinde yok";
        if (h.t === "at") return "";
        const kalan = el.filter(t => t !== h.tas);
        if (!rafAyniMi(h.raf, kalan)) return "Raf eldeki taşlarla uyuşmuyor";
        return okeyBitisi(h.raf, d.okey) ? "" : "Taşların perlere ya da yedi çifte tam dizilmemiş";
      }
      return "Bilinmeyen hamle";
    },
    uygula(d, p, h, rng = Math.random) {
      if (h.t === "diz") { d.raf[p] = h.raf.slice(); return; }
      d.n++;
      if (h.t === "goster") {
        d.gosterildi = true;
        for (let i = 0; i < 4; i++) if (i !== p) d.puan[i] -= 1;
        kayitEkle(d, p, "göstergeyi gösterdi: diğerleri 1 puan kaybetti");
        return OKEY.sonKontrol(d);
      }
      if (h.t === "cek") {
        if (h.kaynak === "orta" && !d.orta.length) { okeyElSonu(d, -1, "berabere", rng); return; }
        const t = h.kaynak === "yan" ? d.yanlar[(p + 3) % 4].pop() : d.orta.shift();
        const bos = d.raf[p].lastIndexOf(null); d.raf[p][bos] = t;
        d.cekilen = { k: p, tas: t, kaynak: h.kaynak };
        d.asama = "at";
        if (h.kaynak === "yan") kayitEkle(d, p, `yandan ${tasAdi(t, d.okey)} aldı`);
        return;
      }
      const i = d.raf[p].indexOf(h.tas);
      if (h.t === "bitir") {
        const tur = okeyBitisi(h.raf, d.okey), okeyle = tasDeger(h.tas, d.okey).joker;
        d.raf[p] = h.raf.slice();
        const kayip = tur === "cift" ? (okeyle ? 8 : 4) : okeyle ? 4 : 2;
        okeyElSonu(d, p, (tur === "cift" ? "çiftle" : "perle") + (okeyle ? ", okey atarak" : ""), rng, kayip, h.tas);
        return;
      }
      d.raf[p][i] = null;
      d.yanlar[p].push(h.tas);
      d.ilkTur[p] = false;
      d.cekilen = null;
      d.sira = sonraki(4, p); d.asama = "cek";
      if (!d.orta.length) okeyElSonu(d, -1, "berabere", rng);
    },
    sonKontrol(d) {
      if (d.puan.some(x => x <= 0)) {
        const en = Math.max(...d.puan), kim = d.puan.map((x, i) => (x === en ? i : -1)).filter(i => i >= 0);
        d.bitti = { kazanan: kim.length === 1 ? kim[0] : null, neden: `Biri 0'a düştü; en yüksek puan ${en}`, puan: d.puan.slice() };
      }
    },
    acik(d) {
      const a = kopya(d);
      delete a.raf; delete a.orta;
      a.elSayi = d.raf.map(r => raftakiler(r).length); a.orta = d.orta.length;
      a.yanlar = d.yanlar.map(y => y.slice(-3)); a.yanSayi = d.yanlar.map(y => y.length);
      if (a.cekilen && a.cekilen.kaynak === "orta") delete a.cekilen.tas;
      return a;
    },
    gizli(d, p) { return { raf: d.raf[p].slice(), ...(d.cekilen && d.cekilen.k === p ? { cekilen: d.cekilen.tas } : {}) }; },
    bot(d, p, zorluk, rng = Math.random) {
      const el = elTaslari(d, p);
      if (d.asama === "cek") {
        if (d.ilkTur[p] && !d.gosterildi && !OKEY.dogrula(d, p, { t: "goster" })) return { t: "goster" };
        const yan = d.yanlar[(p + 3) % 4];
        if (yan.length && zorluk !== "kolay") {
          const t = yan[yan.length - 1];
          if (tasDeger(t, d.okey).joker) return { t: "cek", kaynak: "yan" };
          const once = enIyiAtis(el, d.okey).puan, sonra = enIyiAtis(el.concat(t), d.okey, t).puan;
          if (sonra > once + 6) return { t: "cek", kaynak: "yan" };
        }
        return { t: "cek", kaynak: "orta" };
      }
      if (d.ilkTur[p] && !d.gosterildi && !OKEY.dogrula(d, p, { t: "goster" })) return { t: "goster" };
      // Bitirebiliyor muyum?
      for (const t of el) {
        const kalan = el.filter(x => x !== t);
        const r = coz(kalan, d.okey, { sarma: true });
        if (!r.kalan.length) { const raf = perlerdenRaf(r.perler, []); if (okeyBitisi(raf, d.okey)) return { t: "bitir", tas: t, raf }; }
        const c = ciftleriBul(kalan, d.okey);
        if (c.ciftler.length === 7) { const raf = perlerdenRaf(c.ciftler, []); if (okeyBitisi(raf, d.okey)) return { t: "bitir", tas: t, raf }; }
      }
      if (zorluk === "kolay" && rng() < 0.4) { const adaylar = el.filter(t => !tasDeger(t, d.okey).joker); return { t: "at", tas: adaylar[Math.floor(rng() * adaylar.length)] || el[0] }; }
      return { t: "at", tas: enIyiAtis(el, d.okey).tas };
    },
  };
  // Hangi taşı atınca kalan el en iyi olur? (okeyi atma; yasakli: yeni çekilen taşı atmayı dene ama tercih etme)
  function enIyiAtis(el, okey, yeni) {
    let en = null;
    for (const t of new Set(el)) {
      if (tasDeger(t, okey).joker) continue;
      const p = elPuani(el.filter((x, i) => i !== el.indexOf(t)), okey, true) - (t === yeni ? 1 : 0);
      if (!en || p > en.puan) en = { tas: t, puan: p };
    }
    return en || { tas: el[0], puan: 0 };
  }
  // Raf bir bitiş mi? "per" ya da "cift" döner, değilse "".
  function okeyBitisi(raf, okey) {
    const g = rafGruplari(raf), say = raftakiler(raf).length;
    if (say !== 14) return "";
    if (g.every(x => perKontrol(x, okey, true))) return "per";
    if (g.length === 7 && g.every(x => x.length === 2 && ciftMi(x[0], x[1], okey))) return "cift";
    return "";
  }
  function okeyElSonu(d, bitiren, nasil, rng, kayip, atilan) {
    if (bitiren >= 0) {
      for (let i = 0; i < 4; i++) if (i !== bitiren) d.puan[i] -= kayip;
      kayitEkle(d, bitiren, `eli bitirdi (${nasil}): diğerleri ${kayip} puan kaybetti`);
      d.sonEl = { el: d.elNo, bitiren, nasil, kayip, raf: d.raf[bitiren].slice(), atilan, okey: d.okey, gosterge: d.gosterge };
    } else {
      kayitEkle(d, null, "ortada taş kalmadı, el berabere bitti");
      d.sonEl = { el: d.elNo, bitiren: -1, nasil: "berabere" };
    }
    d.sonuclar.push({ el: d.elNo, bitiren, kayip: kayip || 0 });
    OKEY.sonKontrol(d);
    if (d.bitti) return;
    d.elNo++; d.dagitan = sonraki(4, d.dagitan);
    okeyDagit(d, rng);
  }

  /* ------------------------------------------------------------------ 101 Okey (4 kişi, 5 el, düşük puan kazanır) */
  const Y_EL = 5, Y_ACMA = 101, Y_CIFT = 5, Y_CEZA = 101;
  function yuzbirDagit(d, rng) {
    okeyDagit(d, rng, { ilkSayi: 22, digerSayi: 21, boy: RAF_101 });
    // buTurActi: bu sırada ilk kez açan oyuncu (aynı sırada bitirirse "elden bitti" sayılır).
    Object.assign(d, { masa: [], acti: [false, false, false, false], ciftActi: [false, false, false, false], yandan: null, yanYasak: false, buTurActi: null });
  }
  const yuzbirSonraki = d => (d.sira + 1) % 4;
  // Masadaki bir pere taş işlenebilir mi? Döner: yeni per ya da null.
  function isle(per, tas, okey) {
    if (perKontrol(per.taslar.concat(tas), okey, false)) return per.taslar.concat(tas);
    if (perKontrol([tas].concat(per.taslar), okey, false)) return [tas].concat(per.taslar);
    return null;
  }
  const isleyebilir = (d, tas) => d.masa.some(per => !per.cift && isle(per, tas, d.okey));
  const tasPuani = (t, okey) => { const v = tasDeger(t, okey); return v.joker ? Y_CEZA : v.n; };
  const YUZBIR = {
    ad: "101 Okey",
    kisa: "En az 101 sayıyla elini aç, taşlarını masaya işle, ilk bitiren kazanır.",
    tur: "tas",
    oyuncu: { min: 4, max: 4 },
    kurallar: [
      "Taşlar, gösterge ve okey Okey'deki gibidir. Dağıtanın sağındaki oyuncu başlar ve 22 taş alır, diğerleri 21 taş alır. Başlayan çekmeden bir taş atar. Sonra sıra gelen ortadan ya da solundakinin attığı taşı çeker ve bir taş atar.",
      "Elini açmak için perlerinin sayıları toplamı en az 101 olmalı (okey yerine geçtiği sayı kadar sayılır). Ya da en az 5 çiftle açabilirsin. Açmak için perleri rafta boşlukla ayır ve \"Elini aç\" düğmesine bas.",
      "Per: aynı renkte art arda en az üç sayı ya da aynı sayının farklı renklerinden üç ya da dört taş. 101'de 1 yalnızca serinin başında olur ve 1 sayılır (1-2-3 olur, 12-13-1 olmaz).",
      "Açtıktan sonra yeni perler indirebilir ve masadaki bütün perlere taş işleyebilirsin. Çiftle açan yalnızca çift indirir ama masadaki perlere işleyebilir. Elinde atacak bir taş kalmalı.",
      "Yandan aldığın taşı o sıra kullanmak zorundasın (açmadıysan onunla açmalısın); kullanamazsan geri verirsin ve 101 ceza yazılır.",
      "Cezalar (her biri 101): masadaki bir pere işlenebilecek taşı atmak, okeyi atmak (bitirirken atmak hariç), yandan aldığını geri vermek.",
      "Elindeki son taşı atan eli bitirir ve −101 yazılır. Diğerlerine elinde kalan taşların toplamı yazılır (elde kalan okey 101 sayılır); hiç açmamış olana 202. Çiftle açan oyuncunun cezası iki katıdır.",
      "Katlar: okey atarak bitirmek, çiftle açıp bitirmek ve elini hiç açmadan tek seferde açıp bitirmek (elden bitmek) her biri hem bitirenin eksisini hem herkesin cezasını iki katına çıkarır; birden çoğu birlikte olursa katlar çarpılır (örneğin elden okeyle −404).",
      `${Y_EL} el sonunda toplam puanı en düşük olan kazanır. Ortada taş kalmazsa el biter: açanlara elde kalanlar, açmayanlara 202 yazılır.`,
    ],
    yeni(n, rng = Math.random) {
      const d = { tur: "okey101", oyuncuSayisi: 4, dagitan: Math.floor(rng() * 4), toplam: [0, 0, 0, 0], elNo: 1, elSayisi: Y_EL, sonuclar: [], n: 0, bitti: null, kayit: [] };
      yuzbirDagit(d, rng);
      return d;
    },
    // Perlerin (rafta boşlukla ayrılmış ve 3+ taşlı gruplar) toplamı ve geçerliliği.
    acilis(raf, okey) {
      const gruplar = rafGruplari(raf).filter(g => g.length >= 3);
      const perler = gruplar.filter(g => perKontrol(g, okey, false));
      return { perler, puan: perler.reduce((t, g) => t + perPuani(g, okey, false), 0), gecersiz: gruplar.length - perler.length };
    },
    dogrula(d, p, h) {
      if (d.bitti) return "Oyun bitti";
      if (!h || typeof h !== "object") return "Geçersiz hamle";
      const el = elTaslari(d, p);
      if (h.t === "diz") return rafAyniMi(h.raf, el, d.raf[p].length) ? "" : "Raf eldeki taşlarla uyuşmuyor";
      if (d.sira !== p) return "Sıra sende değil";
      if (h.t === "cek") {
        if (d.asama !== "cek") return "Önce bir taş at";
        if (h.kaynak === "yan") { if (d.yanYasak) return "Bu el yandan alamazsın"; return d.yanlar[(p + 3) % 4].length ? "" : "Solundaki oyuncu henüz taş atmadı"; }
        return h.kaynak === "orta" ? "" : "Nereden çekeceğini seç";
      }
      if (d.asama !== "at") return "Önce taş çek";
      if (h.t === "geriVer") return d.yandan && el.includes(d.yandan) ? "" : "Geri verecek taş yok";
      if (h.t === "ac") {
        // Rafın perleri: açmamışsan toplam en az 101 olmalı.
        if (!rafAyniMi(h.raf, el, d.raf[p].length)) return "Raf eldeki taşlarla uyuşmuyor";
        if (d.ciftActi[p]) return "Çiftle açtın; yalnızca çift indirebilir ve işleyebilirsin";
        const a = YUZBIR.acilis(h.raf, d.okey);
        if (!a.perler.length) return "Rafta geçerli bir per yok: perleri boşlukla ayır";
        if (a.gecersiz) return "Rafta per olmayan 3+ taşlı bir grup var; onu boşlukla böl";
        if (!d.acti[p] && a.puan < Y_ACMA) return `Perlerin toplamı ${a.puan}; açmak için en az ${Y_ACMA} gerekir`;
        if (el.length - a.perler.reduce((t, g) => t + g.length, 0) < 1) return "Elinde atacak bir taş kalmalı";
        return "";
      }
      if (h.t === "ciftAc") {
        if (!rafAyniMi(h.raf, el, d.raf[p].length)) return "Raf eldeki taşlarla uyuşmuyor";
        if (d.acti[p] && !d.ciftActi[p]) return "Perle açtın; çift indiremezsin";
        const ciftler = rafGruplari(h.raf).filter(g => g.length === 2 && ciftMi(g[0], g[1], d.okey));
        if (!ciftler.length) return "Rafta çift yok: çiftleri ikişer ikişer boşlukla ayır";
        if (!d.acti[p] && ciftler.length < Y_CIFT) return `${ciftler.length} çiftin var; çiftle açmak için en az ${Y_CIFT} gerekir`;
        if (el.length - ciftler.length * 2 < 1) return "Elinde atacak bir taş kalmalı";
        return "";
      }
      if (h.t === "isle") {
        if (!d.acti[p]) return "İşlemek için önce elini açmalısın";
        if (!el.includes(h.tas)) return "Bu taş elinde yok";
        if (el.length < 2) return "Elinde atacak bir taş kalmalı";
        const per = d.masa[h.per];
        if (!per || per.cift) return "Bu pere işlenemez";
        return isle(per, h.tas, d.okey) ? "" : "Bu taş o pere uymuyor";
      }
      if (h.t === "at") {
        if (!el.includes(h.tas)) return "Bu taş elinde yok";
        if (d.yandan && el.includes(d.yandan) && h.tas !== d.yandan) return "Yandan aldığın taşı kullanmalısın (ya da geri ver)";
        if (d.yandan && h.tas === d.yandan) return "Yandan aldığın taşı geri atamazsın; kullan ya da geri ver";
        return "";
      }
      return "Bilinmeyen hamle";
    },
    uygula(d, p, h, rng = Math.random) {
      if (h.t === "diz") { d.raf[p] = h.raf.slice(); return; }
      d.n++;
      if (h.t === "cek") {
        if (h.kaynak === "orta" && !d.orta.length) { yuzbirElSonu(d, -1, rng); return; }
        const t = h.kaynak === "yan" ? d.yanlar[(p + 3) % 4].pop() : d.orta.shift();
        const bos = d.raf[p].lastIndexOf(null); d.raf[p][bos] = t;
        d.cekilen = { k: p, tas: t, kaynak: h.kaynak };
        if (h.kaynak === "yan") { d.yandan = t; kayitEkle(d, p, `yandan ${tasAdi(t, d.okey)} aldı`); }
        d.asama = "at";
        return;
      }
      if (h.t === "geriVer") {
        const i = d.raf[p].indexOf(d.yandan); d.raf[p][i] = null;
        d.yanlar[(p + 3) % 4].push(d.yandan);
        d.toplam[p] += Y_CEZA; d.yandan = null; d.yanYasak = true; d.asama = "cek"; d.cekilen = null;
        kayitEkle(d, p, `yandan aldığı taşı kullanamadı, geri verdi: ${Y_CEZA} ceza`);
        return;
      }
      if (h.t === "ac" || h.t === "ciftAc") {
        const gruplar = h.t === "ac" ? YUZBIR.acilis(h.raf, d.okey).perler : rafGruplari(h.raf).filter(g => g.length === 2 && ciftMi(g[0], g[1], d.okey));
        const ilk = !d.acti[p];
        if (ilk) d.buTurActi = p;
        for (const g of gruplar) {
          d.masa.push({ sahip: p, taslar: g, ...(h.t === "ciftAc" ? { cift: true } : {}) });
          for (const t of g) { const i = h.raf.indexOf(t); h.raf[i] = null; }
        }
        d.raf[p] = h.raf.slice();
        d.acti[p] = true; if (h.t === "ciftAc") d.ciftActi[p] = true;
        if (d.yandan && !raftakiler(d.raf[p]).includes(d.yandan)) d.yandan = null;
        const puan = h.t === "ac" ? gruplar.reduce((t, g) => t + perPuani(g, d.okey, false), 0) : 0;
        kayitEkle(d, p, h.t === "ciftAc" ? `${gruplar.length} çift ${ilk ? "ile açtı" : "indirdi"}` : `${ilk ? "elini açtı" : "per indirdi"} (${puan})`);
        return;
      }
      if (h.t === "isle") {
        const per = d.masa[h.per], yeni = isle(per, h.tas, d.okey);
        per.taslar = yeni;
        d.raf[p][d.raf[p].indexOf(h.tas)] = null;
        if (d.yandan === h.tas) d.yandan = null;
        kayitEkle(d, p, `${tasAdi(h.tas, d.okey)} işledi`);
        return;
      }
      // at: son taşı atan biter (bitirirken atılan taşa ceza yazılmaz)
      const islek = isleyebilir(d, h.tas), okeyle = tasDeger(h.tas, d.okey).joker, elden = d.buTurActi === p;
      d.raf[p][d.raf[p].indexOf(h.tas)] = null;
      d.yanlar[p].push(h.tas);
      d.cekilen = null; d.yandan = null; d.yanYasak = false; d.buTurActi = null;
      if (!raftakiler(d.raf[p]).length) { yuzbirElSonu(d, p, rng, { okeyle, elden }); return; }
      if (okeyle) { d.toplam[p] += Y_CEZA; kayitEkle(d, p, `okey attı: ${Y_CEZA} ceza`); }
      else if (islek) { d.toplam[p] += Y_CEZA; kayitEkle(d, p, `işlenebilecek taş attı: ${Y_CEZA} ceza`); }
      d.sira = yuzbirSonraki(d); d.asama = "cek";
      if (!d.orta.length) yuzbirElSonu(d, -1, rng);
    },
    acik(d) {
      const a = OKEY.acik(d);
      return a;
    },
    gizli(d, p) { return { raf: d.raf[p].slice(), ...(d.cekilen && d.cekilen.k === p ? { cekilen: d.cekilen.tas } : {}) }; },
    bot(d, p, zorluk, rng = Math.random) {
      const el = elTaslari(d, p), okey = d.okey;
      if (d.asama === "cek") {
        const yan = d.yanlar[(p + 3) % 4];
        if (yan.length && !d.yanYasak && zorluk !== "kolay") {
          const t = yan[yan.length - 1];
          // Yandan al: açtıysam işleyebiliyorsam ya da yeni per kuruyorsa; açmadıysam onunla açabiliyorsam.
          if (d.acti[p] && !d.ciftActi[p] && (isleyebilir(d, t) || coz(el.concat(t), okey, { sarma: false }).perler.some(g => g.includes(t)))) return { t: "cek", kaynak: "yan" };
          if (!d.acti[p]) { const r = coz(el.concat(t), okey, { sarma: false, olcu: "deger" }); if (r.puan >= Y_ACMA && r.perler.some(g => g.includes(t)) && el.length + 1 - r.perler.reduce((s, g) => s + g.length, 0) >= 1) return { t: "cek", kaynak: "yan" }; }
        }
        return { t: "cek", kaynak: "orta" };
      }
      // Açabiliyorsam aç / per indir.
      if (!d.ciftActi[p]) {
        const r = coz(el, okey, { sarma: false, olcu: "deger" });
        let perler = r.perler.slice(), kalan = r.kalan.slice();
        if (perler.length && el.length - perler.reduce((s, g) => s + g.length, 0) < 1) { kalan = kalan.concat(perler[perler.length - 1]); perler = perler.slice(0, -1); }
        if (perler.length && (d.acti[p] || perler.reduce((t, g) => t + perPuani(g, okey, false), 0) >= Y_ACMA)) {
          const raf = rafKur(perler, kalan, d.raf[p].length);
          if (raf && !YUZBIR.dogrula(d, p, { t: "ac", raf })) return { t: "ac", raf };
        }
        // Çiftle açma (zor botlar, perle açamıyorsa)
        if (!d.acti[p] && zorluk === "zor") {
          const c = ciftleriBul(el, okey);
          if (c.ciftler.length >= 6) { const raf = rafKur(c.ciftler, c.kalan, d.raf[p].length, false); if (raf && !YUZBIR.dogrula(d, p, { t: "ciftAc", raf })) return { t: "ciftAc", raf }; }
        }
      } else {
        const c = ciftleriBul(el, okey);
        if (c.ciftler.length && el.length - c.ciftler.length * 2 >= 1) { const raf = rafKur(c.ciftler, c.kalan, d.raf[p].length, false); if (raf && !YUZBIR.dogrula(d, p, { t: "ciftAc", raf })) return { t: "ciftAc", raf }; }
      }
      // İşle
      if (d.acti[p] && el.length >= 2) for (const t of el) for (let i = 0; i < d.masa.length; i++) if (!YUZBIR.dogrula(d, p, { t: "isle", tas: t, per: i })) return { t: "isle", tas: t, per: i };
      if (d.yandan && el.includes(d.yandan)) return { t: "geriVer" };
      // At: işlenemeyen, perlere en az katkısı olan; açtıysam en büyük sayılı.
      const adaylar = el.filter(t => !isleyebilir(d, t) && !tasDeger(t, okey).joker);
      const havuz = adaylar.length ? adaylar : el.filter(t => !tasDeger(t, okey).joker).length ? el.filter(t => !tasDeger(t, okey).joker) : el;
      if (zorluk === "kolay" && rng() < 0.4) return { t: "at", tas: havuz[Math.floor(rng() * havuz.length)] };
      let en = null;
      for (const t of new Set(havuz)) {
        const kalan = el.slice(); kalan.splice(kalan.indexOf(t), 1);
        const s = elPuani(kalan, okey, false) + (d.acti[p] ? tasPuani(t, okey) * 0.5 : 0);
        if (!en || s > en.s) en = { t, s };
      }
      return { t: "at", tas: en.t };
    },
  };
  /* El sonu. Bitiren −101; açanlara elde kalanların toplamı (okey 101, çiftle açana iki kat), açmayana 202.
     Okeyle bitirme, çiftle bitirme ve elden bitme (aynı sırada açıp bitirme) her biri bütün puanları iki katına çıkarır. */
  function yuzbirElSonu(d, bitiren, rng, { okeyle = false, elden = false } = {}) {
    const cift = bitiren >= 0 && d.ciftActi[bitiren];
    const kat = bitiren >= 0 ? (okeyle ? 2 : 1) * (cift ? 2 : 1) * (elden ? 2 : 1) : 1;
    const puan = [0, 1, 2, 3].map(i => {
      if (i === bitiren) return -Y_CEZA * kat;
      const x = d.acti[i] ? raftakiler(d.raf[i]).reduce((t, k) => t + tasPuani(k, d.okey), 0) * (d.ciftActi[i] ? 2 : 1) : 2 * Y_CEZA;
      return x * kat;
    });
    puan.forEach((x, i) => { d.toplam[i] += x; });
    const nasil = bitiren >= 0 ? [elden && "elden", cift && "çiftle", okeyle && "okey atarak"].filter(Boolean).join(", ") : "";
    d.sonuclar.push({ el: d.elNo, bitiren, puan, ...(nasil ? { nasil, kat } : {}) });
    d.sonEl = { el: d.elNo, bitiren, puan, okey: d.okey, gosterge: d.gosterge };
    kayitEkle(d, bitiren >= 0 ? bitiren : null, bitiren >= 0 ? `eli bitirdi${nasil ? ` (${nasil}, ${kat} kat)` : ""}` : "ortada taş kalmadı, el bitti");
    if (d.elNo >= d.elSayisi) {
      const en = Math.min(...d.toplam), kim = d.toplam.map((x, i) => (x === en ? i : -1)).filter(i => i >= 0);
      d.bitti = { kazanan: kim.length === 1 ? kim[0] : null, neden: `${d.elSayisi} el sonunda en düşük puan: ${en}`, puan: d.toplam.slice() };
      return;
    }
    d.elNo++; d.dagitan = sonraki(4, d.dagitan);
    yuzbirDagit(d, rng);
  }

  const KAGIT = { okey: OKEY, okey101: YUZBIR, batak: BATAK, pisti: PISTI, papaz: PAPAZ };
  const yardimci = { RENK_AD, RENK_SIMGE, SAYI_AD, TAS_RENK, TAS_RENK_AD, RAF, RAF_SIRA, RAF_101, kR, kS, kartAdi, tasDeger, tasAdi, perKontrol, rafGruplari, coz, ciftleriBul, perlerdenRaf, rafKur, rafaDiz, okeyBitisi, isle, raftakiler, kartMi, tasMi };
  const api = { KAGIT, ...yardimci };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ZM_KAGIT = api;
})(typeof window !== "undefined" ? window : globalThis);
