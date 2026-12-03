/* Okey, 101 Okey, Batak, Pişti ve Papaz Kaçtı masası (/oyunlar#<masa>). Kurallar web/oyunlar/kagit.js'te; durum sunucudan gelir:
   boards/<masa> herkese açık görünüm (koltuklar, yerdeki kâğıtlar, puanlar), data/users/<ben>/kagit/<masa> benim elim ya da rafım.
   Masada sen hep alttasın; diğer oyuncular sıra yönünde soldan sağa dizilir. */
(function () {
  "use strict";
  const K = window.ZM_KAGIT, { KAGIT } = K;
  const $ = (s, r = document) => r.querySelector(s);
  let X = null; // oyunlar.js bağlamı
  const esc = s => X.esc(s);
  const kisiA = k => (window.zmKisi ? window.zmKisi(k.id, k.name) : esc(k.name));
  const en = () => (window.LANG && LANG() === "en");
  const st = { id: null, gizli: null, kapat: null, secili: null, sonLeve: false, raf: null, rafN: -1, bekle: false };
  const ZORLUK = (window.ZM_BOT && ZM_BOT.ZORLUK) || { kolay: "Kolay", orta: "Orta", zor: "Zor" };

  function tost(t) { const el = $("#tost"); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(tost.t); tost.t = setTimeout(() => (el.hidden = true), 3200); }
  const hamle = h => X.call("kgHamle", { board: st.id, hamle: h }).catch(e => { tost(e.message); });
  const yonetici = () => { const m = X.me() || {}; return m.rol === "admin" || m.rol === "tester" || X.isOwner(); };

  /* ---------------- Kâğıt ve taş çizimi ---------------- */
  const SAYI = { tr: { 11: "V", 12: "K", 13: "P", 14: "A" }, en: { 11: "J", 12: "Q", 13: "K", 14: "A" } };
  const sayiYaz = s => (SAYI[en() ? "en" : "tr"][s] || String(s));
  function kartHtml(c, ek = "", veri = "") {
    if (!c) return `<span class="kg-kart arka ${ek}" ${veri}></span>`;
    const r = K.kR(c), s = K.kS(c), kirmizi = r === "H" || r === "D";
    return `<span class="kg-kart ${kirmizi ? "kirmizi" : ""} ${ek}" ${veri} title="${esc(K.kartAdi(c))}" data-noi18n><b>${sayiYaz(s)}</b><i>${K.RENK_SIMGE[r]}</i><em>${K.RENK_SIMGE[r]}</em></span>`;
  }
  function tasHtml(t, okey, ek = "", veri = "") {
    if (!t) return `<span class="kg-tas arka ${ek}" ${veri}></span>`;
    if (t[0] === "J") return `<span class="kg-tas sahte ${ek}" ${veri} title="Sahte okey"><b>★</b></span>`;
    const v = K.tasDeger(t, okey || { c: "", n: 0 });
    return `<span class="kg-tas r${t[0]} ${v.joker ? "okey" : ""} ${ek}" ${veri} title="${esc(K.tasAdi(t, okey))}" data-noi18n><b>${+t.slice(1, -1)}</b><i></i></span>`;
  }

  /* ---------------- Ekran ---------------- */
  function ciz(id, b) {
    const me = X.me();
    if (st.id !== id) {
      kapat(); st.id = id; st.gizli = null; st.secili = null; st.raf = null; st.rafN = -1;
      st.kapat = X.Z.db().collection(`data/users/${me.id}/kagit`).doc(id).onSnapshot(s => { st.gizli = s.exists ? s.data() : null; st.raf = null; if (st.id && X.tahtalar.get(st.id)) ciz(st.id, X.tahtalar.get(st.id)); }, () => {});
    }
    const g = KAGIT[b.oyun], d = b.durum, n = b.koltuk.length;
    const ben = b.koltuk.findIndex(k => k && k.id === me.id);
    const gz = st.gizli && st.gizli.koltuk === ben ? st.gizli : null;
    const alt = ben >= 0 ? ben : 0;
    const sira = !d.bitti && ben >= 0 && d.sira === ben;
    const eksik = b.koltuk.includes(null);
    const ana = $("#ana");
    ana.dataset.lobi = "";
    // Yerleşim: sen altta. Sıra saatin tersi yönünde döner: senden sonraki oyuncu sağında, senden önceki (taşını aldığın) solunda.
    const yerler = []; for (let i = 1; i < n; i++) yerler.push((alt + i) % n);
    const konum = yerler.map((k, j) => ({ k, yer: n === 2 ? "ust" : j === 0 ? "sag" : j === yerler.length - 1 ? "sol" : "ust" }));
    const st0 = durumMetni(b, g, d, ben, eksik);
    ana.innerHTML = X.odaBaslik(id, b) + `
      <div class="kg" data-kg-oyun="${esc(b.oyun)}">
        <div class="kg-sol">
          <div class="kg-masa${sira ? " sende" : ""}">
            <div class="kg-ust">${konum.filter(x => x.yer === "ust").reverse().map(x => koltukHtml(b, x.k, x.yer)).join("")}</div>
            <div class="kg-orta-sira">
              <div class="kg-yan">${konum.filter(x => x.yer === "sol").map(x => koltukHtml(b, x.k, "sol")).join("")}</div>
              <div class="kg-merkez">${merkezHtml(b, g, d, ben, gz, alt)}</div>
              <div class="kg-yan">${konum.filter(x => x.yer === "sag").map(x => koltukHtml(b, x.k, "sag")).join("")}</div>
            </div>
            <div class="kg-alt">${koltukHtml(b, alt, "alt")}</div>
          </div>
          <div class="kg-durum${sira ? " sende" : ""}${d.bitti ? " bitti" : ""}" role="status">${esc(st0)}</div>
          ${ben >= 0 ? elHtml(b, g, d, ben, gz) : `<p class="bos">İzliyorsun. Boş bir koltuğa oturarak oyuna katılabilirsin.</p>`}
        </div>
        <div class="yan">
          ${puanHtml(b, d)}
          <div class="kutu"><h3>Olanlar</h3><ul class="kg-kayit">${(d.kayit || []).slice().reverse().map(x => `<li>${x.k != null && b.koltuk[x.k] ? `<b data-noi18n>${esc(b.koltuk[x.k].name)}</b> ` : ""}${esc(x.m)}</li>`).join("") || "<li class=bos>Henüz bir şey olmadı.</li>"}</ul></div>
          <div class="kutu"><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-kg="sifirla">Yeniden başlat</button><button class="btn tehlike" data-kg="sil">Masayı kapat</button></div></div>
          <div class="kutu"><h3>${esc(g.ad)} kuralları</h3><ul class="kurallar">${g.kurallar.map(k => `<li>${esc(k)}</li>`).join("")}</ul>
            <p class="bos" style="margin:0;font-size:13px">Oyun bütün koltuklar dolunca başlar. Eksik oyuncu yerine boş koltuklara bot oturtabilirsin.</p></div>
        </div>
      </div>`;
  }

  function koltukHtml(b, i, yer) {
    const k = b.koltuk[i], d = b.durum, me = X.me(), g = KAGIT[b.oyun];
    const benim = k && k.id === me.id, siraBunda = !d.bitti && d.sira === i;
    const masada = !!me && (b.olusturan === me.id || X.isOwner() || yonetici() || b.koltuk.some(x => x && x.id === me.id));
    const oturuyorum = b.koltuk.some(x => x && x.id === me.id);
    let bilgi = [];
    const sayi = d.el != null ? d.el[i] : d.elSayi ? d.elSayi[i] : null;
    if (sayi != null && yer !== "alt") bilgi.push(`${sayi} ${g.tur === "tas" ? "taş" : "kâğıt"}`);
    if (d.tur === "batak") {
      if (d.asama === "ihale" && d.ihale.verdi[i] != null) bilgi.push(d.ihale.verdi[i] === "pas" ? "pas" : `ihale ${d.ihale.verdi[i]}`);
      if (d.asama !== "ihale" && d.ihale.kim === i) bilgi.push(`ihale ${d.ihale.en}`);
      if (d.asama === "oyun") bilgi.push(`${d.alinan[i]} el aldı`);
    }
    if (d.tur === "pisti" && d.pisti && d.pisti[i]) bilgi.push(`pişti +${d.pisti[i]}`);
    if (d.tur === "papaz" && d.bitenler && d.bitenler.includes(i)) bilgi.push("bitirdi");
    if (d.tur === "okey101" && d.acti && d.acti[i]) bilgi.push(d.ciftActi[i] ? "çiftle açtı" : "açtı");
    if (d.dagitan === i) bilgi.push("dağıtan");
    const sirt = yer !== "alt" && sayi ? `<div class="kg-sirt">${Array.from({ length: Math.min(sayi, g.tur === "tas" ? 8 : 10) }, () => (g.tur === "tas" ? `<span class="kg-tas arka mini"></span>` : `<span class="kg-kart arka mini"></span>`)).join("")}</div>` : "";
    const papazSec = d.tur === "papaz" && !d.bitti && d.kaynak === i && b.koltuk.findIndex(x => x && x.id === me.id) === d.sira && !b.koltuk.includes(null);
    const cekilecek = papazSec ? `<div class="kg-sirt sec">${Array.from({ length: sayi }, (_, j) => `<button class="kg-kart arka" data-kg-cek="${j}" title="Bu kâğıdı çek" aria-label="${j + 1}. kâğıdı çek"></button>`).join("")}</div>` : "";
    const botAyar = k && k.bot && masada ? `<div class="bot-ayar"><label>Zorluk <select data-kg-zorluk="${i}">${Object.entries(ZORLUK).map(([z, ad]) => `<option value="${z}"${k.zorluk === z ? " selected" : ""}>${esc(ad)}</option>`).join("")}</select></label><button class="btn ince" data-kg-botcikar="${i}">Botu kaldır</button>
      ${yonetici() ? `<label class="bot-oto"><input type="checkbox" data-kg-oto="${i}"${k.oto !== false ? " checked" : ""}> Otomatik</label>${k.oto === false && siraBunda ? `<button class="btn ince" data-kg-botadim="${i}">Bot hamlesini yap</button>` : ""}` : ""}</div>` : "";
    return `<div class="kg-koltuk ${yer}${siraBunda ? " sirada" : ""}${k && k.bot ? " bot" : ""}" data-koltuk="${i}">
      <div class="kg-kisi">${k ? kisiA(k) : "<i>boş koltuk</i>"}${benim ? ` <small>(sen)</small>` : ""}${siraBunda ? ` <span class="kg-rozet">sıra</span>` : ""}</div>
      ${bilgi.length ? `<div class="kg-bilgi">${bilgi.map(x => `<span>${esc(x)}</span>`).join("")}</div>` : ""}
      ${cekilecek || sirt}
      ${!k ? `<div class="kg-dug">${!oturuyorum ? `<button class="btn pri ince" data-kg-otur="${i}">Otur</button>` : `<button class="btn ince" data-kg-otur="${i}">Buraya geç</button>`}${masada ? `<button class="btn ince" data-kg-bot="${i}">🤖 Bot</button>` : ""}</div>` : benim ? `<div class="kg-dug"><button class="btn ince" data-kg-kalk>Kalk</button></div>` : ""}
      ${botAyar}
      ${yerdekiHtml(b, i)}
    </div>`;
  }
  // Koltuğun önündeki: batakta bu elde attığı kâğıt, okeyde attığı son taşlar.
  function yerdekiHtml(b, i) {
    const d = b.durum;
    if (d.tur === "batak") {
      const x = (d.masa || []).find(m => m.k === i);
      const son = st.sonLeve && d.sonLeve ? d.sonLeve.masa.find(m => m.k === i) : null;
      if (son) return `<div class="kg-onu">${kartHtml(son.kart, d.sonLeve.alan === i ? "kazandi" : "")}</div>`;
      return x ? `<div class="kg-onu">${kartHtml(x.kart)}</div>` : "";
    }
    if (d.tur === "okey" || d.tur === "okey101") {
      const yan = d.yanlar[i] || [], me = X.me(), ben = b.koltuk.findIndex(k => k && k.id === me.id);
      if (!yan.length) return `<div class="kg-onu kg-atilan bos-yer">${ben >= 0 && (ben + 3) % b.koltuk.length === i ? "<small>yan taş</small>" : ""}</div>`;
      const alabilir = ben >= 0 && (ben + 3) % b.koltuk.length === i && d.sira === ben && d.asama === "cek" && !d.bitti && !(d.yanYasak);
      return `<div class="kg-onu kg-atilan">${yan.slice(-2).map((t, j, a) => tasHtml(t, d.okey, j === a.length - 1 ? (alabilir ? "alinir" : "") : "alt-tas", j === a.length - 1 && alabilir ? 'data-kg-yan role="button" tabindex="0" title="Yandan al"' : "")).join("")}${d.yanSayi[i] > 1 ? `<small>${d.yanSayi[i]}</small>` : ""}</div>`;
    }
    return "";
  }

  function merkezHtml(b, g, d, ben, gz, alt) {
    if (d.tur === "batak") {
      const koz = d.koz ? `<span class="kg-koz ${d.koz === "H" || d.koz === "D" ? "kirmizi" : ""}" data-noi18n>${K.RENK_SIMGE[d.koz]}</span>` : "";
      return `<div class="kg-bilgi-kutu">${d.koz ? `<div>Koz: ${koz} <b>${esc(K.RENK_AD[d.koz])}</b>${d.kozAcildi ? "" : " <small>(açılmadı)</small>"}</div>` : ""}
        ${d.ihale.kim >= 0 && d.asama !== "ihale" ? `<div>İhale: <b data-noi18n>${esc((b.koltuk[d.ihale.kim] || {}).name || "?")}</b> · ${d.ihale.en}</div>` : d.asama === "ihale" ? `<div>İhale: ${d.ihale.en ? d.ihale.en : "henüz yok"}</div>` : ""}
        <div><small>El ${d.elNo} / ${d.elSayisi}</small></div>
        ${d.sonLeve ? `<button class="btn ince" data-kg="sonleve" aria-pressed="${st.sonLeve}">${st.sonLeve ? "Şimdiki eli göster" : "Son eli göster"}</button>` : ""}</div>`;
    }
    if (d.tur === "pisti") {
      const ust = d.yer.length ? d.yer[d.yer.length - 1] : null;
      return `<div class="kg-pisti"><div class="kg-deste">${d.deste ? `${kartHtml(null)}<small>${d.deste} kâğıt</small>` : "<small>deste bitti</small>"}</div>
        <div class="kg-yer">${d.yerSayi ? `${d.yer.slice(-4).map((c, j, a) => kartHtml(c, j < a.length - 1 ? "alttaki" : "ust")).join("")}${d.kapali ? `<small>${d.kapali} kapalı</small>` : ""}<small>yerde ${d.yerSayi}</small>` : "<small>yer boş</small>"}</div>
        <div><small>El ${d.elNo} · hedef ${d.hedef}</small></div>${d.sonAlinan && d.sonAlinan.pisti ? `<div class="kg-pisti-yazi">PİŞTİ!</div>` : ""}</div>`;
    }
    if (d.tur === "papaz") {
      if (d.bitti) return `<div class="kg-bilgi-kutu"><div>Papaz <b data-noi18n>${esc((b.koltuk[d.bitti.kaybeden] || {}).name || "?")}</b> oyuncusunda kaldı.</div><div class="kg-el">${(d.kalan || []).map(c => kartHtml(c)).join("")}</div></div>`;
      const sonKart = gz && gz.sonKart && d.son ? `<div>${d.son.k === ben ? "Çektiğin" : "Senden çekilen"}: ${kartHtml(gz.sonKart, "mini-yuz")}</div>` : "";
      return `<div class="kg-bilgi-kutu"><div>Atılan çift: ${(d.atilan || []).length / 2}</div>${sonKart}${d.sira === ben && d.kaynak >= 0 ? `<div><b>Sıra sende:</b> <span data-noi18n>${esc((b.koltuk[d.kaynak] || {}).name || "")}</span> oyuncusunun kâğıtlarından birini seç.</div>` : ""}</div>`;
    }
    // Okey ve 101
    const ortaAl = ben >= 0 && d.sira === ben && d.asama === "cek" && !d.bitti;
    const masa = d.tur === "okey101" && d.masa && d.masa.length ? `<div class="kg-perler">${d.masa.map((per, i) => `<div class="kg-per${per.cift ? " cift" : ""}${st.secili && !per.cift ? " islenir" : ""}" data-kg-per="${i}" title="${per.cift ? "Çift" : "Seçili taşı bu pere işle"}"><small data-noi18n>${esc((b.koltuk[per.sahip] || {}).name || "")}</small>${per.taslar.map(t => tasHtml(t, d.okey, "mini")).join("")}</div>`).join("")}</div>` : "";
    return `<div class="kg-okey-orta">
      <div class="kg-ortadeste${ortaAl ? " alinir" : ""}" ${ortaAl ? 'data-kg-orta role="button" tabindex="0" title="Ortadan çek"' : ""}>${tasHtml(null)}<small>${d.orta} taş</small></div>
      <div class="kg-gosterge"><small>gösterge</small>${tasHtml(d.gosterge, d.okey)}<small>okey: <span data-noi18n>${esc(K.TAS_RENK_AD[d.okey.c])} ${d.okey.n}</span></small></div>
      <div><small>El ${d.elNo}${d.elSayisi ? " / " + d.elSayisi : ""}</small></div>
    </div>${masa}`;
  }

  function elHtml(b, g, d, ben, gz) {
    if (!gz) return `<p class="bos">Elin yükleniyor…</p>`;
    const sira = !d.bitti && d.sira === ben, eksik = b.koltuk.includes(null);
    if (d.tur === "okey" || d.tur === "okey101") return rafHtml(b, d, ben, gz, sira && !eksik);
    let dug = "";
    if (d.tur === "batak" && sira && !eksik && d.asama === "ihale") {
      const vs = []; for (let v = Math.max(5, d.ihale.en + 1); v <= 13; v++) vs.push(v);
      dug = `<div class="kg-eylem"><span>İhalen:</span>${vs.map(v => `<button class="btn" data-kg-ihale="${v}">${v}</button>`).join("")}<button class="btn" data-kg-pas>Pas</button></div>`;
    }
    if (d.tur === "batak" && sira && !eksik && d.asama === "koz") dug = `<div class="kg-eylem"><span>Kozu seç:</span>${["S", "H", "D", "C"].map(r => `<button class="btn kg-renk ${r === "H" || r === "D" ? "kirmizi" : ""}" data-kg-koz="${r}"><span data-noi18n>${K.RENK_SIMGE[r]}</span> ${esc(K.RENK_AD[r])}</button>`).join("")}</div>`;
    const oynanir = (d.tur === "batak" && d.asama === "oyun") || d.tur === "pisti";
    const yasal = d.tur === "batak" ? new Set(gz.yasal || []) : null;
    const el = (gz.el || []).map(c => {
      const ok = sira && !eksik && oynanir && (!yasal || yasal.has(c));
      return kartHtml(c, `${ok ? "oynanir" : sira && oynanir ? "soluk" : ""}${gz.sonKart === c ? " yeni" : ""}`, ok ? `data-kg-kart="${c}" role="button" tabindex="0"` : "");
    }).join("");
    return `${dug}<div class="kg-el" aria-label="Elin">${el || "<small class=bos>Elinde kâğıt yok.</small>"}</div>`;
  }

  // Okey rafı: 2 sıra × 15 göz (101'de 2 × 18). Taşa tıkla seç, boş göze tıkla taşı; sürükle bırak da olur.
  function rafHtml(b, d, ben, gz, sira) {
    if (!st.raf || st.rafN !== gz.n) { st.raf = gz.raf.slice(); st.rafN = gz.n; if (st.secili && !st.raf.includes(st.secili)) st.secili = null; }
    const raf = st.raf, at = sira && d.asama === "at", yuzbir = d.tur === "okey101";
    const gozler = raf.map((t, i) => `<div class="kg-goz${!t ? " bos" : ""}" data-kg-goz="${i}">${t ? tasHtml(t, d.okey, `${st.secili === t ? "secili" : ""}${gz.cekilen === t ? " yeni" : ""}`, `data-kg-tas="${t}" draggable="true" role="button" tabindex="0"`) : ""}</div>`).join("");
    let dug = [];
    if (at) dug.push(`<button class="btn pri" data-kg-at${st.secili ? "" : " disabled"}>Seçili taşı at</button>`);
    if (at && !yuzbir) dug.push(`<button class="btn" data-kg-bitir${st.secili ? "" : " disabled"} title="Seçili taşı atıp eli bitir: kalan 14 taş perlere ya da yedi çifte dizilmiş olmalı">Bitir</button>`);
    if (yuzbir && at) {
      if (!d.ciftActi[ben]) dug.push(`<button class="btn" data-kg-ac title="Rafta boşlukla ayrılmış perleri aç (ilk açışta toplam en az 101)">${d.acti[ben] ? "Per indir" : "Elini aç"}</button>`);
      if (!d.acti[ben] || d.ciftActi[ben]) dug.push(`<button class="btn" data-kg-ciftac title="Rafta ikişer ikişer ayrılmış çiftleri aç (ilk açışta en az 5 çift)">${d.ciftActi[ben] ? "Çift indir" : "Çiftle aç"}</button>`);
      if (d.yandan) dug.push(`<button class="btn tehlike" data-kg-gerial title="Yandan aldığın taşı kullanamıyorsan geri ver (101 ceza)">Yandan alınanı geri ver</button>`);
    }
    if (sira && d.ilkTur && d.ilkTur[ben] && !d.gosterildi && !yuzbir) dug.push(`<button class="btn" data-kg-goster title="Göstergenin aynısı sende varsa göster: diğerleri 1 puan kaybeder">Gösterge göster</button>`);
    const ozet = yuzbir ? acilisOzeti(d, ben) : "";
    return `<div class="kg-eylem">${sira && d.asama === "cek" ? `<span>Sıra sende: ortadan ya da solundakinin attığı taştan çek.</span>` : ""}${dug.join("")}
      <span class="sp"></span><button class="btn ince" data-kg-diz="seri" title="Taşları perlere göre diz">Seri diz</button><button class="btn ince" data-kg-diz="cift" title="Taşları çiftlere göre diz">Çift diz</button></div>
      ${ozet}
      <div class="kg-raf" style="--kg-sira:${raf.length / 2}" aria-label="Rafın">${gozler}</div>
      <p class="kg-ipucu">Taşa tıklayıp seç, sonra boş bir göze tıklayarak ya da sürükleyerek yerini değiştir. Perleri aralarında boşluk bırakarak ayır.</p>`;
  }
  function acilisOzeti(d, ben) {
    const a = KAGIT.okey101.acilis(st.raf, d.okey);
    const ciftler = K.rafGruplari(st.raf).filter(g => g.length === 2).length;
    if (d.acti[ben]) return a.perler.length ? `<p class="kg-ipucu">Rafta indirebileceğin ${a.perler.length} per var.</p>` : "";
    return `<p class="kg-ipucu">Raftaki perlerin toplamı: <b>${a.puan}</b> / 101${a.gecersiz ? ` · ${a.gecersiz} grup per değil` : ""}${ciftler ? ` · ${ciftler} çift` : ""}</p>`;
  }

  function puanHtml(b, d) {
    const ad = i => esc((b.koltuk[i] || {}).name || `${i + 1}. koltuk`);
    let baslik = "Puanlar", deger = null, not = "";
    if (d.tur === "batak") { deger = d.toplam; not = `${d.elSayisi} el; en yüksek kazanır.`; }
    if (d.tur === "pisti") { deger = d.toplam; not = `${d.hedef} puana ilk ulaşan kazanır.`; }
    if (d.tur === "okey") { deger = d.puan; not = "20 puanla başlanır; 0'a düşen olunca en yüksek kazanır."; }
    if (d.tur === "okey101") { deger = d.toplam; not = `${d.elSayisi} el; en düşük kazanır.`; }
    if (d.tur === "papaz") { baslik = "Durum"; not = `Kalan kâğıtlar: ${b.koltuk.map((_, i) => `${ad(i)} ${d.el[i]}`).join(", ")}`; }
    const satirlar = deger ? `<table class="kg-puan"><tbody>${deger.map((x, i) => `<tr${d.bitti && d.bitti.kazanan === i ? ' class="kazanan"' : ""}><td data-noi18n>${ad(i)}</td><td class="num">${x}</td></tr>`).join("")}</tbody></table>` : "";
    const son = d.sonuclar && d.sonuclar.length ? sonElHtml(b, d) : "";
    return `<div class="kutu"><h3>${baslik}</h3>${satirlar}<p class="bos" style="margin:6px 0 0;font-size:13px">${not}</p>${son}</div>`;
  }
  function sonElHtml(b, d) {
    const s = d.sonuclar[d.sonuclar.length - 1], ad = i => esc((b.koltuk[i] || {}).name || "?");
    if (d.tur === "batak") return `<p class="kg-son">Son el (${s.el}): <span data-noi18n>${ad(s.kim)}</span> ${s.ihale} ihale, ${s.alinan[s.kim]} aldı. ${s.puan.map((p, i) => `<span data-noi18n>${ad(i)}</span> ${p > 0 ? "+" : ""}${p}`).join(", ")}</p>`;
    if (d.tur === "pisti") return `<p class="kg-son">Son el (${s.el}): ${s.puan.map((p, i) => `<span data-noi18n>${ad(i)}</span> +${p}`).join(", ")}</p>`;
    if (d.tur === "okey") return d.sonEl && d.sonEl.bitiren >= 0 ? `<div class="kg-son">Son el: <span data-noi18n>${ad(d.sonEl.bitiren)}</span> bitirdi (${esc(d.sonEl.nasil)}).<div class="kg-bitis">${K.rafGruplari(d.sonEl.raf).map(g => `<span class="kg-grup">${g.map(t => tasHtml(t, d.sonEl.okey, "mini")).join("")}</span>`).join("")}</div></div>` : `<p class="kg-son">Son el berabere bitti.</p>`;
    if (d.tur === "okey101") return `<p class="kg-son">Son el (${s.el}): ${s.bitiren >= 0 ? `<span data-noi18n>${ad(s.bitiren)}</span> bitirdi${s.nasil ? ` (${esc(s.nasil)}, ${s.kat} kat)` : ""}. ` : "Kimse bitiremedi. "}${s.puan.map((p, i) => `<span data-noi18n>${ad(i)}</span> ${p > 0 ? "+" : ""}${p}`).join(", ")}</p>`;
    return "";
  }

  function durumMetni(b, g, d, ben, eksik) {
    const ad = i => (b.koltuk[i] || {}).name || "boş koltuk";
    if (d.bitti) return d.bitti.kazanan == null ? `Oyun bitti: berabere (${d.bitti.neden})` : `Oyun bitti. Kazanan: ${ad(d.bitti.kazanan)} (${d.bitti.neden})`;
    if (eksik) return `Oyuncu bekleniyor: ${b.koltuk.filter(k => !k).length} boş koltuk var. Oyun bütün koltuklar dolunca başlar.`;
    const sen = d.sira === ben, k = b.koltuk[d.sira];
    if (!sen) return k && k.bot ? `Sıra ${ad(d.sira)} botunda${k.oto === false ? " (otomatik kapalı)" : ", düşünüyor…"}` : `Sıra ${ad(d.sira)} oyuncusunda`;
    if (d.tur === "batak") return d.asama === "ihale" ? "Sıra sende: ihale ver ya da pas de." : d.asama === "koz" ? "İhaleyi aldın: kozu seç." : d.masa.length ? "Sıra sende: parlak kâğıtlardan birini at." : "Sıra sende: eli başlat.";
    if (d.tur === "pisti") return "Sıra sende: bir kâğıt at.";
    if (d.tur === "papaz") return "Sıra sende: sonraki oyuncunun kâğıtlarından birini çek.";
    return d.asama === "cek" ? "Sıra sende: taş çek." : "Sıra sende: bir taş seç ve at.";
  }

  /* ---------------- Raf işlemleri ---------------- */
  function rafGonder() { const raf = st.raf.slice(); hamle({ t: "diz", raf }); }
  function tasTasi(tas, hedef) {
    const raf = st.raf, i = raf.indexOf(tas); if (i < 0 || i === hedef) return;
    const eski = raf[hedef]; raf[hedef] = tas; raf[i] = eski || null;
    st.secili = null; yenile(); rafGonder();
  }
  const yenile = () => { const b = X.tahtalar.get(st.id); if (b) ciz(st.id, b); };
  function otomatikDiz(tur) {
    const b = X.tahtalar.get(st.id), d = b.durum, taslar = K.raftakiler(st.raf);
    // Perler (ya da çiftler) önce, aralarında boşlukla; kalan taşlar renk ve sayı sırasıyla. 101'de kalanlar en çok ikişer öbeklenir ki per sanılmasın.
    const boy = st.raf.length, sirala = l => K.rafaDiz(l, d.okey, boy).filter(Boolean);
    if (tur === "cift") { const c = K.ciftleriBul(taslar, d.okey); st.raf = K.rafKur(c.ciftler, sirala(c.kalan), boy, false) || K.perlerdenRaf(c.ciftler, sirala(c.kalan), boy); }
    else {
      const r = K.coz(taslar, d.okey, { sarma: d.tur === "okey", olcu: d.tur === "okey101" ? "deger" : "adet" });
      st.raf = (d.tur === "okey101" && K.rafKur(r.perler, sirala(r.kalan), boy)) || K.perlerdenRaf(r.perler, sirala(r.kalan), boy);
    }
    st.secili = null; yenile(); rafGonder();
  }
  const kalanRaf = tas => st.raf.map(t => (t === tas ? null : t));

  /* ---------------- Tıklamalar ---------------- */
  document.addEventListener("click", async e => {
    if (!st.id || !location.hash.startsWith("#" + st.id)) return;
    const b = X.tahtalar.get(st.id); if (!b || !b.kagit) return;
    const t = e.target, h = s => t.closest(s);
    try {
      let x;
      if ((x = h("[data-kg-otur]"))) return await X.call("kgSit", { board: st.id, koltuk: +x.dataset.kgOtur });
      if (h("[data-kg-kalk]")) return await X.call("kgSit", { board: st.id, kalk: true });
      if ((x = h("[data-kg-bot]"))) return await X.call("botEkle", { board: st.id, koltuk: +x.dataset.kgBot, zorluk: "orta" });
      if ((x = h("[data-kg-botcikar]"))) return await X.call("botCikar", { board: st.id, koltuk: +x.dataset.kgBotcikar });
      if ((x = h("[data-kg-botadim]"))) return await X.call("botAdim", { board: st.id, koltuk: +x.dataset.kgBotadim });
      if ((x = h("[data-kg]"))) {
        const a = x.dataset.kg;
        if (a === "sifirla") { if (confirm("Oyun baştan dağıtılsın mı? Puanlar sıfırlanır.")) await X.call("kgReset", { board: st.id }); return; }
        if (a === "sil") { if (confirm("Masa herkes için kapansın mı?")) { await X.call("kgDelete", { board: st.id }); location.hash = "acik"; } return; }
        if (a === "sonleve") { st.sonLeve = !st.sonLeve; return yenile(); }
        return;
      }
      if ((x = h("[data-kg-ihale]"))) return hamle({ t: "ihale", deger: +x.dataset.kgIhale });
      if (h("[data-kg-pas]")) return hamle({ t: "pas" });
      if ((x = h("[data-kg-koz]"))) return hamle({ t: "koz", renk: x.dataset.kgKoz });
      if ((x = h("[data-kg-kart]"))) { st.sonLeve = false; return hamle({ t: "oyna", kart: x.dataset.kgKart }); }
      if ((x = h("[data-kg-cek]"))) return hamle({ t: "cek", i: +x.dataset.kgCek });
      if (h("[data-kg-orta]")) return hamle({ t: "cek", kaynak: "orta" });
      if (h("[data-kg-yan]")) return hamle({ t: "cek", kaynak: "yan" });
      if (h("[data-kg-goster]")) return hamle({ t: "goster" });
      if ((x = h("[data-kg-diz]"))) return otomatikDiz(x.dataset.kgDiz);
      if (h("[data-kg-at]") && st.secili) { const tas = st.secili; st.secili = null; return hamle({ t: "at", tas }); }
      if (h("[data-kg-bitir]") && st.secili) { const tas = st.secili; return hamle({ t: "bitir", tas, raf: kalanRaf(tas) }); }
      if (h("[data-kg-ac]")) return hamle({ t: "ac", raf: st.raf.slice() });
      if (h("[data-kg-ciftac]")) return hamle({ t: "ciftAc", raf: st.raf.slice() });
      if (h("[data-kg-gerial]")) { if (confirm("Yandan aldığın taşı geri verirsen 101 ceza yazılır. Devam edilsin mi?")) return hamle({ t: "geriVer" }); return; }
      if ((x = h("[data-kg-per]"))) { if (!st.secili) return tost("Önce rafından işlemek istediğin taşı seç"); const tas = st.secili; st.secili = null; return hamle({ t: "isle", tas, per: +x.dataset.kgPer }); }
      if ((x = h("[data-kg-tas]"))) { st.secili = st.secili === x.dataset.kgTas ? null : x.dataset.kgTas; return yenile(); }
      if ((x = h("[data-kg-goz]")) && st.secili) return tasTasi(st.secili, +x.dataset.kgGoz);
    } catch (err) { tost(err.message); }
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const x = e.target.closest && e.target.closest("[data-kg-kart],[data-kg-tas],[data-kg-orta],[data-kg-yan]");
    if (x) { e.preventDefault(); x.click(); }
  });
  document.addEventListener("change", async e => {
    if (!st.id) return;
    const z = e.target.closest("[data-kg-zorluk]"), o = e.target.closest("[data-kg-oto]");
    try {
      if (z) await X.call("botAyar", { board: st.id, koltuk: +z.dataset.kgZorluk, zorluk: z.value });
      if (o) await X.call("botAyar", { board: st.id, koltuk: +o.dataset.kgOto, oto: o.checked });
    } catch (err) { tost(err.message); }
  });
  // Sürükle bırak (masaüstü): taşı göze bırak, ya da kendi önüne bırakarak at.
  document.addEventListener("dragstart", e => { const x = e.target.closest && e.target.closest("[data-kg-tas]"); if (!x) return; e.dataTransfer.setData("text/plain", x.dataset.kgTas); e.dataTransfer.effectAllowed = "move"; st.surukle = x.dataset.kgTas; });
  document.addEventListener("dragover", e => { if (st.surukle && e.target.closest && e.target.closest("[data-kg-goz],.kg-koltuk.alt")) e.preventDefault(); });
  document.addEventListener("drop", e => {
    if (!st.surukle) return;
    const tas = st.surukle; st.surukle = null;
    const goz = e.target.closest && e.target.closest("[data-kg-goz]");
    if (goz) { e.preventDefault(); return tasTasi(tas, +goz.dataset.kgGoz); }
    if (e.target.closest && e.target.closest(".kg-koltuk.alt")) { e.preventDefault(); const b = X.tahtalar.get(st.id); if (b && b.durum.asama === "at") hamle({ t: "at", tas }); }
  });
  document.addEventListener("dragend", () => { st.surukle = null; });

  function kapat() { if (st.kapat) { try { st.kapat(); } catch (e) {} } st.kapat = null; st.id = null; st.gizli = null; }

  // Lobide oda açma düğmesi: oyuncu sayısı seçilebilen oyunlarda küçük bir seçici.
  function acDugmesi(k) {
    const g = KAGIT[k], s = g.oyuncu.secenek;
    return `${s ? `<select data-kg-n="${k}" aria-label="Oyuncu sayısı">${s.map(n => `<option value="${n}"${n === (k === "papaz" ? 4 : s[0]) ? " selected" : ""}>${n} kişi</option>`).join("")}</select>` : ""}<button class="btn pri" data-kg-yeni="${k}">Oda aç</button>`;
  }
  document.addEventListener("click", async e => {
    const x = e.target.closest && e.target.closest("[data-kg-yeni]"); if (!x) return;
    const k = x.dataset.kgYeni, sec = document.querySelector(`[data-kg-n="${k}"]`);
    try {
      const ad = await X.odaAdiSor(KAGIT[k].ad); if (ad == null) return;
      const r = await X.call("kgNew", { oyun: k, ad, oyuncu: sec ? +sec.value : undefined });
      location.hash = r.id;
    } catch (err) { tost(err.message); }
  });

  window.ZM_KAGITUI = { kur: x => (X = x), ciz, kapat, acDugmesi, kartHtml, tasHtml };
})();
