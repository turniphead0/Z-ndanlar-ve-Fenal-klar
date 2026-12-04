/* Kampanya takvimi (/takvim?oyun=<oyun>).
   - Her oyuncu ve DM kendi uygun saatlerini haftalık ızgarada işaretler (Uygunum / Belki / Sil, sürükleyerek boyanır).
   - "Ortak görünüm" herkesin uygunluğunu üst üste koyar; en çok kişinin uygun olduğu saat blokları listelenir.
   - DM bir saati seçip oturum planlar (istersen haftalık tekrar); herkes "Geliyorum / Belki / Gelemem" der.
   - Oturum kişinin kendi takvimine .ics ya da Google Takvim bağlantısıyla eklenir.
   Saatler bu tarayıcının saat diliminde gösterilir. Sunucu tarafı: server/takvim.js. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const Y = window.zmTakvimYardim, Z = window.zmSunucu;
  const { SAAT, GUN, DK, esc } = Y;
  const TELEFON = /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent);
  const q = new URLSearchParams(location.search);
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

  const st = {
    gid: q.get("oyun") || "", v: null, hata: null,
    sekme: q.get("g") === "ortak" ? "ortak" : "ben", hafta: Y.haftaBasi(Date.now()), firca: "uygun", tumSaat: LS.get("zm-takvim-tum") === "1",
    uygun: new Set(), belki: new Set(), kayit: "", secili: null, form: null, blok: 3, gecmisAcik: false,
  };
  const ILK_SAAT = 8;
  const SURELER = [60, 90, 120, 150, 180, 210, 240, 300, 360];

  function tost(t) { const el = $("#tost"); el.textContent = t; el.hidden = false; clearTimeout(tost.t); tost.t = setTimeout(() => (el.hidden = true), 3000); }
  const cagir = (op, a) => Z.call(op, { game: st.gid, tz: Y.tz(), ...a }).catch(e => { tost((e && e.message) || "Bir şey ters gitti"); throw e; });
  const harf = s => esc(String(s || "?").trim().charAt(0).toLocaleUpperCase("tr"));
  const av = k => `<span class="av k" style="--av:${esc(k.renk || "#7f8c8d")}" aria-hidden="true" data-noi18n>${k.foto ? `<img src="${esc(k.foto)}" alt="" loading="lazy">` : harf(k.ad)}</span>`;
  const kisiA = k => (Z.kisiHtml ? Z.kisiHtml(k.id, k.ad) : esc(k.ad));
  const masaAdresi = () => (TELEFON ? "/?mobil=1#" : "/#") + encodeURIComponent(st.gid);
  function onayli(btn, fn) {
    if (btn.dataset.onay === "1") { btn.dataset.onay = ""; fn(); return; }
    const eski = btn.textContent; btn.dataset.onay = "1"; btn.textContent = "Emin misin?";
    setTimeout(() => { if (btn.isConnected && btn.dataset.onay === "1") { btn.dataset.onay = ""; btn.textContent = eski; } }, 3000);
  }

  /* ---------------- Geri ---------------- */
  $("#geri").addEventListener("click", () => {
    let ayni = false; try { ayni = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (e) {}
    if (ayni && history.length > 1) history.back(); else location.href = "/profil#takvim";
  });

  /* ---------------- Uygunluk hesapları ---------------- */
  const simdiSlot = () => Math.floor(Date.now() / SAAT);
  // Kişinin bir saatteki değeri: uygun 1, belki 0.5, yok 0. Kendi değerim yerel (kaydedilmemiş olabilir).
  const kumeler = () => st.v.kisiler.map(k => k.id === st.v.ben ? { k, u: st.uygun, b: st.belki } : { k, u: new Set(k.uygun), b: new Set(k.belki) });
  function saatDurumu(s, K) {
    const uygun = [], belki = [], yok = [];
    for (const x of K) (x.u.has(s) ? uygun : x.b.has(s) ? belki : yok).push(x.k);
    return { uygun, belki, yok, puan: uygun.length + belki.length / 2 };
  }
  // En çok kişinin uygun olduğu, birbiriyle çakışmayan saat blokları (önümüzdeki 4 hafta).
  function enIyiler(L) {
    const K = kumeler(), n = K.length, bas = simdiSlot() + 1, bit = bas + 28 * 24, sonuc = [];
    if (!n) return [];
    // Zaten oturum olan saatler önerilmez.
    const dolu = new Set(); for (const o of st.v.oturumlar) for (let s = Math.floor(o.bas / SAAT); s * SAAT < o.bas + o.sure * DK; s++) dolu.add(s);
    for (let s = bas; s + L <= bit; s++) {
      let bos = true; for (let i = 0; i < L; i++) if (dolu.has(s + i)) { bos = false; break; }
      if (!bos) continue;
      let puan = 0, tam = 0; const eksik = [];
      for (const x of K) {
        let v = 1;
        for (let i = 0; i < L && v > 0; i++) v = Math.min(v, x.u.has(s + i) ? 1 : x.b.has(s + i) ? 0.5 : 0);
        puan += v; if (v === 1) tam++; else eksik.push({ k: x.k, belki: v === 0.5 });
      }
      if (puan >= Math.max(1, n / 2)) sonuc.push({ s, puan, tam, eksik });
    }
    sonuc.sort((a, b) => b.puan - a.puan || a.s - b.s);
    const secilen = [];
    for (const x of sonuc) { if (secilen.some(y => Math.abs(y.s - x.s) < L)) continue; secilen.push(x); if (secilen.length >= 5) break; }
    return secilen;
  }

  /* ---------------- Çizim ---------------- */
  function basHtml() {
    const v = st.v;
    return `<section class="tk-bas">
      <div><p class="tk-ust">📅 Kampanya takvimi</p><h1 data-noi18n>${esc(v.oyun.ad)}</h1>
        <p class="ipucu">Saatler senin saat diliminde: <b data-noi18n>${esc(Y.tz())}</b>${v.dm ? " · Bu kampanyanın DM'isin." : ""}</p></div>
      <div class="dugmeler"><a class="btn" href="${masaAdresi()}">🎲 Masaya git</a><a class="btn" href="/profil#takvim">Takvimim</a></div>
    </section>`;
  }

  const CEVAP = { evet: "Geliyorum", belki: "Belki", hayir: "Gelemem" };
  function oturumKart(o) {
    const v = st.v, bit = o.bas + o.sure * DK, simdi = Date.now(), gecmis = bit < simdi, suruyor = o.bas <= simdi && !gecmis;
    const say = { evet: [], belki: [], hayir: [], yok: [] };
    for (const k of v.kisiler) say[o.katilim[k.id] || "yok"].push(k);
    const liste = (ad, l, cls) => l.length ? `<span class="tk-kim ${cls}"><b>${ad}</b>: ${l.map(kisiA).join(", ")}</span>` : "";
    return `<li class="tk-oturum${gecmis ? " gecmis" : ""}${suruyor ? " simdi" : ""}">
      <div class="tk-tarih" aria-hidden="true"><b class="num">${new Date(o.bas).getDate()}</b><span>${esc(new Date(o.bas).toLocaleDateString(Y.yerel(), { month: "short" }))}</span></div>
      <div class="tk-ic">
        <p class="tk-ad">${o.baslik ? `<span data-noi18n>${esc(o.baslik)}</span>` : "Oturum"}${suruyor ? ` <span class="rozet vurgu">Şu an</span>` : gecmis ? "" : ` <span class="rozet">${esc(Y.kalan(o.bas))}</span>`}</p>
        <p class="tk-saat"><span data-noi18n>${esc(Y.ne(o.bas))}–${esc(Y.saatStr(bit))}</span> · <span data-noi18n>${esc(Y.sureStr(o.sure))}</span></p>
        ${o.not ? `<p class="tk-not" data-noi18n>${esc(o.not)}</p>` : ""}
        <p class="tk-kimler">${liste("Geliyor", say.evet, "e")}${liste("Belki", say.belki, "b")}${liste("Gelemiyor", say.hayir, "h")}${liste("Yanıt vermedi", say.yok, "y")}</p>
        ${gecmis ? "" : `<div class="tk-cevap" role="group" aria-label="Katılım">${Object.entries(CEVAP).map(([c, ad]) => `<button type="button" class="cip ${c}" data-a="katil" data-o="${esc(o.id)}" data-c="${c}" aria-pressed="${o.benim === c}">${ad}</button>`).join("")}</div>
        <div class="dugmeler tk-ek"><button type="button" class="btn sm" data-a="ics" data-o="${esc(o.id)}">Takvimime ekle (.ics)</button><a class="btn sm" target="_blank" rel="noopener" href="${esc(Y.google(olayOf(o)))}">Google Takvim</a>
          ${v.dm ? `<button type="button" class="btn sm" data-a="duzenle" data-o="${esc(o.id)}">Düzenle</button><button type="button" class="btn sm kotu" data-a="iptal" data-o="${esc(o.id)}">İptal et</button>` : ""}</div>`}
      </div></li>`;
  }
  const olayOf = o => ({ id: o.id, bas: o.bas, sure: o.sure, baslik: (o.baslik ? o.baslik + " · " : "") + st.v.oyun.ad, aciklama: o.not || "", url: location.origin + "/takvim?oyun=" + encodeURIComponent(st.gid) });

  function oturumlarHtml() {
    const v = st.v, simdi = Date.now();
    const gelecek = v.oturumlar.filter(o => o.bas + o.sure * DK >= simdi), gecmis = v.oturumlar.filter(o => o.bas + o.sure * DK < simdi).reverse();
    return `<section class="kutu tk-bolum">
      <div class="tk-bbas"><h2>Oturumlar</h2>${v.dm && !st.form ? `<button type="button" class="btn pri" data-a="yeni">+ Oturum planla</button>` : ""}</div>
      ${st.form ? formHtml() : ""}
      ${gelecek.length ? `<ul class="tk-oturumlar">${gelecek.map(oturumKart).join("")}</ul>`
        : `<p class="ipucu">${v.dm ? "Henüz planlanmış bir oturum yok. Aşağıdaki ortak görünümde herkesin uygun olduğu saati bulup oturum planlayabilirsin." : "Henüz planlanmış bir oturum yok. Uygun saatlerini işaretlersen DM herkese uyan saati daha kolay bulur."}</p>`}
      ${gecmis.length ? `<button type="button" class="btn sm tk-gecmisbtn" data-a="gecmis" aria-expanded="${st.gecmisAcik}">Geçmiş oturumlar (${gecmis.length})</button>${st.gecmisAcik ? `<ul class="tk-oturumlar">${gecmis.map(oturumKart).join("")}</ul>` : ""}` : ""}
    </section>`;
  }

  function formHtml() {
    const f = st.form, d = new Date(f.bas);
    const tarih = `${d.getFullYear()}-${Y.p2(d.getMonth() + 1)}-${Y.p2(d.getDate())}`, saat = `${Y.p2(d.getHours())}:${Y.p2(d.getMinutes())}`;
    const sureler = SURELER.includes(f.sure) ? SURELER : [...SURELER, f.sure].sort((a, b) => a - b);
    return `<form class="tk-form" id="otform">
      <h3>${f.id ? "Oturumu düzenle" : "Yeni oturum"}</h3>
      <div class="tk-alanlar">
        <label>Tarih<input class="f" type="date" name="tarih" required value="${tarih}"></label>
        <label>Başlangıç<input class="f" type="time" name="saat" required value="${saat}" step="900"></label>
        <label>Süre<select class="f" name="sure">${sureler.map(s => `<option value="${s}"${s === f.sure ? " selected" : ""}>${esc(Y.sureStr(s))}</option>`).join("")}</select></label>
        ${f.id ? "" : `<label>Tekrar<select class="f" name="tekrar"><option value="0">Yalnızca bir kez</option>${[2, 3, 4, 6, 8, 12].map(n => `<option value="${n - 1}">${n} hafta, her hafta</option>`).join("")}</select></label>`}
      </div>
      <label>Başlık (isteğe bağlı)<input class="f" name="baslik" maxlength="80" placeholder="ör. 3. bölüm: Kuzey geçidi" value="${esc(f.baslik || "")}"></label>
      <label>Not (isteğe bağlı)<textarea class="f" name="not" maxlength="500" rows="2" placeholder="Karakter kağıtlarınızı güncelleyin, yarım saat erken başlıyoruz…">${esc(f.not || "")}</textarea></label>
      <p class="ipucu">Kaydedince oyunculara bildirim gider; oturumdan bir gün ve bir saat önce de hatırlatılır.</p>
      <div class="dugmeler"><button class="btn pri">${f.id ? "Kaydet" : "Planla ve haber ver"}</button><button type="button" class="btn" data-a="formkapat">Vazgeç</button></div>
    </form>`;
  }

  function haftaNav() {
    const b = st.hafta, s = Y.gunEkle(b, 6), bu = Y.haftaBasi(Date.now());
    const geri = b > bu, ileri = b < Y.gunEkle(bu, 7 * 16);
    const ad = `${b.toLocaleDateString(Y.yerel(), { day: "numeric", month: "short" })} – ${s.toLocaleDateString(Y.yerel(), { day: "numeric", month: "short" })}`;
    return `<div class="tk-hafta"><button type="button" class="btn sm" data-a="hgeri" ${geri ? "" : "disabled"} aria-label="Önceki hafta">‹</button>
      <b data-noi18n>${esc(ad)}</b>${b.getTime() === bu.getTime() ? ` <span class="rozet">Bu hafta</span>` : `<button type="button" class="btn sm" data-a="hbugun">Bu hafta</button>`}
      <button type="button" class="btn sm" data-a="hileri" ${ileri ? "" : "disabled"} aria-label="Sonraki hafta">›</button></div>`;
  }

  function izgaraHtml() {
    const ben = st.sekme === "ben", b = st.hafta, K = ben ? null : kumeler(), n = st.v.kisiler.length, simdi = simdiSlot();
    const gunler = [0, 1, 2, 3, 4, 5, 6].map(i => Y.gunEkle(b, i)), bugun = new Date();
    const saatler = []; for (let h = st.tumSaat ? 0 : ILK_SAAT; h < 24; h++) saatler.push(h);
    // Oturum olan saatler ızgarada işaretlenir.
    const oturumSaat = new Map();
    for (const o of st.v.oturumlar) for (let s = Math.floor(o.bas / SAAT); s * SAAT < o.bas + o.sure * DK; s++) oturumSaat.set(s, o);
    let h = `<div class="tk-izgara${ben ? " boya" : ""}" role="grid" aria-label="${ben ? "Uygun saatlerim" : "Ortak uygunluk"}"><div class="tk-kose"></div>`;
    h += gunler.map(g => `<div class="tk-gun${Y.ayniGun(g, bugun) ? " bugun" : ""}" role="columnheader"><span>${esc(Y.kisaGun(g))}</span><b class="num">${g.getDate()}</b></div>`).join("");
    for (const saat of saatler) {
      h += `<div class="tk-saatad num" role="rowheader">${Y.p2(saat)}:00</div>`;
      for (const g of gunler) {
        const s = Y.slot(g, saat), gecmis = s < simdi, o = oturumSaat.get(s);
        const etiket = `${Y.tarihStr(s * SAAT, { weekday: "long", day: "numeric", month: "long" })} ${Y.p2(saat)}:00`;
        if (ben) {
          const c = st.uygun.has(s) ? "u" : st.belki.has(s) ? "b" : "";
          h += `<button type="button" class="hc ${c}${gecmis ? " gecmis" : ""}${o ? " ot" : ""}" data-s="${s}" ${gecmis ? "disabled" : ""} aria-label="${esc(etiket)}${c === "u" ? ", uygun" : c === "b" ? ", belki" : ""}" data-noi18n></button>`;
        } else {
          const d = saatDurumu(s, K), oran = n ? d.puan / n : 0;
          h += `<button type="button" class="hc ortak${gecmis ? " gecmis" : ""}${d.uygun.length === n && n ? " tam" : ""}${st.secili === s ? " secili" : ""}${o ? " ot" : ""}" data-s="${s}" style="--o:${oran.toFixed(3)}" aria-label="${esc(etiket)}: ${d.uygun.length}/${n}" data-noi18n>${d.puan ? `<span class="num">${d.uygun.length}${d.belki.length ? "+" + d.belki.length : ""}</span>` : ""}</button>`;
        }
      }
    }
    return h + `</div>`;
  }

  function seciliHtml() {
    const s = st.secili; if (s == null || st.sekme !== "ortak") return "";
    const d = saatDurumu(s, kumeler()), ms = s * SAAT;
    const satir = (ad, l, cls) => l.length ? `<p class="tk-kim ${cls}"><b>${ad}</b> <span class="num">(${l.length})</span>: ${l.map(kisiA).join(", ")}</p>` : "";
    return `<div class="tk-secili kutu"><h3 data-noi18n>${esc(Y.tarihStr(ms))} ${esc(Y.saatStr(ms))}</h3>
      ${satir("Uygun", d.uygun, "e")}${satir("Belki", d.belki, "b")}${satir("Uygun değil ya da işaretlemedi", d.yok, "y")}
      ${st.v.dm && s >= simdiSlot() ? `<div class="dugmeler"><button type="button" class="btn pri" data-a="buradan" data-s="${s}">Bu saatte oturum planla</button></div>` : ""}</div>`;
  }

  function enIyiHtml() {
    const l = enIyiler(st.blok), n = st.v.kisiler.length;
    const sec = `<select class="f tk-blok" data-a="blok" aria-label="Oturum uzunluğu">${[1, 2, 3, 4, 5, 6].map(x => `<option value="${x}"${x === st.blok ? " selected" : ""}>${x} saat</option>`).join("")}</select>`;
    return `<div class="tk-eniyi"><div class="tk-bbas"><h3>En uygun saatler</h3><label class="tk-satir">Oturum uzunluğu ${sec}</label></div>
      ${l.length ? `<ol>${l.map(x => `<li><button type="button" class="tk-aday" data-a="aday" data-s="${x.s}">
          <b data-noi18n>${esc(Y.ne(x.s * SAAT))}–${esc(Y.saatStr((x.s + st.blok) * SAAT))}</b>
          <span class="rozet${x.tam === n ? " vurgu" : ""}">${x.tam}/${n} kişi uygun</span>
          ${x.eksik.length ? `<small>Eksik: <span data-noi18n>${x.eksik.map(e => esc(e.k.ad) + (e.belki ? " (?)" : "")).join(", ")}</span></small>` : `<small>Herkes uygun</small>`}</button></li>`).join("")}</ol>`
        : `<p class="ipucu">Önümüzdeki 4 haftada grubun en az yarısının uygun olduğu bir ${st.blok} saatlik blok yok. Herkes uygun saatlerini işaretledikçe burada öneriler belirir.</p>`}</div>`;
  }

  function kisilerHtml() {
    return `<ul class="tk-uyeler">${st.v.kisiler.map(k => {
      const isaretli = k.id === st.v.ben ? st.uygun.size + st.belki.size > 0 : k.uygun.length + k.belki.length > 0;
      return `<li>${av(k)}<span class="ad">${kisiA(k)}${k.rol === "dm" ? ` <small class="rozet altin">DM</small>` : ""}</span><span class="tk-durum ${isaretli ? "e" : ""}">${isaretli ? "İşaretledi" : "Henüz işaretlemedi"}</span></li>`;
    }).join("")}</ul>`;
  }

  function uygunlukHtml() {
    const ben = st.sekme === "ben";
    const firca = (k, ad) => `<button type="button" class="cip firca ${k}" data-a="firca" data-k="${k}" aria-pressed="${st.firca === k}">${ad}</button>`;
    return `<section class="kutu tk-bolum" id="uygunluk">
      <div class="tk-bbas"><h2>Uygun saatler</h2>
        <div class="sekme-dug" role="tablist"><button type="button" role="tab" data-a="sekme" data-k="ben" aria-selected="${ben}">Benim saatlerim</button><button type="button" role="tab" data-a="sekme" data-k="ortak" aria-selected="${!ben}">Ortak görünüm</button></div></div>
      ${ben ? `<p class="ipucu">Oynayabileceğin saatlere dokun ya da parmağını/fareni sürükle. Değişiklikler kendiliğinden kaydedilir. <span class="tk-kayit" id="kayit">${esc(st.kayit)}</span></p>
        <div class="tk-araclar"><div class="cipler">${firca("uygun", "✓ Uygunum")}${firca("belki", "? Belki")}${firca("sil", "Sil")}</div>
          <div class="dugmeler"><button type="button" class="btn sm" data-a="kopyala">Bu haftayı sonraki 4 haftaya kopyala</button><button type="button" class="btn sm" data-a="temizle">Bu haftayı temizle</button></div></div>`
        : `<p class="ipucu">Koyu kareler daha çok kişinin uygun olduğu saatler. Sayı uygun kişileri, "+" belki diyenleri gösterir. Bir saate dokununca kimin uygun olduğu görünür.</p>`}
      <div class="tk-ust-satir">${haftaNav()}<label class="tk-satir"><input type="checkbox" data-a="tumsaat"${st.tumSaat ? " checked" : ""}> Gece saatlerini de göster</label></div>
      <div class="tk-kaydir">${izgaraHtml()}</div>
      <p class="tk-lejant">${ben ? `<span><i class="u"></i>Uygunum</span><span><i class="b"></i>Belki</span>` : `<span><i class="o1"></i>Az kişi</span><span><i class="o2"></i>Çok kişi</span><span><i class="tam"></i>Herkes</span>`}<span><i class="ot"></i>Planlı oturum</span></p>
      ${ben ? "" : seciliHtml() + enIyiHtml()}
      <h3 class="tk-ara">Grup</h3>${kisilerHtml()}
    </section>`;
  }

  function ciz() {
    const ana = $("#ana");
    if (!st.v) return;
    document.title = st.v.oyun.ad + " · Takvim · Zar Masası";
    const a = document.activeElement;
    // Form açıkken ve bir alana yazılıyorsa yalnızca uygunluk bölümü yenilenir.
    if (st.form && a && a.closest && a.closest("#otform")) { const u = $("#uygunluk"); if (u) u.outerHTML = uygunlukHtml(); return; }
    ana.innerHTML = basHtml() + oturumlarHtml() + uygunlukHtml();
  }

  /* ---------------- Kaydetme ---------------- */
  let kayitZamani = null, kaydediliyor = false, bekleyen = false;
  function kayitYaz(t) { st.kayit = t; const el = $("#kayit"); if (el) el.textContent = t; }
  function kaydetSonra() { kayitYaz("Kaydedilecek…"); clearTimeout(kayitZamani); kayitZamani = setTimeout(kaydet, 700); }
  async function kaydet() {
    if (kaydediliyor) { bekleyen = true; return; }
    kaydediliyor = true; kayitYaz("Kaydediliyor…");
    try {
      const r = await cagir("takvimUygunluk", { uygun: [...st.uygun], belki: [...st.belki] });
      const ben = st.v.kisiler.find(k => k.id === st.v.ben); if (ben) { ben.uygun = r.uygun; ben.belki = r.belki; }
      kayitYaz("✓ Kaydedildi");
    } catch (e) { kayitYaz("Kaydedilemedi, yeniden denenecek"); setTimeout(kaydetSonra, 5000); }
    finally { kaydediliyor = false; if (bekleyen) { bekleyen = false; kaydet(); } }
  }
  window.addEventListener("beforeunload", e => { if (kayitZamani && st.kayit === "Kaydedilecek…") { kaydet(); e.preventDefault(); } });

  /* ---------------- Boyama (fare ve dokunma) ---------------- */
  let boya = null; // { mod: "uygun"|"belki"|"sil", gorulen: Set }
  function hucreBoya(el) {
    if (!el || !el.dataset.s || el.disabled) return;
    const s = +el.dataset.s; if (boya.gorulen.has(s)) return; boya.gorulen.add(s);
    st.uygun.delete(s); st.belki.delete(s);
    if (boya.mod === "uygun") st.uygun.add(s); else if (boya.mod === "belki") st.belki.add(s);
    el.classList.toggle("u", boya.mod === "uygun"); el.classList.toggle("b", boya.mod === "belki");
  }
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest && e.target.closest(".tk-izgara.boya .hc"); if (!el || el.disabled || e.button > 0) return;
    e.preventDefault();
    const s = +el.dataset.s, f = st.firca;
    // Zaten o fırçanın renginde olan bir kareden başlanırsa sürükleme silgiye döner (dokun-aç / dokun-kapat).
    const mod = f !== "sil" && (f === "uygun" ? st.uygun.has(s) : st.belki.has(s)) ? "sil" : f;
    boya = { mod, gorulen: new Set() };
    hucreBoya(el);
  });
  document.addEventListener("pointermove", e => {
    if (!boya) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const h = el && el.closest && el.closest(".tk-izgara.boya .hc"); if (h) hucreBoya(h);
  });
  const boyaBitir = () => { if (!boya) return; boya = null; kaydetSonra(); const u = $(".tk-uyeler"); if (u) u.outerHTML = kisilerHtml(); };
  document.addEventListener("pointerup", boyaBitir);
  document.addEventListener("pointercancel", boyaBitir);
  // Klavye: boşluk / Enter ile kare değişir.
  document.addEventListener("keydown", e => {
    const el = e.target.closest && e.target.closest(".tk-izgara.boya .hc"); if (!el || (e.key !== " " && e.key !== "Enter")) return;
    e.preventDefault(); const s = +el.dataset.s, f = st.firca;
    boya = { mod: f !== "sil" && (f === "uygun" ? st.uygun.has(s) : st.belki.has(s)) ? "sil" : f, gorulen: new Set() }; hucreBoya(el); boyaBitir();
  });

  /* ---------------- Tıklamalar ---------------- */
  function formAc(o) {
    if (o) st.form = { id: o.id, bas: o.bas, sure: o.sure, baslik: o.baslik, not: o.not };
    else {
      // Varsayılan: önerilen en iyi saat, yoksa yarın 20:00.
      const en = enIyiler(st.blok)[0], d = Y.gunEkle(Y.gunBasi(Date.now()), 1); d.setHours(20);
      st.form = { bas: en ? en.s * SAAT : d.getTime(), sure: en ? st.blok * 60 : 180, baslik: "", not: "" };
    }
    ciz(); setTimeout(() => { const f = $("#otform"); if (f) { f.scrollIntoView({ block: "center", behavior: "smooth" }); f.tarih.focus({ preventScroll: true }); } }, 0);
  }
  async function yenile() {
    try { const v = await cagir("takvimOyun", {}); st.v = v; } catch (e) {}
  }

  document.addEventListener("click", async e => {
    const b = e.target.closest && e.target.closest("#ana [data-a]"); if (!b || b.tagName === "SELECT" || b.type === "checkbox") return;
    const a = b.dataset.a;
    try {
      switch (a) {
        case "sekme": st.sekme = b.dataset.k; st.secili = null; history.replaceState(null, "", "/takvim?oyun=" + encodeURIComponent(st.gid) + (st.sekme === "ortak" ? "&g=ortak" : "")); return ciz();
        case "firca": st.firca = b.dataset.k; for (const x of document.querySelectorAll("[data-a=firca]")) x.setAttribute("aria-pressed", x.dataset.k === st.firca); return;
        case "hgeri": st.hafta = Y.gunEkle(st.hafta, -7); return ciz();
        case "hileri": st.hafta = Y.gunEkle(st.hafta, 7); return ciz();
        case "hbugun": st.hafta = Y.haftaBasi(Date.now()); return ciz();
        case "gecmis": st.gecmisAcik = !st.gecmisAcik; return ciz();
        case "kopyala": {
          const b0 = st.hafta;
          for (let i = 0; i < 7; i++) for (let h = 0; h < 24; h++) {
            const s = Y.slot(Y.gunEkle(b0, i), h), u = st.uygun.has(s), bk = st.belki.has(s);
            for (let k = 1; k <= 4; k++) {
              const t = Y.slot(Y.gunEkle(b0, i + 7 * k), h);
              st.uygun.delete(t); st.belki.delete(t);
              if (u) st.uygun.add(t); else if (bk) st.belki.add(t);
            }
          }
          kaydetSonra(); tost("Bu haftanın saatleri sonraki 4 haftaya kopyalandı"); return;
        }
        case "temizle": return onayli(b, () => {
          for (let i = 0; i < 7; i++) for (let h = 0; h < 24; h++) { const s = Y.slot(Y.gunEkle(st.hafta, i), h); st.uygun.delete(s); st.belki.delete(s); }
          kaydetSonra(); ciz();
        });
        case "aday": case "buradan": {
          const s = +b.dataset.s;
          if (a === "aday") { st.secili = s; st.hafta = Y.haftaBasi(s * SAAT); const h = new Date(s * SAAT).getHours(); if (h < ILK_SAAT) st.tumSaat = true; ciz(); const c = $(".tk-secili"); if (c) c.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
          st.form = { bas: s * SAAT, sure: st.blok * 60, baslik: "", not: "" }; ciz();
          setTimeout(() => { const f = $("#otform"); if (f) f.scrollIntoView({ block: "center", behavior: "smooth" }); }, 0); return;
        }
        case "yeni": return formAc(null);
        case "duzenle": return formAc(st.v.oturumlar.find(o => o.id === b.dataset.o));
        case "formkapat": st.form = null; return ciz();
        case "iptal": return onayli(b, async () => { await cagir("takvimOturumSil", { oturum: b.dataset.o }); tost("Oturum iptal edildi, oyunculara haber verildi"); await yenile(); ciz(); });
        case "katil": {
          const o = st.v.oturumlar.find(x => x.id === b.dataset.o); if (!o) return;
          const c = o.benim === b.dataset.c ? null : b.dataset.c;
          const r = await cagir("takvimKatilim", { oturum: o.id, cevap: c });
          Object.assign(o, { katilim: r.katilim, benim: r.benim }); return ciz();
        }
        case "ics": {
          const o = st.v.oturumlar.find(x => x.id === b.dataset.o); if (!o) return;
          Y.indir(st.v.oyun.ad + " " + new Date(o.bas).toISOString().slice(0, 10), Y.ics([olayOf(o)])); return;
        }
      }
    } catch (x) {}
  });
  document.addEventListener("click", e => {
    const h = e.target.closest && e.target.closest(".tk-izgara:not(.boya) .hc"); if (!h) return;
    st.secili = +h.dataset.s; ciz();
    const c = $(".tk-secili"); if (c && TELEFON) c.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
  document.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset && t.dataset.a === "tumsaat") { st.tumSaat = t.checked; LS.set("zm-takvim-tum", t.checked ? "1" : "0"); ciz(); }
    if (t.dataset && t.dataset.a === "blok") { st.blok = +t.value; ciz(); }
  });
  document.addEventListener("submit", async e => {
    const f = e.target.closest && e.target.closest("#otform"); if (!f) return;
    e.preventDefault();
    const [y, m, d] = f.tarih.value.split("-").map(Number), [hh, mm] = f.saat.value.split(":").map(Number);
    if (!y || hh == null) return tost("Tarih ve saat seç");
    const bas = new Date(y, m - 1, d, hh, mm || 0).getTime();
    const tekrar = f.tekrar ? +f.tekrar.value : 0;
    // Haftalık tekrarda her hafta aynı yerel saat (yaz saati geçişinde kaymasın).
    const baslar = []; for (let i = 0; i <= tekrar; i++) baslar.push(new Date(y, m - 1, d + 7 * i, hh, mm || 0).getTime());
    const btn = f.querySelector("button.pri"); btn.disabled = true;
    try {
      const oturum = { bas, sure: +f.sure.value, baslik: f.baslik.value, not: f.not.value };
      if (st.form.id) { await cagir("takvimOturum", { oturum: { ...oturum, id: st.form.id } }); tost("Oturum güncellendi"); }
      else { const r = await cagir("takvimOturum", { oturum, tekrar, baslar }); tost(r.oturumlar.length > 1 ? `${r.oturumlar.length} oturum planlandı, oyunculara haber verildi` : "Oturum planlandı, oyunculara haber verildi"); }
      st.form = null; await yenile(); ciz();
    } catch (x) { btn.disabled = false; }
  });

  /* ---------------- Başlangıç ---------------- */
  async function kampanyaSec() {
    let r; try { r = await Z.call("takvimBenim", { tz: Y.tz() }); } catch (e) { r = { oyunlar: [] }; }
    $("#ana").innerHTML = `<div class="bos buyuk"><h2>Hangi kampanyanın takvimi?</h2>
      ${r.oyunlar.length ? `<ul class="tk-secim">${r.oyunlar.map(g => `<li><a class="btn" href="/takvim?oyun=${encodeURIComponent(g.id)}"><span data-noi18n>${esc(g.ad)}</span>${g.rol === "dm" ? ` <small class="rozet altin">DM</small>` : ""}</a></li>`).join("")}</ul>`
        : `<p>Henüz bir FRP kampanyasında değilsin. Masalar sayfasından bir oyuna katılabilir ya da yeni bir oyun açabilirsin.</p><a class="btn" href="${TELEFON ? "/mobil#masalar" : "/"}">Masalar</a>`}</div>`;
  }
  async function basla() {
    await Z.ready;
    if (!Z.hesapli()) {
      $("#ana").innerHTML = `<div class="bos buyuk"><h2>Takvim için giriş yap</h2><p>Uygun saatlerini işaretlemek ve oturumları görmek için bir kullanıcı adı ve şifre gerekiyor.</p><button class="btn pri" id="hesapac" type="button">Giriş yap ya da hesap oluştur</button></div>`;
      $("#hesapac").addEventListener("click", () => Z.girisEkrani({ kayit: true }));
      return;
    }
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(st.gid)) return kampanyaSec();
    try { st.v = await Z.call("takvimOyun", { game: st.gid, tz: Y.tz() }); }
    catch (e) {
      $("#ana").innerHTML = `<div class="bos buyuk"><h2>Takvim açılamadı</h2><p>${esc(e.message || "")}</p><a class="btn" href="/profil#takvim">Takvimime dön</a></div>`;
      return;
    }
    const ben = st.v.kisiler.find(k => k.id === st.v.ben);
    if (ben) { st.uygun = new Set(ben.uygun); st.belki = new Set(ben.belki); }
    // Hiç işaretlememiş DM ilk açılışta ortak görünümü görür.
    if (!q.get("g") && st.v.dm && ben && !ben.uygun.length && !ben.belki.length && st.v.kisiler.some(k => k.uygun.length)) st.sekme = "ortak";
    ciz();
    if (q.get("yeni") === "1" && st.v.dm) formAc(null);
    // Başkalarının işaretledikleri ve oturumlar ara ara tazelenir (sürükleme ya da form sırasında değil).
    setInterval(async () => {
      if (document.hidden || boya || st.form) return;
      const once = JSON.stringify([st.v.kisiler.filter(k => k.id !== st.v.ben), st.v.oturumlar]);
      await yenile();
      if (JSON.stringify([st.v.kisiler.filter(k => k.id !== st.v.ben), st.v.oturumlar]) !== once) ciz();
    }, 30000);
  }
  basla();
})();
