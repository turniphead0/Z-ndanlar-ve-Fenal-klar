/* Sesli sohbet: FRP masalarında, masa oyunlarında (tahta, kart, okey…), forum başlıklarında, özel mesajlarda ve
   sohbet gruplarında. Sayfa kendi bağlamını bulur (hangi masa, başlık ya da konuşma açık) ve sol altta bir
   "Sesli sohbet" düğmesi gösterir (mesaj ekranında sağ üstte "Sesli ara").

   Gelen arama: özel mesajda ya da grupta biri sesli sohbet başlatınca ötekilerin açık sayfalarında üstte bir kart
   çıkar (kısa bir zil sesiyle): Katıl / Reddet. Kart, telefon bildirimi değildir; sayfa açıkken görünür.
   Masaüstündeki mesaj paneli (/mobil?gomulu=1, bir çerçeve) sesi kendisi açmaz: "Sesli ara" düğmesi üstteki
   sayfanın sesli sohbetini kullanır (window.top.zmSesli.ara).

   Akış: 1) bilgilendirme ve açık rıza (bir kez; sunucuda saklanır, geri çekilebilir)
         2) mikrofon izni (önce neden istendiği anlatılır, sonra tarayıcı sorar)
         3) ses girişi seçimi ve ses seviyesi denemesi (seçim bu cihazda hatırlanır)
         4) odaya katılma: mikrofon kapalı girer, düğmeyle açılır.
   Ses sunucudan geçmez: odadakiler birbirine WebRTC ile doğrudan bağlanır (oda en çok 8 kişi). Sunucu yalnızca
   bağlantı mesajlarını taşır; doğrudan bağlanamayanlar sunucudaki TURN aktarıcısından geçer (server/sesli.js). */
(function () {
  "use strict";
  if (window.ZM_POP || window.__zmSesli) return; // ayrı pencerelerde yok; sayfada bir kez
  let GOMULU; // mesajlar paneli gibi gömülü çerçevede: yalnızca düğme, ses üstteki sayfada
  try { GOMULU = window.top !== window; if (GOMULU && !window.top.document) return; } catch (e) { return; }
  window.__zmSesli = true;
  if (!window.RTCPeerConnection || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

  const LS = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const T = s => (window.tr ? window.tr(s) : s);
  const ayar = Object.assign({ giris: "", cikis: "", gizliIP: false, seviye: {}, sustur: {}, gurultu: true, kapi: false, kapiEsik: 8 }, LS.get("zm-sesli", {}));
  const kaydet = () => LS.set("zm-sesli", ayar);

  const st = {
    Z: null, baglam: null, izlenen: null, izUyeler: [], acik: false, adim: "", hata: "",
    riza: false, turn: false, oda: null, odaAd: "", ice: [], uyeler: [], sessiz: true, hedef: null, bilgi: "", cagrilar: new Map(),
    yerel: null, esler: new Map(), ctx: null, olcer: null, konusan: new Set(), cihazlar: [], cikislar: [], ayarAcik: false, katiliyor: false,
  };

  /* ---------------- Bağlam: bu sayfada hangi oda ---------------- */
  function baglamBul() {
    const p = location.pathname, h = location.hash; let m;
    if ((m = /^\/forum\/(t[0-9a-z]{1,40})\/?$/.exec(p))) return { oda: "forum:" + m[1] };
    if (p.startsWith("/mobil") && (m = /^#forum-konu\/(t[0-9a-z]{1,40})/.exec(h))) return { oda: "forum:" + m[1] };
    if (p.startsWith("/oyunlar") && (m = /^#(b[a-z0-9]{6,24})$/.exec(h))) return { oda: "masa:" + m[1] };
    // Mobil görünüm (ve masaüstündeki mesaj paneli): özel mesaj ve grup sohbeti.
    if (p.startsWith("/mobil")) {
      const ben = st.Z && st.Z.me && st.Z.me();
      if ((m = /^#mesaj\/(u-[0-9a-f]{8,40})$/.exec(h)) && ben && ben.id && ben.id !== m[1]) return { oda: dmOda(ben.id, m[1]), sohbet: "dm" };
      if ((m = /^#grup\/(gr-[0-9a-f]{12})$/.exec(h))) return { oda: "grup:" + m[1], sohbet: "grup" };
    }
    if (p === "/" || p === "/index.html") {
      try {
        // FRP masası (web/app.html): açık oyun ve bu kişi o oyunun üyesi.
        /* global G, S, ME, members */
        if (typeof G !== "undefined" && G && G.id && S && S.games && S.games[G.id] && ME && ME.id && members(S.games[G.id]).includes(ME.id)) return { oda: "frp:" + G.id };
      } catch (e) {}
    }
    return null;
  }

  const dmOda = (a, b) => "dm:" + [a, b].sort().join("_");

  /* ---------------- Görünüm ---------------- */
  const CSS = `
.zs-hap{position:fixed;left:16px;bottom:calc(16px + var(--zs-alt,0px));z-index:34;display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line,#C8D0CB);background:var(--surface,#F7F9F6);color:var(--ink,#1B2226);
  border-radius:999px;padding:8px 14px;font:600 14px/1.2 inherit;font-family:inherit;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.18)}
.zs-hap:hover{border-color:var(--accent,#1F6F6B)}
.zs-hap.icinde{background:var(--accent,#1F6F6B);color:var(--accent-ink,#fff);border-color:var(--accent,#1F6F6B)}
.zs-hap .zs-say{background:var(--accent-soft,#D3E6E2);color:var(--ink,#1B2226);border-radius:999px;padding:1px 7px;font-size:12px}
.zs-hap.icinde .zs-say{background:rgba(255,255,255,.25);color:inherit}
.zs-hap svg{flex:none}
.zs-panel{position:fixed;left:16px;bottom:calc(64px + var(--zs-alt,0px));z-index:57;width:min(360px,calc(100vw - 32px));max-height:min(560px,calc(100vh - 90px));overflow:auto;background:var(--surface,#F7F9F6);color:var(--ink,#1B2226);
  border:1px solid var(--line,#C8D0CB);border-top:3px solid var(--accent,#1F6F6B);border-radius:10px;box-shadow:0 18px 44px rgba(0,0,0,.28);padding:12px 14px;font-size:14px;line-height:1.45}
.zs-panel h3{margin:0 0 8px;font-size:16px;display:flex;align-items:center;gap:8px}
.zs-panel h3 .zs-x{margin-left:auto;background:none;border:0;color:inherit;font-size:20px;line-height:1;cursor:pointer;padding:2px 6px}
.zs-panel p{margin:6px 0}
.zs-panel ul.zs-metin{margin:6px 0;padding-left:18px}.zs-panel ul.zs-metin li{margin:4px 0}
.zs-panel label{display:block;margin:8px 0 4px;font-weight:600}
.zs-panel label.zs-kutu{display:flex;gap:8px;align-items:flex-start;font-weight:400}
.zs-panel select{width:100%;padding:6px;border:1px solid var(--line,#C8D0CB);border-radius:6px;background:var(--surface-2,#EEF2EE);color:inherit;font:inherit}
.zs-dug{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.zs-panel button.zs-b{border:1px solid var(--line,#C8D0CB);background:var(--surface-2,#EEF2EE);color:inherit;border-radius:6px;padding:7px 12px;font:inherit;font-weight:600;cursor:pointer}
.zs-panel button.zs-b.pri{background:var(--accent,#1F6F6B);color:var(--accent-ink,#fff);border-color:var(--accent,#1F6F6B)}
.zs-panel button.zs-b.kotu{color:var(--bad,#B3261E)}
.zs-panel button.zs-b:disabled{opacity:.5;cursor:default}
.zs-panel button.zs-link{background:none;border:0;color:var(--accent,#1F6F6B);text-decoration:underline;cursor:pointer;padding:0;font:inherit}
.zs-hata{color:var(--bad,#B3261E);font-weight:600}
.zs-not{color:var(--muted,#5A666A);font-size:13px}
.zs-olcer{height:8px;border-radius:4px;background:var(--surface-2,#EEF2EE);border:1px solid var(--line,#C8D0CB);overflow:hidden;margin-top:6px}
.zs-olcer{position:relative}.zs-olcer i{display:block;height:100%;width:0;background:var(--good,#2E7D32);transition:width .1s}
.zs-olcer b{position:absolute;top:-2px;bottom:-2px;width:2px;background:var(--bad,#B3261E)}
.zs-panel input[type=range].zs-esik{width:100%}
.zs-uyeler{list-style:none;margin:8px 0;padding:0;display:grid;gap:6px}
.zs-uye{display:grid;grid-template-columns:auto 1fr auto;gap:8px;align-items:center;padding:6px 8px;border-radius:8px;background:var(--surface-2,#EEF2EE)}
.zs-nokta{width:12px;height:12px;border-radius:50%;background:var(--line,#C8D0CB);box-shadow:0 0 0 0 transparent;transition:box-shadow .12s,background .12s}
.zs-uye.konusuyor .zs-nokta{background:var(--good,#2E7D32);box-shadow:0 0 0 4px color-mix(in srgb,var(--good,#2E7D32) 35%,transparent)}
.zs-uye .zs-ad{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.zs-uye .zs-durum{font-size:12px;color:var(--muted,#5A666A)}
.zs-uye input[type=range]{width:84px}
.zs-uye .zs-ic{display:flex;align-items:center;gap:4px}
.zs-uye button{background:none;border:1px solid var(--line,#C8D0CB);border-radius:6px;padding:2px 6px;cursor:pointer;color:inherit;font:inherit;font-size:12px}
.zs-kontrol{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.zs-kontrol .zs-mik{flex:1}
.zs-mik.acik{background:var(--good,#2E7D32)!important;border-color:var(--good,#2E7D32)!important;color:#fff!important}
.zs-hap.zs-ust{left:auto;right:16px;bottom:auto;top:var(--zs-ust,70px)}
.zs-panel.zs-ust{left:auto;right:16px;bottom:auto;top:calc(var(--zs-ust,70px) + 48px);max-height:calc(100vh - var(--zs-ust,70px) - 64px)}
.zs-hap.onde{z-index:95}.zs-panel.onde{z-index:96}
.zs-bilgi{background:var(--accent-soft,#D3E6E2);border-radius:8px;padding:6px 10px}
.zs-cagrilar{position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));z-index:120;display:grid;gap:8px;width:min(420px,calc(100vw - 20px))}
.zs-cagri{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:center;background:var(--surface,#F7F9F6);color:var(--ink,#1B2226);border:1px solid var(--line,#C8D0CB);border-left:4px solid var(--good,#2E7D32);
  border-radius:12px;padding:10px 12px;box-shadow:0 14px 36px rgba(0,0,0,.3);font-size:14px;line-height:1.35;animation:zsGel .25s ease-out}
.zs-cagri .zs-zil{grid-row:span 2;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--good,#2E7D32);color:#fff;animation:zsZil 1.2s ease-in-out infinite}
.zs-cagri b{display:block}.zs-cagri small{color:var(--muted,#5A666A)}
.zs-cagri .zs-dug{grid-column:2;margin-top:4px}
.zs-cagri button{border:1px solid var(--line,#C8D0CB);background:var(--surface-2,#EEF2EE);color:inherit;border-radius:8px;padding:8px 14px;font:inherit;font-weight:600;cursor:pointer;min-height:40px}
.zs-cagri button.kabul{background:var(--good,#2E7D32);border-color:var(--good,#2E7D32);color:#fff}
.zs-cagri button.ret{color:var(--bad,#B3261E)}
@keyframes zsGel{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:none}}
@keyframes zsZil{0%,100%{transform:rotate(0)}10%,30%{transform:rotate(-14deg)}20%,40%{transform:rotate(14deg)}50%{transform:rotate(0)}}
@media (prefers-reduced-motion:reduce){.zs-cagri,.zs-cagri .zs-zil{animation:none}}
@media (max-width:600px){.zs-hap{left:10px;bottom:calc(10px + var(--zs-alt,env(safe-area-inset-bottom,0px)));padding:7px 12px}.zs-panel{left:8px;right:8px;width:auto;bottom:calc(58px + var(--zs-alt,env(safe-area-inset-bottom,0px)))}
  .zs-hap.zs-ust{left:auto;right:10px;bottom:auto}.zs-panel.zs-ust{left:8px;right:8px;bottom:auto;top:calc(var(--zs-ust,70px) + 46px)}}
`;
  const IKON_MIK = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/></svg>`;
  const IKON_TEL = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>`;
  const IKON_KAPALI = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 2l20 20M9 9v2a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.9-.7M19 10a7 7 0 0 1-1.1 3.8M5 10a7 7 0 0 0 10.6 6M12 17v5M8 22h8"/></svg>`;
  let hap = null, panel = null;

  function kurGorunum() {
    const s = document.createElement("style"); s.textContent = CSS; document.head.appendChild(s);
    hap = document.createElement("button"); hap.type = "button"; hap.className = "zs-hap"; hap.hidden = true;
    hap.setAttribute("aria-haspopup", "dialog");
    hap.addEventListener("click", () => {
      if (GOMULU) { const u = ust(); if (u && st.baglam) u.ara(st.baglam.oda); return; }
      // Mesaj ekranında "Sesli ara" doğrudan arar (rıza ya da mikrofon izni yoksa önce o adımlar).
      if (!st.oda && !st.acik && st.baglam && st.baglam.sohbet) return ara(st.baglam.oda);
      st.acik = !st.acik; if (st.acik && !st.oda) { st.hedef = null; adimBelirle(); } ciz();
    });
    panel = document.createElement("div"); panel.className = "zs-panel"; panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", T("Sesli sohbet"));
    panel.addEventListener("click", tikla); panel.addEventListener("change", degisti); panel.addEventListener("input", degisti);
    document.body.append(hap, panel);
    document.addEventListener("keydown", e => { if (e.key === "Escape" && st.acik) { st.acik = false; ciz(); } });
  }

  // Mesaj ekranında (sohbet kutusu altta) düğme sağ üstte durur; açık bir mesaj paneli varsa onun önüne çıkar.
  function yerlesim() {
    const sohbet = !!(st.baglam && st.baglam.sohbet);
    if (sohbet) { const h = document.querySelector("header.ust"); const alt = h ? Math.round(h.getBoundingClientRect().bottom) : 56; document.documentElement.style.setProperty("--zs-ust", alt + 10 + "px"); }
    const onde = !GOMULU && !!document.querySelector(".zm-spano:not([hidden])");
    hap.classList.toggle("zs-ust", sohbet); panel.classList.toggle("zs-ust", sohbet);
    hap.classList.toggle("onde", onde); panel.classList.toggle("onde", onde);
  }
  function hapCiz() {
    if (GOMULU) return gomuluCiz();
    // Gelen aramadan katılırken (bağlamı olmayan sayfada da) panel açık kalır.
    const gorunur = !!(st.baglam || st.oda || (st.acik && st.hedef));
    hap.hidden = !gorunur; if (!gorunur) { st.acik = false; panel.hidden = true; return; }
    if (st.oda) {
      hap.className = "zs-hap icinde";
      hap.innerHTML = `${st.sessiz ? IKON_KAPALI : IKON_MIK}<span>${esc(T(st.sessiz ? "Sesli sohbette (mikrofon kapalı)" : "Sesli sohbette"))}</span><span class="zs-say" data-noi18n>${st.uyeler.length}</span>`;
    } else {
      const n = st.izUyeler.length;
      hap.className = "zs-hap";
      const sohbet = st.baglam && st.baglam.sohbet, dm = sohbet === "dm";
      hap.innerHTML = `${sohbet ? IKON_TEL : IKON_MIK}<span>${esc(T(n && sohbet ? "Sesli sohbete katıl" : dm ? "Sesli ara" : "Sesli sohbet"))}</span>${n ? `<span class="zs-say" data-noi18n>${n}</span>` : ""}`;
    }
    hap.title = T("Sesli sohbet");
    yerlesim();
  }
  // Gömülü çerçevede düğme, üstteki sayfanın sesli sohbet durumunu gösterir.
  const ust = () => { try { return window.top.zmSesli && window.top.zmSesli.ara ? window.top.zmSesli : null; } catch (e) { return null; } };
  function gomuluCiz() {
    const u = ust(), d = u ? u.durum() : null;
    hap.hidden = !(st.baglam && u);
    if (hap.hidden) return;
    const icinde = d.oda === st.baglam.oda;
    hap.className = "zs-hap zs-ust" + (icinde ? " icinde" : "");
    const h = document.querySelector("header.ust"); document.documentElement.style.setProperty("--zs-ust", (h ? Math.round(h.getBoundingClientRect().bottom) : 56) + 10 + "px");
    hap.innerHTML = icinde ? `${d.sessiz ? IKON_KAPALI : IKON_MIK}<span>${esc(T("Sesli sohbette"))}</span><span class="zs-say" data-noi18n>${d.uyeler}</span>`
      : `${IKON_TEL}<span>${esc(T(st.baglam.sohbet === "dm" ? "Sesli ara" : "Sesli sohbet"))}</span>`;
  }

  // Panelde hangi adım: rıza yoksa rıza, izin yoksa izin, sonra giriş seçimi.
  async function adimBelirle() {
    if (!st.riza) { st.adim = "riza"; return; }
    let izin = "prompt";
    try { izin = (await navigator.permissions.query({ name: "microphone" })).state; } catch (e) {}
    st.adim = izin === "granted" || st.yerel ? "giris" : "izin";
    if (st.adim === "giris") { await cihazlariAl(); if (!st.yerel) await mikrofonAc().catch(() => {}); }
    ciz();
  }

  function ciz() {
    if (!hap) return;
    hapCiz();
    panel.hidden = !st.acik || hap.hidden;
    if (panel.hidden) { olcerDurdurBosta(); return; }
    const baslik = `<h3>${IKON_MIK}<span>${esc(T("Sesli sohbet"))}</span><button class="zs-x" data-a="kapat" aria-label="${esc(T("Kapat"))}">×</button></h3>`;
    const hata = st.hata ? `<p class="zs-hata" role="alert">${esc(T(st.hata))}</p>` : "";
    let govde = "";
    if (st.oda && !st.ayarAcik) govde = odaHtml();
    else if (st.adim === "riza") govde = rizaHtml();
    else if (st.adim === "izin") govde = izinHtml();
    else govde = girisHtml();
    panel.innerHTML = baslik + hata + govde;
    st.olcer = panel.querySelector(".zs-olcer i");
  }

  function rizaHtml() {
    return `<p><b>${esc(T("Bilgilendirme ve açık rıza"))}</b></p>
<ul class="zs-metin">
<li>${esc(T("Sesli sohbete katıldığında mikrofonundan gelen ses, aynı odadaki kişilere gerçek zamanlı iletilir."))}</li>
<li>${esc(T("Ses kaydedilmez; ne sunucuda ne başka bir yerde saklanmaz."))}</li>
<li>${esc(T("Ses tarayıcından diğer katılımcılara şifreli olarak doğrudan gider. Doğrudan bağlantı kurulamazsa Zar Masası sunucusundaki aktarıcıdan geçer; aktarıcı sesi çözemez."))}</li>
<li>${esc(T("Doğrudan bağlantı için IP adresin odadaki kişilerin cihazlarına görünebilir. İstemezsen ayarlardan \"IP adresimi gizle\" seçeneğini açabilirsin."))}</li>
<li>${esc(T("Sunucu odada kimlerin olduğunu ve mikrofonların açık mı kapalı mı olduğunu yalnızca oda açıkken bilir. Hesabında yalnızca bu onayın tarihi saklanır."))}</li>
<li>${esc(T("Mikrofonun odaya kapalı girer; konuşmak için açarsın. Odadakileri kendin için susturabilirsin. Engellediğin kişiyle aynı odada birbirinizi duymazsınız."))}</li>
<li>${esc(T("Rızanı istediğin zaman sesli sohbet ayarlarından geri çekebilirsin. Geri çekince sesli sohbetten çıkarsın."))}</li>
</ul>
<label class="zs-kutu"><input type="checkbox" id="zsRiza"> <span>${esc(T("Okudum. Sesimin yukarıda anlatıldığı gibi işlenmesine açık rıza veriyorum."))}</span></label>
<div class="zs-dug"><button class="zs-b pri" data-a="riza" disabled>${esc(T("Onayla ve devam et"))}</button><button class="zs-b" data-a="kapat">${esc(T("Vazgeç"))}</button></div>`;
  }

  function izinHtml() {
    return `<p>${esc(T("Konuşabilmen için tarayıcın mikrofonuna erişmek için izin isteyecek. Mikrofonu yalnızca sesli sohbetteyken kullanırız."))}</p>
<p class="zs-not">${esc(T("İzin penceresi çıkınca \"İzin ver\" de. Yanlışlıkla engellersen adres çubuğundaki kilit simgesinden mikrofon iznini açabilirsin."))}</p>
<div class="zs-dug"><button class="zs-b pri" data-a="izin">${esc(T("Mikrofon iznini ver"))}</button><button class="zs-b" data-a="kapat">${esc(T("Vazgeç"))}</button></div>`;
  }

  function girisHtml() {
    const sec = (liste, secili, bos) => liste.map(d => `<option value="${esc(d.deviceId)}"${d.deviceId === secili ? " selected" : ""} data-noi18n>${esc(d.label || bos)}</option>`).join("");
    const cikisDestek = "setSinkId" in HTMLMediaElement.prototype && st.cikislar.length;
    const farkli = st.oda && st.baglam && st.baglam.oda !== st.oda;
    const hedefNot = st.hedef && st.hedef !== (st.baglam && st.baglam.oda) && !st.oda ? `<p class="zs-bilgi">${esc(T("Hazır olunca \"Sesli sohbete katıl\" de."))}</p>` : "";
    return `${hedefNot}<label for="zsGiris">${esc(T("Ses girişi (mikrofon)"))}</label>
<select id="zsGiris">${st.cihazlar.length ? sec(st.cihazlar, ayar.giris || (st.cihazlar[0] || {}).deviceId, T("Mikrofon")) : `<option value="">${esc(T("Varsayılan mikrofon"))}</option>`}</select>
<div class="zs-olcer" aria-hidden="true"><i></i>${ayar.kapi ? `<b style="left:${ayar.kapiEsik}%"></b>` : ""}</div>
<p class="zs-not">${esc(T("Konuşunca çubuk dolmalı. Dolmuyorsa başka bir giriş seç."))}</p>
<label class="zs-kutu"><input type="checkbox" id="zsGurultu"${ayar.gurultu !== false ? " checked" : ""}> <span>${esc(T("Gürültü engelleme (fan, uğultu ve yankıyı azaltır)"))}</span></label>
<label class="zs-kutu"><input type="checkbox" id="zsKapi"${ayar.kapi ? " checked" : ""}> <span>${esc(T("Ses kapısı: konuşmadığımda mikrofonumu tamamen sustur (klavye, tıkırtı)"))}</span></label>
${ayar.kapi ? `<label for="zsEsik">${esc(T("Ses kapısı eşiği"))}</label><input type="range" class="zs-esik" id="zsEsik" min="2" max="40" value="${ayar.kapiEsik}">
<p class="zs-not">${esc(T("Kırmızı çizgi eşik. Normal konuşurken çubuk çizgiyi geçmeli, sustuğunda altında kalmalı."))}</p>` : ""}
${cikisDestek ? `<label for="zsCikis">${esc(T("Ses çıkışı (hoparlör ya da kulaklık)"))}</label><select id="zsCikis"><option value="">${esc(T("Varsayılan"))}</option>${sec(st.cikislar, ayar.cikis, T("Hoparlör"))}</select>` : ""}
${st.turn ? `<label class="zs-kutu"><input type="checkbox" id="zsGizli"${ayar.gizliIP ? " checked" : ""}> <span>${esc(T("IP adresimi gizle (ses her zaman sunucudaki aktarıcıdan geçer)"))}</span></label>` : ""}
<div class="zs-dug">${st.oda ? `<button class="zs-b pri" data-a="ayarKapat">${esc(T("Tamam"))}</button>` : `<button class="zs-b pri" data-a="katil"${st.katiliyor ? " disabled" : ""}>${esc(T("Sesli sohbete katıl"))}</button>`}${farkli ? `<button class="zs-b" data-a="gec">${esc(T("Bu sayfanın odasına geç"))}</button>` : ""}</div>
<p class="zs-not">${esc(T("Odaya mikrofonun kapalı girersin."))} <button class="zs-link" data-a="rizaGeri">${esc(T("Rızamı geri çek"))}</button></p>`;
  }

  const kopuk = e => e.durum === "failed" || (e.durum !== "connected" && Date.now() - e.basladi > 20000);
  function odaHtml() {
    const ben = st.Z.peer();
    const satir = u => {
      const benim = u.peer === ben, e = st.esler.get(u.peer), durum = benim ? T("Sen") : e && kopuk(e) ? T("Bağlanamadı") : e && e.durum !== "connected" ? T("Bağlanıyor…") : "";
      const susturdum = !benim && ayar.sustur[u.by];
      return `<li class="zs-uye${st.konusan.has(u.peer) ? " konusuyor" : ""}" data-peer="${esc(u.peer)}"><span class="zs-nokta" aria-hidden="true"></span>
<span><span class="zs-ad" data-noi18n>${window.zmKisi ? window.zmKisi(u.by, u.ad, { ic: true }) : esc(u.ad)}</span><br><span class="zs-durum">${u.sessiz ? esc(T("mikrofon kapalı")) : esc(T("mikrofon açık"))}${durum ? " · " + esc(durum) : ""}</span></span>
<span class="zs-ic">${benim ? "" : `<input type="range" min="0" max="100" value="${Math.round((ayar.seviye[u.by] ?? 1) * 100)}" data-seviye="${esc(u.by)}" aria-label="${esc(T("Ses düzeyi"))}"><button type="button" data-a="sustur" data-by="${esc(u.by)}" aria-pressed="${susturdum ? "true" : "false"}">${esc(T(susturdum ? "Aç" : "Sustur"))}</button>`}</span></li>`;
    };
    const farkli = st.baglam && st.baglam.oda !== st.oda;
    const sorunlu = [...st.esler.values()].some(kopuk);
    const arama = /^(dm|grup):/.test(st.oda || ""), yalniz = arama && st.uyeler.length <= 1;
    const bilgi = st.bilgi ? `<p class="zs-bilgi" role="status">${esc(st.bilgi)}</p>` : yalniz ? `<p class="zs-bilgi" role="status">${esc(T(st.oda.startsWith("dm:") ? "Aranıyor… Karşı taraf katılınca konuşmaya başlayabilirsiniz." : "Gruptakilere haber verildi. Katılanlar burada görünecek."))}</p>` : "";
    return `<p>${arama ? IKON_TEL + " " : ""}<b data-noi18n>${esc(st.odaAd)}</b> <span class="zs-not">· ${st.uyeler.length}/8</span></p>${bilgi}
<ul class="zs-uyeler">${st.uyeler.map(satir).join("")}</ul>
${sorunlu ? `<p class="zs-not">${esc(T("Bazı kişilerle ses bağlantısı kurulamadı. Ağ sesli bağlantıyı engelliyor olabilir."))} <a href="/baglanti" target="_blank" rel="noopener">${esc(T("Bağlantı testini aç"))}</a></p>` : ""}
${farkli ? `<p class="zs-not">${esc(T("Bu sayfanın kendi sesli odası var."))} <button class="zs-link" data-a="gec">${esc(T("Bu sayfanın odasına geç"))}</button></p>` : ""}
<div class="zs-kontrol"><button class="zs-b zs-mik${st.sessiz ? "" : " acik"}" data-a="mik" aria-pressed="${st.sessiz ? "false" : "true"}">${st.sessiz ? IKON_KAPALI : IKON_MIK} ${esc(T(st.sessiz ? "Mikrofonu aç" : "Mikrofonu kapat"))}</button>
<button class="zs-b" data-a="ayarAc">${esc(T("Ayarlar"))}</button><button class="zs-b kotu" data-a="ayril">${esc(T("Ayrıl"))}</button></div>
<p class="zs-not">${esc(T("Ses kaydedilmez. Kendi sesin yalnızca odadakilere gider."))}</p>`;
  }

  /* ---------------- Panel olayları ---------------- */
  async function tikla(e) {
    const b = e.target.closest("[data-a]"); if (!b) return;
    const a = b.dataset.a; st.hata = "";
    try {
      if (a === "kapat") { st.acik = false; st.ayarAcik = false; }
      else if (a === "riza") { await st.Z.call("sesRiza", { kabul: true }); st.riza = true; await adimBelirle(); }
      else if (a === "rizaGeri") { if (!confirm(T("Sesli sohbet rızanı geri çekmek istiyor musun? Sesli sohbetten çıkarsın."))) return; await ayril(); await st.Z.call("sesRiza", { kabul: false }); st.riza = false; mikrofonKapat(); st.adim = "riza"; st.ayarAcik = false; }
      else if (a === "izin") { await mikrofonAc(); await cihazlariAl(); st.adim = "giris"; }
      else if (a === "katil") await katil(st.hedef || (st.baglam && st.baglam.oda));
      else if (a === "gec") { st.ayarAcik = false; await katil(st.baglam && st.baglam.oda); }
      else if (a === "ayril") { await ayril(); st.acik = false; }
      else if (a === "mik") await mikDegis(!st.sessiz);
      else if (a === "ayarAc") { st.ayarAcik = true; await cihazlariAl(); }
      else if (a === "ayarKapat") st.ayarAcik = false;
      else if (a === "sustur") { const by = b.dataset.by; if (ayar.sustur[by]) delete ayar.sustur[by]; else ayar.sustur[by] = 1; kaydet(); sesleriUygula(); }
    } catch (x) { st.hata = hataMetni(x); }
    ciz();
  }
  async function degisti(e) {
    const t = e.target;
    if (t.id === "zsRiza") { const b = panel.querySelector('[data-a="riza"]'); if (b) b.disabled = !t.checked; return; }
    if (e.type !== "change" && !t.dataset.seviye && t.id !== "zsEsik") return;
    try {
      if (t.id === "zsGiris") { ayar.giris = t.value; kaydet(); await mikrofonAc(true); }
      else if (t.id === "zsGurultu") { ayar.gurultu = t.checked; kaydet(); await mikrofonAc(true); }
      else if (t.id === "zsKapi") { ayar.kapi = t.checked; kaydet(); ciz(); }
      else if (t.id === "zsEsik") { ayar.kapiEsik = +t.value; kaydet(); const b = panel.querySelector(".zs-olcer b"); if (b) b.style.left = t.value + "%"; }
      else if (t.id === "zsCikis") { ayar.cikis = t.value; kaydet(); sesleriUygula(); }
      else if (t.id === "zsGizli") { ayar.gizliIP = t.checked; kaydet(); if (st.oda) { const o = st.oda; await ayril(); await katil(o); } }
      else if (t.dataset.seviye) { ayar.seviye[t.dataset.seviye] = Math.max(0, Math.min(1, t.value / 100)); kaydet(); sesleriUygula(); }
    } catch (x) { st.hata = hataMetni(x); ciz(); }
  }
  function hataMetni(x) {
    const n = x && x.name;
    if (n === "NotAllowedError" || n === "SecurityError") return "Mikrofon izni verilmedi. Adres çubuğundaki kilit simgesinden mikrofona izin verip yeniden dene.";
    if (n === "NotFoundError" || n === "OverconstrainedError") return "Mikrofon bulunamadı. Bir mikrofon tak ya da başka bir giriş seç.";
    if (n === "NotReadableError") return "Mikrofon başka bir uygulama tarafından kullanılıyor olabilir.";
    return (x && x.message) || "Bir şeyler ters gitti";
  }

  /* ---------------- Mikrofon ve cihazlar ---------------- */
  async function mikrofonAc(yeniden) {
    if (st.yerel && !yeniden) return st.yerel;
    const kisit = { echoCancellation: true, noiseSuppression: ayar.gurultu !== false, autoGainControl: true, channelCount: 1 };
    let akis;
    try { akis = await navigator.mediaDevices.getUserMedia({ audio: ayar.giris ? { ...kisit, deviceId: { exact: ayar.giris } } : kisit, video: false }); }
    catch (x) { if (ayar.giris && (x.name === "OverconstrainedError" || x.name === "NotFoundError")) { ayar.giris = ""; kaydet(); akis = await navigator.mediaDevices.getUserMedia({ audio: kisit, video: false }); } else throw x; }
    // Ses düzeyi göstergesi asıl izi dinler; karşıya bir kopyası gider. Mikrofon kapatılınca yalnızca kopya
    // susar, böylece göstergede kendi sesini yine görürsün (kapalıyken konuşursan fark edersin).
    const iz = akis.getAudioTracks()[0];
    // Gönderilen ses bir kazanç düğümünden geçer: ses kapısı (konuşmadığında tamamen sessiz) bunu açıp kapatır.
    const ctx = ctxAl(); let gonder;
    if (st.kapi) { try { st.kapi.src.disconnect(); } catch (x) {} st.kapi = null; }
    if (ctx) {
      const src = ctx.createMediaStreamSource(akis), kazanc = ctx.createGain(), hedef = ctx.createMediaStreamDestination();
      src.connect(kazanc); kazanc.connect(hedef);
      gonder = hedef.stream.getAudioTracks()[0]; st.kapi = { src, kazanc, acik: true, son: 0 };
    } else gonder = iz.clone();
    gonder.enabled = !st.sessiz;
    const eski = st.yerel, eskiG = st.gonderIz; st.yerel = akis; st.gonderIz = gonder;
    // Bağlı herkese yeni girişi gönder (bağlantıyı yeniden kurmadan).
    for (const e of st.esler.values()) if (e.gonderen) await e.gonderen.replaceTrack(gonder).catch(() => {});
    if (eski) eski.getTracks().forEach(t => t.stop());
    if (eskiG) eskiG.stop();
    if (!ayar.giris) { const s = iz.getSettings ? iz.getSettings() : {}; if (s.deviceId) { ayar.giris = s.deviceId; kaydet(); } }
    olcerKur();
    return akis;
  }
  function mikrofonKapat() { if (st.kapi) { try { st.kapi.src.disconnect(); } catch (x) {} st.kapi = null; } if (st.yerel) st.yerel.getTracks().forEach(t => t.stop()); if (st.gonderIz) st.gonderIz.stop(); st.yerel = null; st.gonderIz = null; }
  async function cihazlariAl() {
    try {
      const l = await navigator.mediaDevices.enumerateDevices();
      st.cihazlar = l.filter(d => d.kind === "audioinput" && d.deviceId !== "communications");
      st.cikislar = l.filter(d => d.kind === "audiooutput" && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications");
    } catch (e) {}
  }
  if (navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener("devicechange", async () => { await cihazlariAl(); if (st.acik && (st.adim === "giris" || st.ayarAcik)) ciz(); });
  // Mikrofon izni yalnızca sesli sohbetteyken ya da panelde giriş seçerken açık kalır.
  function olcerDurdurBosta() { if (!st.oda && st.yerel) mikrofonKapat(); }

  /* ---------------- Konuşanı bulma (ses düzeyi) ---------------- */
  const olcumler = new Map(); // peer -> { an, buf }
  function ctxAl() { if (!st.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (C) st.ctx = new C(); } if (st.ctx && st.ctx.state === "suspended") st.ctx.resume().catch(() => {}); return st.ctx; }
  function analizEkle(anahtar, akis) {
    const ctx = ctxAl(); if (!ctx || !akis) return;
    try { const kaynak = ctx.createMediaStreamSource(akis), an = ctx.createAnalyser(); an.fftSize = 512; kaynak.connect(an); olcumler.set(anahtar, { an, kaynak, buf: new Uint8Array(an.fftSize) }); } catch (e) {}
  }
  function analizSil(anahtar) { const o = olcumler.get(anahtar); if (o) { try { o.kaynak.disconnect(); } catch (e) {} olcumler.delete(anahtar); } }
  function olcerKur() { analizSil("ben"); analizEkle("ben", st.yerel); }
  const duzey = o => { o.an.getByteTimeDomainData(o.buf); let t = 0; for (const v of o.buf) { const x = (v - 128) / 128; t += x * x; } return Math.sqrt(t / o.buf.length); };
  setInterval(() => {
    if (!olcumler.size) return;
    const ben = olcumler.get("ben"), benD = ben ? duzey(ben) : 0;
    if (st.olcer && panel && !panel.hidden) st.olcer.style.width = Math.min(100, benD * 400) + "%";
    if (!st.oda) return;
    const yeni = new Set();
    if (!st.sessiz && benD > 0.04 && (!st.kapi || st.kapi.acik) && st.Z.peer()) yeni.add(st.Z.peer());
    for (const [p, o] of olcumler) if (p !== "ben" && duzey(o) > 0.03) yeni.add(p);
    const degisti = yeni.size !== st.konusan.size || [...yeni].some(p => !st.konusan.has(p));
    st.konusan = yeni;
    if (degisti && panel && !panel.hidden) panel.querySelectorAll(".zs-uye").forEach(li => li.classList.toggle("konusuyor", yeni.has(li.dataset.peer)));
  }, 150);

  // Ses kapısı: kendi ses düzeyin eşiğin altındaysa (konuşmuyorsan) gönderilen ses kısılır; klavye, fan ve oda
  // uğultusu karşıya gitmez. Konuşmaya başlayınca hemen açılır, susunca kısa bir süre sonra kapanır.
  setInterval(() => {
    const k = st.kapi, ben = olcumler.get("ben"); if (!k || !st.ctx) return;
    let ac = true;
    if (ayar.kapi && ben) { const now = Date.now(); if (duzey(ben) * 400 >= ayar.kapiEsik) k.son = now; ac = now - k.son < 350; }
    if (ac !== k.acik) { k.acik = ac; k.kazanc.gain.setTargetAtTime(ac ? 1 : 0, st.ctx.currentTime, ac ? 0.01 : 0.06); }
  }, 40);

  /* ---------------- Oda ve bağlantılar ---------------- */
  async function katil(oda) {
    if (!oda) return;
    if (st.katiliyor) return; st.katiliyor = true;
    try {
      ctxAl();
      await mikrofonAc();
      if (st.oda && st.oda !== oda) await ayril();
      const r = await st.Z.call("sesKatil", { oda, sessiz: true });
      st.oda = r.oda; st.odaAd = r.ad; st.ice = r.ice || []; st.turn = !!r.turn; st.sessiz = true; st.ayarAcik = false; st.hedef = null; st.bilgi = "";
      cagriKapat(r.oda);
      if (st.gonderIz) st.gonderIz.enabled = false;
      if (sonListe && sonListe.oda === st.oda) uyelerGeldi(sonListe);
    } finally { st.katiliyor = false; }
  }
  async function ayril() {
    const oda = st.oda; st.oda = null; st.uyeler = []; st.konusan.clear(); st.bilgi = "";
    for (const p of [...st.esler.keys()]) esKapat(p);
    mikrofonKapat(); analizSil("ben");
    if (oda) await st.Z.call("sesAyril", {}).catch(() => {});
  }
  async function mikDegis(sessiz) {
    if (!sessiz && !st.yerel) await mikrofonAc();
    st.sessiz = sessiz;
    if (st.gonderIz) st.gonderIz.enabled = !sessiz;
    if (st.oda) await st.Z.call("sesDurum", { sessiz });
  }

  // Her iki kişi arasında tek bağlantı: kimliği küçük olan teklif eder, diğeri yanıtlar (çakışma olmaz).
  function esKur(peer) {
    let e = st.esler.get(peer); if (e) return e;
    const ben = st.Z.peer();
    const pc = new RTCPeerConnection({ iceServers: st.ice, iceTransportPolicy: ayar.gizliIP && st.turn ? "relay" : "all" });
    e = { pc, teklifci: ben < peer, bekleyen: [], ses: null, durum: "new", gonderen: null, tekrar: 0, basladi: Date.now() };
    st.esler.set(peer, e);
    // 20 saniyede bağlanamadıysa listede "Bağlanamadı" ve ne yapılacağı görünsün.
    setTimeout(() => { if (st.esler.get(peer) === e && e.durum !== "connected" && st.acik && !st.ayarAcik) ciz(); }, 20500);
    const gonder = veri => st.Z.call("sesSinyal", { kime: peer, veri }).catch(() => {});
    pc.onicecandidate = ev => { if (ev.candidate) gonder({ aday: ev.candidate.toJSON() }); };
    pc.ontrack = ev => {
      const akis = ev.streams[0] || new MediaStream([ev.track]);
      if (!e.ses) { e.ses = new Audio(); e.ses.autoplay = true; e.ses.setAttribute("playsinline", ""); }
      e.ses.srcObject = akis; sesleriUygula(); e.ses.play().catch(() => {});
      analizSil(peer); analizEkle(peer, akis);
    };
    pc.onconnectionstatechange = () => {
      e.durum = pc.connectionState;
      // Bağlantı koptuysa teklif eden ağ yolunu yeniden arar (ICE yeniden başlatma), birkaç kez dener.
      if (pc.connectionState === "failed" && e.teklifci && e.tekrar < 3) { e.tekrar++; try { pc.restartIce(); } catch (x) {} }
      if (pc.connectionState === "connected") e.tekrar = 0;
      if (st.acik && !st.ayarAcik) ciz();
    };
    pc.onnegotiationneeded = async () => {
      if (!e.teklifci) return;
      try { await pc.setLocalDescription(); gonder({ sdp: pc.localDescription.toJSON ? pc.localDescription.toJSON() : { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); } catch (x) { console.warn("[sesli]", x); }
    };
    if (e.teklifci && st.gonderIz) e.gonderen = pc.addTrack(st.gonderIz, new MediaStream([st.gonderIz]));
    return e;
  }
  function esKapat(peer) {
    const e = st.esler.get(peer); if (!e) return;
    try { e.pc.close(); } catch (x) {}
    if (e.ses) { e.ses.srcObject = null; }
    analizSil(peer); st.esler.delete(peer);
  }
  async function sinyalGeldi(m) {
    if (m.oda !== st.oda) return;
    const e = esKur(m.kimden), pc = e.pc, v = m.veri || {};
    try {
      if (v.sdp) {
        await pc.setRemoteDescription(v.sdp);
        if (v.sdp.type === "offer") {
          // Yanıtlayan kendi sesini, teklifteki ses kanalına ekler (yeni kanal açılmaz, yeniden pazarlık gerekmez).
          if (!e.gonderen && st.gonderIz) e.gonderen = pc.addTrack(st.gonderIz, new MediaStream([st.gonderIz]));
          await pc.setLocalDescription();
          st.Z.call("sesSinyal", { kime: m.kimden, veri: { sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } } }).catch(() => {});
        }
        for (const a of e.bekleyen.splice(0)) await pc.addIceCandidate(a).catch(() => {});
      } else if (v.aday) {
        if (!pc.remoteDescription) e.bekleyen.push(v.aday); else await pc.addIceCandidate(v.aday).catch(() => {});
      }
    } catch (x) { console.warn("[sesli]", x); }
  }
  // Üye listesi katılma yanıtından önce gelebilir: son liste saklanır, katılınca uygulanır.
  let sonListe = null;
  function uyelerGeldi(m) {
    sonListe = m;
    if (m.oda !== st.oda) return;
    st.uyeler = m.uyeler || [];
    if (st.uyeler.length > 1) st.bilgi = "";
    const ben = st.Z.peer(), var_ = new Set(st.uyeler.map(u => u.peer));
    for (const p of [...st.esler.keys()]) if (!var_.has(p)) esKapat(p);
    for (const u of st.uyeler) if (u.peer !== ben) esKur(u.peer);
    sesleriUygula(); ciz();
  }
  function sesleriUygula() {
    const by = new Map(st.uyeler.map(u => [u.peer, u.by]));
    for (const [p, e] of st.esler) {
      if (!e.ses) continue;
      const kisi = by.get(p);
      e.ses.muted = !!(kisi && ayar.sustur[kisi]);
      e.ses.volume = kisi && ayar.seviye[kisi] != null ? ayar.seviye[kisi] : 1;
      if (ayar.cikis && e.ses.setSinkId && e.ses.sinkId !== ayar.cikis) e.ses.setSinkId(ayar.cikis).catch(() => {});
    }
  }

  /* ---------------- İzleme: odaya girmeden kaç kişi konuşuyor ---------------- */
  async function izle() {
    const oda = st.baglam && !st.oda ? st.baglam.oda : null;
    if (oda === st.izlenen) return;
    st.izlenen = oda; st.izUyeler = [];
    try { const r = await st.Z.call("sesIzle", { oda }); if (st.izlenen === oda && r && r.uyeler) st.izUyeler = r.uyeler; } catch (e) {}
    hapCiz();
  }

  /* ---------------- Dışarıdan: arama başlat / katıl ---------------- */
  // Bir odaya katılmak için paneli açar: rıza ve mikrofon izni hazırsa hemen katılır, değilse adımları gösterir.
  async function ara(oda) {
    if (!oda || !hap) return;
    st.hata = ""; st.hedef = oda; st.ayarAcik = false; cagriKapat(oda);
    if (st.oda === oda) { st.acik = true; return ciz(); }
    st.acik = true;
    if (!st.riza) { st.adim = "riza"; return ciz(); }
    let izin = "prompt";
    try { izin = (await navigator.permissions.query({ name: "microphone" })).state; } catch (e) {}
    if (izin === "granted" || st.yerel) {
      try { await katil(oda); } catch (x) { st.hata = hataMetni(x); st.adim = "giris"; await cihazlariAl(); }
    } else st.adim = "izin";
    ciz();
  }

  /* ---------------- Gelen arama kartı ---------------- */
  let kutu = null, zil = null;
  function cagriGeldi(m, sessizGel) {
    if (!m || !m.oda || st.oda === m.oda) return;
    st.cagrilar.set(m.oda, { ...m, geldi: Date.now() });
    cagriCiz();
    if (!sessizGel) zilCal();
    try { window.dispatchEvent(new CustomEvent("zm-ses-cagri", { detail: { oda: m.oda, tur: m.tur, ad: m.ad, kimden: m.kimden, kimdenAd: m.kimdenAd } })); } catch (e) {}
    // Uzun süre yanıtlanmayan kart kendiliğinden kapanır (arama sürüyorsa sohbet ekranındaki düğmeden katılınır).
    setTimeout(() => { const c = st.cagrilar.get(m.oda); if (c && Date.now() - c.geldi >= 59000) cagriKapat(m.oda); }, 60000);
  }
  function cagriKapat(oda) {
    if (!st.cagrilar.delete(oda)) return;
    cagriCiz();
  }
  function cagriCiz() {
    if (!kutu) { kutu = document.createElement("div"); kutu.className = "zs-cagrilar"; kutu.setAttribute("aria-live", "assertive"); kutu.addEventListener("click", cagriTikla); document.body.appendChild(kutu); }
    if (!st.cagrilar.size) { kutu.hidden = true; kutu.innerHTML = ""; zilDur(); return; }
    kutu.hidden = false;
    kutu.innerHTML = [...st.cagrilar.values()].map(c => {
      const [on, son] = (T(c.tur === "dm" ? "{0} seni sesli arıyor" : "{0} grubunda sesli sohbet başladı") + "").split("{0}");
      const baslik = `<b>${esc(on || "")}<span data-noi18n>${esc(c.tur === "dm" ? c.kimdenAd : c.ad)}</span>${esc(son || "")}</b>`;
      const alt = c.tur === "dm" ? T("Özel mesaj · sesli arama") : `${esc(T("Başlatan:"))} <span data-noi18n>${esc(c.kimdenAd)}</span>`;
      const not = st.oda ? `<br><small>${esc(T("Katılırsan şu anki sesli sohbetten çıkarsın."))}</small>` : "";
      return `<div class="zs-cagri" role="alertdialog" aria-label="${esc(T("Gelen sesli arama"))}"><span class="zs-zil">${IKON_TEL}</span>${baslik}<small>${alt}${not}</small>
<div class="zs-dug"><button type="button" class="kabul" data-c="katil" data-oda="${esc(c.oda)}">${esc(T("Katıl"))}</button><button type="button" class="ret" data-c="ret" data-oda="${esc(c.oda)}">${esc(T(c.tur === "dm" ? "Reddet" : "Şimdi değil"))}</button></div></div>`;
    }).join("");
  }
  function cagriTikla(e) {
    const b = e.target.closest("[data-c]"); if (!b) return;
    const oda = b.dataset.oda; zilDur();
    if (b.dataset.c === "katil") ara(oda);
    else { cagriKapat(oda); st.Z.call("sesReddet", { oda }).catch(() => {}); }
  }
  // Kısa, yumuşak bir zil: iki ton, iki saniyede bir, en çok 30 saniye. Telefon titreşimi destekliyorsa titrer.
  function zilCal() {
    zilDur();
    const bas = Date.now();
    const cal = () => {
      if (!st.cagrilar.size || Date.now() - bas > 30000) return zilDur();
      try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
      const ctx = ctxAl(); if (!ctx || ctx.state !== "running") return;
      try {
        const t = ctx.currentTime, g = ctx.createGain(); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, t);
        [[660, 0], [880, 0.22]].forEach(([f, d]) => { const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f; o.connect(g); o.start(t + d); o.stop(t + d + 0.2); });
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.03); g.gain.setValueAtTime(0.12, t + 0.38); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      } catch (e) {}
    };
    cal(); zil = setInterval(cal, 2000);
  }
  function zilDur() { if (zil) { clearInterval(zil); zil = null; } }

  /* ---------------- Başlat ---------------- */
  async function basla() {
    const Z = window.zmSunucu; if (!Z || !Z.olay) return;
    st.Z = Z;
    await Z.ready;
    if (GOMULU) {
      // Gömülü çerçeve: yalnızca sohbet ekranındaki düğme; ses, rıza ve aramalar üstteki sayfada.
      if (!document.body) await new Promise(r => document.addEventListener("DOMContentLoaded", r, { once: true }));
      kurGorunum();
      const k = () => { st.baglam = baglamBul(); if (st.baglam && !st.baglam.sohbet) st.baglam = null; hapCiz(); };
      k(); setInterval(k, 1000); window.addEventListener("hashchange", k);
      return;
    }
    let ilkCagrilar = [];
    try { const b = await Z.call("sesBilgi", {}); st.riza = !!b.riza; st.turn = !!b.turn; ilkCagrilar = b.cagrilar || []; } catch (e) { return; } // eski sunucu: sesli sohbet yok
    if (!document.body) await new Promise(r => document.addEventListener("DOMContentLoaded", r, { once: true }));
    kurGorunum();
    // Sayfa açılmadan önce başlamış aramalar: kart sessizce görünür (zil yalnızca yeni başlayan aramada).
    for (const c of ilkCagrilar) cagriGeldi(c, Date.now() - (c.t || 0) > 15000);
    Z.olay("sesCagri", m => cagriGeldi(m));
    Z.olay("sesCagriBitti", m => cagriKapat(m.oda));
    Z.olay("sesReddedildi", m => { if (m.oda === st.oda) { st.bilgi = T("{0} aramayı reddetti.").replace("{0}", m.ad || ""); st.acik = true; ciz(); } });
    Z.olay("ses", uyelerGeldi);
    Z.olay("sesSinyal", sinyalGeldi);
    Z.olay("sesOda", m => { if (m.oda === st.izlenen) { st.izUyeler = m.uyeler || []; hapCiz(); } });
    Z.olay("sesAtildi", () => { ayril(); st.riza = false; st.adim = "riza"; ciz(); });
    // Sunucu bağlantısı koptuysa bağlantı kimliği değişir: odaya yeniden katıl, eski bağlantıları kapat.
    Z.baglaninca(() => {
      const oda = st.oda;
      st.izlenen = null; setTimeout(izle, 0);
      // Bağlantı koparken biten aramalar kalmasın: listeyi sunucudan tazele.
      Z.call("sesBilgi", {}).then(b => { const var_ = new Set((b.cagrilar || []).map(c => c.oda)); for (const o of [...st.cagrilar.keys()]) if (!var_.has(o)) cagriKapat(o); }).catch(() => {});
      if (!oda) return;
      for (const p of [...st.esler.keys()]) esKapat(p);
      st.oda = null; const sessiz = st.sessiz;
      katil(oda).then(() => (sessiz ? null : mikDegis(false))).catch(x => { st.hata = hataMetni(x); }).then(ciz);
    });
    // Telefonda alttaki sekme çubuğunun (mobil görünüm) üstünde dur: sol alt köşede sabit bir çubuk varsa yüksekliği kadar yukarı.
    const altCubuk = () => {
      if (!hap || hap.hidden) return;
      let h = 0;
      try {
        for (const el of document.elementsFromPoint(4, innerHeight - 4)) {
          if (el === hap || el === panel || hap.contains(el) || panel.contains(el)) continue;
          for (let x = el; x && x !== document.body; x = x.parentElement) {
            const cs = getComputedStyle(x);
            if (cs.position === "fixed" || cs.position === "sticky") { const r = x.getBoundingClientRect(); if (r.top > innerHeight / 2) h = Math.max(h, innerHeight - r.top); break; }
          }
          if (h) break;
        }
        // Mobil görünümün sekme çubuğu (/mobil) sayfanın akışında durur, sabit değildir.
        const a = !h && document.getElementById("alt");
        if (a && a.offsetParent) { const r = a.getBoundingClientRect(); if (r.bottom >= innerHeight - 2) h = innerHeight - r.top; }
      } catch (e) {}
      document.documentElement.style.setProperty("--zs-alt", h + "px");
    };
    const kontrol = () => {
      altCubuk();
      const b = baglamBul(), once = st.baglam && st.baglam.oda;
      st.baglam = b;
      if ((b && b.oda) !== once) { izle(); ciz(); }
    };
    kontrol(); setInterval(kontrol, 1000);
    window.addEventListener("hashchange", kontrol); window.addEventListener("popstate", kontrol);
    window.addEventListener("pagehide", () => { if (st.oda) try { st.Z.call("sesAyril", {}); } catch (e) {} });
  }
  basla();
  // Sorun ararken (ve testlerde): oda, bağlantı durumları ve anlık ses düzeyleri.
  const olc = k => { const o = olcumler.get(k); return o ? Math.round(duzey(o) * 1000) / 1000 : null; };
  window.zmSesli = { ara: oda => ara(oda), durum: () => ({ oda: st.oda, uyeler: st.uyeler.length, sessiz: st.sessiz, kapiAcik: st.kapi ? st.kapi.acik : null, ben: olc("ben"),
    esler: [...st.esler].map(([p, e]) => ({ peer: p, durum: e.durum, duzey: olc(p), ses: !!(e.ses && e.ses.srcObject) })) }) };
})();
