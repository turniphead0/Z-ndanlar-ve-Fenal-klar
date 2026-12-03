#!/usr/bin/env node
// Zar Masası yük ve stres testi.
//
// Sanal oyuncular (VU) gerçek bir tarayıcının yaptığını yapar: WebSocket ile bağlanır, giriş yapar (hello),
// oyunun zar ve sohbet akışlarına abone olur, sonra rastgele aralıklarla zar atar, sohbete yazar, fare imleci
// gönderir, oyun belgesini ve lobiyi okur, arada sayfayı ve /api/info'yu HTTP ile ister.
// Ölçülenler: her işlemin cevap süresi (p50/p95/p99), hata oranı, bir mesajın öteki oyunculara ulaşma süresi
// (yayılma), saniyedeki işlem sayısı; sunucuyu bu araç başlattıysa sunucunun belleği ve işlemci kullanımı.
//
// Kullanım:  node yuk/yuk.js --profil duman|yuk|stres|ani|uzun  [--vu 50] [--sure 120] [--artis 30] [--hiz 1]
//            [--esik-p95 500] [--esik-hata 1]
// Hedef: ZM_HEDEF verilmezse depodaki sunucu geçici veriyle başlatılır. Canlı sunucu yalnızca ZM_CANLI_ONAY=evet
// ile ve düşük sınırlarla (en çok 25 sanal oyuncu, 2 dakika, yavaş hız) denenebilir; stres/ani profilleri canlıda çalışmaz.
const fs = require("fs"), path = require("path");
const { hedefHazirla } = require("../ortak/hedef");
const { Hesaplar, baglan, istek } = require("../ortak/istemci");

const PROFILLER = {
  duman: { vu: 5, sure: 20, artis: 5, hiz: 1, aciklama: "Hızlı duman testi: sistem yük altında ayakta mı?" },
  yuk: { vu: 40, sure: 120, artis: 30, hiz: 1, aciklama: "Beklenen yoğun akşam: 40 kişi, 8 masa" },
  stres: { vu: 200, sure: 180, artis: 150, hiz: 1.5, aciklama: "Kademeli artış: sunucu nerede zorlanmaya başlıyor?" },
  ani: { vu: 120, sure: 60, artis: 3, hiz: 1, aciklama: "Ani yığılma: herkes aynı anda bağlanıyor" },
  uzun: { vu: 25, sure: 1800, artis: 60, hiz: 0.5, aciklama: "Dayanıklılık: 30 dakika boyunca bellek sızıntısı var mı?" },
};
const CANLI = { vu: 10, vuUst: 25, sure: 60, sureUst: 120, hizUst: 0.5 };

function argumanlar() {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { const k = a[i].slice(2); o[k] = a[i + 1] && !a[i + 1].startsWith("--") ? a[++i] : true; }
  return o;
}

const yuzdelik = (dizi, p) => { if (!dizi.length) return 0; const s = [...dizi].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
const ms = n => (n >= 1000 ? (n / 1000).toFixed(2) + " sn" : Math.round(n) + " ms");
const bekle = n => new Promise(r => setTimeout(r, n));

class Olcum {
  constructor() { this.islem = new Map(); this.hatalar = new Map(); this.yayilma = []; this.olay = 0; this.baglantiHata = 0; this.kopma = 0; this.seri = []; this.pencere = { n: 0, hata: 0, sure: [] }; }
  kaydet(ad, sure, hata) {
    let s = this.islem.get(ad); if (!s) this.islem.set(ad, s = { n: 0, hata: 0, sure: [] });
    s.n++; this.pencere.n++;
    if (hata) { s.hata++; this.pencere.hata++; const k = `${ad}: ${hata}`; this.hatalar.set(k, (this.hatalar.get(k) || 0) + 1); }
    else { s.sure.push(sure); this.pencere.sure.push(sure); }
  }
  async olc(ad, fn) {
    const t = performance.now();
    try { const r = await fn(); this.kaydet(ad, performance.now() - t); return r; } catch (e) { this.kaydet(ad, 0, e.code || e.message); return null; }
  }
}

// Sunucunun belleği ve işlemcisi (yalnızca bu araç başlattıysa ve Linux'ta).
function surecOlcer(pid) {
  if (!pid || process.platform !== "linux") return null;
  let onceki = null; const tik = 100; // Linux'ta saniyede 100 tik
  return () => {
    try {
      const rss = +/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, "utf8"))[1] / 1024;
      const st = fs.readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
      const cpu = (+st[11] + +st[12]) / tik, simdi = performance.now() / 1000;
      const yuzde = onceki ? ((cpu - onceki.cpu) / (simdi - onceki.t)) * 100 : 0; onceki = { cpu, t: simdi };
      return { rssMb: Math.round(rss), cpu: Math.round(yuzde) };
    } catch (e) { return null; }
  };
}

async function main() {
  const arg = argumanlar();
  const profilAd = arg.profil || "duman", profil = PROFILLER[profilAd];
  if (!profil) throw new Error(`Bilinmeyen profil: ${profilAd}. Seçenekler: ${Object.keys(PROFILLER).join(", ")}`);
  let vu = +arg.vu || profil.vu, sure = +arg.sure || profil.sure, artis = arg.artis != null ? +arg.artis : profil.artis, hiz = +arg.hiz || profil.hiz;
  const esikP95 = +(arg["esik-p95"] || 800), esikHata = +(arg["esik-hata"] || 1);

  // Yerel sunucuda tek adresten çok bağlantı açılacağı için adres başına bağlantı sınırı yükseltilir.
  const H = await hedefHazirla({ env: { ZM_BAGLANTI_SINIRI: String(Math.max(1000, vu * 2)) } });
  const uyarilar = [];
  if (H.canli) {
    if (profilAd === "stres" || profilAd === "ani") { await H.kapat(); throw new Error(`"${profilAd}" profili canlı sunucuda çalıştırılmaz (sunucuyu düşürebilir). Docker'daki 1 GB sınırlı kopyaya karşı çalıştır: README'deki "Canlıya benzer kopya" bölümü.`); }
    const v0 = vu, s0 = sure, h0 = hiz;
    vu = Math.min(arg.vu ? vu : CANLI.vu, CANLI.vuUst); sure = Math.min(arg.sure ? sure : CANLI.sure, CANLI.sureUst); hiz = Math.min(hiz, CANLI.hizUst);
    if (v0 !== vu || s0 !== sure || h0 !== hiz) uyarilar.push(`Canlı sunucu: ${vu} sanal oyuncu, ${sure} sn, kişi başı saniyede ${hiz} işlemle sınırlandı.`);
  } else if (!H.kendi && vu > 35) uyarilar.push("Hazır bir sunucuya karşı çalışıyor: o sunucu ZM_BAGLANTI_SINIRI ile başlatılmadıysa tek adresten 40'tan fazla bağlantı reddedilir (docker-compose.yml bunu ayarlar).");
  artis = Math.min(artis, sure);

  console.log(`\nZar Masası yük testi · profil: ${profilAd} (${profil.aciklama})`);
  console.log(`Hedef: ${H.url}${H.kendi ? " (bu araç başlattı, geçici veri)" : ""} · ${vu} sanal oyuncu · ${sure} sn · ${artis} sn'de artış · kişi başı saniyede ~${hiz} işlem`);
  for (const u of uyarilar) console.log("! " + u);

  const O = new Olcum(), olcer = surecOlcer(H.pid), sunucuSeri = [];
  const hesaplar = new Hesaplar(H);
  // Hesaplar: en çok 50 ayrı hesap; daha çok sanal oyuncu varsa hesaplar paylaşılır (bir kişinin birkaç sekmesi gibi).
  const hesapSayisi = H.canli ? hesaplar.hazirHesaplar().length : Math.min(vu, 50);
  if (!hesapSayisi) throw new Error("Canlı sunucuda yük testi için ZM_TEST_HESAPLARI=\"ad:şifre,...\" ile önceden açılmış test hesapları ver.");
  process.stdout.write(`Hazırlık: ${hesapSayisi} test hesabı… `);
  const hesapListe = [];
  for (let i = 0; i < hesapSayisi; i++) hesapListe.push(await hesaplar.yeni("yuk"));
  // Her 5 sanal oyuncuya bir masa; masanın DM'i ilk hesap.
  const masaSayisi = Math.max(1, Math.ceil(vu / 5)), masalar = [];
  const kurucu = await baglan(H.url, hesapListe[0]);
  for (let i = 0; i < masaSayisi; i++) {
    const gid = "g-yuk" + Date.now().toString(36) + i;
    const uyeler = {}; for (let j = 0; j < 5; j++) { const h = hesapListe[(i * 5 + j) % hesapListe.length]; if (h.userId !== hesapListe[0].userId) uyeler[h.userId] = { joined: Date.now(), charId: null }; }
    await kurucu.call("set", { path: "games/" + gid, data: { id: gid, name: `Yük testi masası ${i + 1}`, desc: "Otomatik yük testi; test bitince silinir.", open: false, system: "dnd5e", createdBy: kurucu.uid, created: Date.now(), dms: { [kurucu.uid]: true }, players: uyeler, pending: {} } });
    masalar.push(gid);
  }
  console.log(`${masaSayisi} masa hazır.`);

  const basla = performance.now(), bitis = basla + sure * 1000;
  let durdur = false; process.once("SIGINT", () => { console.log("\nDurduruluyor…"); durdur = true; });
  const aktif = new Set();

  async function sanalOyuncu(i) {
    const hesap = hesapListe[i % hesapListe.length], gid = masalar[Math.floor(i / 5) % masalar.length];
    const b = await O.olc("baglan+giris", () => baglan(H.url, hesap, { zamanAsimi: 20000 }));
    if (!b) { O.baglantiHata++; return; }
    aktif.add(b);
    b.kapandi.then(r => { if (!durdur && performance.now() < bitis) O.kopma++; aktif.delete(b); });
    b.olay(m => {
      O.olay++;
      if (m.ev === "snap" && m.changes && !m.initial) for (const ch of m.changes) {
        const t = ch.data && typeof ch.data.text === "string" && /^yk:(\d+(\.\d+)?)/.exec(ch.data.text);
        if (t && ch.data.by !== b.uid) O.yayilma.push(Date.now() - +t[1]);
      }
    });
    await O.olc("abone-ol", () => Promise.all([b.call("sub", { sid: "z", kind: "col", path: `games/${gid}/rolls` }), b.call("sub", { sid: "s", kind: "col", path: `chat/${gid}` }), b.call("presence", { data: { g: gid, v: "map" } })]));
    let sohbetSon = 0;
    while (!durdur && performance.now() < bitis && b.ws.readyState === 1) {
      await bekle((1000 / hiz) * (0.5 + Math.random()));
      if (durdur || performance.now() >= bitis) break;
      const r = Math.random();
      if (r < 0.28) {
        const id = "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), zar = 1 + Math.floor(Math.random() * 20);
        await O.olc("zar-at", () => b.call("set", { path: `games/${gid}/rolls/${id}`, data: { id, t: Date.now(), by: b.uid, label: "d20", expr: "1d20", total: zar, detail: `1d20[${zar}]` } }));
      } else if (r < 0.45 && Date.now() - sohbetSon > 900) { // sunucunun sel koruması: 5 sn'de en çok 8 mesaj
        sohbetSon = Date.now();
        await O.olc("sohbet", () => b.call("chatSend", { game: gid, text: `yk:${Date.now()} yük testi mesajı ${i}` }));
      } else if (r < 0.7) {
        await O.olc("imlec", () => b.call("presence", { data: { cur: { x: Math.random() * 1000 | 0, y: Math.random() * 800 | 0 } } }));
      } else if (r < 0.85) {
        await O.olc("oyun-oku", () => b.call("get", { path: "games/" + gid }));
      } else if (r < 0.95) {
        await O.olc("lobi-sorgu", () => b.call("query", { path: "games", limit: 50 }));
      } else {
        await O.olc("http-sayfa", async () => { const x = await istek(H.url, "/", { basliklar: { "Accept-Encoding": "br, gzip" } }); if (x.durum !== 200) throw Object.assign(new Error("HTTP " + x.durum), { code: "http_" + x.durum }); });
        await O.olc("http-api-info", async () => { const x = await istek(H.url, "/api/info"); if (x.durum !== 200) throw Object.assign(new Error("HTTP " + x.durum), { code: "http_" + x.durum }); });
      }
    }
    await b.kapat();
  }

  // Sanal oyuncular artış süresine yayılarak başlar; her 5 sn'de bir ara rapor.
  const isler = [];
  const aralik = setInterval(() => {
    const p = O.pencere; O.pencere = { n: 0, hata: 0, sure: [] };
    const gecen = (performance.now() - basla) / 1000, sn = olcer && olcer();
    if (sn) sunucuSeri.push({ t: Math.round(gecen), ...sn });
    const satir = { t: Math.round(gecen), vu: aktif.size, islemSn: +(p.n / 5).toFixed(1), p95: Math.round(yuzdelik(p.sure, 95)), hata: p.hata, ...(sn || {}) };
    O.seri.push(satir);
    console.log(`  ${String(satir.t).padStart(4)} sn · ${String(satir.vu).padStart(4)} bağlı · ${String(satir.islemSn).padStart(6)} işlem/sn · p95 ${ms(satir.p95).padStart(8)} · hata ${satir.hata}${sn ? ` · sunucu ${sn.rssMb} MB, işlemci %${sn.cpu}` : ""}`);
  }, 5000);
  for (let i = 0; i < vu && !durdur; i++) {
    isler.push(sanalOyuncu(i).catch(e => { O.kaydet("sanal-oyuncu", 0, e.message); }));
    if (artis > 0) await bekle((artis * 1000) / vu);
  }
  await Promise.all(isler);
  clearInterval(aralik);
  const toplamSure = (performance.now() - basla) / 1000;

  // Temizlik: test masaları, zarları ve sohbetleri silinir.
  try {
    for (const gid of masalar) {
      const z = await kurucu.call("query", { path: `games/${gid}/rolls`, limit: 100000 }).catch(() => []);
      for (const d of z || []) await kurucu.call("delete", { path: `games/${gid}/rolls/${d.id}` }).catch(() => {});
      await kurucu.call("chatClear", { game: gid }).catch(() => {});
      await kurucu.call("delete", { path: "games/" + gid }).catch(() => {});
    }
  } catch (e) {}
  await kurucu.kapat(); await hesaplar.kapat();

  // Özet
  const islemler = [...O.islem.entries()].map(([ad, s]) => ({ ad, n: s.n, hata: s.hata, p50: Math.round(yuzdelik(s.sure, 50)), p95: Math.round(yuzdelik(s.sure, 95)), p99: Math.round(yuzdelik(s.sure, 99)), max: Math.round(Math.max(0, ...s.sure)) }));
  const toplamN = islemler.reduce((a, x) => a + x.n, 0), toplamHata = islemler.reduce((a, x) => a + x.hata, 0);
  const tumSureler = [...O.islem.values()].flatMap(s => s.sure);
  const ozet = {
    profil: profilAd, hedef: H.url, tarih: new Date().toISOString(), vu, sure: Math.round(toplamSure), hiz,
    islemSayisi: toplamN, islemSn: +(toplamN / toplamSure).toFixed(1), hataOrani: +((toplamHata / Math.max(1, toplamN)) * 100).toFixed(2),
    p50: Math.round(yuzdelik(tumSureler, 50)), p95: Math.round(yuzdelik(tumSureler, 95)), p99: Math.round(yuzdelik(tumSureler, 99)),
    yayilmaP50: Math.round(yuzdelik(O.yayilma, 50)), yayilmaP95: Math.round(yuzdelik(O.yayilma, 95)), alinanOlay: O.olay,
    baglantiHatasi: O.baglantiHata, beklenmedikKopma: O.kopma,
    sunucuEnCokBellekMb: sunucuSeri.length ? Math.max(...sunucuSeri.map(x => x.rssMb)) : null,
    sunucuIlkBellekMb: sunucuSeri.length ? sunucuSeri[0].rssMb : null,
    sunucuEnCokIslemci: sunucuSeri.length ? Math.max(...sunucuSeri.map(x => x.cpu)) : null,
    islemler, hatalar: Object.fromEntries([...O.hatalar.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)), seri: O.seri, uyarilar,
    esik: { p95: esikP95, hataYuzde: esikHata },
  };
  ozet.basarili = ozet.p95 <= esikP95 && ozet.hataOrani <= esikHata && ozet.baglantiHatasi === 0;
  if (H.kendi && !ozet.basarili) ozet.sunucuGunlugu = H.gunluk().split("\n").slice(-40).join("\n");
  await H.kapat();

  console.log("\nİşlem              sayı   hata     p50      p95      p99      en çok");
  for (const x of islemler) console.log(`${x.ad.padEnd(16)} ${String(x.n).padStart(6)} ${String(x.hata).padStart(6)} ${ms(x.p50).padStart(8)} ${ms(x.p95).padStart(8)} ${ms(x.p99).padStart(8)} ${ms(x.max).padStart(10)}`);
  console.log(`\nToplam ${toplamN} işlem, saniyede ${ozet.islemSn}; hata oranı %${ozet.hataOrani}; p95 ${ms(ozet.p95)}.`);
  console.log(`Mesajın öteki oyunculara ulaşması: ortanca ${ms(ozet.yayilmaP50)}, p95 ${ms(ozet.yayilmaP95)} (${O.yayilma.length} ölçüm).`);
  if (ozet.sunucuEnCokBellekMb != null) console.log(`Sunucu belleği: başta ${ozet.sunucuIlkBellekMb} MB, en çok ${ozet.sunucuEnCokBellekMb} MB; işlemci en çok %${ozet.sunucuEnCokIslemci} (tek çekirdek = %100).`);
  if (O.baglantiHata || O.kopma) console.log(`Bağlanamayan: ${O.baglantiHata}, test sürerken kopan: ${O.kopma}.`);
  if (Object.keys(ozet.hatalar).length) { console.log("En sık hatalar:"); for (const [k, n] of Object.entries(ozet.hatalar)) console.log(`  ${n} × ${k}`); }
  console.log(ozet.basarili ? `\nSONUÇ: GEÇTİ (p95 ≤ ${esikP95} ms, hata ≤ %${esikHata})` : `\nSONUÇ: KALDI (eşik: p95 ≤ ${esikP95} ms, hata ≤ %${esikHata}, bağlantı hatası 0)`);

  const klasor = path.resolve(__dirname, "..", "raporlar"); fs.mkdirSync(klasor, { recursive: true });
  const ad = `yuk-${profilAd}-${ozet.tarih.slice(0, 19).replace(/[:T]/g, "-")}`;
  fs.writeFileSync(path.join(klasor, ad + ".json"), JSON.stringify(ozet, null, 2));
  fs.writeFileSync(path.join(klasor, ad + ".html"), require("./rapor").html(ozet));
  console.log(`Rapor: raporlar/${ad}.html (ve .json)`);
  process.exitCode = ozet.basarili ? 0 : 1;
}

main().catch(e => { console.error("\nYük testi çalışmadı: " + (e.message || e)); process.exit(2); });
