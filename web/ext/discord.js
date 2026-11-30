/* Discord bağlantısı: FRP masasının "Oyun" sayfasına bir Discord bölümü ekler.
   - DM, Discord kanalının Webhook URL'sini yapıştırıp bağlar; zar sonuçları, oyuna katılanlar ve
     "Oturum başlıyor" duyuruları o kanala düşer. Deneme mesajı gönderir, bağlantıyı kaldırır.
   - Oyuncular yalnızca zarlarının Discord'a da gittiğini görür (adres gösterilmez).
   Sunucu tarafı: server/discord.js (ops discordAl, discordKaydet, discordSil, discordTest, discordDuyur). */
(function () {
  "use strict";
  if (window.ZM_POP) return;
  const Z = window.zmSunucu; if (!Z) return;
  const durum = new Map(); // oyun -> sunucudan gelen ayar (ya da "yukleniyor")
  const taslak = { url: "", metin: "", herkes: false };
  let mesgul = false;

  const IKON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true" style="vertical-align:-3px"><path d="M19.5 5.3A17 17 0 0 0 15.3 4l-.5 1a15.7 15.7 0 0 0-5.6 0l-.5-1a17 17 0 0 0-4.2 1.3C1.8 9.3 1 13.2 1.4 17a17 17 0 0 0 5.2 2.6l1.1-1.8a11 11 0 0 1-1.7-.8l.4-.3a12.2 12.2 0 0 0 11.2 0l.4.3c-.5.3-1.1.6-1.7.8l1.1 1.8a17 17 0 0 0 5.2-2.6c.5-4.4-.8-8.3-3.1-11.7zM8.7 14.7c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1zm6.6 0c-1 0-1.9-1-1.9-2.1s.8-2.1 1.9-2.1 1.9 1 1.9 2.1-.8 2.1-1.9 2.1z"/></svg>`;

  const stil = document.createElement("style");
  stil.textContent = `
  .zd-satir{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .zd-satir input[type=url]{flex:1;min-width:220px}
  .zd-adres{font-family:var(--f-mono,ui-monospace,monospace);font-size:12px;color:var(--muted);overflow-wrap:anywhere}
  .zd-hata{border-left:4px solid var(--bad,#c0392b);padding:6px 10px;background:var(--surface-2,#f6f6f6);border-radius:6px;margin:8px 0;font-size:13px}
  .zd-adim{margin:6px 0 10px;padding-left:20px;font-size:13px;color:var(--muted)}
  .zd-adim li{margin:2px 0}
  .zd-duyuru{display:flex;flex-direction:column;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
  .zd-duyuru textarea{min-height:56px}
  .zd-komut{margin:6px 0 10px;padding:8px 10px;border:1px solid var(--line);border-radius:8px}
  .zd-komut a.btn{color:inherit;text-decoration:none}`;
  document.head.appendChild(stil);

  const dil = () => (typeof window.LANG === "function" ? window.LANG() : "tr") === "en" ? "en" : "tr";
  const site = () => location.origin;

  function yukle(gid, zorla) {
    if (!zorla && durum.has(gid)) return;
    durum.set(gid, "yukleniyor");
    Z.call("discordAl", { game: gid }).then(r => { durum.set(gid, r); yenile(); }).catch(() => { durum.set(gid, { bagli: false, yok: true }); });
  }
  function yenile() { if (typeof S !== "undefined" && S.view === "oyun" && typeof softRender === "function") softRender(); }

  function bolum(gid) {
    const d = durum.get(gid), dm = typeof isDM === "function" && isDM();
    if (!d || d === "yukleniyor" || d.yok) return "";
    if (!dm) return d.bagli && (d.zar || d.komutlar) ? `<section class="panel" id="zdPanel"><h3>${IKON} Discord</h3>${d.zar ? `<p class="hint" style="margin:0">Bu oyunun zar sonuçları DM'in Discord kanalına da gönderiliyor. Gizli DM zarları gönderilmez.</p>` : ""}${d.komutlar ? `<p class="hint" style="margin:6px 0 0">Discord kanalında da zar atabilirsin: <b>/zar 1d20+5</b>. Sonuç buradaki zar geçmişine düşer. <b>/yardim</b> bütün komutları gösterir.</p>` : ""}</section>` : "";
    if (d.kapali) return `<section class="panel" id="zdPanel"><h3>${IKON} Discord</h3><p class="hint" style="margin:0">Discord bağlantısı bu sunucuda kapalı.</p></section>`;
    if (!d.bagli) return `<section class="panel" id="zdPanel"><h3>${IKON} Discord</h3>
      <p class="hint" style="margin-top:0">Zar sonuçları ve oturum duyuruları grubunuzun Discord kanalına düşsün. Bot kurmak gerekmez, ücretsizdir.</p>
      <ol class="zd-adim"><li>Discord'da kanalın yanındaki ⚙️ <b>Kanalı düzenle</b> → <b>Entegrasyonlar</b> → <b>Webhook'lar</b> → <b>Yeni Webhook</b>.</li><li><b>Webhook URL'sini kopyala</b> düğmesine bas.</li><li>Adresi aşağıya yapıştırıp <b>Bağla</b>'ya bas.</li></ol>
      <form class="zd-satir" data-zd-form="bagla"><input class="f" type="url" name="url" required placeholder="https://discord.com/api/webhooks/…" aria-label="Discord Webhook URL'si" value="${esc(taslak.url)}" autocomplete="off"><button class="btn pri" ${mesgul ? "disabled" : ""}>Bağla</button></form>
      <p class="hint">Adres yalnızca sunucuda saklanır, oyunculara gösterilmez.</p></section>`;
    const hata = d.hata === "silindi" ? "Discord bu webhook'u bulamadı; kanalda silinmiş olabilir. Gönderim durdu. Yeni bir Webhook URL'si yapıştır."
      : d.hata ? "Discord bu webhook'a gönderime izin vermedi. Gönderim durdu. Yeni bir Webhook URL'si yapıştır." : "";
    return `<section class="panel" id="zdPanel"><h3>${IKON} Discord <span class="rbadge ${hata ? "" : "pl"}">${hata ? "Durdu" : "Bağlı"}</span></h3>
      <p class="zd-adres" data-noi18n>${esc(d.adres || "")}</p>
      ${hata ? `<div class="zd-hata">${hata}</div><form class="zd-satir" data-zd-form="bagla"><input class="f" type="url" name="url" required placeholder="https://discord.com/api/webhooks/…" aria-label="Yeni Discord Webhook URL'si" value="${esc(taslak.url)}" autocomplete="off"><button class="btn pri" ${mesgul ? "disabled" : ""}>Yeni adresi kaydet</button></form>` : ""}
      ${d.davet ? `<div class="zd-komut"><b>Discord komutları</b>
        <p class="hint" style="margin:4px 0">Bu kanalda <b>/zar 1d20+5</b>, <b>/masa</b>, <b>/karakter</b>, <b>/kimler</b> ve <b>/yardim</b> yazılabilir; Discord'da atılan zar buradaki zar geçmişine de düşer. Komutların görünmesi için Zar Masası'nı Discord sunucuna bir kez ekle.</p>
        ${d.komutlar ? "" : `<p class="hint" style="margin:4px 0">Bu webhook'un kanalı henüz öğrenilemedi. Deneme mesajı gönder ya da adresi yeniden kaydet.</p>`}
        <div class="chips"><a class="btn sm" href="${esc(d.davet)}" target="_blank" rel="noopener">Komutları Discord sunucuna ekle</a></div></div>` : ""}
      <label class="toggle"><input type="checkbox" data-zd-ayar="zar" ${d.zar ? "checked" : ""}> Zar sonuçlarını gönder (gizli DM zarları hariç)</label>
      <label class="toggle"><input type="checkbox" data-zd-ayar="katilim" ${d.katilim ? "checked" : ""}> Oyuna katılanları duyur</label>
      <div class="zd-duyuru"><span class="lbl">Oturum duyurusu</span>
        <textarea class="f" data-zd-metin maxlength="1000" placeholder="Masaya gelin, zarlar hazır!" aria-label="Duyuru metni">${esc(taslak.metin)}</textarea>
        <label class="toggle"><input type="checkbox" data-zd-herkes ${taslak.herkes ? "checked" : ""}> Kanaldakilere bildirim gitsin (@here)</label>
        <div class="chips"><button class="btn pri" data-zd="duyur" ${mesgul ? "disabled" : ""}>📣 Oturum başlıyor, Discord'a duyur</button></div>
      </div>
      <div class="chips" style="margin-top:10px"><button class="btn sm" data-zd="test" ${mesgul ? "disabled" : ""}>Deneme mesajı gönder</button>${hata ? "" : `<button class="btn sm" data-zd="degistir">Adresi değiştir</button>`}<button class="btn sm danger" data-zd="sil">Bağlantıyı kaldır</button></div>
      ${d.degistir && !hata ? `<form class="zd-satir" data-zd-form="bagla" style="margin-top:8px"><input class="f" type="url" name="url" required placeholder="https://discord.com/api/webhooks/…" aria-label="Yeni Discord Webhook URL'si" value="${esc(taslak.url)}" autocomplete="off"><button class="btn pri" ${mesgul ? "disabled" : ""}>Yeni adresi kaydet</button></form>` : ""}
    </section>`;
  }

  let onceki = ""; // önceki çizimdeki görünüm: Oyun sayfasına her girişte ayar yeniden okunur
  function ciz() {
    if (typeof S === "undefined") return;
    const simdi = S.view + ":" + (G.id || ""), yeniGiris = simdi !== onceki; onceki = simdi;
    if (S.view !== "oyun" || !G.id) return;
    const gset = document.querySelector("#main .gset"); if (!gset) return;
    yukle(G.id, yeniGiris && durum.get(G.id) !== "yukleniyor");
    const html = bolum(G.id);
    const eski = gset.querySelector("#zdPanel");
    if (eski) eski.remove();
    if (!html) return;
    const son = gset.lastElementChild; // "Tehlikeli bölge" en sonda kalsın
    if (son) son.insertAdjacentHTML("beforebegin", html); else gset.insertAdjacentHTML("beforeend", html);
  }
  const _render = window.render;
  window.render = function () { const r = _render.apply(this, arguments); try { ciz(); } catch (e) { console.error(e); } return r; };

  async function islem(op, ek) {
    if (mesgul) return null;
    mesgul = true; yenile();
    try { return await Z.call(op, { game: G.id, ...ek }); }
    catch (e) { toast(e.message || "Olmadı", 4500); return null; }
    finally { mesgul = false; yenile(); }
  }

  document.addEventListener("input", e => {
    if (!e.target.closest || !e.target.closest("#zdPanel")) return;
    if (e.target.name === "url") taslak.url = e.target.value;
    if (e.target.matches("[data-zd-metin]")) taslak.metin = e.target.value;
  });
  document.addEventListener("submit", async e => {
    const f = e.target.closest && e.target.closest("[data-zd-form]"); if (!f) return;
    e.preventDefault();
    const gid = G.id;
    const r = await islem("discordKaydet", { url: f.url.value, dil: dil(), site: site() });
    if (r) { taslak.url = ""; durum.set(gid, r); toast("Discord'a bağlandı. Deneme mesajı gönderip kanalı kontrol et."); yenile(); }
  });
  document.addEventListener("change", async e => {
    const t = e.target; if (!t.closest || !t.closest("#zdPanel")) return;
    if (t.matches("[data-zd-herkes]")) { taslak.herkes = t.checked; return; }
    if (t.matches("[data-zd-ayar]")) {
      const gid = G.id, r = await islem("discordKaydet", { [t.dataset.zdAyar]: t.checked, dil: dil(), site: site() });
      if (r) durum.set(gid, r); else yukle(gid, true);
      yenile();
    }
  });
  document.addEventListener("click", async e => {
    const b = e.target.closest && e.target.closest("#zdPanel [data-zd]"); if (!b) return;
    const gid = G.id, ne = b.dataset.zd;
    if (ne === "degistir") { const d = durum.get(gid); if (d && typeof d === "object") { d.degistir = !d.degistir; yenile(); } return; }
    if (ne === "sil") { armed(b, async () => { const r = await islem("discordSil", {}); if (r) { durum.set(gid, r); toast("Discord bağlantısı kaldırıldı"); yenile(); } }); return; }
    if (ne === "test") {
      // Önce dil ve masa adresi güncellensin (DM arayüz dilini değiştirmiş olabilir).
      await Z.call("discordKaydet", { game: gid, dil: dil(), site: site() }).catch(() => {});
      const r = await islem("discordTest", {});
      if (r) { durum.set(gid, r); toast("Deneme mesajı gönderildi. Discord kanalına bak."); yenile(); }
      else yukle(gid, true);
      return;
    }
    if (ne === "duyur") {
      const r = await islem("discordDuyur", { metin: taslak.metin, herkes: taslak.herkes });
      if (r) { taslak.metin = ""; toast("Duyuru Discord'a gönderildi"); yenile(); }
      else yukle(gid, true);
    }
  });
})();
