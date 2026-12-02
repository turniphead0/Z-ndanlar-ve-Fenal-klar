/* Masaüstü eklentileri: 5e Fantastik için hazır yaratık kütüphanesi.
   Veri: web/veri/yaratiklar-5e.json, Black Flag Roleplaying Reference Document v0.2'den (© Open Design LLC d/b/a Kobold Press,
   ORC License) tools/yaratik betikleriyle üretilir. Adlar, türler ve kısa alanlar Türkçedir; özgün İngilizceleri her yaratığın "e" alanındadır.
   Arayüz İngilizceyse liste ve oluşan kart özgün İngilizce ad ve alanları kullanır. Özellik ve eylem metinleri her iki dilde özgün İngilizcedir.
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
  const isEn = () => (typeof window.LANG === "function" ? window.LANG() : "tr") === "en";
  // Gösterilecek alanlar: İngilizce arayüzde özgün İngilizce, Türkçede Türkçe.
  const F = (m, en) => en && m.e ? { name: m.en, meta: m.e.type, speed: m.e.speed, senses: m.e.senses, languages: m.e.languages, res: m.e.res, immun: m.e.immun,
    vuln: m.e.vuln, skills: m.e.skills, acNote: m.e.acNote, atk: i => m.e.attacks[i] || m.attacks[i].name }
    : { name: m.n, meta: m.meta, speed: m.speed, senses: m.senses, languages: m.languages, res: m.res, immun: m.immun, vuln: m.vuln, skills: m.skills, acNote: m.acNote, atk: i => m.attacks[i].name };
  const SRC = "Black Flag Roleplaying Reference Document v0.2, © Open Design LLC d/b/a Kobold Press (ORC License).";
  function toCard(m, en = isEn()) {
    const mo = newMonster(), f = F(m, en);
    const tahmin = m.tahmin === "hp" ? (en ? " HP could not be read from the source text; it is estimated from the challenge rating." : " Can puanı kaynak metinden okunamadı; tehlike derecesine göre tahmin edildi.") : "";
    // Kart verisi oyunun dilinde kalır; hasar türleri ise ("kesici") saldırı otomasyonu için her iki dilde Türkçe saklanır.
    Object.assign(mo, { name: f.name, meta: f.meta, ac: m.ac, acNote: f.acNote ? `(${f.acNote})` : "", hpMax: m.hp, hp: m.hp, hpDice: "", speed: f.speed, cr: m.cr, size: m.size, ab: { ...m.ab },
      saves: "", skills: f.skills, res: f.res, immun: f.immun, vuln: f.vuln, senses: f.senses, languages: f.languages, traits: m.traits,
      attacks: m.attacks.map((a, i) => ({ ...a, name: f.atk(i) })), notes: (en ? `Source: ${m.en}, ` : `Kaynak: ${m.en}, `) + SRC + tahmin });
    return mo;
  }
  function list(q, cr) {
    const t = low(q).trim();
    return DATA.filter(m => (!t || low(m.n).includes(t) || low(m.en).includes(t) || low(m.meta).includes(t) || low(m.e?.type).includes(t)) && (!cr || (cr === "low" ? crNum(m.cr) <= 1 : cr === "mid" ? crNum(m.cr) > 1 && crNum(m.cr) <= 5 : cr === "high" ? crNum(m.cr) > 5 && crNum(m.cr) <= 12 : crNum(m.cr) > 12)));
  }
  function rows(q, cr) {
    const l = list(q, cr);
    const en = isEn();
    // Liste tehlikeye, sonra gösterilen ada göre sıralıdır; İngilizcede İngilizce ada göre.
    if (en) l.sort((a, b) => crNum(a.cr) - crNum(b.cr) || a.en.localeCompare(b.en, "en"));
    // Satırlar çeviriciye bırakılmaz (data-noi18n): "Küçük hayvan" gibi veriler kalıplarla yanlış bölünmesin.
    return l.length ? l.slice(0, 200).map(m => { const f = F(m, en); return `<button class="hy-row" data-noi18n data-hy="${esc(m.en)}"><b>${esc(f.name)}</b><small>${en ? esc(f.meta) : `${esc(m.en)} · ${esc(f.meta)}`}</small><span class="hy-cr">${en ? "CR" : "KD"} ${esc(m.cr)}</span></button>`; }).join("")
      + (l.length > 200 ? `<p class="hint">${l.length - 200} yaratık daha var; aramayı daralt.</p>` : "") : `<p class="hint">Sonuç yok.</p>`;
  }
  function open() {
    $("#hyOv")?.remove(); const ov = document.createElement("div"); ov.id = "hyOv"; ov.className = "joinov zw-ov zb-ov";
    ov.innerHTML = `<div class="zw" role="dialog" aria-modal="true" aria-label="Hazır yaratık" style="width:min(760px,100%)"><header class="zw-h"><h2>Hazır yaratık</h2><span style="flex:1"></span><button class="btn sm" data-hyclose="1" aria-label="Kapat">×</button></header>
      <div class="zw-b"><div class="hy-bar"><input class="f" id="hyQ" placeholder="Ara: ad, İngilizce ad ya da tür (örn. ejder, goblin, ölümsüz)" aria-label="Ara">
        <select class="f" id="hyCr" aria-label="Tehlike"><option value="">Tüm tehlikeler</option><option value="low">0 – 1</option><option value="mid">2 – 5</option><option value="high">6 – 12</option><option value="top">13 ve üstü</option></select></div>
        <div id="hyList" class="hy-list"><p class="hint">Yükleniyor…</p></div>
        <p class="hint hf-credit">Yaratıklar Black Flag Roleplaying Reference Document v0.2'den (© Open Design LLC d/b/a Kobold Press, ORC License) alınmıştır. Özellik ve eylem metinleri özgün İngilizce bırakılmıştır.</p></div></div>`;
    document.body.appendChild(ov);
    const draw = () => { if (DATA) $("#hyList").innerHTML = rows($("#hyQ").value, $("#hyCr").value); };
    ov.addEventListener("click", e => {
      if (e.target.closest("[data-hyclose]") || e.target === ov) { ov.remove(); return; }
      const r = e.target.closest("[data-hy]"); if (!r) return;
      const m = DATA.find(x => x.en === r.dataset.hy); if (!m) return;
      const mo = toCard(m); save("monsters", mo); S.monId = mo.id; ov.remove(); render(); toast(`${mo.name} kartı eklendi`);
    });
    // Dil masada değişirse liste o dilde yeniden çizilir.
    const onLang = () => { if (document.body.contains(ov)) draw(); else window.removeEventListener("zm-lang", onLang); };
    window.addEventListener("zm-lang", onLang);
    $("#hyQ").addEventListener("input", draw); $("#hyCr").addEventListener("change", draw); $("#hyQ").focus();
    load().then(draw).catch(() => { $("#hyList").innerHTML = `<p class="hint">Yaratık listesi yüklenemedi. Bağlantını kontrol edip yeniden dene.</p>`; });
  }
  window.HAZIR5E = { open, load, toCard, list: (q, cr) => (DATA ? list(q, cr) : []) };
})();
