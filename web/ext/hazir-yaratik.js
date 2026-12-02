/* Masaüstü eklentileri: 5e Fantastik için hazır yaratık kütüphanesi.
   Veri: web/veri/yaratiklar-5e.json, Black Flag Roleplaying Reference Document v0.2'den (© Open Design LLC d/b/a Kobold Press,
   ORC License) tools/yaratik betikleriyle üretilir. Adlar, türler ve alan başlıkları Türkçedir; özellik ve eylem metinleri özgün İngilizcedir.
   Savaş ekranındaki "Hazır yaratık" düğmesi aranabilir bir liste açar; seçilen yaratık yeni bir canavar kartı olur. */
(function () {
  "use strict";
  let DATA = null, loading = null;
  const crNum = c => (String(c).includes("/") ? (([a, b]) => a / b)(String(c).split("/").map(Number)) : +c || 0);
  function load() {
    if (DATA) return Promise.resolve(DATA);
    return loading || (loading = fetch("/veri/yaratiklar-5e.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => (DATA = d.sort((a, b) => crNum(a.cr) - crNum(b.cr) || a.n.localeCompare(b.n, "tr")))).catch(e => { loading = null; throw e; }));
  }
  const low = s => String(s || "").toLocaleLowerCase("tr");
  function toCard(m) {
    const mo = newMonster();
    Object.assign(mo, { name: m.n, meta: m.meta, ac: m.ac, acNote: m.acNote ? `(${m.acNote})` : "", hpMax: m.hp, hp: m.hp, hpDice: "", speed: m.speed, cr: m.cr, size: m.size, ab: { ...m.ab },
      saves: "", skills: m.skills, res: m.res, immun: m.immun, vuln: m.vuln, senses: m.senses, languages: m.languages, traits: m.traits,
      attacks: m.attacks.map(a => ({ ...a })), notes: `Kaynak: ${m.en}, Black Flag Roleplaying Reference Document v0.2, © Open Design LLC d/b/a Kobold Press (ORC License).` });
    return mo;
  }
  function list(q, cr) {
    const t = low(q).trim();
    return DATA.filter(m => (!t || low(m.n).includes(t) || low(m.en).includes(t) || low(m.meta).includes(t)) && (!cr || (cr === "low" ? crNum(m.cr) <= 1 : cr === "mid" ? crNum(m.cr) > 1 && crNum(m.cr) <= 5 : cr === "high" ? crNum(m.cr) > 5 && crNum(m.cr) <= 12 : crNum(m.cr) > 12)));
  }
  function rows(q, cr) {
    const l = list(q, cr);
    return l.length ? l.slice(0, 200).map(m => `<button class="hy-row" data-hy="${esc(m.en)}"><b>${esc(m.n)}</b><small>${esc(m.en)} · ${esc(m.meta)}</small><span class="hy-cr">T ${esc(m.cr)}</span></button>`).join("")
      + (l.length > 200 ? `<p class="hint">${l.length - 200} yaratık daha var; aramayı daralt.</p>` : "") : `<p class="hint">Sonuç yok.</p>`;
  }
  function open() {
    $("#hyOv")?.remove(); const ov = document.createElement("div"); ov.id = "hyOv"; ov.className = "joinov zw-ov zb-ov";
    ov.innerHTML = `<div class="zw" role="dialog" aria-modal="true" aria-label="Hazır yaratık" style="width:min(760px,100%)"><header class="zw-h"><h2>Hazır yaratık</h2><span style="flex:1"></span><button class="btn sm" data-hyclose="1" aria-label="Kapat">×</button></header>
      <div class="zw-b"><div class="hy-bar"><input class="f" id="hyQ" placeholder="Ara: ad, İngilizce ad ya da tür (örn. ejder, goblin, ölümsüz)" aria-label="Ara">
        <select class="f" id="hyCr" aria-label="Tehlike"><option value="">Tüm tehlikeler</option><option value="low">0 – 1</option><option value="mid">2 – 5</option><option value="high">6 – 12</option><option value="top">13 ve üstü</option></select></div>
        <div id="hyList" class="hy-list"><p class="hint">Yükleniyor…</p></div>
        <p class="hint hf-credit">Yaratıklar Black Flag Roleplaying Reference Document v0.2'den (© Open Design LLC d/b/a Kobold Press, ORC License) alınmıştır. Adlar ve alanlar Türkçedir; özellik ve eylem metinleri özgün İngilizce bırakılmıştır.</p></div></div>`;
    document.body.appendChild(ov);
    const draw = () => { if (DATA) $("#hyList").innerHTML = rows($("#hyQ").value, $("#hyCr").value); };
    ov.addEventListener("click", e => {
      if (e.target.closest("[data-hyclose]") || e.target === ov) { ov.remove(); return; }
      const r = e.target.closest("[data-hy]"); if (!r) return;
      const m = DATA.find(x => x.en === r.dataset.hy); if (!m) return;
      const mo = toCard(m); save("monsters", mo); S.monId = mo.id; ov.remove(); render(); toast(`${m.n} kartı eklendi`);
    });
    $("#hyQ").addEventListener("input", draw); $("#hyCr").addEventListener("change", draw); $("#hyQ").focus();
    load().then(draw).catch(() => { $("#hyList").innerHTML = `<p class="hint">Yaratık listesi yüklenemedi. Bağlantını kontrol edip yeniden dene.</p>`; });
  }
  window.HAZIR5E = { open, load, toCard, list: (q, cr) => (DATA ? list(q, cr) : []) };
})();
