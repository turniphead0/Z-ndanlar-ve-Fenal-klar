/* Dil seçimi ve İngilizce arayüz.
   Uygulama metinleri Türkçe yazılıdır ve veriler (durum adları, hasar türleri…) Türkçe saklanır; böylece aynı masada
   Türkçe ve İngilizce oynayanlar birlikte oynayabilir. İngilizce seçiliyse ekrandaki metinler, ipuçları ve yer tutucular
   gösterilirken web/i18n/en.json sözlüğüyle çevrilir. Sözlükte {0}, {1}… değişen parçalardır; bunlar da ayrıca çevrilir.
   Dil ?lang=en|tr ile ya da arayüzdeki seçimle değişir ve bu tarayıcıda hatırlanır. */
(function () {
  "use strict";
  const KEY = "zm-lang";
  let lang = "tr";
  try { const q = new URLSearchParams(location.search).get("lang"); if (q === "en" || q === "tr") localStorage.setItem(KEY, q); lang = localStorage.getItem(KEY) === "en" ? "en" : "tr"; } catch (e) { }
  // Dil sayfa yenilenmeden değişir: oyun, açık pencere ve yazılan metinler yerinde kalır.
  const I = window.I18N = { t: s => s, get lang() { return lang; },
    set(l) {
      l = l === "en" ? "en" : "tr";
      try { localStorage.setItem(KEY, l); } catch (e) { }
      try { window.zmDesktop && zmDesktop.setLang && zmDesktop.setLang(l); } catch (e) { }
      // Adresteki ?lang= eski dili geri getirmesin.
      try { const u = new URL(location.href); if (u.searchParams.has("lang")) { u.searchParams.delete("lang"); history.replaceState(history.state, "", u.toString()); } } catch (e) { }
      apply(l);
    } };
  window.LANG = () => lang;
  document.documentElement.lang = lang;
  // Dil düğmeleri: data-lang-toggle taşıyan her düğme diğer dile geçer ve o dilin adını gösterir.
  const other = () => lang === "en" ? "tr" : "en";
  I.label = () => lang === "en" ? "Türkçe" : "English";
  const labels = () => document.querySelectorAll("[data-lang-toggle]").forEach(b => { const x = b.querySelector(".lname") || (b.children.length ? null : b); if (x) x.textContent = I.label(); });
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-lang-toggle]"); if (b) { e.preventDefault(); I.set(other()); } });
  document.addEventListener("DOMContentLoaded", labels);
  // Aynı masanın ayrı pencereleri de dili birlikte değiştirir.
  window.addEventListener("storage", e => { if (e.key === KEY) apply(e.newValue === "en" ? "en" : "tr"); });

  let dict = null, loading = false, active = false;
  function apply(l) {
    if (l === lang && (l === "tr" || active)) return;
    lang = l; document.documentElement.lang = l; labels();
    try { window.dispatchEvent(new CustomEvent("zm-lang", { detail: l })); } catch (e) { }
    if (l === "en") { if (dict) on(); else load(); } else off();
  }
  function load() { if (loading) return; loading = true; const sc = document.createElement("script"); sc.src = "/i18n/en.js"; sc.onerror = () => { loading = false; }; document.head.appendChild(sc); }
  function rerender() { document.getElementById("dmgTypes")?.remove(); try { if (typeof window.render === "function" && document.getElementById("main")) window.render(); } catch (e) { console.warn(e); } }

  // İngilizce açılışta sözlük eşzamanlı yüklenir, böylece ilk çizimden önce hazırdır.
  if (lang === "en") { loading = true; document.write('<script src="/i18n/en.js"><\/script>'); }

  let exact = null, tpls = [], cache = new Map();
  const TR = /[çğıöşüÇĞİÖŞÜ]/;
  const ws = s => s.replace(/\s+/g, " ").trim();
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  function compile(D) {
    exact = new Map(); tpls = [];
    for (const [k, v] of Object.entries(D)) {
      // null: bilerek çevrilmez (oyun içeriği, özel ad); kalıplar da ona dokunmasın.
      if (v == null || v === "") { if (!/\{\d+\}/.test(k)) exact.set(k, k); continue; }
      if (!/\{\d+\}/.test(k)) { exact.set(k, v); continue; }
      const parts = k.split(/(\{\d+\})/), order = [];
      // Boş da olabilir; art arda iki parçada ilki açgözlüdür (sonraki çoğu zaman isteğe bağlı bir ektir).
      const src = parts.map((p, i) => { const m = p.match(/^\{(\d+)\}$/); if (m) { order.push(+m[1]); return parts[i + 1] === "" && /^\{\d+\}$/.test(parts[i + 2] || "") ? "(.*)" : "(.*?)"; } return esc(p); }).join("");
      const statics = parts.filter(p => !/^\{\d+\}$/.test(p)).map(p => p.trim()).filter(Boolean).sort((a, b) => b.length - a.length);
      if (!statics.length) continue;
      // Kısa kalıplarda harfe yapışık yer tutucu ("K{0}", "d{0} at") yalnızca sayı gibi bir parçayı alır; yoksa
      // "Küçük hayvan" "K" + "üçük hayvan" diye bölünüp "Tüçük hayvan" olurdu.
      const glue = statics[0].length <= 2 ? parts.filter(p => /^\{\d+\}$/.test(p)).map(p => { const i = parts.indexOf(p); return /\p{L}$/u.test(parts[i - 1] || ""); }) : null;
      tpls.push({ re: new RegExp("^" + src + "$", "s"), order, v, anchor: statics[0], len: k.length, glue });
    }
    tpls.sort((a, b) => b.len - a.len);
  }
  // Bir metni çevirir; bulunamazsa olduğu gibi döner.
  function t(s, depth = 0) {
    if (!active || !exact || s == null) return s;
    const raw = String(s), core = ws(raw); if (!core || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(core)) return raw;
    let out = cache.get(core);
    if (out === undefined) { out = look(core, depth); if (cache.size > 20000) cache.clear(); cache.set(core, out); }
    if (out === core) return raw;
    const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
    return (lead ? " " : "") + out + (trail && raw.trim() ? " " : "");
  }
  // Sözlükle çevrilemeyen kalıplar için sayfaların eklediği çeviriciler (ör. kart masası günlüğü): I18N.kalip(s => "…" | null)
  const hooks = [];
  I.kalip = f => { hooks.push(f); cache.clear(); };
  function look(s, depth) {
    const e = exact.get(s); if (e != null) return e;
    if (depth > 3) return s;
    for (const f of hooks) { try { const r = f(s, x => t(x, depth + 1)); if (r) return r; } catch (er) { } }
    // Birden çok kalıp uyabilir ("Gizli {0}" ve "{0} at"); parçaları da çevrilebilen ilk kalıp seçilir.
    let first = null;
    for (const x of tpls) {
      if (!s.includes(x.anchor)) continue;
      const m = s.match(x.re); if (!m) continue;
      if (x.glue && x.glue.some((g, i) => g && /^\p{L}/u.test(m[i + 1] || ""))) continue;
      let clean = true;
      const out = x.v.replace(/\{(\d+)\}/g, (_, n) => { const i = x.order.indexOf(+n); const g = i >= 0 ? m[i + 1] : ""; if (g == null) return ""; const r = t(g, depth + 1); if (TR.test(r)) clean = false; return r; });
      if (clean) return out;
      if (first == null) first = out;
    }
    // Kalıp ancak parçaları da çevrilebildiyse hemen seçilir; yoksa önce ayırıcılar denenir
    // ("Bir FRP masasına oyuncu ya da DM olarak katıldı · 30 Kasım" "{0} oyuncu{1}" kalıbına takılmasın).
    let yedek = null;
    // Ayırıcılarla birleşmiş metinler (zar kayıtları, alt bilgiler): her parça ayrı çevrilir.
    for (const sep of [" · ", " — ", " → ", ": ", ", ", " ≤ "]) if (s.includes(sep)) { const ps = s.split(sep), tr = ps.map(p => t(p, depth + 1)); if (tr.some((p, i) => p !== ps[i])) { const r = tr.join(sep); if (!TR.test(r) || first == null) return r; yedek = yedek || r; break; } }
    // Başında ya da sonunda ayırıcı kalan parça ("· 3 oyuncu ·"): ayırıcı kalır, arası çevrilir.
    const um = s.match(/^([·—→]\s*)?(.+?)(\s*[·—→])?$/); if (um && (um[1] || um[3])) { const r = t(um[2], depth + 1); if (r !== um[2]) return (um[1] || "") + r + (um[3] || ""); }
    if (first != null) return yedek && TR.test(first) && (yedek.match(/[çğıöşüÇĞİÖŞÜ]/g) || []).length < (first.match(/[çğıöşüÇĞİÖŞÜ]/g) || []).length ? yedek : first;
    // Sayıyla başlayan metin ("3 kesici", "2 kişi"): sayı kalır, gerisi çevrilir.
    const nm = s.match(/^([\dd\s+\-−×=.,\/()]*\d)\s+([^\d\s].*)$/); if (nm) { const r = t(nm[2], depth + 1); if (r !== nm[2]) return nm[1] + " " + r; }
    const pm = s.match(/^(.*?)\s*\(([^()]+)\)$/); if (pm) { const a = t(pm[1], depth + 1), b = t(pm[2], depth + 1); if (a !== pm[1] || b !== pm[2]) return `${a} (${b})`; }
    // Sayıyla biten metin (kutu etiketleri: "Sağlık 3", "İz sür 2", "Dayanım 60%"): sayı kalır, baştaki ad çevrilir.
    const sm = s.match(/^(.+?)\s+(\d+%?)$/); if (sm) { const r = t(sm[1], depth + 1); if (r !== sm[1]) return r + " " + sm[2]; }
    return s;
  }
  I.t = t;

  /* ---------- ekrandaki metinler ---------- */
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE", "NOSCRIPT"]);
  const ATTRS = ["placeholder", "title", "aria-label", "alt"];
  const skipEl = el => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { if (SKIP.has(e.tagName) || e.isContentEditable || (e.dataset && "noi18n" in e.dataset)) return true; } return false; };
  // Türkçeye dönerken çevrilen her metnin aslı geri konur.
  const origT = new WeakMap(), origA = new WeakMap(), touched = new Set();
  function doText(n) { const v = n.nodeValue; if (!v || !v.trim()) return; const p = n.parentElement; if (!p || skipEl(p)) return; const r = t(v); if (r !== v) { origT.set(n, [v, r]); n.nodeValue = r; touched.add(new WeakRef(n)); } }
  function setA(el, a, v, r) { let m = origA.get(el); if (!m) { m = {}; origA.set(el, m); touched.add(new WeakRef(el)); } m[a] = [v, r]; a === "value" ? (el.value = r) : el.setAttribute(a, r); }
  // Kutulardaki hazır değerler (CoC beceri adları, "Yumruk" silahı, Year Zero özellikleri…) veride Türkçe durur;
  // yazı kutusunda gösterilirken yalnızca sözlükte birebir karşılığı varsa çevrilir. Oyuncu kutuyu değiştirirse yazdığı saklanır.
  const TEXTIN = new Set(["", "text"]);
  function valueT(v) {
    const s = ws(v); if (!s || !TR.test(s) && !exact.has(s)) return v;
    let r = exact.get(s);
    if (r == null) { const pm = s.match(/^(.*?)\s*\(([^()]+)\)$/); if (pm) { const a = exact.get(pm[1]), b = exact.get(pm[2]); if (a != null || b != null) r = `${a ?? pm[1]} (${b ?? pm[2]})`; } }
    return r == null || TR.test(r) ? v : r;
  }
  function doAttrs(el) { for (const a of ATTRS) { const v = el.getAttribute && el.getAttribute(a); if (v) { const r = v.includes("\n") ? v.split("\n").map(x => t(x)).join("\n") : t(v); if (r !== v) setA(el, a, v, r); } }
    if (el.tagName !== "INPUT" || !el.value) return;
    if (el.type === "button" || el.type === "submit") { const r = t(el.value); if (r !== el.value) setA(el, "value", el.value, r); }
    else if (TEXTIN.has(el.getAttribute("type") || "") && el.hasAttribute("value")) { const r = valueT(el.value); if (r !== el.value) setA(el, "value", el.value, r); } }
  // Uzun oturumda silinen düğümlerin kayıtlarını temizler.
  setInterval(() => { if (touched.size > 20000) for (const w of touched) if (!w.deref() || !w.deref().isConnected) touched.delete(w); }, 60000);
  // Bir öğenin çevrilmemiş (Türkçe) metni: eklentiler başlıkları buna göre bulur.
  window.rawText = el => { if (!el) return ""; if (!active) return el.textContent || "";
    let out = ""; const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
    while ((n = tw.nextNode())) { const o = origT.get(n); out += o && n.nodeValue === o[1] ? o[0] : n.nodeValue; } return out; };
  function restore() {
    for (const w of touched) { const n = w.deref(); if (!n) continue;
      if (n.nodeType === 3) { const o = origT.get(n); if (o && n.nodeValue === o[1]) n.nodeValue = o[0]; origT.delete(n); }
      else { const m = origA.get(n); if (m) for (const [a, [v, r]] of Object.entries(m)) { if (a === "value") { if (n.value === r) n.value = v; } else if (n.getAttribute(a) === r) n.setAttribute(a, v); } origA.delete(n); } }
    touched.clear();
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    if (root.tagName === "TEXTAREA") return doAttrs(root);   // içi yazı, ama ipucu ve etiketi çevrilir
    if (SKIP.has(root.tagName)) return;
    if (root.dataset && "noi18n" in root.dataset) return;
    doAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => { if (n.nodeType !== 1) return NodeFilter.FILTER_ACCEPT; if (n.dataset && "noi18n" in n.dataset) return NodeFilter.FILTER_REJECT; if (n.tagName === "TEXTAREA") { doAttrs(n); return NodeFilter.FILTER_REJECT; } return SKIP.has(n.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
    let n; while ((n = tw.nextNode())) n.nodeType === 3 ? doText(n) : doAttrs(n);
  }
  let busy = false;
  const mo = new MutationObserver(list => {
    if (!active || busy) return; busy = true;
    try { for (const m of list) {
      if (m.type === "childList") m.addedNodes.forEach(walk);
      else if (m.type === "characterData") doText(m.target);
      else if (m.type === "attributes") doAttrs(m.target);
    } } finally { busy = false; mo.takeRecords(); }
  });
  let title0 = null;
  function on() {
    active = true; cache.clear();
    title0 = document.title; if (document.title) document.title = t(document.title);
    walk(document.documentElement);
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    rerender();
  }
  function off() {
    if (!active) return;
    active = false; mo.disconnect(); mo.takeRecords(); restore();
    if (title0 != null) document.title = title0;
    rerender();
  }
  I.ready = D => {
    loading = false; dict = D || window.ZM_EN || {}; compile(dict);
    if (lang === "en" && !active) on();
  };
  // Tarih, saat ve sayılar: kod "tr-TR" ile biçimlendirir; İngilizcede ay ve gün adları İngilizce çıksın.
  const yerel = l => (active && (l === "tr-TR" || l === "tr") ? "en-GB" : l);
  for (const [P, ad] of [[Date.prototype, "toLocaleDateString"], [Date.prototype, "toLocaleTimeString"], [Date.prototype, "toLocaleString"], [Number.prototype, "toLocaleString"]]) {
    const asil = P[ad]; P[ad] = function (l, o) { return asil.call(this, yerel(l), o); };
  }
  // Tarayıcının kendi kutuları (onay, soru): ileti satır satır çevrilir.
  for (const ad of ["alert", "confirm", "prompt"]) {
    const asil = window[ad]; if (typeof asil !== "function") continue;
    window[ad] = function (m, ...r) { return asil.call(window, active && typeof m === "string" ? m.split("\n").map(x => t(x)).join("\n") : m, ...r); };
  }
  // Tuval (harita, birinci şahıs) ve bildirimler için: window.tr("…")
  window.tr = s => t(s);
})();
