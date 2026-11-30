/* Masaüstü eklentileri: botlar ve yönetim.
   - Oyunda (RPG masası) sol rayda "Botlar": DM ya da admin/test hesabı oyuna bot oyuncu ekler, çıkarır;
     botu konuşturur ve onun adına zar atar. Bota karakter, Oyun ayarlarındaki üye listesinden atanır.
     Sohbette "@Ad" yazan herkes bota seslenir: "@Ad 1d20+3" zar attırır; yapay zekâ açıksa bot karakterine uygun yanıt verir.
   - Ana ekranda adminlere "Yönetim": yönetim paneline (/yonetim; web/yonetim) gider.
   Sunucu tarafı: server/botlar.js ve server/roller.js. */
(function () {
  "use strict";
  if (window.ZM_POP) return;
  const Z = window.zmSunucu; if (!Z) return;
  const rol = () => { const m = Z.me() || {}; return Z.isOwner() ? "admin" : m.rol || null; };
  const yonetici = () => !!rol();
  let pano = null, acik = null; // "botlar"

  const IKON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16h5"/><circle cx="12" cy="3.5" r="1"/></svg>`;
  const oyun = () => (G.id && S.games[G.id]) || null;
  const botlar = g => Object.entries((g && g.players) || {}).filter(([id, p]) => p && p.bot && id.startsWith("bot-")).map(([id, p]) => ({ id, ...p }));

  /* ---------------- Ray düğmesi ve ana ekran düğmesi ---------------- */
  function ciz() {
    const rail = document.querySelector("#app .rail"), g = oyun();
    if (rail && !window.ZM_MOBIL) {
      let b = rail.querySelector("[data-zm-bot]");
      const goster = !!g && (isDM() || yonetici());
      if (goster && !b) { b = document.createElement("button"); b.className = "navbtn zm-botnav"; b.dataset.zmBot = "botlar"; b.title = "Bot oyuncular"; b.innerHTML = IKON + "Botlar"; rail.appendChild(b); }
      if (b) b.hidden = !goster;
    }
    const bas = document.querySelector("#lobby .lhead");
    if (bas && rol() === "admin" && !bas.querySelector("[data-zm-bot]")) {
      const a = document.createElement("a"); a.className = "btn"; a.href = "/yonetim"; a.dataset.zmBot = "yonetim"; a.title = "Yönetim paneli: hatalar, hesaplar, roller, şikâyetler";
      a.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg> Yönetim';
      bas.insertBefore(a, bas.querySelector('[data-lobby="new"]') || null);
    }
    if (pano && !pano.hidden && acik === "botlar") panoCiz();
  }
  const _render = window.render;
  window.render = function () { const r = _render.apply(this, arguments); try { ciz(); } catch (e) { console.error(e); } return r; };

  function ac(ne) {
    acik = ne;
    if (!pano) {
      pano = document.createElement("div"); pano.className = "zm-botpano"; pano.setAttribute("role", "dialog");
      pano.addEventListener("click", e => { if (e.target === pano) kapat(); });
      document.body.appendChild(pano);
    }
    pano.hidden = false; pano.setAttribute("aria-label", "Botlar");
    panoCiz();
  }
  function kapat() { if (pano) pano.hidden = true; acik = null; }
  document.addEventListener("keydown", e => { if (e.key === "Escape" && pano && !pano.hidden) kapat(); });

  /* ---------------- Botlar paneli (RPG) ---------------- */
  const taslak = {}; // bot -> { metin, zar } (yazılanlar yeniden çizimde kaybolmasın)
  function panoCiz() {
    const g = oyun(); if (!g) { kapat(); return; }
    const liste = botlar(g), kontrol = yonetici() || isDM();
    if (document.activeElement && pano.contains(document.activeElement) && document.activeElement.matches("input")) return; // yazarken bozma
    const chAd = id => { const c = g.players[id] && g.players[id].charId && S.chars[g.players[id].charId]; return c ? c.name : null; };
    pano.innerHTML = `<div class="zm-botic"><div class="zm-botbas"><h2>${IKON} Bot oyuncular</h2><button class="btn sm" data-zb="kapat">Kapat</button></div>
      <p class="hint">Bot, oyuna bir oyuncu gibi katılır. Ona karakter atamak için <b>Oyun ayarları</b>ndaki üye listesini kullan. Sohbette <b>@ad</b> yazan bota seslenir: <b>@ad 1d20+3</b> zar attırır; sunucuda yapay zekâ açıksa bot karakterine uygun yanıt da verir.</p>
      ${liste.length ? liste.map(b => {
        const t = taslak[b.id] || {};
        return `<div class="zm-bot"><div class="zm-botsatir"><b>${esc(nameOf(b.id))}</b><span class="hint">${chAd(b.id) ? "Karakter: " + esc(chAd(b.id)) : "karakter atanmadı"}</span><span class="sp"></span>${kontrol ? `<button class="btn sm" data-zb="cikar" data-id="${esc(b.id)}">Kaldır</button>` : ""}</div>
          ${kontrol ? `<form class="zm-botform" data-zb-konus="${esc(b.id)}"><input name="t" maxlength="1000" placeholder="Bot olarak yaz…" value="${esc(t.metin || "")}" aria-label="${esc(nameOf(b.id))} olarak yaz"><button class="btn sm pri">Söylesin</button></form>
          <form class="zm-botform" data-zb-zar="${esc(b.id)}"><input name="f" maxlength="40" placeholder="1d20+3" value="${esc(t.zar || "")}" aria-label="Zar ifadesi"><input name="e" maxlength="60" placeholder="Ne için? (isteğe bağlı)" aria-label="Zar etiketi"><button class="btn sm">🎲 Zar atsın</button></form>` : ""}</div>`;
      }).join("") : `<p class="hint">Bu oyunda henüz bot yok.</p>`}
      ${kontrol ? `<form class="zm-botform zm-botyeni" data-zb-ekle><input name="ad" maxlength="30" placeholder="Botun adı (örn. Gimli)" aria-label="Botun adı"><button class="btn pri">+ Bot ekle</button></form>` : ""}
      ${!yonetici() && isDM() ? `<p class="hint">DM olarak kendi oyunundaki botları konuşturabilirsin. Admin ve test hesapları bütün masalardaki botları kontrol eder.</p>` : ""}</div>`;
  }

  /* ---------------- Olaylar ---------------- */
  document.addEventListener("click", async e => {
    const a = e.target.closest("[data-zm-bot]"); if (a) { if (a.dataset.zmBot === "yonetim") return; ac(a.dataset.zmBot); return; }
    const b = e.target.closest(".zm-botpano [data-zb]"); if (!b) return;
    if (b.dataset.zb === "kapat") return kapat();
    if (b.dataset.zb === "cikar") {
      if (!confirm(nameOf(b.dataset.id) + " oyundan çıkarılsın mı?")) return;
      try { await Z.call("oyunBotCikar", { game: G.id, bot: b.dataset.id }); toast("Bot çıkarıldı"); } catch (err) { toast(err.message); }
    }
  });
  document.addEventListener("input", e => {
    const f = e.target.closest("[data-zb-konus],[data-zb-zar]"); if (!f) return;
    const id = f.dataset.zbKonus || f.dataset.zbZar, t = (taslak[id] = taslak[id] || {});
    if (f.dataset.zbKonus) t.metin = f.t.value; else t.zar = f.f.value;
  });
  document.addEventListener("submit", async e => {
    const f = e.target.closest(".zm-botpano form"); if (!f) return;
    e.preventDefault();
    const btn = f.querySelector("button"); btn.disabled = true;
    try {
      if (f.dataset.zbKonus !== undefined) { const id = f.dataset.zbKonus; await Z.call("oyunBotKonus", { game: G.id, bot: id, text: f.t.value }); taslak[id] = { ...(taslak[id] || {}), metin: "" }; f.t.value = ""; toast("Bot konuştu (sohbette)"); }
      else if (f.dataset.zbZar !== undefined) { const r = await Z.call("oyunBotZar", { game: G.id, bot: f.dataset.zbZar, formul: f.f.value || "1d20", etiket: f.e.value }); toast(`${nameOf(f.dataset.zbZar)}: ${r.total} (${r.detail})`); }
      else if (f.dataset.zbEkle !== undefined) { const r = await Z.call("oyunBotEkle", { game: G.id, ad: f.ad.value }); f.ad.value = ""; if (typeof resolveNames === "function") await resolveNames([r.id]); toast("Bot oyuna katıldı. Karakter atamak için Oyun ayarlarına bak."); }
    } catch (err) { toast(err.message); }
    btn.disabled = false;
    if (document.activeElement && f.contains(document.activeElement)) document.activeElement.blur();
    if (acik === "botlar") panoCiz();
  });
  Z.ready.then(() => { try { ciz(); } catch (e) {} });
})();
