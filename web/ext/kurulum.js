/* Yöneticiler için oyun kurulum sihirbazı, hazırlık listesi ve etkileşimli destek.
   - Sihirbaz: "+ Yeni oyun" artık adım adım bir sihirbaz açar. İlk adım bir oyunu yönetmek için nelerin hazır olması
     gerektiğini canlandırarak anlatır; sonra ad, sistem, başlangıç içeriği (boş, örnek kampanya, hazır macera) ve
     katılım seçilir, oyun kurulur. Eski kısa form "Hızlı form" ile hâlâ açılır.
   - Hazırlık listesi: oyunun içinde DM'e sağda bir çekmece. Karakter, harita, jeton, canavar, not, senaryo, ses ve
     oyuncu davetinin hazır olup olmadığını masadaki veriden kendiliğinden işaretler. "Göster" ilgili ekrana geçip
     düğmeyi parlayan bir çerçeve ve açıklama balonuyla gösterir.
   - Destek modu: ipuçları kutusu canlı açılır; "Bu ekranı tanıt" o ekranın parçalarını sırayla gösterir. İlk kez giren
     DM'e Destek düğmesi bir kez kendini tanıtır. */
(function () {
  "use strict";
  if (typeof S === "undefined" || typeof render !== "function") return;

  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  const az = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  const bekle = (kosul, ms = 15000) => new Promise(r => { const t0 = Date.now(); const f = () => { if (kosul()) return r(true); if (Date.now() - t0 > ms) return r(false); setTimeout(f, 150); }; f(); });

  /* ================= Simgeler ================= */
  const P = {
    sistem: '<path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 2 7 12h10zM7 12l5 10 5-10"/>',
    oyuncu: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.9.2 5 2.5 5 5.8"/>',
    karakter: '<path d="M6 3h9l3 3v15H6z"/><path d="M9 9h6M9 13h6M9 17h4"/>',
    harita: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
    jeton: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
    canavar: '<path d="M5 20c0-6 2-11 7-11s7 5 7 11"/><path d="M8 9 6 4l4 3M16 9l2-5-4 3"/><circle cx="10" cy="13" r="1"/><circle cx="14" cy="13" r="1"/>',
    not: '<path d="M4 5c3-1 5-1 8 1 3-2 5-2 8-1v14c-3-1-5-1-8 1-3-2-5-2-8-1z"/><path d="M12 6v14"/>',
    senaryo: '<path d="M6 3h12v18l-6-4-6 4z"/><path d="M9 8h6M9 11h4"/>',
    ses: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',
    goz: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    liste: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>',
    tik: '<path d="m5 12 5 5 9-10"/>'
  };
  const ikon = (k, c = "") => `<svg class="zk-i ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k] || ""}</svg>`;

  /* ================= Hazırlık maddeleri ================= */
  // ok(): masadaki veriye bakarak hazır mı; tur: "Göster" düğmesinin gezdiği yerler.
  const say = col => Object.keys(S[col] || {}).length;
  const oyun = () => S.games[G.id] || {};
  const MADDE = [
    { k: "sistem", ad: "Oyun sistemi", kisa: "Kurallar, karakter kağıdı ve zarlar buna göre gelir.",
      uzun: "Karakter kağıdı, zar tepsisi, inisiyatif ve canavar kartları seçtiğin sisteme göre değişir. Oyun kurulduktan sonra sistem değiştirilemez; oyuncularınla hangi kitabı oynayacağınızı önceden konuşun.",
      ok: () => true, tur: [{ view: "oyun", sel: ".gset .panel h3 .rbadge", t: "Sistemin burada", x: "Bu oyunun sistemi. Karakter kağıdı, zar tepsisi ve canavar kartları ona göre çalışır." }] },
    { k: "oyuncu", ad: "Oyuncular", kisa: "Arkadaşlarını davet et ya da lobiden katılmalarını bekle.",
      uzun: "Masaya kimlerin oturacağını belirle. Açık katılımda herkes lobiden girer; onaylı katılımda istekleri sen kabul edersin. Davet gönderirsen bildirim olarak düşer.",
      ok: () => (typeof members === "function" ? members(oyun()) : []).length > 1, eylem: "davet",
      tur: [{ view: "oyun", sel: ".mtbl", t: "Masadakiler", x: "Oyuna katılan herkes burada görünür. Oyunculara karakter atayabilir, birini yardımcı DM yapabilirsin." },
        { view: "oyun", sel: '[data-gk="open"]', t: "Katılım", x: "İşaretliyse herkes lobiden katılır. İşareti kaldırırsan katılma isteklerini sen onaylarsın." }] },
    { k: "karakter", ad: "Karakterler", kisa: "Her oyuncunun bir karakter kağıdı olsun.",
      uzun: "Oyuncular kendi kağıtlarını oluşturabilir ya da sen hazırlayıp onlara atarsın. Oturumdan önce can, zırh ve önemli becerilere bir göz at.",
      ok: () => say("chars") > 0,
      tur: [{ view: "karakterler", sel: ['[data-act="newchar"]', "#main .vhead"], t: "Yeni karakter", x: "Buradan yeni bir karakter kağıdı açılır. Sihirbaz adım adım sınıf, köken ve değerleri sorar." }] },
    { k: "harita", ad: "Harita", kisa: "İlk sahnenin haritası: zindan, köy, orman…",
      uzun: "Kareli bir harita çizebilir, elindeki bir resmi harita yapabilir ya da hazır haritalardan birini seçebilirsin. Oyuncular haritayı ancak sen açınca görür.",
      ok: () => say("maps") > 0,
      tur: [{ view: "harita", sel: ['[data-act="newmap"]', "#main .vhead"], t: "Harita oluştur", x: "Boş kareli bir harita açar. Yanındaki düğmelerle bir resimden ya da hazır haritalardan da başlayabilirsin." },
        { view: "harita", sel: '[data-tool="paint"]', t: "Boya", x: "Duvar, kapı, su ve arazi boyar. Sürükleyerek geniş alanları hızlıca doldurursun." }] },
    { k: "jeton", ad: "Jetonlar", kisa: "Karakterleri ve düşmanları haritaya koy.",
      uzun: "Karakter jetonları kağıtlarına bağlıdır; can değişince jeton da değişir. NPC ve canavar jetonlarını sen eklersin, istersen resim de verirsin.",
      ok: () => Object.values(S.maps || {}).some(m => Object.keys(m.tokens || {}).length),
      tur: [{ view: "harita", sel: ['[data-act="addchars"]', '[data-act="newmap"]'], t: "Karakter jetonları", x: "Masadaki bütün karakterleri tek tıkla haritaya koyar." },
        { view: "harita", sel: '[data-act="addtok"]', t: "NPC ve canavar jetonu", x: "Düşmanlar ve yan karakterler için jeton ekler. Seçince adını, rengini, canını ve resmini değiştirebilirsin." }] },
    { k: "canavar", ad: "Canavar ve NPC kartları", kisa: "Karşılaşmalar için değerler hazır olsun.",
      uzun: "Canavar kartları yalnızca sende görünür. Zırh, can ve saldırıları önceden yazarsan savaşta zarları karttan tek tıkla atarsın.",
      ok: () => say("monsters") > 0,
      tur: [{ view: "savas", sel: ['[data-act="newmon"]', "#main .vhead"], t: "Canavar kartı", x: "Yeni bir canavar kartı açar. Kartlar oyunculara görünmez; savaşta saldırıları buradan atarsın." },
        { view: "savas", sel: ['[data-act="cadd"]', '[data-act="cstart"]'], t: "Savaş sırası", x: "Savaş başlayınca karakterleri ve canavarları sıraya ekle, turları buradan yönet." }] },
    { k: "not", ad: "Notlar ve el notları", kisa: "Sırlar, NPC'ler, ipuçları ve oyunculara verilecek notlar.",
      uzun: "Gizli DM notlarına sırları ve planını yaz; oyunculara vereceğin mektup, harita parçası gibi el notlarını hazırla ve doğru anda göster.",
      ok: () => say("dmnotes") > 0 || say("notes") > 0 || say("handouts") > 0,
      tur: [{ view: "notlar", sel: ['[data-act="newnote"]', "#main .vhead"], t: "Notlar", x: "Gizli notların yalnızca sende kalır. Oyuncu notlarını herkes görür." }] },
    { k: "senaryo", ad: "Senaryo", opt: true, kisa: "Hazır bir macera ya da kendi PDF'in.",
      uzun: "Bir maceranın PDF'ini yüklersen Claude onu modüllere, sahnelere ve NPC'lere ayırır. Açık lisanslı hazır maceralar da tek tıkla masaya kurulur.",
      ok: () => !!(S.scenario && S.scenario.meta),
      tur: [{ view: "senaryo", sel: ["#mcPanel", "#main .vhead"], t: "Senaryo", x: "Senaryo PDF'ini buraya yükle ya da hazır maceralardan birini kur." }] },
    { k: "ses", ad: "Müzik ve ses", opt: true, kisa: "Sahnelere uygun müzik ve efektler.",
      uzun: "Keşif, gerilim ve savaş için birer müzik seç. Efektleri az ve yerinde kullan; herkes aynı anda duyar.",
      ok: () => say("tracks") > 0 || say("sfx") > 0,
      tur: [{ view: "ses", sel: "#main .vhead", t: "Ses", x: "Müzikler ve efektler buradan çalınır; masadaki herkes aynı anda duyar." }] },
    { k: "gorunum", ad: "Oyuncu gözüyle kontrol", opt: true, kisa: "Oyuncuların ne gördüğüne bir bak.",
      uzun: "Oyuncu görünümüne geçip haritanın, sisin ve notların oyunculara nasıl göründüğünü kontrol et. Gizli bir şey açıkta kalmasın.",
      ok: () => false,
      tur: [{ sel: '[data-vm="player"]', t: "Oyuncu görünümü", x: "Buna basınca masayı bir oyuncu gibi görürsün. DM görünümüne aynı yerden dönersin." }] }
  ];

  const isaretKey = () => "zm-hazir:" + G.id;
  const isaretler = () => { try { return new Set(JSON.parse(LS.get(isaretKey()) || "[]")); } catch (e) { return new Set(); } };
  const isaretle = (k, on) => { const s = isaretler(); on ? s.add(k) : s.delete(k); LS.set(isaretKey(), JSON.stringify([...s])); };
  const tamam = m => { try { return !!m.ok() || isaretler().has(m.k); } catch (e) { return false; } };
  const durum = () => { const z = MADDE.filter(m => !m.opt), h = z.filter(tamam).length; return { zorunlu: z.length, hazir: h, hepsi: MADDE.filter(tamam).length, toplam: MADDE.length }; };

  /* ================= Spot ışığı: "Göster" ================= */
  let SP = null; // { adimlar, i, el, kutu, kart }
  const bul = sel => { for (const s of [].concat(sel)) { const e = [...document.querySelectorAll(s)].find(x => x.offsetParent !== null || x.getClientRects().length); if (e) return e; } return null; };
  function spotKapat() {
    if (!SP) return; const s = SP; SP = null;
    removeEventListener("resize", spotYerlestir); removeEventListener("scroll", spotYerlestir, true);
    s.ov.classList.add("zk-out"); setTimeout(() => s.ov.remove(), az() ? 0 : 220);
    if (s.sonra) try { s.sonra(); } catch (e) { }
  }
  function spotYerlestir() {
    if (!SP || !SP.el) return;
    const r = SP.el.getBoundingClientRect(), p = 8, k = SP.kart, d = SP.delik;
    const x = Math.max(4, r.left - p), y = Math.max(4, r.top - p), w = Math.min(innerWidth - 8, r.width + p * 2), h = Math.min(innerHeight - 8, r.height + p * 2);
    Object.assign(d.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" }); d.hidden = false;
    // Perde: ekranın tamamını karartır, vurgulanan yerde bir delik bırakır.
    SP.perde.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x}px ${y}px, ${x}px ${y + h}px, ${x + w}px ${y + h}px, ${x + w}px ${y}px, ${x}px ${y}px)`;
    const kw = k.offsetWidth, kh = k.offsetHeight; let kx, ky, yon;
    if (y + h + kh + 18 < innerHeight) { ky = y + h + 14; yon = "ust"; }
    else if (y - kh - 18 > 0) { ky = y - kh - 14; yon = "alt"; }
    else { ky = Math.max(12, Math.min(innerHeight - kh - 12, y)); yon = x + w + kw + 20 < innerWidth ? "sol" : "sag"; }
    if (yon === "ust" || yon === "alt") kx = Math.max(12, Math.min(innerWidth - kw - 12, x + w / 2 - kw / 2));
    else kx = yon === "sol" ? x + w + 14 : Math.max(12, x - kw - 14);
    Object.assign(k.style, { left: kx + "px", top: ky + "px" }); k.dataset.yon = yon;
    const ok = k.querySelector(".zk-ok"); if (ok) { const ax = Math.max(16, Math.min(kw - 16, x + w / 2 - kx)), ay = Math.max(16, Math.min(kh - 16, y + h / 2 - ky)); ok.style.left = (yon === "ust" || yon === "alt") ? ax + "px" : ""; ok.style.top = (yon === "sol" || yon === "sag") ? ay + "px" : ""; }
  }
  async function spotCiz() {
    if (!SP) return;
    const a = SP.adimlar[SP.i];
    if (a.view && G.id && S.view !== a.view) { S.view = a.view; render(); }
    if (a.once) try { a.once(); } catch (e) { }
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (!SP) return;
    let el = bul(a.sel);
    if (el && a.ust) el = el.closest(a.ust) || el;
    // Bulunamayan adım atlanır; hiçbiri yoksa ortada açıklama kalır.
    if (!el && SP.adimlar.some((b, j) => j > SP.i)) { SP.i++; return spotCiz(); }
    SP.el = el;
    if (el) { el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: az() ? "auto" : "smooth" }); }
    const n = SP.adimlar.length, k = SP.kart;
    k.classList.remove("zk-gir"); void k.offsetWidth; k.classList.add("zk-gir");
    k.innerHTML = `<i class="zk-ok" aria-hidden="true"></i><div class="zk-kust"><span class="zk-adim">${n > 1 ? `Adım ${SP.i + 1}/${n}` : SP.baslik || "Burada"}</span><button class="btn sm" data-zk-spot="kapat" aria-label="Kapat">×</button></div>
      <h3>${esc(a.t || "")}</h3><p>${esc(a.x || "")}</p>${el ? "" : `<p class="hint">Bu ekranda şu an görünmüyor; önce bir öğe seçmen ya da oluşturman gerekebilir.</p>`}
      <div class="zk-kalt"><span class="zk-noktalar">${n > 1 ? SP.adimlar.map((_, j) => `<i class="${j === SP.i ? "on" : j < SP.i ? "gecti" : ""}"></i>`).join("") : ""}</span>
      ${SP.i > 0 ? `<button class="btn sm" data-zk-spot="geri">Geri</button>` : ""}<button class="btn sm pri" data-zk-spot="ileri">${SP.i + 1 < n ? "İleri" : "Anladım"}</button></div>`;
    if (!el) { SP.delik.hidden = true; SP.perde.style.clipPath = "none"; Object.assign(k.style, { left: Math.max(12, innerWidth / 2 - k.offsetWidth / 2) + "px", top: Math.max(12, innerHeight / 2 - k.offsetHeight / 2) + "px" }); k.dataset.yon = "yok"; }
    else { spotYerlestir(); setTimeout(spotYerlestir, az() ? 0 : 320); }
    k.querySelector('[data-zk-spot="ileri"]')?.focus({ preventScroll: true });
  }
  function spot(adimlar, baslik, sonra) {
    adimlar = (adimlar || []).filter(Boolean); if (!adimlar.length) return;
    spotKapat();
    const ov = document.createElement("div"); ov.className = "zk-spot"; ov.innerHTML = `<div class="zk-perde"></div><div class="zk-delik" hidden></div><div class="zk-kart" role="dialog" aria-modal="false" aria-live="polite"></div>`;
    document.body.appendChild(ov);
    SP = { adimlar, i: 0, ov, delik: ov.querySelector(".zk-delik"), perde: ov.querySelector(".zk-perde"), kart: ov.querySelector(".zk-kart"), baslik, sonra };
    addEventListener("resize", spotYerlestir); addEventListener("scroll", spotYerlestir, true);
    spotCiz();
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-zk-spot]"); if (!b || !SP) return;
    const a = b.dataset.zkSpot;
    if (a === "kapat") return spotKapat();
    if (a === "geri") { SP.i = Math.max(0, SP.i - 1); return spotCiz(); }
    if (a === "ileri") { if (SP.i + 1 >= SP.adimlar.length) return spotKapat(); SP.i++; return spotCiz(); }
  });
  document.addEventListener("keydown", e => {
    if (!SP) return;
    if (e.key === "Escape") { spotKapat(); return; }
    if (e.key === "ArrowRight" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) { e.preventDefault(); SP.kart.querySelector('[data-zk-spot="ileri"]')?.click(); }
    if (e.key === "ArrowLeft" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) { e.preventDefault(); SP.kart.querySelector('[data-zk-spot="geri"]')?.click(); }
  });

  /* ================= Kurulum sihirbazı ================= */
  const ADIMLAR = ["Neler gerekir?", "Ad", "Sistem", "Başlangıç", "Oyuncular", "Özet"];
  let W = null;
  const maceralar = sys => (window.MACERA_LIST || []).filter(m => m.sys === sys);
  function baslangiclar(sys) {
    const l = [{ k: "bos", ad: "Boş masa", alt: "Her şeyi kendin hazırlarsın. Hazırlık listesi her adımı yerinde gösterir.", gelir: ["Boş karakter, harita ve not sayfaları", "Hazır harita ve jeton resimleri seçmeye hazır", "Hazırlık listesi açık gelir"] }];
    if (sys === "dnd5e") l.push({ k: "ornek", ad: "Örnek kampanya", alt: "Denemek için küçük bir değirmen macerası; her şeyin nasıl çalıştığını görürsün.", gelir: ["2 hazır karakter (Thalia, Borin)", "Eski Değirmen haritası ve jetonlar", "4 not ve 1 goblin kartı"] });
    for (const m of maceralar(sys)) l.push({ k: "macera:" + m.id, ad: m.title, alt: m.summary, etiket: [m.level, m.players, m.length].filter(Boolean).join(" · "), kredi: m.credit + " · " + m.license,
      gelir: ["Senaryo kılavuzu, modüller ve NPC'ler", "Hazır karakterler ve canavar kartları", "Haritalar ve el notları"] });
    return l;
  }
  const sahne = () => `<svg class="zk-sahne" viewBox="0 0 320 150" role="img" aria-label="Masa hazırlığı canlandırması">
      <defs><pattern id="zkGrid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="currentColor" stroke-opacity=".18"/></pattern></defs>
      <rect class="zk-zemin" x="8" y="10" width="208" height="128" rx="6"/>
      <rect x="8" y="10" width="208" height="128" rx="6" fill="url(#zkGrid)"/>
      <path class="zk-duvar" d="M24 26h80v48M136 26h64v96h-64M24 74v48h80"/>
      <rect class="zk-kapi" x="100" y="96" width="8" height="16" rx="1"/>
      <rect class="zk-sis" x="136" y="26" width="64" height="96"/>
      <g class="zk-tok zk-t1"><circle cx="40" cy="106" r="7"/></g>
      <g class="zk-tok zk-t2"><circle cx="58" cy="106" r="7"/></g>
      <g class="zk-tok zk-t3"><circle cx="176" cy="58" r="7"/></g>
      <g class="zk-zar" transform="translate(268 48)"><g class="zk-zar-d"><path d="M0-26 22-13v26L0 26-22 13v-26z"/><path d="M0-26-12 2h24zM-12 2 0 26 12 2M-22-13l10 15M22-13 12 2"/><text y="6" text-anchor="middle">20</text></g></g>
      <g class="zk-kagit" transform="translate(240 92)"><rect width="56" height="44" rx="3"/><path d="M8 12h40M8 22h40M8 32h24"/></g>
    </svg>`;
  function wizAc() {
    if (!ME.id) { toast("Oyun kurmak için giriş yapmış olman gerekiyor"); return; }
    W = { adim: 0, ad: "", acik: "", sys: "dnd5e", yze: Object.keys(window.YZE_PRESETS || (typeof YZE_PRESETS !== "undefined" ? YZE_PRESETS : {}))[0] || "", bas: "bos", katilim: "1", davet: true, acilan: null, yon: 1 };
    let ov = $("#zkWiz"); if (!ov) { ov = document.createElement("div"); ov.id = "zkWiz"; ov.className = "joinov zw-ov zk-wov"; document.body.appendChild(ov); }
    wizCiz(); setTimeout(() => ov.querySelector('[data-zkw="ileri"]')?.focus(), 30);
  }
  function wizKapat() { const ov = $("#zkWiz"); if (!ov) return; ov.classList.add("zk-out"); setTimeout(() => ov.remove(), az() ? 0 : 200); W = null; }
  const yzeAd = () => { try { return YZE_PRESETS[W.yze]?.name || ""; } catch (e) { return ""; } };
  function wizGovde() {
    const s = W.sys, sys = SYSINFO[s] || {};
    if (W.adim === 0) return `<div class="zk-intro">${sahne()}<div><h3>Bir oyunu yönetmek için neler gerekir?</h3>
        <p>İyi bir oturum için masada birkaç şeyin hazır olması yeter. Aşağıdaki kartlara tıkla, her birinin ne işe yaradığını gör. Hepsini bugün bitirmek zorunda değilsin; oyun kurulunca bir <b>hazırlık listesi</b> nelerin eksik kaldığını gösterecek.</p></div></div>
      <div class="zk-ihtiyac">${MADDE.map((m, i) => `<button type="button" class="zk-ih" style="--i:${i}" data-zkw="ac" data-k="${m.k}" aria-expanded="${W.acilan === m.k}">${ikon(m.k === "gorunum" ? "goz" : m.k)}<b>${esc(m.ad)}</b><span class="zk-rozet ${m.opt ? "opt" : ""}">${m.opt ? "İsteğe bağlı" : "Temel"}</span><small>${esc(W.acilan === m.k ? m.uzun : m.kisa)}</small></button>`).join("")}</div>`;
    if (W.adim === 1) return `<h3>Oyunun adı</h3><p>Oyuncular lobide bu adı ve açıklamayı görür. Sonradan değiştirebilirsin.</p>
      <div class="zk-iki"><div class="fgrid"><label class="w2"><span class="lbl">Oyunun adı</span><input class="f" id="zkAd" required maxlength="60" placeholder="Kayıp Kervan" value="${esc(W.ad)}"></label>
        <label class="w2"><span class="lbl">Kısa açıklama</span><textarea class="f" id="zkAcik" maxlength="300" placeholder="Seviye 1-5 vahşi doğa macerası, haftada bir">${esc(W.acik)}</textarea></label>
        <p class="hint w2">İyi bir açıklama oyunculara üç şeyi söyler: tür (korku, macera, gizem), sıklık (haftada bir, tek oturum) ve kimleri beklediğin (yeni başlayanlar hoş gelir).</p></div>
        <div class="zk-onizle" aria-hidden="true"><span class="lbl">Lobide böyle görünecek</span><article class="gcard mine zk-kart-on"><div class="gbody"><div class="gtop"><h3 id="zkOnAd">${esc(W.ad || "Kayıp Kervan")}</h3><span class="rbadge sys">${esc(sys.short || "")}</span><span class="rbadge dm">${esc(gmT(s))}</span></div><p class="gdesc" id="zkOnAcik">${esc(W.acik || "Açıklama yok.")}</p></div></article></div></div>`;
    if (W.adim === 2) return `<h3>Hangi sistemle oynayacaksınız?</h3><p>Karakter kağıdı, zar tepsisi ve canavar kartları buna göre gelir. Oyun kurulduktan sonra değiştirilemez.</p>
      <div class="zk-sistemler" role="radiogroup" aria-label="Oyun sistemi">${Object.entries(SYSINFO).map(([k, v], i) => `<button type="button" role="radio" class="zk-sis-k" style="--i:${i}" data-zkw="sys" data-k="${k}" aria-checked="${s === k}"><span class="zk-sis-kisa">${esc(v.short)}</span><b>${esc(v.name)}</b><small>${esc(v.blurb)}</small>${maceralar(k).length ? `<span class="zk-rozet">Hazır macera var</span>` : ""}</button>`).join("")}</div>
      ${s === "yze" ? `<label class="zk-yze"><span class="lbl">Şablon</span><select class="f" id="zkYze">${Object.entries(YZE_PRESETS).map(([k, p]) => `<option value="${k}" ${W.yze === k ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></label>` : ""}
      <div class="zw-learn"><b>Yöneticinin adı: ${esc(gmT(s))}</b><br>Bu sistemde masayı yöneten kişiye böyle denir; bu masada sen de öyle anılırsın.</div>${window.ZM_OGRETICI ? `<button type="button" class="btn sm zk-ogr" data-og="1" data-og-sys="${esc(s)}" data-og-rol-ac="dm">Bu sistem nasıl oynanır? Öğreticiyi aç</button>` : ""}`;
    if (W.adim === 3) { const l = baslangiclar(s); if (!l.some(x => x.k === W.bas)) W.bas = "bos";
      return `<h3>Nereden başlamak istersin?</h3><p>Boş bir masayla kendi dünyanı kurabilir ya da hazır içerikle hemen oynamaya geçebilirsin. Seçtiğin şey masaya kurulur; sonradan her şeyi değiştirebilirsin.</p>
      <div class="zk-bas" role="radiogroup" aria-label="Başlangıç">${l.map((x, i) => `<button type="button" role="radio" class="zk-bas-k" style="--i:${i}" data-zkw="bas" data-k="${esc(x.k)}" aria-checked="${W.bas === x.k}"><b>${esc(x.ad)}</b>${x.etiket ? `<span class="zk-rozet">${esc(x.etiket)}</span>` : ""}<small>${esc(x.alt)}</small>
        <ul class="zk-gelir">${x.gelir.map(g => `<li>${ikon("tik")}${esc(g)}</li>`).join("")}</ul>${x.kredi ? `<small class="hint" data-noi18n>${esc(x.kredi)}</small>` : ""}</button>`).join("")}</div>`; }
    if (W.adim === 4) return `<h3>Oyuncular nasıl katılacak?</h3><p>Oyuncuların lobide oyununu görür. Ya hemen katılırlar ya da senden izin isterler.</p>
      <div class="zk-bas" role="radiogroup" aria-label="Katılım">${[["1", "Açık katılım", "Oyunu gören herkes katılabilir. Arkadaş grubunla oynuyorsan en kolayı bu."], ["0", "Onaylı katılım", "Katılma isteklerini sen onaylarsın. İlk oyununda ya da yabancılarla oynarken önerilir."]].map(([k, a, b], i) => `<button type="button" role="radio" class="zk-bas-k" style="--i:${i}" data-zkw="kat" data-k="${k}" aria-checked="${W.katilim === k}"><b>${a}</b><small>${b}</small></button>`).join("")}</div>
      ${window.ZM_BILDIRIM ? `<label class="toggle zk-davet"><input type="checkbox" id="zkDavet" ${W.davet ? "checked" : ""}> Kurunca arkadaşlarımı davet etme ekranını aç</label>` : ""}
      <div class="zw-learn"><b>İpucu:</b> Oturum zamanını herkesle önceden konuş. İlk oturumdan önce kısa bir "oturum 0" yapıp karakterleri birlikte oluşturmak çok işe yarar.</div>`;
    const bas = baslangiclar(s).find(x => x.k === W.bas) || baslangiclar(s)[0];
    const sonra = MADDE.filter(m => m.k !== "sistem" && !(W.bas !== "bos" && ["karakter", "harita", "jeton", "canavar", "not"].includes(m.k)) && !(W.bas.startsWith("macera:") && m.k === "senaryo"));
    return `<h3>Hazırsın</h3><p>Oyun şu bilgilerle kurulacak:</p>
      <dl class="zk-ozet"><dt>Ad</dt><dd>${esc(W.ad)}</dd><dt>Sistem</dt><dd>${esc(sys.name || "")}${s === "yze" && yzeAd() ? " · " + esc(yzeAd()) : ""}</dd><dt>Başlangıç</dt><dd>${esc(bas.ad)}</dd><dt>Katılım</dt><dd>${W.katilim === "1" ? "Açık katılım" : "Onaylı katılım"}</dd></dl>
      <p>Kurulunca masada sağda <b>hazırlık listesi</b> açılır. Sırada seni bekleyenler:</p>
      <ol class="zk-yol">${sonra.map((m, i) => `<li style="--i:${i}">${ikon(m.k === "gorunum" ? "goz" : m.k)}<span><b>${esc(m.ad)}</b> <small>${esc(m.kisa)}</small></span>${m.opt ? `<span class="zk-rozet opt">İsteğe bağlı</span>` : ""}</li>`).join("")}</ol>`;
  }
  function wizCiz() {
    const ov = $("#zkWiz"); if (!ov || !W) return;
    const son = W.adim === ADIMLAR.length - 1;
    ov.innerHTML = `<div class="zw zk-w" role="dialog" aria-modal="true" aria-label="Oyun kurulum sihirbazı"><header class="zw-h"><h2>Oyun kurulum sihirbazı</h2>
      <ol class="zw-steps">${ADIMLAR.map((a, i) => `<li class="${i === W.adim ? "on" : i < W.adim ? "done" : ""}"><span>${i + 1}</span>${a}</li>`).join("")}</ol>
      <button class="btn sm" data-zkw="kapat" aria-label="Kapat">×</button></header>
      <div class="zk-ilerleme" aria-hidden="true"><i style="width:${Math.round((W.adim / (ADIMLAR.length - 1)) * 100)}%"></i></div>
      <div class="zw-b zk-govde ${W.yon < 0 ? "geri" : ""}">${wizGovde()}</div>
      <footer class="zw-f">${W.adim ? `<button class="btn" data-zkw="geri">Geri</button>` : `<button class="btn" data-zkw="hizli" title="Eski kısa formla kur">Hızlı form</button>`}
        <span class="zw-why" id="zkNeden"></span>
        <button class="btn pri ${son ? "zk-kur" : ""}" data-zkw="${son ? "kur" : "ileri"}">${son ? `Oyunu kur ve ${esc(gmT(W.sys))} olarak gir` : W.adim === 0 ? "Başlayalım" : "İleri"}</button></footer></div>`;
  }
  function wizIleri() {
    if (W.adim === 1) { W.ad = ($("#zkAd")?.value || "").trim(); W.acik = ($("#zkAcik")?.value || "").trim(); if (!W.ad) { $("#zkNeden").textContent = "Oyuna bir ad ver."; $("#zkAd")?.focus(); $("#zkAd")?.classList.add("zk-salla"); setTimeout(() => $("#zkAd")?.classList.remove("zk-salla"), 500); return; } }
    W.adim = Math.min(ADIMLAR.length - 1, W.adim + 1); W.yon = 1; wizCiz();
    setTimeout(() => (W && W.adim === 1 ? $("#zkAd") : $('#zkWiz [data-zkw="ileri"], #zkWiz [data-zkw="kur"]'))?.focus(), 20);
  }
  async function wizKur(btn) {
    if (!ME.id) { toast("Oyun kurmak için giriş yapmış olman gerekiyor"); return; }
    if (S.ro) { toast("Bu masada yalnızca görüntüleme iznin var"); return; }
    const w = W; btn.disabled = true; btn.textContent = "Kuruluyor…";
    const g = { id: uid("g"), name: w.ad, desc: w.acik, open: w.katilim === "1", system: w.sys, yzePreset: w.sys === "yze" ? w.yze || null : null, createdBy: ME.id, created: Date.now(), dms: { [ME.id]: true }, players: {}, pending: {} };
    saveGame(g); wizKapat(); S.newGame = false; enterGame(g.id);
    LS.set("zm-hazir-ac:" + g.id, "1"); LS.set("zm-destek-tanit", "1");
    if (w.bas !== "bos") {
      const hazir = await bekle(() => G.id === g.id && ["chars", "notes", "maps", "monsters", "dmnotes", "scenario"].every(c => S.loaded[c]));
      if (G.id === g.id) {
        if (!hazir) toast("Masa yüklenemedi; içerik eklenmedi. Daha sonra tekrar dene.");
        else if (w.bas === "ornek") { loadSample(); S.view = "harita"; render(); }
        else if (w.bas.startsWith("macera:")) { const e = (window.MACERA_LIST || []).find(m => "macera:" + m.id === w.bas); if (e && window.MACERA) { try { await window.MACERA.load(e); S.view = "senaryo"; render(); } catch (err) { toast("Macera kurulamadı: " + (err.message || "hata")); } } }
      }
    }
    if (G.id !== g.id) return;
    panelAc(true);
    if (w.davet && window.ZM_BILDIRIM) setTimeout(() => window.ZM_BILDIRIM.davet("oyun", g.id), 700);
  }
  document.addEventListener("click", e => {
    // "+ Yeni oyun" sihirbazı açar (lobi kendi dinleyicisinden önce yakalanır).
    const yeni = e.target.closest('#lobby [data-lobby="new"], [data-zk="sihirbaz"]');
    if (yeni) { e.preventDefault(); e.stopImmediatePropagation(); wizAc(); return; }
    const b = e.target.closest("[data-zkw]"); if (!b || !W) return;
    const a = b.dataset.zkw;
    if (a === "kapat") return wizKapat();
    if (a === "hizli") { wizKapat(); S.newGame = true; render(); setTimeout(() => $("#ngName")?.focus(), 0); return; }
    if (a === "geri") { W.adim = Math.max(0, W.adim - 1); W.yon = -1; return wizCiz(); }
    if (a === "ileri") return wizIleri();
    if (a === "kur") return wizKur(b);
    if (a === "ac") { W.acilan = W.acilan === b.dataset.k ? null : b.dataset.k; $$("#zkWiz .zk-ih").forEach(x => { const m = MADDE.find(y => y.k === x.dataset.k), on = W.acilan === m.k; x.setAttribute("aria-expanded", on); x.querySelector("small").textContent = on ? m.uzun : m.kisa; }); return; }
    if (a === "sys") { W.sys = b.dataset.k; return wizCiz(); }
    if (a === "bas") { W.bas = b.dataset.k; $$('#zkWiz [data-zkw="bas"]').forEach(x => x.setAttribute("aria-checked", x === b)); return; }
    if (a === "kat") { W.katilim = b.dataset.k; $$('#zkWiz [data-zkw="kat"]').forEach(x => x.setAttribute("aria-checked", x === b)); return; }
  }, true);
  document.addEventListener("input", e => {
    if (!W) return;
    if (e.target.id === "zkAd") { W.ad = e.target.value; const o = $("#zkOnAd"); if (o) o.textContent = W.ad.trim() || "Kayıp Kervan"; $("#zkNeden").textContent = ""; }
    if (e.target.id === "zkAcik") { W.acik = e.target.value; const o = $("#zkOnAcik"); if (o) o.textContent = W.acik.trim() || "Açıklama yok."; }
  });
  document.addEventListener("change", e => { if (!W) return; if (e.target.id === "zkYze") W.yze = e.target.value; if (e.target.id === "zkDavet") W.davet = e.target.checked; });
  document.addEventListener("keydown", e => {
    if (!W || !$("#zkWiz")) return;
    if (e.key === "Escape") { e.preventDefault(); wizKapat(); }
    if (e.key === "Enter" && e.target.id === "zkAd") { e.preventDefault(); wizIleri(); }
  });

  /* ================= Hazırlık listesi (oyun içinde) ================= */
  let PANEL = false, sonHazir = null;
  const panelVar = () => G.id && G.role === "dm" && !S.ro;
  function panelAc(on) { PANEL = on && panelVar(); if (G.id) LS.set("zm-hazir-ac:" + G.id, PANEL ? "1" : "0"); panelCiz(); }
  function halka(d) {
    const r = 15, c = 2 * Math.PI * r, oran = d.hepsi / d.toplam;
    return `<svg class="zk-halka" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="${r}" class="zk-h-arka"/><circle cx="20" cy="20" r="${r}" class="zk-h-on" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - oran)).toFixed(1)}"/></svg>`;
  }
  function panelCiz() {
    let el = $("#zkPanel");
    if (!PANEL || !panelVar()) { if (el) { el.classList.add("zk-out"); setTimeout(() => el.remove(), az() ? 0 : 200); } return; }
    const d = durum(), isr = isaretler(), yeni = !el;
    if (!el) { el = document.createElement("aside"); el.id = "zkPanel"; el.className = "zk-panel"; el.setAttribute("aria-label", "Hazırlık listesi"); document.body.appendChild(el); }
    const acik = el.dataset.acik || "";
    const html = `<header><div class="zk-p-bas">${halka(d)}<span class="zk-p-say num">${d.hepsi}/${d.toplam}</span></div><div style="flex:1;min-width:0"><h2>Hazırlık listesi</h2><p class="hint">${d.hazir >= d.zorunlu ? "Temel hazırlık tamam. İstersen isteğe bağlı olanlara da bak." : "Masadaki duruma göre kendiliğinden işaretlenir."}</p></div><button class="btn sm" data-zk="kapat" aria-label="Kapat">×</button></header>
      <ol class="zk-liste">${MADDE.map((m, i) => { const ok = tamam(m), elle = !safeOk(m) && isr.has(m.k);
        return `<li class="${ok ? "ok" : ""} ${acik === m.k ? "acik" : ""}" style="--i:${i}"><button type="button" class="zk-m" data-zk="madde" data-k="${m.k}" aria-expanded="${acik === m.k}"><span class="zk-cek">${ok ? ikon("tik") : ikon(m.k === "gorunum" ? "goz" : m.k)}</span><span class="zk-m-ad"><b>${esc(m.ad)}</b>${m.opt ? `<small>İsteğe bağlı</small>` : ""}</span></button>
          <div class="zk-m-gov"><p>${esc(m.uzun)}</p><div class="chips">${m.tur ? `<button class="btn sm pri" data-zk="goster" data-k="${m.k}">Göster</button>` : ""}${m.eylem === "davet" && window.ZM_BILDIRIM ? `<button class="btn sm" data-zk="davet">Davet et</button>` : ""}${!safeOk(m) ? `<button class="btn sm" data-zk="isaret" data-k="${m.k}" aria-pressed="${elle}">${elle ? "İşareti kaldır" : m.opt ? "Atla / yaptım" : "Yaptım"}</button>` : ""}</div></div></li>`; }).join("")}</ol>
      <footer><button class="btn sm" data-zk="tanit">Bu ekranı tanıt</button><span class="sp"></span><button class="btn sm" data-zk="yeniden">Masa turunu başlat</button></footer>`;
    // Her senkronda yeniden çizme: içerik değişmediyse odak ve açık madde yerinde kalır.
    if (el._html !== html + (window.LANG ? LANG() : "")) { el._html = html + (window.LANG ? LANG() : ""); el.innerHTML = html; }
    if (yeni && !az()) el.classList.add("zk-gir");
    // İlk kez temel hazırlık tamamlanınca kutla.
    const hepsiHazir = d.hazir >= d.zorunlu;
    if (sonHazir === false && hepsiHazir && LS.get("zm-hazir-kutla:" + G.id) !== "1") { LS.set("zm-hazir-kutla:" + G.id, "1"); kutla(); }
    sonHazir = hepsiHazir;
  }
  const safeOk = m => { try { return !!m.ok(); } catch (e) { return false; } };
  function kutla() {
    const k = document.createElement("div"); k.className = "zk-kutla"; k.setAttribute("role", "status");
    k.innerHTML = `<div class="zk-kutla-k">${Array.from({ length: 14 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}<b>Masa hazır!</b><span>Temel hazırlık tamamlandı. İyi oyunlar!</span></div>`;
    document.body.appendChild(k); setTimeout(() => k.classList.add("zk-out"), 2600); setTimeout(() => k.remove(), 3000);
  }
  function masaTuru() {
    spot([
      { sel: ".rail", t: "Bölümler", x: "Masanın bütün bölümleri burada: karakterler, notlar, harita, savaş, ses, senaryo ve oyun ayarları." },
      { sel: '[data-nav="harita"]', t: "Harita", x: "Oyunun çoğu burada geçer. Haritayı çizer, sisi açar, jetonları yürütürsün." },
      { sel: '[data-nav="savas"]', t: "Savaş", x: "İnisiyatif sırası ve canavar kartların burada." },
      { sel: "#tray", t: "Zar tepsisi", x: "Herkesin attığı zarlar burada görünür. Gizli at seçeneğiyle yalnızca senin göreceğin zarlar atarsın." },
      { sel: '[data-vm="player"]', t: "Oyuncu görünümü", x: "Masayı oyuncuların gözünden görmek için buna bas." },
      { sel: ".rail [data-help]", t: "Destek", x: "Her ekranda ipuçlarını açar. Takıldığında buraya bak." },
      { sel: '.rail [data-zk="panel"]', t: "Hazırlık listesi", x: "Eksik kalan hazırlığı buradan takip edersin." }
    ], "Masa turu");
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-zk]"); if (!b) return; const a = b.dataset.zk;
    if (a === "panel") return panelAc(!PANEL);
    if (a === "kapat") return panelAc(false);
    if (a === "madde") { const el = $("#zkPanel"); el.dataset.acik = el.dataset.acik === b.dataset.k ? "" : b.dataset.k; return panelCiz(); }
    if (a === "goster") {
      // Gösterirken çekmece yolu kapatmasın; tur bitince geri açılır.
      const m = MADDE.find(x => x.k === b.dataset.k); if (!m) return;
      PANEL = false; panelCiz(); spot(m.tur, m.ad); if (SP) SP.sonra = () => { if (G.id && !PANEL) panelAc(true); };
      return;
    }
    if (a === "isaret") { const k = b.dataset.k; isaretle(k, !isaretler().has(k)); return panelCiz(); }
    if (a === "davet") { if (window.ZM_BILDIRIM && G.id) window.ZM_BILDIRIM.davet("oyun", G.id); return; }
    if (a === "tanit") return ekraniTanit();
    if (a === "yeniden") return masaTuru();
  });

  /* ================= Destek modu: etkileşimli ve canlı ================= */
  const TANIT = {
    harita: [{ sel: '[data-act="newmap"]', t: "Yeni harita", x: "Kareli bir savaş haritası açar. Her kare 5 ft." },
      { sel: ".tools", t: "Araçlar", x: "Taşı, kaydır, ölç ve işaret et herkes için; boya, mobilya, silgi ve sis yalnızca sende." },
      { sel: '[data-tool="fogshow"]', t: "Sis", x: "Sisi açınca oyuncular yalnızca açtığın kareleri görür. Odaları keşfettikçe aç." },
      { sel: '[data-act="addchars"]', t: "Jetonlar", x: "Karakterleri haritaya koy; NPC jetonlarını yanındaki düğmeyle ekle." },
      { sel: '[data-tool="ping"]', t: "İşaret et", x: "Haritada bir yeri herkese işaret eder: \"Şu kapıya bakın.\"" }],
    karakterler: [{ sel: '[data-act="newchar"]', t: "Yeni karakter", x: "Sihirbazla adım adım karakter kağıdı oluşturur." },
      { sel: '[data-zt="start"], [data-pt="start"]', t: "Kağıt rehberi", x: "Karakter kağıdının her bölümünü yerinde anlatır." },
      { sel: "#main .vhead .chips", t: "Karakterler arasında geç", x: "Masadaki karakterlerin hepsi burada. Birine tıklayınca kağıdı açılır." },
      { sel: "#dice", t: "Zarlar", x: "Kağıttaki bir değere tıklamak da zar atar; sonuç zar geçmişine düşer." }],
    notlar: [{ sel: '[data-act="newnote"]', t: "Yeni not", x: "Oturum özeti, NPC, mekan, görev… Gizli notları yalnızca sen görürsün." },
      { sel: "#main .vhead", t: "Notlar", x: "Oyuncu notları herkese açıktır; gizli DM notları yalnızca sende kalır." }],
    savas: [{ sel: '[data-act="cadd"], [data-act="cstart"]', t: "Savaş sırası", x: "Katılanları sıraya ekle ve savaşı başlat; sıradaki kişi vurgulanır." },
      { sel: '[data-act="newmon"]', t: "Canavar kartları", x: "Kartlar yalnızca sende görünür; saldırıları karttan tek tıkla atarsın." }],
    ses: [{ sel: "#main .vhead", t: "Ses", x: "Müzik ve efektleri herkes aynı anda duyar." }, { sel: '[data-au="mute"]', t: "Sustur", x: "Sesi yalnızca kendin için kısar ya da susturur." }],
    senaryo: [{ sel: "#main .vhead", t: "Senaryo", x: "PDF yükle ya da hazır bir macera kur; kılavuz, modüller ve NPC'ler burada toplanır." }, { sel: "#mcPanel", t: "Hazır maceralar", x: "Açık lisanslı maceralar tek tıkla masaya kurulur." }],
    oyun: [{ sel: ".mtbl", t: "Masadakiler", x: "Kimin oyuncu, kimin DM olduğunu ve karakterlerini buradan yönetirsin." }, { sel: '[data-gk="open"]', t: "Katılım", x: "Açık ya da onaylı katılım arasında geç." }]
  };
  function ekraniTanit() {
    const v = S.view, l = (TANIT[v] || []).map(a => ({ ...a, view: v }));
    if (!l.length) { toast("Bu ekran için tanıtım yok"); return; }
    spot(l, (VIEWN && VIEWN[v]) || "");
  }
  let sonGorunum = null, sonYardim = null;
  const _helpBox = window.helpBox;
  if (typeof _helpBox === "function") window.helpBox = function (view) {
    let h = _helpBox.apply(this, arguments); if (!h) return h;
    const yeni = sonGorunum !== view || sonYardim !== true; sonGorunum = view; sonYardim = true;
    const d = G.id && G.role === "dm" ? durum() : null;
    h = h.replace('<aside class="helpbox"', `<aside class="helpbox zk-hb${yeni && !az() ? " zk-in" : ""}"`).replace(/<ul>/, '<ul class="zk-tips">');
    const satir = `<div class="zk-hsat"><button class="btn sm pri" data-zk="tanit">${ikon("goz")}Bu ekranı tanıt</button>${d ? `<button class="btn sm" data-zk="panel">${ikon("liste")}Hazırlık listesi <span class="zk-say num">${d.hepsi}/${d.toplam}</span></button>` : ""}<button class="btn sm" data-zk="yeniden">Masa turu</button></div>`;
    return h.replace(/<\/aside>\s*$/, satir + "</aside>");
  };

  // Rayda "Hazırlık" düğmesi ve Destek'in ilk tanıtımı.
  function rayDugmesi() {
    const ray = $("#app .rail"); if (!ray) return;
    let b = $('[data-zk="panel"]', ray);
    if (!panelVar()) { if (b) b.hidden = true; return; }
    if (!b) { b = document.createElement("button"); b.className = "navbtn zk-ray"; b.dataset.zk = "panel"; b.title = "Oyun hazırlık listesi";
      const yer = $("[data-help]", ray); yer ? yer.before(b) : ray.appendChild(b); }
    b.hidden = false; const d = durum(), kalan = d.zorunlu - d.hazir;
    b.setAttribute("aria-pressed", PANEL);
    b.innerHTML = `${ikon("liste")}Hazırlık${kalan > 0 ? `<span class="zk-nokta num" aria-label="${kalan} eksik">${kalan}</span>` : ""}`;
  }
  function destekTanit() {
    if (G.role !== "dm" || S.help || LS.get("zm-help") !== null || LS.get("zm-destek-tanit") === "1" || SP) return;
    const b = $("#app .rail [data-help]"); if (!b || b.hidden) return;
    LS.set("zm-destek-tanit", "1"); b.classList.add("zk-nabiz");
    setTimeout(() => spot([{ sel: "#app .rail [data-help]", t: "Yeni misin?", x: "Destek'i açarsan her ekranda ipuçları ve \"Bu ekranı tanıt\" düğmesi çıkar. Hazırlık listesi de masanın neyinin eksik olduğunu gösterir." }], "Destek"), 900);
  }
  document.addEventListener("click", e => { if (e.target.closest("[data-help]")) { $$(".zk-nabiz").forEach(x => x.classList.remove("zk-nabiz")); if (SP && SP.baslik === "Destek") spotKapat(); } }, true);

  let sonOyun = null;
  const _render = window.render;
  window.render = function () {
    const r = _render.apply(this, arguments);
    try {
      if (!S.help) sonYardim = false;
      if (G.id !== sonOyun) { sonOyun = G.id; sonHazir = null; PANEL = !!(G.id && panelVar() && LS.get("zm-hazir-ac:" + G.id) === "1"); if (G.id) setTimeout(destekTanit, 400); }
      if (sonHazir === null && G.id && ["chars", "maps", "monsters", "notes", "dmnotes"].every(c => S.loaded[c])) sonHazir = durum().hazir >= durum().zorunlu;
      rayDugmesi(); panelCiz();
    } catch (e) { console.error(e); }
    return r;
  };
  // Lobideki destek kutusuna sihirbaz düğmesi.
  const _renderLobby = window.renderLobby;
  if (typeof _renderLobby === "function") window.renderLobby = function () {
    const r = _renderLobby.apply(this, arguments);
    try {
      const hb = $("#lobby .helpbox");
      if (hb && !$('[data-zk="sihirbaz"]', hb)) { hb.classList.add("zk-hb"); const d = document.createElement("div"); d.className = "zk-hsat"; d.innerHTML = `<button class="btn sm pri" data-zk="sihirbaz">Oyun kurulum sihirbazı</button><span class="hint" style="margin:0">Bir oyunu yönetmek için nelerin gerektiğini adım adım gösterir.</span>`; hb.appendChild(d); }
    } catch (e) { console.error(e); }
    return r;
  };

  window.ZM_KURULUM = { ac: wizAc, panel: panelAc, spot, tanit: ekraniTanit, tur: masaTuru };
})();
