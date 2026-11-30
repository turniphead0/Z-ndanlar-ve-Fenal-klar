/* Yönetim paneli (/yonetim): yalnızca adminler.
   Sekmeler: Özet (sunucunun durumu ve sayılar), Hatalar (hata kaydı), Hesaplar (rol, kota, askıya alma,
   oturum kapatma, yeni hesap), Çevrimiçi (şu an bağlı olanlar), Şikâyetler.
   Sunucu tarafı: server/yonetim.js, server/hatalar.js, server/roller.js, server/gizlilik.js, server/dosyalar.js. */
(function () {
  "use strict";
  const Z = window.zmSunucu;
  const $ = s => document.querySelector(s);
  const ana = $("#ana");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tr = s => (window.tr ? window.tr(s) : s);
  const dilKodu = () => (window.LANG && LANG() === "en" ? "en-GB" : "tr-TR");
  let tostT = null;
  function tost(m) { const t = $("#tost"); t.textContent = m; t.hidden = false; clearTimeout(tostT); tostT = setTimeout(() => { t.hidden = true; }, 3500); }
  const cagir = (op, a) => Z.call(op, a).catch(e => { tost((e && e.message) || "Bir şey ters gitti"); throw e; });

  /* ---------------- Biçimlendirme ---------------- */
  const mb = b => (b == null ? "—" : b >= 1073741824 ? (b / 1073741824).toFixed(1) + " GB" : (b / 1048576).toFixed(1) + " MB");
  const sayi = n => (n == null ? "—" : Number(n).toLocaleString(dilKodu()));
  const tarih = t => (t ? new Date(t).toLocaleDateString(dilKodu(), { day: "numeric", month: "short", year: "numeric" }) : "—");
  const zaman = t => (t ? new Date(t).toLocaleString(dilKodu(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
  function once(t) {
    if (!t) return "—";
    const s = (Date.now() - t) / 1000;
    if (s < 60) return "az önce";
    if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
    if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
    return `${Math.floor(s / 86400)} gün önce`;
  }
  function sure(sn) {
    const g = Math.floor(sn / 86400), s = Math.floor((sn % 86400) / 3600), d = Math.floor((sn % 3600) / 60);
    return g ? `${g} gün ${s} sa` : s ? `${s} sa ${d} dk` : `${d} dk`;
  }
  const av = (renk, foto, ad) => `<span class="av" style="--av:${esc(renk || "#2f8f86")}" aria-hidden="true">${foto ? `<img src="${esc(foto)}" alt="" loading="lazy">` : esc(String(ad || "?").charAt(0).toLocaleUpperCase("tr"))}</span>`;
  const kisiBag = (id, ad, renk, foto) => `<a class="kisi" href="/profil?kisi=${encodeURIComponent(id)}" data-zm-kisi="${esc(id)}">${av(renk, foto, ad)}<span data-noi18n>${esc(ad || "?")}</span></a>`;
  const ROL_AD = { admin: "Admin", tester: "Tester" };
  const tarayiciAdi = ua => {
    ua = String(ua || ""); if (!ua) return "—";
    const tel = /Android|iPhone|iPad|Mobile/.test(ua) ? " · telefon" : "";
    const ad = /Electron\//.test(ua) ? "Masaüstü uygulaması" : /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Tarayıcı";
    return ad + tel;
  };

  /* ---------------- Durum ---------------- */
  const SEKMELER = [["ozet", "Özet"], ["hatalar", "Hatalar"], ["hesaplar", "Hesaplar"], ["cevrimici", "Çevrimiçi"], ["sikayetler", "Şikâyetler"]];
  const st = { sekme: "ozet", ozet: null, hata: { durum: "acik", kaynak: "", q: "", veri: null }, hesap: { q: "", suz: "hepsi", liste: null, kota: null, not: "", aski: null }, cevrimici: null, sikayet: null };
  const sekmeOku = () => { const h = location.hash.slice(1); st.sekme = SEKMELER.some(s => s[0] === h) ? h : "ozet"; };

  const IKON = `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>`;
  function iskelet() {
    const o = st.ozet || {}, h = (o.hatalar || {}).acik || 0, s = o.sikayetAcik || 0, c = (o.sayilar || {}).cevrimici;
    const rozet = { hatalar: h ? `<span class="say kotu">${h}</span>` : "", sikayetler: s ? `<span class="say kotu">${s}</span>` : "", cevrimici: c ? `<span class="say">${c}</span>` : "" };
    return `<div class="ybas"><h1>${IKON} Yönetim paneli</h1><span class="sp"></span><span class="ipucu" id="guncel"></span><button class="btn sm" data-y="yenile" type="button">↻ Yenile</button></div>
      <div class="sekmeler" role="tablist" aria-label="Yönetim bölümleri">${SEKMELER.map(([k, ad]) => `<button type="button" role="tab" data-sekme="${k}" aria-selected="${st.sekme === k}">${ad}${rozet[k] || ""}</button>`).join("")}</div>
      <section id="icerik" role="tabpanel"></section>`;
  }
  function ciz() {
    const aktif = document.activeElement, odakId = aktif && aktif.id, secim = aktif && aktif.selectionStart;
    ana.innerHTML = iskelet();
    const ic = $("#icerik");
    ic.innerHTML = ({ ozet: ozetHtml, hatalar: hatalarHtml, hesaplar: hesaplarHtml, cevrimici: cevrimiciHtml, sikayetler: sikayetlerHtml })[st.sekme]();
    $("#guncel").textContent = st.ozet ? tr("Güncellendi: ") + new Date().toLocaleTimeString(dilKodu(), { hour: "2-digit", minute: "2-digit" }) : "";
    if (odakId) { const el = document.getElementById(odakId); if (el) { el.focus(); if (secim != null && el.setSelectionRange) try { el.setSelectionRange(secim, secim); } catch (e) {} } }
  }

  /* ---------------- Özet ---------------- */
  function ozetHtml() {
    const o = st.ozet; if (!o) return `<div class="yukleniyor">Yükleniyor…</div>`;
    const n = o.sayilar, h = o.hatalar;
    const kutu = (deger, ad, alt, ek) => `<${ek && ek.sekme ? `button type="button" data-sekme="${ek.sekme}"` : "div"} class="sayac${ek && ek.uyari ? " uyari" : ""}"><b>${sayi(deger)}</b><span>${ad}</span>${alt ? `<small>${alt}</small>` : ""}</${ek && ek.sekme ? "button" : "div"}>`;
    const gunler = o.yeniHesaplar || [], enCok = Math.max(1, ...gunler);
    const gunAdi = i => { const d = new Date(); d.setDate(d.getDate() - (13 - i)); return d.toLocaleDateString(dilKodu(), { day: "numeric" }); };
    const oran = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const cubuk = (yuzde) => `<div class="dolu"><i class="${yuzde > 90 ? "kotu" : yuzde > 75 ? "orta" : ""}" style="width:${Math.min(100, yuzde)}%"></i></div>`;
    const bellekKul = o.bellek.toplam - o.bellek.bos, diskKul = o.disk ? o.disk.toplam - o.disk.bos : 0;
    return `<div class="izgara">
        ${kutu(n.hesap, "Hesap", `son 7 günde ${n.yeni7} yeni`)}
        ${kutu(n.etkin24, "Son 24 saatte giren", `son 7 günde ${n.etkin7}`)}
        ${kutu(n.cevrimici, "Şu an çevrimiçi", `${n.baglanti} açık bağlantı`, { sekme: "cevrimici" })}
        ${kutu(h.acik, "Açık hata", `son 24 saatte ${h.son24} farklı hata`, { sekme: "hatalar", uyari: h.acik > 0 })}
        ${kutu(o.sikayetAcik, "Açık şikâyet", "", { sekme: "sikayetler", uyari: o.sikayetAcik > 0 })}
        ${kutu(n.rpg, "Rol yapma oyunu", "")}
        ${kutu(n.tahta + n.kart, "Masa oyunu odası", `${n.tahta} tahta · ${n.kart} kart`)}
        ${kutu(n.forum, "Forum konusu", "")}
        ${n.askida ? kutu(n.askida, "Askıdaki hesap", "", { sekme: "hesaplar" }) : ""}
      </div>
      <div class="iki">
        <div class="kart"><h2>Yeni hesaplar (son 14 gün)</h2>
          <div class="cubuklar" role="img" aria-label="${esc(tr("Son 14 günde açılan hesaplar") + ": " + gunler.join(", "))}">${gunler.map((v, i) => `<div class="cubuk" title="${esc(gunAdi(i))}: ${v}">${v ? `<b>${v}</b>` : ""}<i style="height:${Math.round((v / enCok) * 80)}%"></i><em>${esc(gunAdi(i))}</em></div>`).join("")}</div>
        </div>
        <div class="kart"><h2>Sunucu</h2>
          <dl class="bilgi">
            <dt>Sürüm</dt><dd class="num" data-noi18n>${esc(o.surum)} · Node ${esc(o.node)}</dd>
            <dt>Çalışma süresi</dt><dd>${esc(sure(o.calisma))} <span class="ipucu">(${esc(zaman(o.baslangic))})</span></dd>
            <dt>Bellek</dt><dd>${cubuk(oran(bellekKul, o.bellek.toplam))}<span class="ipucu">${mb(bellekKul)} / ${mb(o.bellek.toplam)} · Zar Masası ${mb(o.bellek.sunucu)}</span></dd>
            ${o.disk ? `<dt>Disk</dt><dd>${cubuk(oran(diskKul, o.disk.toplam))}<span class="ipucu">${mb(diskKul)} / ${mb(o.disk.toplam)} · ${mb(o.disk.bos)} boş</span></dd>` : ""}
            <dt>İşlemci yükü</dt><dd class="num">${o.yuk.map(x => x.toFixed(2)).join(" · ")} <span class="ipucu">(${o.cekirdek} ${tr("çekirdek")}; 1, 5, 15 dk)</span></dd>
            <dt>Veritabanı</dt><dd>${mb(o.veri.veritabani)} · ${sayi(o.veri.belge)} ${tr("belge")}</dd>
            <dt>Yüklenen dosyalar</dt><dd>${sayi(o.veri.dosyaSayi)} ${tr("dosya")} · ${mb(o.veri.dosyaBoyut)}</dd>
          </dl>
        </div>
      </div>
      <div class="kart" style="margin-top:14px"><h2>Sunucu yedekleri</h2>${yedekHtml(o.yedek)}</div>`;
  }
  function yedekHtml(y) {
    if (!y) return `<p class="ipucu">Otomatik yedek henüz hiç çalışmadı. Kurmak için sunucuda <code>bash deploy/kur.sh</code> çalıştırman yeter; her gece 04:17'de (Türkiye saati) yedek alınır.</p>`;
    const uzak = y.uzak === "tamam" ? `başka yere de kopyalandı (${esc(y.uzakHedef || "")})` : y.uzak === "hata" ? `<b style="color:var(--bad)">başka yere kopyalanamadı</b>${y.hata ? ": " + esc(y.hata) : ""}` : "yalnızca sunucuda duruyor (başka bir yere kopyalama ayarlanmamış)";
    const eski = Date.now() - new Date(y.t).getTime() > 36 * 3600 * 1000;
    return `<p class="ipucu">Son yedek: <b${eski ? ' style="color:var(--bad)"' : ""}>${zaman(new Date(y.t).getTime())}</b> · ${mb(y.boyut || 0)} · ${uzak}. Sunucuda son ${y.yerelSayi || "?"} yedek saklanıyor.${eski ? " Son yedek bir günden eski: sunucuda <code>tail ~/zm-yedekler/yedek.log</code> ile bak." : ""}</p>`;
  }

  /* ---------------- Hatalar ---------------- */
  const TUR_AD = { http: "Sayfa isteği", islem: "Sunucu işlemi", konsol: "Sunucu günlüğü", yakalanmamis: "Yakalanmamış", hata: "Betik hatası", soz: "Yakalanmamış söz", istemci: "Tarayıcı" };
  function hatalarHtml() {
    const h = st.hata, v = h.veri;
    const seg = (ad, alan, deger) => `<button type="button" data-hsuz="${alan}" data-v="${deger}" aria-pressed="${h[alan] === deger}">${ad}</button>`;
    const ust = `<p class="ipucu">Sunucuda ya da oyuncuların tarayıcısında beklenmeyen bir hata olursa burada toplanır. Aynı hata tek satırda sayılır. Düzelttirmek için <b>Kopyala</b> deyip Claude'a yapıştırabilirsin. Çözüldü dediğin hata yeniden olursa kendiliğinden yeniden açılır.</p>
      <div class="arac">
        <div class="seg" role="group" aria-label="Durum">${seg("Açık", "durum", "acik")}${seg("Çözülen", "durum", "cozuldu")}${seg("Hepsi", "durum", "hepsi")}</div>
        <div class="seg" role="group" aria-label="Kaynak">${seg("Her yer", "kaynak", "")}${seg("Sunucu", "kaynak", "sunucu")}${seg("Tarayıcı", "kaynak", "tarayici")}</div>
        <input class="f" type="search" id="hata-ara" placeholder="Hata iletisinde ara…" value="${esc(h.q)}" aria-label="Hata iletisinde ara">
        <span class="sp"></span>
        <button type="button" class="btn sm" data-y="cozulenleri-sil">Çözülenleri sil</button>
        <button type="button" class="btn sm kotu" data-y="hepsini-sil">Hepsini sil</button>
      </div>`;
    if (!v) return ust + `<div class="yukleniyor">Yükleniyor…</div>`;
    if (!v.gruplar.length) return ust + `<div class="bos buyuk"><h2>${h.durum === "acik" ? "Açık hata yok 🎉" : "Kayıt yok"}</h2><p>${h.durum === "acik" ? "Şu an bakılması gereken bir hata yok." : "Bu süzgece uyan hata kaydı yok."}</p></div>`;
    return ust + `<div class="hatalar">${v.gruplar.map(hataKart).join("")}</div>`;
  }
  function hataKart(g) {
    const yeni = !g.cozuldu && Date.now() - g.son < 3600000;
    return `<article class="hata${g.cozuldu ? " cozuldu" : ""}">
      <div class="hata-ust"><span class="etiket ${g.kaynak}">${g.kaynak === "sunucu" ? "Sunucu" : "Tarayıcı"}</span><span class="etiket">${esc(TUR_AD[g.tur] || g.tur)}</span>${yeni ? `<span class="etiket yeni">Son 1 saatte</span>` : ""}${g.yeniden && !g.cozuldu ? `<span class="etiket">Yeniden oldu</span>` : ""}${g.cozuldu ? `<span class="etiket">✓ Çözüldü</span>` : ""}
        <span class="sp"></span><span class="kac num" title="${esc(tr("Kaç kez oldu"))}">×${sayi(g.sayi)}</span><span class="ipucu">${tr("son")}: ${esc(once(g.son))}</span></div>
      <p class="hata-mesaj" data-noi18n>${g.ad ? `<b>${esc(g.ad)}:</b> ` : ""}${esc(g.mesaj)}</p>
      <p class="ipucu">${tr("İlk")}: ${esc(zaman(g.ilk))}${g.ornekler[0] && g.ornekler[0].islem ? ` · ${tr("işlem")}: <code data-noi18n>${esc(g.ornekler[0].islem)}</code>` : ""}${g.ornekler[0] && g.ornekler[0].sayfa ? ` · ${tr("sayfa")}: <code data-noi18n>${esc(g.ornekler[0].sayfa)}</code>` : ""}</p>
      <details><summary>Ayrıntılar</summary>
        ${g.yigin ? `<pre data-noi18n>${esc(g.yigin)}</pre>` : ""}
        <table class="ornekler"><thead><tr><th>Zaman</th><th>Kişi</th><th>Yer</th><th>Tarayıcı</th></tr></thead><tbody>${g.ornekler.map(o => `<tr><td>${esc(zaman(o.t))}</td><td>${o.uid ? kisiBag(o.uid, o.kisi || o.uid) : "—"}</td><td data-noi18n>${esc(o.islem || o.sayfa || o.satir || "—")}</td><td title="${esc(o.tarayici || "")}">${esc(tarayiciAdi(o.tarayici))}</td></tr>`).join("")}</tbody></table>
      </details>
      <div class="hata-dugme">
        <button type="button" class="btn sm" data-y="hata-kopyala" data-id="${esc(g.id)}">📋 Kopyala</button>
        ${g.cozuldu ? `<button type="button" class="btn sm" data-y="hata-ac" data-id="${esc(g.id)}">Yeniden aç</button>` : `<button type="button" class="btn sm pri" data-y="hata-coz" data-id="${esc(g.id)}">✓ Çözüldü</button>`}
        <button type="button" class="btn sm kotu" data-y="hata-sil" data-id="${esc(g.id)}">Sil</button>
      </div></article>`;
  }
  function hataMetni(g) {
    const o = g.ornekler[0] || {};
    return [`[Zar Masası hata kaydı] ${g.kaynak === "sunucu" ? "Sunucu" : "Tarayıcı"} · ${TUR_AD[g.tur] || g.tur} · ${g.sayi} kez · ilk ${new Date(g.ilk).toISOString()} · son ${new Date(g.son).toISOString()}`,
      (g.ad ? g.ad + ": " : "") + g.mesaj, o.islem ? "İşlem: " + o.islem : "", o.sayfa ? "Sayfa: " + o.sayfa : "", o.satir ? "Yer: " + o.satir : "", o.tarayici ? "Tarayıcı: " + o.tarayici : "", "", g.yigin || ""].filter((x, i) => x || i === 6).join("\n");
  }
  async function hatalariYukle() {
    const h = st.hata;
    try { h.veri = await Z.call("hataListe", { durum: h.durum, kaynak: h.kaynak || null, q: h.q }); if (st.ozet) st.ozet.hatalar = h.veri.ozet; } catch (e) { h.veri = { gruplar: [], ozet: {} }; tost(e.message); }
  }

  /* ---------------- Hesaplar ---------------- */
  function hesaplarHtml() {
    const h = st.hesap;
    const form = `<form class="yeni-hesap" data-form="hesap-ac"><input class="f" name="k" maxlength="20" placeholder="Kullanıcı adı" required autocomplete="off" aria-label="Kullanıcı adı"><input class="f" name="s" type="text" minlength="8" maxlength="200" placeholder="Şifre (en az 8)" required autocomplete="off" aria-label="Şifre">
        <select class="f" name="r" aria-label="Rol"><option value="tester">Tester</option><option value="">Rolsüz</option><option value="admin">Admin</option></select><button class="btn pri">Hesap aç</button></form>`;
    if (!h.liste) return `<div class="yukleniyor">Yükleniyor…</div>`;
    const k = h.kota || { kisiler: {}, varsayilan: 0, maxDosya: 0 };
    const q = h.q.toLocaleLowerCase("tr");
    const say = { hepsi: h.liste.length, admin: 0, tester: 0, cevrimici: 0, askida: 0 };
    for (const x of h.liste) { if (x.rol) say[x.rol]++; if (x.cevrimici) say.cevrimici++; if (x.askida) say.askida++; }
    const l = h.liste.filter(x => (!q || String(x.kullanici).toLocaleLowerCase("tr").includes(q)) && (h.suz === "hepsi" || (h.suz === "cevrimici" ? x.cevrimici : h.suz === "askida" ? x.askida : x.rol === h.suz)));
    const seg = (ad, d) => `<button type="button" data-hesuz="${d}" aria-pressed="${h.suz === d}">${ad} <span class="say">${say[d]}</span></button>`;
    const mbs = b => Math.round(b / 1048576 * 10) / 10;
    const satir = x => {
      const kt = k.kisiler[x.id];
      return `<tr class="${x.askida ? "askida" : ""}">
        <td>${x.cevrimici ? `<span class="nokta" title="${esc(tr("Çevrimiçi"))}"></span> ` : ""}${kisiBag(x.id, x.kullanici, x.renk, x.foto)} ${x.rol ? `<span class="etiket ${x.rol}">${ROL_AD[x.rol]}</span>` : ""}${x.askida ? ` <span class="etiket aski" title="${esc(x.askida.neden || "")}">Askıda</span>` : ""}</td>
        <td title="${esc(zaman(x.seen))}">${esc(once(x.seen))}</td>
        <td>${esc(tarih(x.created))}${x.acan ? `<br><span class="ipucu">${tr("açan")}: <span data-noi18n>${esc(x.acan)}</span></span>` : ""}</td>
        <td>${x.eposta ? "✓" : `<span class="ipucu">—</span>`}</td>
        <td>${kt ? `<span class="num">${mbs(kt.kullanilan)}</span> / <input type="number" min="0" step="10" data-kota="${esc(x.id)}" value="${kt.ozel ? mbs(kt.kota) : ""}" placeholder="${mbs(k.varsayilan)}" aria-label="${esc(x.kullanici)} ${esc(tr("yükleme kotası (MB)"))}" style="width:72px"> MB` : "—"}</td>
        <td>${x.sabit ? `<span class="ipucu">ZM_ADMIN</span>` : `<select data-rol="${esc(x.id)}" aria-label="${esc(x.kullanici)} ${esc(tr("rolü"))}"><option value=""${!x.rol ? " selected" : ""}>Rol yok</option><option value="tester"${x.rol === "tester" ? " selected" : ""}>Tester</option><option value="admin"${x.rol === "admin" ? " selected" : ""}>Admin</option></select>`}</td>
        <td>${x.sabit || x.id === (Z.me() || {}).id ? "" : x.askida ? `<button type="button" class="btn sm" data-y="aski-kaldir" data-id="${esc(x.id)}">Askıdan çıkar</button>` : `<button type="button" class="btn sm kotu" data-y="aski-ac" data-id="${esc(x.id)}">Askıya al</button>`}
          ${x.id !== (Z.me() || {}).id ? `<button type="button" class="btn sm" data-y="oturum-kapat" data-id="${esc(x.id)}" title="${esc(tr("Bütün cihazlarda çıkış yaptırır; yeniden şifresiyle girer"))}">Oturumları kapat</button>` : ""}</td></tr>
        ${h.aski === x.id ? `<tr><td colspan="7"><form class="aski-form" data-form="aski" data-id="${esc(x.id)}"><input class="f" name="neden" maxlength="300" placeholder="Neden (giriş ekranında kendisine gösterilir, isteğe bağlı)" aria-label="Askıya alma nedeni"><button class="btn sm kotu">Askıya al</button><button type="button" class="btn sm" data-y="aski-vazgec">Vazgeç</button></form><p class="ipucu">Askıdaki hesap giriş yapamaz; açık bağlantıları hemen kapanır. Verileri silinmez, istediğinde askıdan çıkarabilirsin.</p></td></tr>` : ""}`;
    };
    return `${h.not ? `<p class="not" role="status">${esc(h.not)}</p>` : ""}
      <details class="kart" style="margin-bottom:14px"${h.liste.length < 3 ? " open" : ""}><summary><b>Yeni hesap aç</b> <span class="ipucu">(test hesabı ya da başka bir admin için)</span></summary><div style="margin-top:10px">${form}
        <p class="ipucu"><b>Admin</b> hesap açar, rol verir ve botları kontrol eder. <b>Tester</b> bütün masalarda botları kontrol eder: otomatik oynamayı kapatıp botun yerine hamle yapar, kart masasında botun elini görüp onun adına oynar. Kimse kendini admin yapamaz; ilk admin sunucudaki <code>ZM_ADMIN</code> ayarıyla belirlenir.</p></div></details>
      <div class="arac">
        <input class="f" type="search" id="hesap-ara" placeholder="Kullanıcı adı ara…" value="${esc(h.q)}" aria-label="Kullanıcı adı ara">
        <div class="seg" role="group" aria-label="Süzgeç">${seg("Hepsi", "hepsi")}${seg("Çevrimiçi", "cevrimici")}${seg("Admin", "admin")}${seg("Tester", "tester")}${seg("Askıda", "askida")}</div>
      </div>
      <p class="ipucu">Yükleme alanı: herkes varsayılan olarak ${mbs(k.varsayilan)} MB yükleyebilir, bir dosya en çok ${mbs(k.maxDosya)} MB olabilir (sunucuda <code>ZM_KOTA</code> ve <code>ZM_MAX_DOSYA</code>). Bir kişiye ayrı kota vermek için MB yaz; boş bırakırsan varsayılana döner.</p>
      <div class="tablo-kap"><table class="hesaplar"><thead><tr><th>Hesap</th><th>Son giriş</th><th>Kayıt</th><th>E-posta</th><th>Yüklenen</th><th>Rol</th><th>İşlemler</th></tr></thead>
        <tbody>${l.slice(0, 500).map(satir).join("") || `<tr><td colspan="7" class="ipucu">Bu süzgece uyan hesap yok.</td></tr>`}</tbody></table></div>
      ${l.length > 500 ? `<p class="ipucu">İlk 500 hesap gösteriliyor; aramayla daralt.</p>` : ""}`;
  }
  async function hesaplariYukle() {
    try { st.hesap.liste = await Z.call("hesapListe", {}); } catch (e) { st.hesap.liste = []; tost(e.message); }
    try { st.hesap.kota = await Z.call("kotaListe", {}); } catch (e) {}
  }

  /* ---------------- Çevrimiçi ---------------- */
  function cevrimiciHtml() {
    const l = st.cevrimici; if (!l) return `<div class="yukleniyor">Yükleniyor…</div>`;
    if (!l.length) return `<div class="bos buyuk"><h2>Şu an kimse bağlı değil</h2></div>`;
    return `<p class="ipucu">Şu an ${l.length} kişi bağlı. Liste her 30 saniyede yenilenir.</p><div class="liste">${l.map(k => `<div class="satir">${kisiBag(k.id, k.kullanici || k.ad, k.renk, k.foto)}${k.rol ? `<span class="etiket ${k.rol}">${ROL_AD[k.rol]}</span>` : ""}${!k.kullanici ? `<span class="etiket">Hesapsız</span>` : ""}
      <span class="ipucu">${k.cihaz > 1 ? `${k.cihaz} ${tr("cihaz/sekme")} · ` : ""}${tr("bağlandı")}: ${esc(once(k.baglandi))}</span><span class="sp"></span>
      ${k.oyunlar.length ? k.oyunlar.map(o => `<span class="etiket" title="${esc(tr("Şu an bu oyunda"))}">🎲 <span data-noi18n>${esc(o.ad)}</span></span>`).join(" ") : `<span class="ipucu">ana ekranda</span>`}</div>`).join("")}</div>`;
  }

  /* ---------------- Şikâyetler ---------------- */
  const kisiLink = k => (k ? kisiBag(k.id, k.kullanici || k.ad, k.renk, k.foto) : "<i>silinmiş hesap</i>");
  function sikayetlerHtml() {
    const v = st.sikayet; if (!v) return `<div class="yukleniyor">Yükleniyor…</div>`;
    if (!v.sikayetler.length) return `<div class="bos buyuk"><h2>Şikâyet yok</h2><p>Oyuncular bir profildeki ⋯ düğmesinden şikâyet gönderebilir.</p></div>`;
    const YER = { profil: "Profil", mesaj: "Özel mesaj", forum: "Forum" };
    const kart = s => `<article class="sikayet${s.durum === "acik" ? " acik" : ""}">
        <div class="hata-ust"><b>${kisiLink(s.kimeKisi)}</b><span class="etiket aski">${esc(v.nedenler[s.neden] || s.neden)}</span><span class="ipucu">${YER[s.yer && s.yer.tur] || ""} · ${zaman(s.t)}${s.kimeToplam > 1 ? ` · bu kişi hakkında ${s.kimeToplam} şikâyet` : ""}</span><span class="sp"></span>
          ${s.durum === "acik" ? `<button class="btn sm" data-y="sikayet-kapat" data-id="${esc(s.id)}">İncelendi, kapat</button>` : `<span class="ipucu">Kapatan: ${esc(s.kapatanAd || "?")}</span><button class="btn sm" data-y="sikayet-ac" data-id="${esc(s.id)}">Yeniden aç</button>`}</div>
        <p class="ipucu">Şikâyet eden: ${kisiLink(s.kimdenKisi)}${s.yer && s.yer.tur === "forum" ? ` · <a href="/forum/${encodeURIComponent(s.yer.konu)}" target="_blank" rel="noopener">forum konusunu aç</a>` : ""}</p>
        ${s.aciklama ? `<p data-noi18n>${esc(s.aciklama)}</p>` : ""}
        ${s.kanit && s.kanit.metin ? `<blockquote data-noi18n><b>${esc(s.kanit.baslik || "")}</b><br>${esc(s.kanit.metin)}</blockquote>` : ""}
        ${s.kanit && s.kanit.iletiler && s.kanit.iletiler.length ? `<details><summary class="ipucu">Eklenen son ${s.kanit.iletiler.length} özel mesaj</summary>${s.kanit.iletiler.map(i => `<blockquote><b>${i.kimden === "sikayet-edilen" ? "Şikâyet edilen" : "Şikâyet eden"}</b> <span class="ipucu">${zaman(i.t)}</span><br><span data-noi18n>${esc(i.text || (i.resim ? "📷" : ""))}</span></blockquote>`).join("")}</details>` : ""}
      </article>`;
    return `<p class="ipucu">${v.acik ? `${v.acik} açık şikâyet var.` : "Açık şikâyet yok."} Kişiyi askıya almak için <b>Hesaplar</b> sekmesini kullan.</p><div class="hatalar">${v.sikayetler.slice(0, 100).map(kart).join("")}</div>`;
  }

  /* ---------------- Yükleme ---------------- */
  async function yukle(sekme) {
    sekme = sekme || st.sekme;
    try { st.ozet = await Z.call("yonetimOzet", {}); } catch (e) { tost(e.message); }
    if (sekme === "hatalar") await hatalariYukle();
    else if (sekme === "hesaplar") await hesaplariYukle();
    else if (sekme === "cevrimici") { try { st.cevrimici = await Z.call("cevrimici", {}); } catch (e) { st.cevrimici = []; } }
    else if (sekme === "sikayetler") { try { st.sikayet = await Z.call("sikayetListe", {}); } catch (e) { st.sikayet = { sikayetler: [], nedenler: {}, acik: 0 }; } }
    if (sekme === st.sekme) ciz();
  }

  /* ---------------- Olaylar ---------------- */
  ana.addEventListener("click", async e => {
    const sk = e.target.closest("[data-sekme]");
    if (sk) { if (location.hash !== "#" + sk.dataset.sekme) location.hash = sk.dataset.sekme; return; }
    const hs = e.target.closest("[data-hsuz]");
    if (hs) { st.hata[hs.dataset.hsuz] = hs.dataset.v; st.hata.veri = null; ciz(); await hatalariYukle(); ciz(); return; }
    const he = e.target.closest("[data-hesuz]");
    if (he) { st.hesap.suz = he.dataset.hesuz; ciz(); return; }
    const b = e.target.closest("[data-y]"); if (!b) return;
    const id = b.dataset.id, ne = b.dataset.y;
    try {
      if (ne === "yenile") { b.disabled = true; await yukle(); return; }
      if (ne === "hata-kopyala") {
        const g = st.hata.veri.gruplar.find(x => x.id === id); if (!g) return;
        try { await navigator.clipboard.writeText(hataMetni(g)); tost(tr("Hata panoya kopyalandı")); }
        catch (x) { const t = document.createElement("textarea"); t.value = hataMetni(g); document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); tost(tr("Hata panoya kopyalandı")); }
        return;
      }
      if (ne === "hata-coz" || ne === "hata-ac") { b.disabled = true; await cagir("hataCozuldu", { hata: id, geri: ne === "hata-ac" }); await hatalariYukle(); return ciz(); }
      if (ne === "hata-sil") { b.disabled = true; await cagir("hataSil", { hata: id }); await hatalariYukle(); return ciz(); }
      if (ne === "cozulenleri-sil" || ne === "hepsini-sil") {
        if (!confirm(tr(ne === "hepsini-sil" ? "Bütün hata kayıtları silinsin mi?" : "Çözüldü diye işaretlenen hata kayıtları silinsin mi?"))) return;
        const r = await cagir("hataSil", { hepsi: true, cozulenler: ne === "cozulenleri-sil" }); tost(`${r.silinen} ${tr("kayıt silindi")}`);
        await hatalariYukle(); return ciz();
      }
      if (ne === "aski-ac") { st.hesap.aski = id; ciz(); const i = ana.querySelector('[data-form="aski"] input'); if (i) i.focus(); return; }
      if (ne === "aski-vazgec") { st.hesap.aski = null; return ciz(); }
      if (ne === "aski-kaldir") { b.disabled = true; await cagir("hesapAskiya", { kisi: id, aski: false }); tost(tr("Hesap askıdan çıkarıldı")); await hesaplariYukle(); return ciz(); }
      if (ne === "oturum-kapat") {
        const x = (st.hesap.liste || []).find(y => y.id === id);
        if (!confirm(`${x ? x.kullanici : ""}: ${tr("bütün cihazlardaki oturumları kapatılsın mı? Yeniden şifresiyle girmesi gerekir.")}`)) return;
        const r = await cagir("oturumKapat", { kisi: id }); tost(`${r.oturum} ${tr("oturum kapatıldı")}`); await hesaplariYukle(); return ciz();
      }
      if (ne === "sikayet-kapat" || ne === "sikayet-ac") { b.disabled = true; await cagir("sikayetKapat", { sikayet: id, ac: ne === "sikayet-ac" }); return yukle("sikayetler"); }
    } catch (err) { b.disabled = false; }
  });
  let araT = null;
  ana.addEventListener("input", e => {
    if (e.target.id === "hesap-ara") { st.hesap.q = e.target.value; clearTimeout(araT); araT = setTimeout(ciz, 150); }
    if (e.target.id === "hata-ara") { st.hata.q = e.target.value; clearTimeout(araT); araT = setTimeout(async () => { await hatalariYukle(); ciz(); }, 300); }
  });
  ana.addEventListener("change", async e => {
    const kt = e.target.closest("[data-kota]");
    if (kt) { try { const r = await cagir("kotaAyar", { kisi: kt.dataset.kota, mb: kt.value ? Number(kt.value) : 0 }); tost(`${tr("Kota")}: ${Math.round(r.kota / 1048576)} MB`); } catch (err) {} return; }
    const s = e.target.closest("[data-rol]");
    if (s) { try { await cagir("rolVer", { kisi: s.dataset.rol, rol: s.value || null }); tost(tr("Rol güncellendi")); } catch (err) {} await hesaplariYukle(); ciz(); }
  });
  ana.addEventListener("submit", async e => {
    const f = e.target.closest("form[data-form]"); if (!f) return;
    e.preventDefault();
    const btn = f.querySelector("button"); btn.disabled = true;
    try {
      if (f.dataset.form === "hesap-ac") {
        const r = await cagir("hesapAc", { kullanici: f.k.value.trim(), sifre: f.s.value, rol: f.r.value || null });
        st.hesap.not = `${r.kullanici} ${tr("hesabı açıldı")}${r.rol ? " (" + ROL_AD[r.rol] + ")" : ""}. ${tr("Şifresini kendisine güvenli bir yoldan ilet.")}`;
      } else if (f.dataset.form === "aski") {
        await cagir("hesapAskiya", { kisi: f.dataset.id, aski: true, neden: f.neden.value });
        st.hesap.aski = null; tost(tr("Hesap askıya alındı"));
      }
      await hesaplariYukle(); ciz();
    } catch (err) { btn.disabled = false; }
  });
  window.addEventListener("hashchange", () => { sekmeOku(); ciz(); yukle(); });
  window.addEventListener("zm-lang", () => ciz());
  // Açık sekme 30 saniyede bir tazelenir (sayfa arka plandayken değil; yazarken çizim bozulmasın).
  setInterval(() => {
    if (document.hidden || !st.ozet) return;
    const a = document.activeElement; if (a && ana.contains(a) && a.matches("input,select,textarea")) return;
    if (st.sekme === "ozet" || st.sekme === "cevrimici") yukle();
  }, 30000);

  /* ---------------- Açılış ---------------- */
  (async () => {
    if (!Z) { ana.innerHTML = `<div class="bos buyuk"><h2>Sunucuya bağlanılamadı</h2></div>`; return; }
    await Z.ready;
    const me = Z.me() || {};
    if (!(Z.isOwner() || me.rol === "admin")) {
      ana.innerHTML = `<div class="bos buyuk"><h2>Bu sayfa yalnızca adminler için</h2><p>Yönetim paneline yalnızca admin hesapları girebilir. İlk admin sunucudaki <code>ZM_ADMIN</code> ayarıyla belirlenir.</p><a class="btn pri" href="/">Ana sayfaya dön</a></div>`;
      return;
    }
    document.title = tr("Yönetim paneli") + " · Zar Masası";
    sekmeOku(); ciz(); yukle();
  })();
})();
