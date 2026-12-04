/* Profil > Takvim sekmesi (yalnızca kendi profilin, /profil#takvim).
   Aylık takvimde kişinin bütün kampanyalarındaki oturumları ve kendi eklediği etkinlikleri gösterir; bir güne
   dokununca o günün listesi açılır. Kişisel etkinlik eklenir, düzenlenir, istenirse hatırlatma kurulur.
   Kampanyaların listesi her kampanyanın takvimine (/takvim?oyun=…) götürür. Veri: takvimBenim (server/takvim.js). */
(function () {
  "use strict";
  const Y = window.zmTakvimYardim, Z = window.zmSunucu;
  if (!Y || !Z) return;
  const { SAAT, GUN, DK, esc } = Y;
  const st = { ay: ayBasi(Date.now()), secili: Y.gunBasi(Date.now()), veri: null, hata: null, yukleniyor: false, form: null, ciz: () => {}, tost: () => {} };
  const HATIRLAT = [[0, "Hatırlatma yok"], [15, "15 dakika önce"], [60, "1 saat önce"], [180, "3 saat önce"], [1440, "1 gün önce"]];
  const SURELER = [[0, "Süre yok"], [30, "30 dakika"], [60, "1 saat"], [120, "2 saat"], [180, "3 saat"], [240, "4 saat"], [360, "6 saat"], [1440, "Bütün gün"]];
  const CEVAP = { evet: "Geliyorum", belki: "Belki", hayir: "Gelemem" };
  function ayBasi(t) { const d = new Date(t); d.setDate(1); d.setHours(0, 0, 0, 0); return d; }
  const izgaraBasi = () => Y.haftaBasi(st.ay);

  async function yukle() {
    const b = izgaraBasi(), bugun = Y.gunBasi(Date.now());
    const bas = Math.min(b.getTime(), bugun.getTime()), bit = Math.max(Y.gunEkle(b, 42).getTime(), Y.gunEkle(bugun, 15).getTime());
    st.yukleniyor = true;
    try { st.veri = await Z.call("takvimBenim", { bas, bit, tz: Y.tz() }); st.hata = null; }
    catch (e) { st.hata = e.message || "Takvim yüklenemedi"; }
    st.yukleniyor = false; st.ciz();
  }

  // Günün öğeleri: oturumlar ve etkinlikler, saate göre.
  function ogeler(gun) {
    const v = st.veri; if (!v) return [];
    const b = Y.gunBasi(gun).getTime(), s = b + GUN, l = [];
    for (const o of v.oturumlar) if (o.bas < s && o.bas + o.sure * DK > b) l.push({ tur: "o", bas: o.bas, x: o });
    for (const e of v.etkinlikler) if (e.bas < s && e.bas + Math.max(e.sure, 1) * DK > b) l.push({ tur: "e", bas: e.bas, x: e });
    return l.sort((a, b2) => a.bas - b2.bas);
  }
  const ad = it => it.tur === "o" ? (it.x.baslik ? it.x.baslik + " · " : "") + it.x.oyun.ad : it.x.baslik;

  function izgaraHtml() {
    const b = izgaraBasi(), bugun = new Date();
    let h = `<div class="pt-izgara" role="grid" aria-label="Aylık takvim">${Y.gunAdlari().map(g => `<div class="pt-gunad" role="columnheader">${esc(g)}</div>`).join("")}`;
    for (let i = 0; i < 42; i++) {
      const g = Y.gunEkle(b, i), l = ogeler(g), dis = g.getMonth() !== st.ay.getMonth();
      if (i === 35 && dis) break; // altıncı hafta tümüyle sonraki aydaysa gösterilmez
      h += `<button type="button" class="pt-gun${dis ? " dis" : ""}${Y.ayniGun(g, bugun) ? " bugun" : ""}${Y.ayniGun(g, st.secili) ? " secili" : ""}" data-pt="gun" data-g="${g.getTime()}" aria-label="${esc(Y.tarihStr(g.getTime()))}${l.length ? ", " + l.length + " öğe" : ""}">
        <span class="pt-no num">${g.getDate()}</span>
        ${l.slice(0, 3).map(it => `<span class="pt-cip ${it.tur}${it.tur === "o" && it.x.benim === "hayir" ? " h" : ""}" data-noi18n>${it.x.tumGun ? "" : esc(Y.saatStr(it.bas)) + " "}${esc(ad(it))}</span>`).join("")}
        ${l.length > 3 ? `<span class="pt-daha">+${l.length - 3} daha</span>` : ""}
        ${l.length ? `<span class="pt-noktalar">${l.slice(0, 4).map(it => `<i class="${it.tur}"></i>`).join("")}</span>` : ""}</button>`;
    }
    return h + `</div>`;
  }

  function ogeHtml(it, tarihli) {
    const x = it.x, zaman = x.tumGun ? "Bütün gün" : Y.saatStr(it.bas);
    if (it.tur === "o") {
      const sonra = x.bas > Date.now();
      return `<li class="pt-oge o"><span class="pt-saat" data-noi18n>${esc(zaman)}</span><div class="pt-ic">
        <b data-noi18n>${esc(x.baslik || x.oyun.ad)}</b>
        <small>${tarihli ? `<span data-noi18n>${esc(Y.tarihStr(x.bas))}</span> · ` : ""}${x.baslik ? `<span data-noi18n>${esc(x.oyun.ad)}</span> · ` : ""}FRP oturumu · <span data-noi18n>${esc(Y.sureStr(x.sure))}</span>${x.rol === "dm" ? " · DM'isin" : ""}</small>
        ${x.not ? `<small data-noi18n>${esc(x.not)}</small>` : ""}
        <div class="dugmeler">${sonra ? Object.entries(CEVAP).map(([c, a]) => `<button type="button" class="cip" data-pt="katil" data-o="${esc(x.id)}" data-oyun="${esc(x.oyun.id)}" data-c="${c}" aria-pressed="${x.benim === c}">${a}</button>`).join("") : ""}
          <a class="btn sm" href="/takvim?oyun=${encodeURIComponent(x.oyun.id)}">Kampanya takvimi</a></div></div></li>`;
    }
    return `<li class="pt-oge e"><span class="pt-saat" data-noi18n>${esc(zaman)}</span><div class="pt-ic">
      <b data-noi18n>${esc(x.baslik)}</b>
      <small>${tarihli ? `<span data-noi18n>${esc(Y.tarihStr(x.bas))}</span> · ` : ""}Etkinliğim${x.sure && !x.tumGun ? ` · <span data-noi18n>${esc(Y.sureStr(x.sure))}</span>` : ""}${x.hatirlat ? " · 🔔 " + (HATIRLAT.find(h => h[0] === x.hatirlat) || [0, ""])[1] : ""}</small>
      ${x.not ? `<small data-noi18n>${esc(x.not)}</small>` : ""}
      <div class="dugmeler"><button type="button" class="btn sm" data-pt="duzenle" data-e="${esc(x.id)}">Düzenle</button><button type="button" class="btn sm kotu" data-pt="sil" data-e="${esc(x.id)}">Sil</button></div></div></li>`;
  }

  function formHtml() {
    const f = st.form, d = new Date(f.bas);
    const tarih = `${d.getFullYear()}-${Y.p2(d.getMonth() + 1)}-${Y.p2(d.getDate())}`, saat = `${Y.p2(d.getHours())}:${Y.p2(d.getMinutes())}`;
    return `<form class="pt-form" id="ptform"><h3>${f.id ? "Etkinliği düzenle" : "Yeni etkinlik"}</h3>
      <label>Ne?<input class="f" name="baslik" maxlength="80" required placeholder="ör. Karakter yaratma buluşması" value="${esc(f.baslik || "")}"></label>
      <div class="tk-alanlar">
        <label>Tarih<input class="f" type="date" name="tarih" required value="${tarih}"></label>
        <label>Saat<input class="f" type="time" name="saat" value="${saat}" step="900" ${f.tumGun ? "disabled" : ""}></label>
        <label>Süre<select class="f" name="sure">${SURELER.map(([v, a]) => `<option value="${v}"${(f.tumGun ? 1440 : f.sure) === v ? " selected" : ""}>${a}</option>`).join("")}</select></label>
        <label>Hatırlatma<select class="f" name="hatirlat">${HATIRLAT.map(([v, a]) => `<option value="${v}"${f.hatirlat === v ? " selected" : ""}>${a}</option>`).join("")}</select></label>
      </div>
      <label>Not (isteğe bağlı)<textarea class="f" name="not" maxlength="500" rows="2">${esc(f.not || "")}</textarea></label>
      <p class="ipucu">Etkinliklerini yalnızca sen görürsün. Hatırlatma seçersen o saatte bildirim gelir.</p>
      <div class="dugmeler"><button class="btn pri">Kaydet</button><button type="button" class="btn" data-pt="formkapat">Vazgeç</button></div></form>`;
  }

  function kampanyalarHtml() {
    const l = st.veri.oyunlar;
    if (!l.length) return `<p class="ipucu">Henüz bir FRP kampanyasında değilsin. Bir oyuna katıldığında oturumları burada görünür.</p>`;
    return `<ul class="pt-kampanya">${l.map(g => `<li><div class="pt-ic"><b data-noi18n>${esc(g.ad)}</b>${g.rol === "dm" ? ` <small class="rozet altin" style="display:inline-flex">DM</small>` : ""}
        <small>${g.sonraki ? `Sıradaki oturum: <span data-noi18n>${esc(Y.ne(g.sonraki))}</span>` : "Planlanmış oturum yok"} · ${g.uygunluk ? "Uygun saatlerini işaretledin" : "<b>Uygun saatlerini henüz işaretlemedin</b>"}</small></div>
      <a class="btn sm${g.uygunluk ? "" : " pri"}" href="/takvim?oyun=${encodeURIComponent(g.id)}">${g.uygunluk ? "Takvimi aç" : "Uygun saatlerimi işaretle"}</a>
      ${g.rol === "dm" ? `<a class="btn sm" href="/takvim?oyun=${encodeURIComponent(g.id)}&yeni=1">+ Oturum planla</a>` : ""}</li>`).join("")}</ul>`;
  }

  function html() {
    if (!st.veri && !st.yukleniyor && !st.hata) yukle();
    if (st.hata && !st.veri) return `<div class="bos"><h2>Takvim yüklenemedi</h2><p>${esc(st.hata)}</p></div>`;
    if (!st.veri) return `<div class="bos">Takvim yükleniyor…</div>`;
    const secili = ogeler(st.secili), simdi = Date.now(), bit = simdi + 14 * GUN;
    const yaklasan = [...st.veri.oturumlar.map(x => ({ tur: "o", bas: x.bas, x })), ...st.veri.etkinlikler.map(x => ({ tur: "e", bas: x.bas, x }))]
      .filter(it => it.bas + Math.max(it.x.sure || 0, 1) * DK > simdi && it.bas < bit).sort((a, b) => a.bas - b.bas);
    return `<div class="pt-ust"><div class="pt-ay"><button type="button" class="btn sm" data-pt="ageri" aria-label="Önceki ay">‹</button><b data-noi18n>${esc(Y.ayAdi(st.ay))}</b><button type="button" class="btn sm" data-pt="aileri" aria-label="Sonraki ay">›</button><button type="button" class="btn sm" data-pt="abugun">Bugün</button></div>
        <div class="dugmeler" style="display:flex;gap:8px;flex-wrap:wrap">${yaklasan.length ? `<button type="button" class="btn sm" data-pt="icsall">Yaklaşanları takvimime ekle (.ics)</button>` : ""}<button type="button" class="btn pri" data-pt="yeni">+ Etkinlik ekle</button></div></div>
      ${st.form ? formHtml() : ""}
      <div class="pt-gunler"><div>${izgaraHtml()}<p class="tk-lejant"><span><i style="background:var(--accent-soft)"></i>FRP oturumu</span><span><i style="background:var(--gold-soft)"></i>Etkinliğim</span></p></div>
        <div><h2 class="bolum" style="margin-top:0" data-noi18n>${esc(Y.tarihStr(st.secili.getTime(), { weekday: "long", day: "numeric", month: "long" }))}</h2>
          ${secili.length ? `<ul class="pt-liste">${secili.map(it => ogeHtml(it, false)).join("")}</ul>` : `<p class="ipucu">Bu gün bir şey yok. <button type="button" class="btn sm" data-pt="yeni">+ Bu güne etkinlik ekle</button></p>`}
          <h2 class="bolum">Önümüzdeki 14 gün</h2>
          ${yaklasan.length ? `<ul class="pt-liste">${yaklasan.map(it => ogeHtml(it, true)).join("")}</ul>` : `<p class="ipucu">Önümüzdeki iki haftada planlı bir oturum ya da etkinlik yok.</p>`}</div></div>
      <h2 class="bolum">Kampanyalarım</h2>${kampanyalarHtml()}
      <p class="ipucu">Saatler bu cihazın saat diliminde gösteriliyor: <span data-noi18n>${esc(Y.tz())}</span>.</p>`;
  }

  function formAc(e) {
    if (e) st.form = { ...e };
    else { const d = new Date(st.secili); const bugun = Y.ayniGun(d, Date.now()); d.setHours(bugun ? Math.min(23, new Date().getHours() + 1) : 19, 0, 0, 0); st.form = { bas: d.getTime(), sure: 60, hatirlat: 0, baslik: "", not: "" }; }
    st.ciz(); setTimeout(() => { const f = document.getElementById("ptform"); if (f) { f.scrollIntoView({ block: "center", behavior: "smooth" }); f.baslik.focus({ preventScroll: true }); } }, 0);
  }

  document.addEventListener("click", async e => {
    const b = e.target.closest && e.target.closest("[data-pt]"); if (!b) return;
    const a = b.dataset.pt;
    try {
      switch (a) {
        case "gun": st.secili = new Date(+b.dataset.g); if (st.secili.getMonth() !== st.ay.getMonth()) { st.ay = ayBasi(st.secili); st.ciz(); return yukle(); } return st.ciz();
        case "ageri": case "aileri": st.ay = new Date(st.ay.getFullYear(), st.ay.getMonth() + (a === "ageri" ? -1 : 1), 1); st.secili = Y.ayniGun(ayBasi(Date.now()), st.ay) ? Y.gunBasi(Date.now()) : new Date(st.ay); st.ciz(); return yukle();
        case "abugun": st.ay = ayBasi(Date.now()); st.secili = Y.gunBasi(Date.now()); st.ciz(); return yukle();
        case "yeni": return formAc(null);
        case "formkapat": st.form = null; return st.ciz();
        case "duzenle": { const x = st.veri.etkinlikler.find(y => y.id === b.dataset.e); if (x) formAc(x); return; }
        case "sil": {
          if (b.dataset.onay !== "1") { const eski = b.textContent; b.dataset.onay = "1"; b.textContent = "Emin misin?"; setTimeout(() => { if (b.isConnected) { b.dataset.onay = ""; b.textContent = eski; } }, 3000); return; }
          await Z.call("etkinlikSil", { etkinlik: b.dataset.e }); st.tost("Etkinlik silindi"); return yukle();
        }
        case "katil": {
          const o = st.veri.oturumlar.find(x => x.id === b.dataset.o); if (!o) return;
          const r = await Z.call("takvimKatilim", { game: b.dataset.oyun, oturum: o.id, cevap: o.benim === b.dataset.c ? null : b.dataset.c });
          for (const x of st.veri.oturumlar) if (x.id === o.id) { x.benim = r.benim; x.katilim = r.katilim; }
          return st.ciz();
        }
        case "icsall": {
          const simdi = Date.now(), bit = simdi + 14 * GUN;
          const l = [...st.veri.oturumlar.map(o => ({ id: o.id, bas: o.bas, sure: o.sure, baslik: (o.baslik ? o.baslik + " · " : "") + o.oyun.ad, aciklama: o.not, url: location.origin + "/takvim?oyun=" + encodeURIComponent(o.oyun.id) })),
            ...st.veri.etkinlikler.map(x => ({ id: x.id, bas: x.bas, sure: x.sure || 60, baslik: x.baslik, aciklama: x.not }))].filter(o => o.bas > simdi - SAAT && o.bas < bit);
          return Y.indir("zar-masasi-takvim", Y.ics(l));
        }
      }
    } catch (x) { st.tost((x && x.message) || "Bir şey ters gitti"); }
  });
  document.addEventListener("change", e => {
    const f = e.target.closest && e.target.closest("#ptform"); if (!f || e.target.name !== "sure") return;
    f.saat.disabled = e.target.value === "1440";
  });
  document.addEventListener("submit", async e => {
    const f = e.target.closest && e.target.closest("#ptform"); if (!f) return;
    e.preventDefault();
    const [y, m, d] = f.tarih.value.split("-").map(Number); if (!y) return;
    const tumGun = f.sure.value === "1440";
    const [hh, mm] = tumGun ? [0, 0] : (f.saat.value || "19:00").split(":").map(Number);
    const btn = f.querySelector("button.pri"); btn.disabled = true;
    try {
      const r = await Z.call("etkinlikYaz", { tz: Y.tz(), etkinlik: { id: st.form.id, bas: new Date(y, m - 1, d, hh, mm || 0).getTime(), sure: +f.sure.value, tumGun, hatirlat: +f.hatirlat.value, baslik: f.baslik.value, not: f.not.value } });
      st.form = null; st.secili = Y.gunBasi(r.bas); st.ay = ayBasi(r.bas); st.tost("Etkinlik kaydedildi"); await yukle();
    } catch (x) { btn.disabled = false; st.tost((x && x.message) || "Kaydedilemedi"); }
  });

  window.zmProfilTakvim = { html, yukle, kur(o) { st.ciz = o.ciz; st.tost = o.tost; } };
})();
