// Sunucuyla tarayıcısız konuşan küçük istemci: HTTP istekleri ve WebSocket (/ws) işlemleri.
// Hem uçtan uca testlerin hazırlığında (hesap açma, oyun kurma) hem yük ve güvenlik testlerinde kullanılır.
const WebSocket = require("ws");
const { YONETICI, evet } = require("./hedef");

async function istek(taban, yol, { method = "GET", govde, basliklar = {}, ham = false } = {}) {
  const r = await fetch(taban + yol, { method, headers: basliklar, body: govde == null ? undefined : (typeof govde === "string" || Buffer.isBuffer(govde) ? govde : JSON.stringify(govde)), redirect: "manual" });
  const metin = await r.text();
  let json = null; try { json = JSON.parse(metin); } catch (e) {}
  return { durum: r.status, basliklar: r.headers, metin, json, ...(ham ? { r } : {}) };
}
const post = (taban, yol, govde, basliklar) => istek(taban, yol, { method: "POST", govde, basliklar });

// Tek bir WebSocket bağlantısı. call() bir istek gönderir ve cevabını bekler; olaylar (ev) dinlenebilir.
class Baglanti {
  constructor(taban, { zamanAsimi = 15000 } = {}) {
    this.ws = new WebSocket(taban.replace(/^http/, "ws") + "/ws");
    this.n = 0; this.bekleyen = new Map(); this.dinleyiciler = new Set(); this.zamanAsimi = zamanAsimi;
    this.acildi = new Promise((res, rej) => { this.ws.once("open", res); this.ws.once("error", rej); });
    this.kapandi = new Promise(res => this.ws.once("close", (kod, neden) => res({ kod, neden: String(neden || "") })));
    this.ws.on("error", () => {});
    this.ws.on("message", ham => {
      let m; try { m = JSON.parse(ham); } catch (e) { return; }
      if (m.ev) { for (const f of this.dinleyiciler) f(m); return; }
      const w = this.bekleyen.get(m.re); if (!w) return;
      this.bekleyen.delete(m.re); clearTimeout(w.t);
      m.error ? w.rej(Object.assign(new Error(m.error.message || m.error.code), { code: m.error.code })) : w.res(m.result);
    });
    this.ws.on("close", () => { for (const w of this.bekleyen.values()) { clearTimeout(w.t); w.rej(Object.assign(new Error("Bağlantı kapandı"), { code: "kapandi" })); } this.bekleyen.clear(); });
  }
  call(op, arg = {}) {
    if (this.ws.readyState !== 1) return Promise.reject(Object.assign(new Error("Bağlantı açık değil"), { code: "kapandi" }));
    return new Promise((res, rej) => {
      const id = ++this.n;
      const t = setTimeout(() => { this.bekleyen.delete(id); rej(Object.assign(new Error(`${op}: ${this.zamanAsimi} ms içinde cevap gelmedi`), { code: "zaman_asimi" })); }, this.zamanAsimi);
      this.bekleyen.set(id, { res, rej, t });
      this.ws.send(JSON.stringify({ id, op, ...arg }));
    });
  }
  gonderHam(veri) { this.ws.send(veri); }
  olay(f) { this.dinleyiciler.add(f); return () => this.dinleyiciler.delete(f); }
  kapat() { try { this.ws.close(); } catch (e) {} return this.kapandi; }
}

// Açılmış ve hello ile girmiş bir bağlantı.
async function baglan(taban, hesap, ek = {}) {
  const b = new Baglanti(taban, ek);
  await b.acildi;
  b.hello = await b.call("hello", hesap.ownerKey ? { ownerKey: hesap.ownerKey, name: "Sahip" } : { userId: hesap.userId, secret: hesap.secret });
  b.uid = b.hello.me.id;
  return b;
}

// Test hesapları.
// Yerel/Docker: testlerin admin hesabı (ZM_ADMIN) bir kez açılır, öteki hesapları o açar (hesapAc). Böylece
// "insan mısın?" resmine ve adres başına kayıt sınırına takılmadan istenildiği kadar hesap açılır.
// Canlı sunucu: hesap açılmaz; ZM_TEST_HESAPLARI="ad1:şifre1,ad2:şifre2" ile önceden açılmış hesaplar kullanılır.
class Hesaplar {
  constructor(hedef) { this.hedef = hedef; this.taban = hedef.url; this.sayac = 0; this.onek = "t" + Date.now().toString(36).slice(-5); }
  hazirHesaplar() {
    return String(process.env.ZM_TEST_HESAPLARI || "").split(",").map(s => s.trim()).filter(Boolean).map(s => { const i = s.indexOf(":"); return { ad: s.slice(0, i), sifre: s.slice(i + 1) }; });
  }
  get acabilir() { return !this.hedef.canli; }
  async giris(ad, sifre) {
    const r = await post(this.taban, "/api/hesap/giris", { kullanici: ad, sifre });
    if (r.durum !== 200) throw new Error(`${ad} giriş yapamadı: ${r.durum} ${r.metin}`);
    return { ad, sifre, userId: r.json.userId, secret: r.json.secret };
  }
  async yonetici() {
    if (this._yon) return this._yon;
    if (this.hedef.canli) throw new Error("Canlı sunucuda testler admin hesabı açmaz");
    let r = await post(this.taban, "/api/hesap/kayit", { kullanici: YONETICI.ad, sifre: YONETICI.sifre });
    if (r.durum === 409 || r.durum === 400 && /insan/.test(r.json && r.json.code)) r = null; // zaten var
    else if (r.durum !== 200) throw new Error(`Test admini açılamadı: ${r.durum} ${r.metin}`);
    this._yon = r ? { ad: YONETICI.ad, sifre: YONETICI.sifre, userId: r.json.userId, secret: r.json.secret } : await this.giris(YONETICI.ad, YONETICI.sifre);
    return this._yon;
  }
  // Yeni bir test hesabı ({ad, sifre, userId, secret}); rol: "tester" | "admin" | null
  async yeni(etiket = "k", rol = null) {
    if (!this.acabilir) {
      const l = this.hazirHesaplar(), h = l[this.sayac++];
      if (!h) return null; // çağıran test atlanır
      return this.giris(h.ad, h.sifre);
    }
    if (!this._yb) this._yb = await baglan(this.taban, await this.yonetici());
    const ad = (etiket.replace(/[^a-z0-9]/gi, "").slice(0, 6) + "_" + this.onek + (++this.sayac)).slice(0, 20);
    const sifre = "test-sifre-" + Math.random().toString(36).slice(2, 10);
    await this._yb.call("hesapAc", { kullanici: ad, sifre, rol });
    return this.giris(ad, sifre);
  }
  async kapat() { if (this._yb) await this._yb.kapat(); }
}

module.exports = { istek, post, Baglanti, baglan, Hesaplar, evet };
