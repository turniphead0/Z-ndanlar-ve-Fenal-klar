/* Masaüstü eklentileri (10): açık lisanslı hafif sistemler.
   - Forged in the Dark: Blades in the Dark SRD (John Harper, CC BY 3.0) kurallarıyla. Duskwall dünyası kullanılmaz.
   - Cairn 2e: Yochai Gal, CC BY-SA 4.0. Bu dosyadaki Cairn metinleri (geçmişler, yara izi tablosu, ekipman) aynı lisansla dağıtılır.
   - 24XX: Jason Tocci, CC BY 4.0 ("24XX rules are CC BY Jason Tocci").
   Her sistem window.ZSYS'e kendi kağıdını, canavar/tehdit kartını, zar tepsisini ve eylemlerini kaydeder.
   Kural özetleri bu uygulama için Türkçe yazılmıştır; özgün metinler yazarlarına aittir. */
(function () {
  "use strict";
  const cur = () => S.chars[S.charId];
  const I = (o, k, ph = "", cls = "f", type = "text", attr = "data-k") => `<input class="${cls}" type="${type}" ${attr}="${k}" value="${esc(getPath(o, k) ?? "")}" placeholder="${esc(ph)}" aria-label="${esc(ph || k)}">`;
  const T = (o, k, ph = "", attr = "data-k", rows = 3) => `<textarea class="f" rows="${rows}" ${attr}="${k}" placeholder="${esc(ph)}">${esc(getPath(o, k) || "")}</textarea>`;
  const SEL = (o, k, list, attr = "data-k", empty = "") => `<select class="f" ${attr}="${k}">${empty ? `<option value="">${esc(empty)}</option>` : ""}${list.map(([v, n]) => `<option value="${esc(v)}" ${String(getPath(o, k) ?? "") === String(v) ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>`;
  const boxes = (n, max, act, lab, extra = "") => `<span class="hf-track">${Array.from({ length: max }, (_, j) => `<button type="button" class="mw-box ${j < n ? "on" : ""}" data-act="${act}" data-j="${j}" ${extra} aria-label="${esc(lab)} ${j + 1}"></button>`).join("")}</span>`;
  const toggleN = (o, k, j) => { const n = +getPath(o, k) || 0; return j < n ? j : j + 1; };
  const log = (label, expr, total, detail, secret) => pushRoll({ id: uid("l"), t: Date.now(), label, expr, total, detail, crit: null, secret: !!secret && isDM() });
  const who = c => (c?.name ? c.name + " · " : "");
  const guideBox = (id, title, html) => {
    $("#" + id)?.remove(); const ov = document.createElement("div"); ov.id = id; ov.className = "joinov zw-ov zb-ov";
    ov.innerHTML = `<div class="zw" role="dialog" aria-modal="true" aria-label="${esc(title)}" style="width:min(720px,100%)"><header class="zw-h"><h2>${esc(title)}</h2><span style="flex:1"></span><button class="btn sm" data-hfclose="1" aria-label="Kapat">×</button></header><div class="zw-b">${html}</div>
      <footer class="zw-f"><span style="flex:1"></span><button class="btn pri" data-hfclose="1">Anladım</button></footer></div>`;
    document.body.appendChild(ov); ov.addEventListener("click", e => { if (e.target.closest("[data-hfclose]") || e.target === ov) ov.remove(); });
  };
  const credit = t => `<p class="hint hf-credit">${t}</p>`;
  const noInit = { initChar: ch => ({ init: 0, dex: 0, txt: ch.name }), initMon: () => ({ init: 0, dex: 0 }), initLabel: "sıra yok" };
  const save1 = (c, paths) => { save("chars", c, paths); render(); };
  const saveMo = (mo, paths) => { save("monsters", mo, paths); render(); };
  // Ortak ilerleme saatleri (tehdit kartlarında): ad, dilim sayısı, dolu dilim.
  const clocksHtml = mo => `<h4>İlerleme saatleri <button class="btn sm" data-act="hf-addclock">+ Saat</button></h4>
    ${(mo.clocks || []).map((k, i) => `<div class="hf-clock"><input class="f" data-mo="clocks.${i}.name" value="${esc(k.name)}" placeholder="örn. Muhafızlar alarm verir" aria-label="Saatin adı">
      <select class="f" data-mo="clocks.${i}.size" data-num="1" aria-label="Dilim">${[4, 6, 8, 12].map(n => `<option value="${n}" ${+k.size === n ? "selected" : ""}>${n}</option>`).join("")}</select>
      ${boxes(+k.at || 0, +k.size || 4, "hf-clock", "Dilim", `data-i="${i}"`)}<button class="btn sm danger" data-act="hf-delclock" data-i="${i}" aria-label="Sil">×</button></div>`).join("") || `<p class="hint">Saat yok. Bir tehlikenin ya da uzun bir işin ilerleyişini dilimlerle izle.</p>`}`;
  function clockAction(a, b, mo) {
    if (a === "hf-addclock") { (mo.clocks = mo.clocks || []).push({ name: "", size: 4, at: 0 }); saveMo(mo, ["clocks"]); return true; }
    if (a === "hf-delclock") { mo.clocks.splice(+b.dataset.i, 1); saveMo(mo, ["clocks"]); return true; }
    if (a === "hf-clock") { const k = mo.clocks[+b.dataset.i]; k.at = toggleN(k, "at", +b.dataset.j); saveMo(mo, ["clocks"]);
      if (k.at >= (+k.size || 4)) toast(`Saat doldu: ${k.name || "adsız saat"}`); return true; }
    return false;
  }
  // Ortak tepsi kabı: d20 tepsisinin seçicisini gizleyip sistemin kendi düğmelerini koyar.
  function trayHost(id, on, html) {
    const host = $("#trayDnd"); if (!host) return null;
    // Kapatırken yalnızca kendi tepsisi açıksa d20 seçicisini geri getirir; başka sistemlerin tepsisine dokunmaz.
    const seg = $(".seg", host); let el = $("#" + id);
    if (!on) { if (el) { el.remove(); if (seg) seg.hidden = false; } return null; }
    if (seg) seg.hidden = true;
    if (!el) { el = document.createElement("div"); el.id = id; el.className = "mw-tray"; host.insertBefore(el, $("#dice", host)); }
    el.innerHTML = html; return el;
  }

  /* =====================================================================
     FORGED IN THE DARK (Blades in the Dark SRD, CC BY 3.0)
     ===================================================================== */
  const FD_ATTR = [["insight", "Sezgi", [["hunt", "İz sür", "Bir hedefi izlemek, yerini bulmak, uzaktan nişan almak"], ["study", "İncele", "Bir kişiyi, belgeyi ya da olayı dikkatle incelemek"], ["survey", "Gözle", "Bir yeri ya da durumu gözlemek, fırsatları ve tehlikeleri görmek"], ["tinker", "Kurcala", "Bir aleti ya da mekanizmayı yapmak, onarmak, bozmak; kilit açmak"]]],
    ["prowess", "Ustalık", [["finesse", "İncelik", "Çevik el işi, ince manevra, el çabukluğu, araç sürmek"], ["prowl", "Sinsilik", "Fark edilmeden dolaşmak, tırmanmak, koşmak, sessizce saldırmak"], ["skirmish", "Çatış", "Göğüs göğüse dövüşmek"], ["wreck", "Yık", "Kaba kuvvetle bir şeyi kırmak, dağıtmak, patlatmak"]]],
    ["resolve", "İrade", [["attune", "Uyum", "Doğaüstü güçlerle bağ kurmak, onları algılamak ya da yönlendirmek"], ["command", "Buyur", "Emir vermek, korkutmak, bir grubu yönetmek"], ["consort", "Kaynaş", "İlişkiler ve bağlantılar üzerinden iş görmek"], ["sway", "Etkile", "İkna etmek, kandırmak, gönlünü kazanmak"]]]];
  const FD_ACT = Object.fromEntries(FD_ATTR.flatMap(([, , l]) => l.map(a => [a[0], a[1]])));
  const FD_TRAUMA = [["cold", "Soğuk"], ["haunted", "Hayaletli"], ["obsessed", "Saplantılı"], ["paranoid", "Kuşkucu"], ["reckless", "Pervasız"], ["soft", "Yumuşak"], ["unstable", "Dengesiz"], ["vicious", "Gaddar"]];
  const FD_POS = [["controlled", "Kontrollü"], ["risky", "Riskli"], ["desperate", "Çaresiz"]];
  const FD_EFF = [["limited", "Sınırlı"], ["standard", "Standart"], ["great", "Büyük"]];
  const FD_LOAD = [["3", "Hafif (3)"], ["5", "Normal (5)"], ["6", "Ağır (6)"]];
  const fdRating = (c, attr) => FD_ATTR.find(x => x[0] === attr)[2].filter(([k]) => (+c.actions?.[k] || 0) > 0).length;
  const fdL2 = c => !!((c.harm?.l2a || "").trim() || (c.harm?.l2b || "").trim());
  function fdNew() {
    return { id: uid("c"), name: "Yeni Çete Üyesi", alias: "", player: "", playbook: "", heritage: "", background: "", vice: "", look: "",
      actions: Object.fromEntries(Object.keys(FD_ACT).map(k => [k, 0])), stress: 0, trauma: {}, harm: { l3: "", l2a: "", l2b: "", l1a: "", l1b: "" }, healing: 0,
      armor: { armor: false, heavy: false, special: false }, xp: { insight: 0, prowess: 0, resolve: 0, playbook: 0 }, load: "5", items: "", coin: 0, stash: 0,
      abilities: "", friends: "", notes: "", hp: 9, hpMax: 9 };
  }
  // Sonuç: en yüksek zar. 6 başarı, iki 6 kritik, 4-5 bedelli başarı, 1-3 kötü sonuç. 0 zar: 2 zar at, düşüğü al.
  function fdRoll(n) {
    const zero = n <= 0, k = zero ? 2 : n, d = Array.from({ length: k }, () => rnd(6)), top = zero ? Math.min(...d) : Math.max(...d);
    const sixes = d.filter(x => x === 6).length, crit = !zero && sixes >= 2;
    return { d, top, crit, zero, band: crit ? "crit" : top === 6 ? "full" : top >= 4 ? "partial" : "bad" };
  }
  const FD_BAND = { crit: "Kritik: artırılmış etkiyle başarı", full: "Tam başarı", partial: "Bedelli başarı: başarırsın ama bir sonuç da gelir", bad: "Kötü sonuç: işler ters gider" };
  function fdAction(c, key) {
    const r = +c.actions?.[key] || 0, bonus = +S.fdBonus || 0, pen = fdL2(c) ? 1 : 0, n = r + bonus - pen, res = fdRoll(n);
    const pos = FD_POS.find(p => p[0] === (S.fdPos || "risky"))[1], eff = FD_EFF.find(p => p[0] === (S.fdEff || "standard"))[1];
    const notes = [bonus ? `+${bonus}z yardım/zorlama/pazarlık` : "", pen ? "−1z yara (2. seviye)" : "", (c.harm?.l1a || c.harm?.l1b) ? "1. seviye yara: etki azalabilir" : ""].filter(Boolean);
    log(`${who(c)}${FD_ACT[key]}`, `${res.zero ? "0z (2 zar, düşük)" : n + "z"}`, res.top, `[${res.d.join(",")}] ${pos} · ${eff} etki → ${FD_BAND[res.band]}${notes.length ? " · " + notes.join(", ") : ""}`);
    if (bonus) { S.fdBonus = 0; fdTray(true); }
  }
  function fdResist(c, attr) {
    const n = fdRating(c, attr), res = fdRoll(n), cost = res.crit ? -1 : 6 - res.top, an = FD_ATTR.find(x => x[0] === attr)[1];
    const before = +c.stress || 0; let st = Math.max(0, before + cost), trauma = false;
    if (st > 9) { st = 0; trauma = true; }
    log(`${who(c)}Direnç (${an})`, `${res.zero ? "0z" : n + "z"}`, res.top, `[${res.d.join(",")}] → ${res.crit ? "Kritik: 1 stres silinir" : `${cost} stres`}${trauma ? " · stres taştı: travma al, stres sıfırlanır" : ""}`);
    if (canEditChar(c)) { c.stress = st; c.hp = 9 - st; save1(c, ["stress", "hp"]); }
    if (trauma) toast(`${c.name} bir travma almalı ve sahneden çekilir`);
  }
  function fdSheet(c) {
    const st = +c.stress || 0, ntr = FD_TRAUMA.filter(([k]) => c.trauma?.[k]).length;
    return `<div class="sheet hf fd">
  <div class="panel"><input class="cname" data-k="name" value="${esc(c.name)}" aria-label="Ad">
    <div class="idrow hf-id"><label><span class="lbl">Lakap</span>${I(c, "alias", "örn. Kuzgun")}</label><label><span class="lbl">Rol (oyun kitabı)</span>${I(c, "playbook", "örn. Kılıççı, Casus, Hırsız")}</label>
      <label><span class="lbl">Köken</span>${I(c, "heritage", "Nereden geliyorsun?")}</label><label><span class="lbl">Geçmiş</span>${I(c, "background", "örn. Asker, Tüccar, Sokak")}</label>
      <label><span class="lbl">Kusur (zaaf)</span>${I(c, "vice", "örn. Kumar, Zevk, Şöhret")}</label><label><span class="lbl">Oyuncu</span>${I(c, "player")}</label></div>
    <label class="hf-look"><span class="lbl">Görünüş</span>${I(c, "look", "örn. Uzun palto, yüzünde yara, alçak ses")}</label></div>
  <div class="hf-attrs">${FD_ATTR.map(([ak, an, list]) => `<div class="panel hf-attr"><h3>${an} <span class="sp"></span><button class="btn sm" data-act="fd-resist" data-a="${ak}" title="Direnç zarı: ${an} değeri kadar zar">Diren ${fdRating(c, ak)}z</button></h3>
      <div class="hf-xp"><small>${an} deneyimi</small>${boxes(+c.xp?.[ak] || 0, 6, "fd-xp", an + " deneyimi", `data-a="${ak}"`)}</div>
      ${list.map(([k, n, d]) => `<div class="hf-act"><button class="btn pri sm" data-act="fd-roll" data-a="${k}" title="${esc(d)}">${n}</button>
        <span class="hf-dots">${[1, 2, 3, 4].map(v => `<button type="button" class="hf-dot ${v <= (+c.actions?.[k] || 0) ? "on" : ""}" data-act="fd-dot" data-a="${k}" data-v="${v}" aria-label="${n} ${v}"></button>`).join("")}</span><small>${esc(d)}</small></div>`).join("")}</div>`).join("")}</div>
  <div class="cols hf-cols">
    <div class="panel"><h3>Stres ve travma <span class="sp"></span><button class="btn sm" data-act="fd-vice">Kusuruna düş</button><button class="btn sm" data-act="fd-guide">Nasıl oynanır?</button></h3>
      <div class="hf-row"><b>Stres</b>${boxes(st, 9, "fd-stress", "Stres")}<span class="num">${st}/9</span></div>
      <p class="hint">Bir sonucu önlemek ya da azaltmak için direnirsin: stres bedeli 6 eksi en yüksek zarın. Zorlamak (+1 zar ya da +1 etki) 2 stres ister. Stres 9'u aşarsa bir travma alırsın.</p>
      <div class="hf-checks">${FD_TRAUMA.map(([k, n]) => `<label class="toggle"><input type="checkbox" data-k="trauma.${k}" ${c.trauma?.[k] ? "checked" : ""}> ${n}</label>`).join("")}</div>
      <p class="hint">${ntr}/4 travma. Dördüncü travmada karakter emekli olur.</p></div>
    <div class="panel"><h3>Yaralar</h3>
      <div class="hf-harm"><b>3</b>${I(c, "harm.l3", "Yardım gerekir")}<small>yardım gerekir</small></div>
      <div class="hf-harm"><b>2</b>${I(c, "harm.l2a", "")}${I(c, "harm.l2b", "")}<small>−1 zar</small></div>
      <div class="hf-harm"><b>1</b>${I(c, "harm.l1a", "")}${I(c, "harm.l1b", "")}<small>daha az etki</small></div>
      <p class="hint">4. seviye ölümcüldür. Bir seviye doluysa yeni yara bir üst seviyeye çıkar.</p>
      <div class="hf-row"><b>İyileşme</b>${boxes(+c.healing || 0, 4, "fd-heal", "İyileşme saati")}</div>
      <div class="hf-checks"><label class="toggle"><input type="checkbox" data-k="armor.armor" ${c.armor?.armor ? "checked" : ""}> Zırh</label><label class="toggle"><input type="checkbox" data-k="armor.heavy" ${c.armor?.heavy ? "checked" : ""}> Ağır zırh</label><label class="toggle"><input type="checkbox" data-k="armor.special" ${c.armor?.special ? "checked" : ""}> Özel</label></div>
      <p class="hint">Bir zırh kutusunu işaretleyerek bir sonucu tamamen ya da kısmen önlersin. Kutular görevden sonra temizlenir.</p></div>
  </div>
  <div class="cols hf-cols">
    <div class="panel"><h3>Yük ve eşyalar</h3><label><span class="lbl">Yük</span>${SEL(c, "load", FD_LOAD)}</label>${T(c, "items", "Görev başında taşıdığın eşyalar; kullanınca adını yaz.")}
      <div class="hf-row"><b>Para</b>${boxes(+c.coin || 0, 4, "fd-coin", "Para")}<label><span class="lbl">Birikim</span>${I(c, "stash", "0", "f num", "number")}</label></div></div>
    <div class="panel"><h3>Rol deneyimi</h3>${boxes(+c.xp?.playbook || 0, 8, "fd-xp", "Rol deneyimi", 'data-a="playbook"')}
      <p class="hint">Çaresiz bir zar attığında ilgili özelliğe 1 deneyim yaz. Oturum sonunda rolün, kusurun ve geçmişin işe yaradıysa 1-2 deneyim daha. Dolunca bir eylem noktası (özellik izi) ya da yeni bir özel yetenek (rol izi) alırsın.</p></div>
  </div>
  <div class="two"><div class="panel"><h3>Özel yetenekler</h3>${T(c, "abilities", "Rolünden aldığın özel yetenekler")}</div><div class="panel"><h3>Dostlar ve rakipler</h3>${T(c, "friends", "Yakın bir dost, bir rakip…")}</div></div>
  <div class="panel"><h3>Notlar</h3>${T(c, "notes")}</div>
  ${credit("Kurallar Blades in the Dark SRD'sine (John Harper, One Seven Design, CC BY 3.0) dayanır. Forged in the Dark uyumlu; Blades in the Dark'ın kendisi ya da yayıncısıyla bağlantılı değildir.")}</div>`;
  }
  function fdMonNew() { return { id: uid("mo"), name: "Yeni tehdit", meta: "Grup · motivasyon", tier: 1, scale: 1, quality: "", desc: "", clocks: [{ name: "", size: 4, at: 0 }], notes: "", hp: 1, hpMax: 1, size: 1 }; }
  function fdStat(mo) {
    const M = (k, ph, cls = "f", type = "text") => I(mo, k, ph, cls, type, "data-mo");
    return `<article class="stat hf-stat">
    <input class="stname" data-mo="name" value="${esc(mo.name)}" aria-label="Ad"><input class="stmeta" data-mo="meta" value="${esc(mo.meta)}" placeholder="Tür · motivasyon" aria-label="Tür"><hr>
    <div class="strow"><b>Kademe</b>${M("tier", "1", "f num n", "number")}<b style="min-width:auto">Ölçek</b>${M("scale", "1", "f num n", "number")}</div>
    <div class="strow"><b>Nitelik</b>${M("quality", "örn. iyi silahlı, eğitimli, kalabalık")}</div>
    <p class="hint">Kademe ve ölçek oyuncunun etkisini belirler: rakip daha güçlüyse etki düşer, zayıfsa artar.</p>
    <h4>Tanım</h4>${T(mo, "desc", "Ne istiyor, nasıl davranır, neyi yapabilir?", "data-mo")}
    ${clocksHtml(mo)}
    <h4>Notlar</h4>${T(mo, "notes", "", "data-mo")}
    <div class="stfoot"><button class="btn" data-act="fd-fortune">Şans zarı (kademe)</button><span style="flex:1"></span><button class="btn pri" data-act="mon-place">Haritaya ekle</button><button class="btn" data-act="mon-dup">Kopyala</button><button class="btn danger" data-act="mon-del">Sil</button></div></article>`;
  }
  function fdActionH(a, b, e, c, mo) {
    if (!a || !a.startsWith("fd-")) return mo && clockAction(a, b, mo);
    switch (a) {
      case "fd-roll": fdAction(c, b.dataset.a); return true;
      case "fd-resist": fdResist(c, b.dataset.a); return true;
      case "fd-dot": { const k = b.dataset.a, v = +b.dataset.v; c.actions[k] = (+c.actions[k] || 0) === v ? v - 1 : v; save1(c, ["actions"]); return true; }
      case "fd-stress": c.stress = toggleN(c, "stress", +b.dataset.j); c.hp = 9 - c.stress; save1(c, ["stress", "hp"]); return true;
      case "fd-heal": c.healing = toggleN(c, "healing", +b.dataset.j); save1(c, ["healing"]); if (c.healing >= 4) toast("İyileşme saati doldu: yaralar bir seviye azalır"); return true;
      case "fd-coin": c.coin = toggleN(c, "coin", +b.dataset.j); save1(c, ["coin"]); return true;
      case "fd-xp": { const k = b.dataset.a; c.xp = c.xp || {}; c.xp[k] = toggleN(c.xp, k, +b.dataset.j); save1(c, ["xp"]); return true; }
      case "fd-vice": { const low = Math.min(...FD_ATTR.map(([k]) => fdRating(c, k))), res = fdRoll(low), clr = res.top, before = +c.stress || 0;
        log(`${who(c)}Kusuruna düşer (${c.vice || "kusur"})`, `${res.zero ? "0z" : low + "z"}`, res.top, `[${res.d.join(",")}] → ${clr} stres silinir${clr > before ? " · fazlası taştı: aşırıya kaçar (bir sorun çıkar)" : ""}`);
        c.stress = Math.max(0, before - clr); c.hp = 9 - c.stress; save1(c, ["stress", "hp"]); return true; }
      case "fd-guide": fdGuide(); return true;
      case "fd-fortune": { const n = +mo?.tier || 0, res = fdRoll(n); log(`${mo?.name || "Şans"} · şans zarı`, `${res.zero ? "0z" : n + "z"}`, res.top, `[${res.d.join(",")}] → ${res.band === "crit" ? "olağanüstü" : res.top === 6 ? "iyi" : res.top >= 4 ? "karışık" : "kötü"}`, true); return true; }
    }
    return false;
  }
  function fdTray(on) {
    const bonus = +S.fdBonus || 0, pos = S.fdPos || "risky", eff = S.fdEff || "standard";
    trayHost("fdTray", on, `<div class="seg seg5" role="group" aria-label="Ek zar">${[0, 1, 2, 3].map(v => `<button data-fdb="${v}" aria-pressed="${bonus === v}">${v ? "+" + v + "z" : "±0"}</button>`).join("")}</div>
      <div class="seg" role="group" aria-label="Pozisyon">${FD_POS.map(([k, n]) => `<button data-fdp="${k}" aria-pressed="${pos === k}">${n}</button>`).join("")}</div>
      <div class="seg" role="group" aria-label="Etki">${FD_EFF.map(([k, n]) => `<button data-fde="${k}" aria-pressed="${eff === k}">${n}</button>`).join("")}</div>
      <div class="exprrow"><input class="f num" type="number" min="0" max="8" id="fdN" value="2" aria-label="Zar sayısı" style="width:64px"><button class="btn pri" data-fdroll="1" style="flex:1">Şans zarı at</button></div>
      <p class="hint" style="margin:-4px 0 10px">En yüksek zar sayılır: 6 başarı, iki 6 kritik, 4-5 bedelli başarı, 1-3 kötü sonuç. Ek zar: yardım (+1), zorlama (+1, 2 stres) ya da şeytanla pazarlık (+1). Kağıttaki eylem düğmeleri pozisyonu ve etkiyi kayda yazar.</p>`);
  }
  function fdGuide() {
    guideBox("fdGuide", "Forged in the Dark nasıl oynanır?", `<p>Oyuncular gizli işler çeviren bir çetedir. Bir iş planlanmaz, hemen başlar: grup yalnızca plan türünü ve bir ayrıntıyı seçer, gerisi oyunda çıkar.</p>
      <ol class="zw-list"><li><b>Eylem zarı:</b> Ne yaptığını söyle, uygun eylemi seç. Eylemdeki nokta kadar zar atılır, en yüksek zar sayılır. Hiç noktan yoksa iki zar atılır ve düşük olan alınır.</li>
      <li><b>Pozisyon ve etki:</b> GM zardan önce ne kadar tehlikeli olduğunu (kontrollü, riskli, çaresiz) ve ne kadar iş göreceğini (sınırlı, standart, büyük) söyler.</li>
      <li><b>Sonuçlar:</b> 6 tam başarı, iki 6 kritik. 4-5'te başarırsın ama bir bedel gelir. 1-3'te işler ters gider. Bedel yara, zaman kaybı, kötüleşen pozisyon ya da bir saatin ilerlemesi olabilir.</li>
      <li><b>Direnç:</b> Bir sonucu beğenmezsen dirençle önlersin. İlgili özellik (Sezgi, Ustalık, İrade) kadar zar atılır, 6 eksi en yüksek zar kadar stres alırsın.</li>
      <li><b>Stres ve kusur:</b> Stres 9'u aşarsa bir travma alırsın. İşler arasında kusuruna düşerek stres silersin.</li>
      <li><b>Saatler:</b> GM uzun işleri ve tehlikeleri 4, 6 ya da 8 dilimli saatlerle izler. Tehdit kartında saat ekleyebilirsin.</li></ol>`);
  }

  /* =====================================================================
     CAIRN 2e (Yochai Gal, CC BY-SA 4.0)
     ===================================================================== */
  const CA_BG = ["Simyacı", "Demirci", "Ev hırsızı", "Kasap", "Marangoz", "Rahip", "Kumarbaz", "Mezarcı", "Şifacı otçu", "Avcı", "Sihirbaz", "Paralı asker", "Tüccar", "Madenci", "Kanun kaçağı", "Gösterici", "Yankesici", "Hizmetkâr", "Kaçakçı", "Korucu"];
  const CA_GEAR = [["Hançer", "d6", 1], ["Sopa", "d6", 1], ["Orak", "d6", 1], ["Asa", "d6", 1], ["Mızrak", "d8", 1], ["Kılıç", "d8", 1], ["Gürz", "d8", 1], ["Balta", "d8", 1], ["Döven", "d8", 1],
    ["Teber", "d10", 2], ["Savaş çekici", "d10", 2], ["Uzun kılıç", "d10", 2], ["Sapan", "d4", 1], ["Yay", "d6", 2], ["Arbalet", "d8", 2],
    ["Kalkan (+1 zırh)", "", 1], ["Miğfer (+1 zırh)", "", 1], ["Kapitone (1 zırh)", "", 1], ["Brigandin (1 zırh)", "", 2], ["Zincir zırh (2 zırh)", "", 2], ["Plaka zırh (3 zırh)", "", 2],
    ["Erzak (3 gün)", "", 1], ["Meşale", "", 1], ["İp (15 m)", "", 1], ["Fener", "", 1], ["Kazma", "", 1]];
  const CA_SCARS = [
    "Kalıcı iz: kalıcı bir yara izi (d6: boyun, eller, göz, göğüs, bacaklar, kulak). 1d6 at; sonuç azami KK'den yüksekse yeni azami KK olur.",
    "Sarsıcı darbe: sersemlersin, kendini toplaman bir an sürer. 1d6 at; sonuç azami KK'den yüksekse yeni azami KK olur.",
    "Dayak: dinlenene kadar yoksunsun. Sonra azami KK'ye 1d6 ekle.",
    "Kırık uzuv (d6: 1-2 bacak, 3-4 kol, 5 kaburga, 6 kafatası). İyileşince 2d6 at; azami KK'den yüksekse yeni azami KK olur.",
    "Hastalık: bir hastalığa yakalandın. İyileşince 2d6 at; azami KK'den yüksekse yeni azami KK olur.",
    "Kafa yarası (d6: 1-2 GÜÇ, 3-4 ÇEV, 5-6 İRA). İyileşince 3d6 at; o değerden yüksekse yeni değer olur.",
    "Topal: hareketin zorlaşır. İyileşince 3d6 at; azami ÇEV'den yüksekse yeni azami ÇEV olur.",
    "Sağırlık: bir süre duyamazsın. İRA kurtarması yap; başarırsan azami İRA 1d4 artar.",
    "Kafan karıştı: 3d6 at; azami İRA'dan yüksekse yeni azami İRA olur.",
    "Uzuv kaybı: Yönetici bir uzuv seçer. İRA kurtarması yap; başarırsan azami İRA 1d6 artar.",
    "Ölümcül yara: yoksunsun ve bir saat içinde tedavi edilmezsen ölürsün. İyileşince azami KK 2d6 olur.",
    "Lanetli: bir sonraki başarısız kritik hasar kurtarması seni öldürür. Kurtarmayı geçersen 3d6 at; azami KK'den yüksekse yeni azami KK olur."];
  const CA_ATTR = [["str", "GÜÇ", "Fiziksel güç ve dayanıklılık"], ["dex", "ÇEV", "Çeviklik, refleks, kaçınma, gizlilik"], ["wil", "İRA", "İrade, ikna, gözdağı, büyü"]];
  function caNew() {
    return { id: uid("c"), name: "Yeni Gezgin", player: "", background: "", age: "", traits: "", str: 10, strMax: 10, dex: 10, dexMax: 10, wil: 10, wilMax: 10, hp: 3, hpMax: 3, armor: 0, gold: 0,
      inv: [{ n: "Erzak (3 gün)", s: 1 }, { n: "Meşale", s: 1 }], fatigue: 0, deprived: false, attacks: [{ name: "Hançer", die: "d6" }], spells: "", scars: "", notes: "" };
  }
  const caSlots = c => (c.inv || []).reduce((t, i) => t + (+i.s || 1), 0) + (+c.fatigue || 0);
  const dieN = s => +String(s || "d6").replace(/[^0-9]/g, "") || 6;
  function caSave(c, k, label) {
    const v = +c[k] || 0, r = rnd(20), ok = r === 1 || (r !== 20 && r <= v);
    log(`${who(c)}${label} kurtarması`, "d20", r, `${r} ≤ ${v}? → ${ok ? "Başarılı" : "Başarısız"}${r === 1 ? " (1 her zaman başarılı)" : r === 20 ? " (20 her zaman başarısız)" : ""}`);
    return ok;
  }
  function caHurt(c, dmg, label = "Hasar") {
    const ar = Math.min(3, +c.armor || 0), d = Math.max(0, dmg - ar), hp = +c.hp || 0; let txt = `${dmg} hasar − ${ar} zırh = ${d}`;
    if (d <= 0) { toast(`${c.name}: zırh hasarı tamamen durdurdu`); return; }
    if (hp - d > 0) { c.hp = hp - d; txt += ` · KK ${c.hp}`; }
    else if (hp - d === 0) { c.hp = 0; const s = rnd(12); txt += ` · KK tam 0 → yara izi (d12 = ${s}): ${CA_SCARS[s - 1]}`; c.scars = `${c.scars ? c.scars.trimEnd() + "\n" : ""}${CA_SCARS[s - 1]}`; }
    else { const over = d - hp; c.hp = 0; c.str = Math.max(0, (+c.str || 0) - over); txt += ` · KK bitti, ${over} hasar GÜÇ'ten düştü (GÜÇ ${c.str})`;
      if (c.str <= 0) txt += " · GÜÇ 0: ölüm"; else { const r = rnd(20), ok = r === 1 || (r !== 20 && r <= c.str); txt += ` · kritik hasar için GÜÇ kurtarması d20=${r}: ${ok ? "başarılı" : "BAŞARISIZ, savaş dışı; tedavi edilmezse ölür"}`; } }
    log(`${who(c)}${label}`, "", d, txt); if (canEditChar(c)) save1(c, ["hp", "str", "scars"]);
  }
  function caSheet(c) {
    const used = caSlots(c), full = used >= 10;
    return `<div class="sheet hf ca">
  <div class="panel"><input class="cname" data-k="name" value="${esc(c.name)}" aria-label="Ad">
    <div class="idrow hf-id"><label><span class="lbl">Geçmiş</span><input class="f" list="caBg" data-k="background" value="${esc(c.background)}" placeholder="örn. Mezarcı"><datalist id="caBg">${CA_BG.map(b => `<option value="${esc(b)}">`).join("")}</datalist></label>
      <label><span class="lbl">Yaş</span>${I(c, "age", "2d20+10")}</label><label><span class="lbl">Altın</span>${I(c, "gold", "3d6", "f num", "number")}</label><label><span class="lbl">Oyuncu</span>${I(c, "player")}</label></div>
    <label class="hf-look"><span class="lbl">Özellikler</span>${I(c, "traits", "Yapı, ten, saç, yüz, konuşma, giysi, erdem, kusur, ün, talihsizlik")}</label>
    <div class="chips" style="margin-top:8px"><button class="btn sm" data-act="ca-gen">Zarla yarat (3d6 × 3, 1d6 KK)</button><button class="btn sm" data-act="ca-guide">Nasıl oynanır?</button></div></div>
  <div class="hf-abil">${CA_ATTR.map(([k, n, d]) => `<div class="hf-ab"><button class="mw-rb" data-act="ca-save" data-a="${k}" title="d20 ≤ ${n}">${esc(c[k] ?? 0)}</button><div><b>${n}</b><small>${d}</small></div>
      <label><input class="f score" type="number" min="0" max="20" data-k="${k}" value="${esc(c[k] ?? 0)}" aria-label="${n}"><small>/</small>${I(c, k + "Max", "azami", "f score", "number")}</label></div>`).join("")}
    <div class="hf-ab"><span class="mw-rb" aria-hidden="true">${esc(c.hp ?? 0)}</span><div><b>KK</b><small>Korunma: kısa dinlenmeyle dolar</small></div>
      <label><input class="f score" type="number" min="0" data-k="hp" value="${esc(c.hp ?? 0)}" aria-label="KK"><small>/</small>${I(c, "hpMax", "azami", "f score", "number")}</label></div>
    <div class="hf-ab"><span class="mw-rb" aria-hidden="true">${esc(Math.min(3, +c.armor || 0))}</span><div><b>Zırh</b><small>En çok 3</small></div><label>${I(c, "armor", "0", "f score", "number")}</label></div></div>
  <div class="cols hf-cols">
    <div class="panel"><h3>Saldırılar <button class="btn sm" data-act="ca-addatk">+ Ekle</button></h3>
      ${(c.attacks || []).map((a, i) => `<div class="hf-atk"><input class="f" data-k="attacks.${i}.name" value="${esc(a.name)}" aria-label="Silah">${SEL(c, `attacks.${i}.die`, ["d4", "d6", "d8", "d10", "d12"].map(d => [d, d]))}
        <button class="btn sm pri" data-act="ca-atk" data-i="${i}">Vur</button><button class="btn sm danger" data-act="ca-delatk" data-i="${i}" aria-label="Sil">×</button></div>`).join("")}
      <div class="hf-checks"><label class="toggle"><input type="checkbox" id="caImp"> Zayıflatılmış (d4)</label><label class="toggle"><input type="checkbox" id="caEnh"> Güçlendirilmiş (d12)</label></div>
      <p class="hint">Saldırılar her zaman isabet eder: silah zarı eksi hedefin zırhı kadar hasar. Silahsız d4. Birden çok saldırgan olursa zarların en yükseği alınır.</p>
      <div class="hpact"><input class="f num" type="number" id="caAmt" min="0" placeholder="0" aria-label="Gelen hasar"><button class="btn danger" data-act="ca-hurt">Hasar al</button><button class="btn" data-act="ca-rest" ${c.deprived ? "disabled" : ""}>Dinlen (KK dolar)</button></div>
      <label class="toggle"><input type="checkbox" data-k="deprived" ${c.deprived ? "checked" : ""}> Yoksun (yemek ya da uyku yok: KK ve değerler iyileşmez)</label></div>
    <div class="panel"><h3>Envanter <span class="num ${full ? "mw-bad" : ""}">${used}/10</span> <span class="sp"></span><select class="f" id="caAdd" aria-label="Eşya ekle" style="max-width:170px"><option value="">+ Hazır eşya…</option>${CA_GEAR.map((g, i) => `<option value="${i}">${esc(g[0])}${g[1] ? " " + g[1] : ""}${g[2] > 1 ? " (hantal)" : ""}</option>`).join("")}</select><button class="btn sm" data-act="ca-additem">+ Boş</button></h3>
      ${(c.inv || []).map((it, i) => `<div class="hf-inv"><input class="f" data-k="inv.${i}.n" value="${esc(it.n)}" aria-label="Eşya"><label class="toggle" title="Hantal eşya 2 yuva kaplar"><input type="checkbox" data-act="ca-bulky" data-i="${i}" ${+it.s === 2 ? "checked" : ""}> hantal</label><button class="btn sm danger" data-act="ca-delitem" data-i="${i}" aria-label="Sil">×</button></div>`).join("")}
      <div class="hf-row"><b>Yorgunluk</b>${boxes(+c.fatigue || 0, 10, "ca-fat", "Yorgunluk")}</div>
      <p class="hint">10 yuva: 6 sırt çantası, 2 el, 2 gövde. Hantal eşya 2 yuva. Her yorgunluk bir yuva kaplar (büyü yapmak ve yoksunluk yorar).${full ? " <b class=\"mw-bad\">Envanter dolu: KK 0 olur.</b>" : ""}</p></div>
  </div>
  <div class="two"><div class="panel"><h3>Büyü kitapları ve kutsal emanetler</h3>${T(c, "spells", "Her büyü kitabı tek bir büyü içerir ve bir yuva kaplar. Okumak 1 yorgunluk verir.")}</div>
    <div class="panel"><h3>Yara izleri</h3>${T(c, "scars", "KK tam 0'a düşünce yara izi tablosundan gelir.")}</div></div>
  <div class="panel"><h3>Notlar</h3>${T(c, "notes")}</div>
  ${credit("Kurallar Cairn 2e'ye (Yochai Gal, CC BY-SA 4.0) dayanır. Bu kağıttaki Cairn metinlerinin Türkçesi de CC BY-SA 4.0 lisanslıdır.")}</div>`;
  }
  function caMonNew() { return { id: uid("mo"), name: "Yeni yaratık", meta: "Yaratık", hp: 4, hpMax: 4, armor: 0, str: 10, dex: 10, wil: 10, attacks: [{ name: "Pençe", die: "d6" }], special: "", detach: false, notes: "", size: 1 }; }
  function caStat(mo) {
    const M = (k, ph, cls = "f", type = "text") => I(mo, k, ph, cls, type, "data-mo");
    return `<article class="stat hf-stat">
    <input class="stname" data-mo="name" value="${esc(mo.name)}" aria-label="Ad"><input class="stmeta" data-mo="meta" value="${esc(mo.meta)}" placeholder="Tür" aria-label="Tür"><hr>
    <div class="strow"><b>KK</b>${M("hp", "4", "f num n", "number")}<b style="min-width:auto">/</b>${M("hpMax", "4", "f num n", "number")}<b style="min-width:auto">Zırh</b>${M("armor", "0", "f num n", "number")}</div>
    <div class="strow"><b>GÜÇ</b>${M("str", "10", "f num n", "number")}<b style="min-width:auto">ÇEV</b>${M("dex", "10", "f num n", "number")}<b style="min-width:auto">İRA</b>${M("wil", "10", "f num n", "number")}</div>
    <div class="strow"><button class="btn sm" data-act="cam-save" data-a="str">GÜÇ kurtarması</button><button class="btn sm" data-act="cam-save" data-a="dex">ÇEV kurtarması</button><button class="btn sm" data-act="cam-save" data-a="wil">Moral (İRA)</button></div>
    <label class="toggle"><input type="checkbox" data-mo="detach" ${mo.detach ? "checked" : ""}> Birlik (grup tek birim: bireylere saldırısı güçlendirilmiş ve alan etkili)</label>
    <h4>Saldırılar <button class="btn sm" data-act="mon-addatk">+ Ekle</button></h4>
    ${(mo.attacks || []).map((a, i) => `<div class="atk hf-atk"><input class="f" data-mo="attacks.${i}.name" value="${esc(a.name)}" aria-label="Saldırı">${SEL(mo, `attacks.${i}.die`, ["d4", "d6", "d8", "d10", "d12"].map(d => [d, d]), "data-mo")}
      <span style="display:flex;gap:4px"><button class="btn sm" data-act="cam-atk" data-i="${i}">Saldır</button><button class="btn sm danger" data-act="mon-delatk" data-i="${i}" aria-label="Sil">×</button></span></div>`).join("")}
    <div class="hpact"><input class="f num" type="number" id="camAmt" min="0" placeholder="0" aria-label="Hasar"><button class="btn danger" data-act="cam-hurt">Hasar ver</button></div>
    <h4>Özel</h4>${T(mo, "special", "Kritik hasarda ne olur, özel yetenekler…", "data-mo")}
    <p class="hint">Moral: ilk kayıpta ve sayıları yarıya inince İRA kurtarması; başarısızsa kaçarlar. Tek başına olan bir yaratık KK 0'da kurtarma yapar.</p>
    <h4>Notlar</h4>${T(mo, "notes", "", "data-mo")}
    <div class="stfoot"><span style="flex:1"></span><button class="btn pri" data-act="mon-place">Haritaya ekle</button><button class="btn" data-act="mon-dup">Kopyala</button><button class="btn danger" data-act="mon-del">Sil</button></div></article>`;
  }
  function caAction(a, b, e, c, mo) {
    if (!a || !(a.startsWith("ca-") || a.startsWith("cam-"))) return false;
    const CA_N = Object.fromEntries(CA_ATTR.map(x => [x[0], x[1]]));
    switch (a) {
      case "ca-save": caSave(c, b.dataset.a, CA_N[b.dataset.a]); return true;
      case "ca-gen": { const r3 = () => rnd(6) + rnd(6) + rnd(6); ["str", "dex", "wil"].forEach(k => { c[k] = c[k + "Max"] = r3(); }); c.hpMax = c.hp = rnd(6); c.gold = r3(); if (!c.background) c.background = CA_BG[rnd(20) - 1]; if (!c.age) c.age = rnd(20) + rnd(20) + 10;
        save1(c, ["str", "strMax", "dex", "dexMax", "wil", "wilMax", "hp", "hpMax", "gold", "background", "age"]); toast("Değerler atıldı. İstersen iki değerin yerini değiştirebilirsin."); return true; }
      case "ca-atk": { const at = c.attacks[+b.dataset.i], n = $("#caImp")?.checked ? 4 : $("#caEnh")?.checked ? 12 : dieN(at.die), r = rnd(n);
        log(`${who(c)}${at.name || "Saldırı"}`, `d${n}`, r, `${r} hasar (hedefin zırhı düşülür)`); return true; }
      case "ca-addatk": (c.attacks = c.attacks || []).push({ name: "", die: "d6" }); save1(c, ["attacks"]); return true;
      case "ca-delatk": c.attacks.splice(+b.dataset.i, 1); save1(c, ["attacks"]); return true;
      case "ca-hurt": caHurt(c, +$("#caAmt")?.value || 0); return true;
      case "ca-rest": c.hp = +c.hpMax || 0; save1(c, ["hp"]); toast("Kısa dinlenme: KK doldu. Yoksunsan iyileşemezsin."); return true;
      case "ca-additem": (c.inv = c.inv || []).push({ n: "", s: 1 }); save1(c, ["inv"]); return true;
      case "ca-delitem": c.inv.splice(+b.dataset.i, 1); save1(c, ["inv"]); return true;
      case "ca-bulky": c.inv[+b.dataset.i].s = b.checked ? 2 : 1; save1(c, ["inv"]); return true;
      case "ca-fat": c.fatigue = toggleN(c, "fatigue", +b.dataset.j); save1(c, ["fatigue"]); return true;
      case "ca-guide": caGuide(); return true;
      case "cam-save": { const k = b.dataset.a, v = +mo[k] || 0, r = rnd(20), ok = r === 1 || (r !== 20 && r <= v);
        log(monRollLabel(mo, k === "wil" ? "Moral" : CA_N[k] + " kurtarması"), "d20", r, `${r} ≤ ${v}? → ${ok ? (k === "wil" ? "dayanır" : "başarılı") : (k === "wil" ? "kaçar" : "başarısız")}`, true); return true; }
      case "cam-atk": { const at = mo.attacks[+b.dataset.i], n = mo.detach ? 12 : dieN(at.die), r = rnd(n);
        log(monRollLabel(mo, at.name || "Saldırı"), `d${n}`, r, `${r} hasar${mo.detach ? " (birlik: güçlendirilmiş, alan etkili)" : ""}; hedefin zırhı düşülür`, true); return true; }
      case "cam-hurt": { const dmg = Math.max(0, (+$("#camAmt")?.value || 0) - Math.min(3, +mo.armor || 0)), hp = +mo.hp || 0;
        if (hp - dmg >= 0) mo.hp = hp - dmg; else { mo.hp = 0; mo.str = Math.max(0, (+mo.str || 0) - (dmg - hp)); toast(`${mo.name}: GÜÇ ${mo.str}. Kritik hasar için GÜÇ kurtarması yap.`); }
        saveMo(mo, ["hp", "str"]); return true; }
    }
    return false;
  }
  function caGuide() {
    guideBox("caGuide", "Cairn nasıl oynanır?", `<p>Gezginler eski, tehlikeli bir ormanda ve altındaki mezarlarda dolaşır. Sınıf ve seviye yoktur; karakteri ekipmanı ve kararları tanımlar.</p>
      <ol class="zw-list"><li><b>Kurtarma:</b> Tehlikeli bir işte d20 at; ilgili değere (GÜÇ, ÇEV, İRA) eşit ya da düşükse başarırsın. 1 her zaman başarı, 20 her zaman başarısızlık.</li>
      <li><b>Savaş:</b> Saldırılar zar atmadan isabet eder. Silah zarından zırh düşülür, kalan KK'den gider. KK biterse fazlası GÜÇ'ten düşer ve kritik hasar için GÜÇ kurtarması yapılır.</li>
      <li><b>Yara izleri:</b> KK tam 0'a inerse yara izi tablosundan sonuç gelir; çoğu sonuç iyileşince seni güçlendirir.</li>
      <li><b>Envanter:</b> 10 yuva. Dolarsa KK 0 olur. Yorgunluk da yuva kaplar.</li>
      <li><b>Büyü:</b> Büyü kitabı tek büyü taşır; iki elle tutup yüksek sesle okumak 1 yorgunluk verir.</li>
      <li><b>Dinlenme:</b> Kısa bir mola KK'yi doldurur ama grubu açıkta bırakır. Değer kaybı bir haftalık bakım ister.</li></ol>`);
  }

  /* =====================================================================
     24XX (Jason Tocci, CC BY 4.0)
     ===================================================================== */
  const X_SKILLS = [["climbing", "Tırmanma"], ["connections", "Bağlantılar"], ["deception", "Aldatma"], ["electronics", "Elektronik"], ["engines", "Motorlar"], ["explosives", "Patlayıcılar"], ["hacking", "Hackleme"],
    ["melee", "Yakın dövüş"], ["intimidation", "Gözdağı"], ["labor", "Beden işi"], ["medicine", "Tıp"], ["persuasion", "İkna"], ["piloting", "Pilotluk"], ["reading", "İnsanları okuma"], ["running", "Koşma"],
    ["shooting", "Nişancılık"], ["spacewalk", "Uzay yürüyüşü"], ["stealth", "Gizlilik"], ["telekinesis", "Telekinezi"], ["telepathy", "Telepati"], ["tracking", "İz sürme"]];
  const XS = Object.fromEntries(X_SKILLS);
  const X_SPEC = [["face", "Yüz", ["reading", "deception"], "Geniş bir kılık değiştirme gardırobu"], ["muscle", "Kas", ["intimidation", "melee"], "Kılıç, ateşli silah ya da sibernetik kol"],
    ["psychic", "Psişik", ["telepathy"], "PsychOut şişesi (telepati ya da telekinezi d8; ya da birini d10)"], ["medic", "Sağlıkçı", ["medicine", "electronics"], "Tıbbi çanta ve sibernetik cerrahi aletleri (hantal)"],
    ["sneak", "Sızma", ["climbing", "stealth"], "Tırmanma takımı ve gece görüş gözlüğü"], ["tech", "Teknisyen", ["hacking", "electronics"], "Onarım aletleri ve özel bilgisayar (hantal)"]];
  const X_ORIGIN = [["alien", "Uzaylı: iki özellik uydur"], ["android", "Android: geliştirilebilir sibernetik beden, bir beceriyi artır"], ["human", "İnsan: üç beceri artışı"]];
  function xNew() { return { id: uid("c"), name: "Yeni Karakter", player: "", origin: "", spec: "", look: "", skills: {}, credits: 2, gear: "İletişim cihazı", hurt: "", notes: "", jobs: 0, hp: 1, hpMax: 1 }; }
  function xRoll(c, die, label, helpers = 0) {
    const d = [rnd(die), ...Array.from({ length: helpers }, () => rnd(6))], top = Math.max(...d);
    const band = top <= 2 ? "Felaket: tam risk; ölüm riskindeysen ölürsün" : top <= 4 ? "Aksilik: daha küçük bir bedel ya da kısmi başarı" : "Başarı";
    log(`${who(c)}${label}`, `d${die}${helpers ? ` + ${helpers}d6` : ""}`, top, `[${d.join(",")}] en yüksek ${top} → ${band}`);
  }
  function xSheet(c) {
    const hind = !!S.xHind, help = +S.xHelp || 0;
    return `<div class="sheet hf x24">
  <div class="panel"><input class="cname" data-k="name" value="${esc(c.name)}" aria-label="Ad">
    <div class="idrow hf-id"><label><span class="lbl">Köken</span>${SEL(c, "origin", X_ORIGIN.map(([k, n]) => [k, n.split(":")[0]]), "data-k", "Seç")}</label><label><span class="lbl">Uzmanlık</span>${SEL(c, "spec", X_SPEC.map(s => [s[0], s[1]]), "data-k", "Seç")}</label>
      <label><span class="lbl">Kredi (₡)</span>${I(c, "credits", "2", "f num", "number")}</label><label><span class="lbl">Oyuncu</span>${I(c, "player")}</label></div>
    ${c.origin ? `<p class="hint" style="margin:6px 0 0">${esc(X_ORIGIN.find(o => o[0] === c.origin)?.[1] || "")}</p>` : ""}
    ${c.spec ? `<p class="hint" style="margin:6px 0 0">${(() => { const s = X_SPEC.find(x => x[0] === c.spec); return `${esc(s[1])}: ${s[2].map(k => XS[k]).join(", ")} d8 · ${esc(s[3])}`; })()} <button class="btn sm" data-act="x-spec">Becerileri uygula</button></p>` : ""}
    <label class="hf-look"><span class="lbl">Görünüş</span>${I(c, "look", "örn. Kaynak izi olan tulum, gümüş gözler")}</label>
    <div class="chips" style="margin-top:8px"><button class="btn sm" data-act="x-guide">Nasıl oynanır?</button></div></div>
  <div class="panel"><h3>Beceriler <span class="sp"></span><label class="toggle"><input type="checkbox" data-xh="1" ${hind ? "checked" : ""}> Engellendim (d4)</label>
    <span class="seg" role="group" aria-label="Yardım zarı">${[0, 1, 2].map(v => `<button data-xhelp="${v}" aria-pressed="${help === v}">${v ? "+" + v + "d6" : "yardım yok"}</button>`).join("")}</span></h3>
    <div class="hf-skills">${X_SKILLS.map(([k, n]) => { const v = +c.skills?.[k] || 0; return `<div class="hf-sk"><button class="btn sm ${v ? "pri" : ""}" data-act="x-roll" data-s="${k}">${n} <b class="num">d${hind ? 4 : v || 6}</b></button>
      <select class="f" data-k="skills.${k}" data-num="1" aria-label="${n}">${[[0, "—"], [8, "d8"], [10, "d10"], [12, "d12"]].map(([x, l]) => `<option value="${x}" ${v === x ? "selected" : ""}>${l}</option>`).join("")}</select></div>`; }).join("")}</div>
    <p class="hint">Beceri zarını at (becerin yoksa d6). Koşullar yardım ediyorsa +d6. En yüksek zar sayılır: 1-2 felaket, 3-4 aksilik, 5+ başarı. Yara ya da kötü koşul seni d4'e düşürür.</p></div>
  <div class="two"><div class="panel"><h3>Ekipman</h3>${T(c, "gear", "Herkes bir iletişim cihazı ve ₡2 ile başlar. Hantal eşyaları belirt.")}
      <p class="hint">Savunma: bir eşyanın nasıl kırıldığını anlatıp bir darbeyi kısa bir engele çevirirsin. Kırık eşya onarılana kadar işe yaramaz.</p></div>
    <div class="panel"><h3>Yaralar ve engeller</h3>${T(c, "hurt", "Yaralar zamanla ya da tıbbi bakımla iyileşir. Yaralıyken ilgili işlerde d4 atarsın.")}
      <div class="hf-row"><b>Tamamlanan iş</b>${I(c, "jobs", "0", "f num", "number")}<button class="btn sm" data-act="x-adv">İş bitti: gelişim</button></div></div></div>
  <div class="panel"><h3>Notlar</h3>${T(c, "notes")}</div>
  ${credit("24XX rules are CC BY Jason Tocci. Kurallar 24XX SRD 1.4'e (Jason Tocci, CC BY 4.0) dayanır.")}</div>`;
  }
  function xMonNew() { return { id: uid("mo"), name: "Yeni tehdit", meta: "Tehdit · motivasyon", desc: "", risk: "", notes: "", clocks: [], hp: 1, hpMax: 1, size: 1 }; }
  function xStat(mo) {
    return `<article class="stat hf-stat">
    <input class="stname" data-mo="name" value="${esc(mo.name)}" aria-label="Ad"><input class="stmeta" data-mo="meta" value="${esc(mo.meta)}" placeholder="Tür · motivasyon" aria-label="Tür"><hr>
    <h4>Tanım</h4>${T(mo, "desc", "Ne ister, neyi yapabilir, neye zayıf?", "data-mo")}
    <h4>Riskler</h4>${T(mo, "risk", "Oyuncular başarısız olursa ne olur? Ölüm riski var mı?", "data-mo")}
    ${clocksHtml(mo)}
    <h4>Notlar</h4>${T(mo, "notes", "", "data-mo")}
    <div class="stfoot"><button class="btn" data-act="x-luck">Kötü şans zarı</button><span style="flex:1"></span><button class="btn pri" data-act="mon-place">Haritaya ekle</button><button class="btn" data-act="mon-dup">Kopyala</button><button class="btn danger" data-act="mon-del">Sil</button></div></article>`;
  }
  function xAction(a, b, e, c, mo) {
    if (!a || !a.startsWith("x-")) return mo && clockAction(a, b, mo);
    switch (a) {
      case "x-roll": { const k = b.dataset.s, v = +c.skills?.[k] || 0; xRoll(c, S.xHind ? 4 : v || 6, XS[k], +S.xHelp || 0); if (S.xHelp) { S.xHelp = 0; render(); } return true; }
      case "x-spec": { const s = X_SPEC.find(x => x[0] === c.spec); if (!s) return true; c.skills = c.skills || {}; s[2].forEach(k => { if ((+c.skills[k] || 0) < 8) c.skills[k] = 8; });
        if (!String(c.gear || "").includes(s[3])) c.gear = `${c.gear ? c.gear.trimEnd() + "\n" : ""}${s[3]}`; save1(c, ["skills", "gear"]); return true; }
      case "x-adv": { const cr = rnd(6); c.jobs = (+c.jobs || 0) + 1; c.credits = (+c.credits || 0) + cr; save1(c, ["jobs", "credits"]);
        log(`${who(c)}İş sonu`, "d6", cr, `+₡${cr} kredi. Bir beceriyi bir basamak artır (yok → d8 → d10 → d12).`); return true; }
      case "x-guide": xGuide(); return true;
      case "x-luck": { const r = rnd(6); log(`${mo?.name || "Şans"} · kötü şans`, "d6", r, r <= 2 ? "Sorun çıkar" : r <= 4 ? "Sorunun belirtileri görünür" : "Bir şey olmaz", true); return true; }
    }
    return false;
  }
  function xTray(on) {
    trayHost("xTray", on, `<div class="exprrow">${[4, 6, 8, 10, 12].map(n => `<button class="btn sm" data-xdie="${n}">d${n}</button>`).join("")}</div>
      <p class="hint" style="margin:-4px 0 10px">Becerinin zarını seç; koşullar yardım ediyorsa kağıttaki "+d6" ile ekle. En yüksek zar: 1-2 felaket, 3-4 aksilik, 5+ başarı.</p>`);
  }
  function xGuide() {
    guideBox("xGuide", "24XX nasıl oynanır?", `<p>24XX kısa, hızlı bir bilimkurgu sistemidir. Kurallar azdır; belirsiz kalanı masa birlikte karara bağlar.</p>
      <ol class="zw-list"><li><b>Ne zaman zar?</b> Yalnızca bir risk varsa. GM imkânsız işleri, bedelleri ve riskleri önceden söyler.</li>
      <li><b>Zar:</b> Beceri zarını at (yoksa d6, engelliysen d4). Koşullar yardım ederse +d6. Bir dost yardım ederse kendi zarını atar ve riski paylaşır. En yüksek zar sayılır.</li>
      <li><b>Sonuç:</b> 1-2 felaket (tam risk; ölüm riskindeysen ölürsün), 3-4 aksilik (küçük bedel ya da kısmi başarı; ölüm riskinde sakat kalırsın), 5+ başarı.</li>
      <li><b>Savunma:</b> Bir eşyanın kırıldığını anlatıp darbeyi kısa bir engele çevirirsin.</li>
      <li><b>Gelişim:</b> Her işten sonra bir beceriyi bir basamak artırırsın ve d6 kredi kazanırsın.</li></ol>`);
  }

  /* ---------------- Ortak tepsi ve olaylar ---------------- */
  document.addEventListener("click", e => {
    const t = e.target;
    const fb = t.closest("[data-fdb]"); if (fb) { S.fdBonus = +fb.dataset.fdb; fdTray(true); return; }
    const fp = t.closest("[data-fdp]"); if (fp) { S.fdPos = fp.dataset.fdp; fdTray(true); return; }
    const fe = t.closest("[data-fde]"); if (fe) { S.fdEff = fe.dataset.fde; fdTray(true); return; }
    if (t.closest("[data-fdroll]")) { const n = +$("#fdN")?.value || 0, res = fdRoll(n); log("Şans zarı", `${res.zero ? "0z" : n + "z"}`, res.top, `[${res.d.join(",")}] → ${res.band === "crit" ? "olağanüstü" : res.top === 6 ? "iyi" : res.top >= 4 ? "karışık" : "kötü"}`); return; }
    const xd = t.closest("[data-xdie]"); if (xd) { xRoll(null, +xd.dataset.xdie, "Zar"); return; }
    const xh = t.closest("[data-xhelp]"); if (xh) { S.xHelp = +xh.dataset.xhelp; render(); return; }
  });
  document.addEventListener("change", e => {
    const el = e.target;
    if (el.dataset?.xh) { S.xHind = el.checked; render(); return; }
    if (el.id === "caAdd" && el.value !== "") { const c = cur(); const g = CA_GEAR[+el.value]; if (c && g) { (c.inv = c.inv || []).push({ n: g[0] + (g[1] ? " " + g[1] : ""), s: g[2] });
      if (g[1]) (c.attacks = c.attacks || []).push({ name: g[0], die: g[1] }); save1(c, ["inv", "attacks"]); } return; }
    const k = el.dataset?.k || "";
    if (["fitd", "cairn", "s24xx"].includes(sysKey()) && /^(origin|spec|load|deprived|str|dex|wil|hp|armor|skills\..+|trauma\..+|harm\..+)$/.test(k)) setTimeout(render, 0);
  });

  /* ---------------- Rehber ipuçları ---------------- */
  if (typeof TIPS === "object") {
    const add = (view, k, list) => { TIPS[view] = TIPS[view] || {}; TIPS[view][k] = list; };
    add("karakterler", "fitd", ["Eylem düğmesine basmadan önce tepsiden pozisyonu ve etkiyi seç; kayda birlikte yazılır.", "Bir oyuncu sonucu beğenmezse Diren ile önleyebilir; stres bedeli kendiliğinden düşülür.", "Çaresiz bir zar atan oyuncu ilgili özelliğe bir deneyim işaretler."]);
    add("karakterler", "cairn", ["Zarla yarat düğmesi üç değeri, KK'yi ve altını atar; iki değerin yerini değiştirmek serbesttir.", "Envanter 10 yuvayı geçemez; dolunca karakter KK 0 olur.", "KK tam 0'a düşünce yara izi tablosu kendiliğinden atılır ve kağıda yazılır."]);
    add("karakterler", "s24xx", ["Uzmanlığı seçip Becerileri uygula'ya basınca iki beceri d8 olur ve eşyası eklenir.", "Her işten sonra İş bitti düğmesi d6 kredi verir; bir beceriyi bir basamak artırmayı unutma."]);
    add("savas", "fitd", ["Savaşta sıra yoktur: oyuncular konuşmaya göre hareket eder. Tehlikeyi tehdit kartındaki saatlerle izle.", "Rakibin kademesi ve ölçeği oyuncunun etkisini düşürür ya da artırır."]);
    add("savas", "cairn", ["Sıra yerine her oyuncu savaş başında ÇEV kurtarması yapar; başaranlar düşmandan önce davranır.", "Düşmanlar ilk kayıpta ve sayıları yarıya inince moral (İRA) kurtarması yapar."]);
    add("savas", "s24xx", ["Savaşta da her eylem tek zardır; ölüm riski varsa önceden söyle.", "Uzun çatışmaları tehdit kartındaki saatlerle izleyebilirsin."]);
  }

  window.ZSYS = window.ZSYS || {};
  window.ZSYS.fitd = { newChar: fdNew, sheet: fdSheet, updateDerived: () => {}, statBlock: fdStat, newMonster: fdMonNew, action: fdActionH, tray: fdTray, ...noInit,
    monChip: m => `<small>K${+m.tier || 0}</small>` };
  window.ZSYS.cairn = { newChar: caNew, sheet: caSheet, updateDerived: () => {}, statBlock: caStat, newMonster: caMonNew, action: caAction, tray: on => trayHost("caTray", on, `<p class="hint" style="margin:0 0 10px">Kurtarma: d20 at, değere eşit ya da düşükse başarı. Hasar: silah zarı eksi zırh.</p>`), ...noInit, initLabel: "ÇEV kurtarması",
    monChip: m => `<small>${+m.hp || 0} KK</small>` };
  window.ZSYS.s24xx = { newChar: xNew, sheet: xSheet, updateDerived: () => {}, statBlock: xStat, newMonster: xMonNew, action: xAction, tray: xTray, ...noInit, monChip: () => "" };
  // hafif2.js aynı yardımcıları kullanır.
  window.HAFIF = { fdRoll, CA_SCARS, X_SKILLS, ui: { I, T, SEL, boxes, toggleN, log, who, guideBox, credit, noInit, save1, saveMo, clocksHtml, clockAction, trayHost } };
})();
