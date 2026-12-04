/* Zar Masası köprüsü: artifact'ın kullandığı window.claude.use("db" | "assets" | "user" | "room" | "sample")
   arayüzlerini bu sunucuya WebSocket ile bağlanarak sağlar. Uygulama kodu (app.html) değişmeden çalışır. */
(function () {
  "use strict";
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const COLORS = ["#2f8f86", "#c0392b", "#8e44ad", "#2980b9", "#d4880f", "#27ae60", "#d35400", "#7f8c8d"];
  const clone = v => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const err = (code, message) => Object.assign(new Error(message || code), { code });

  // Telefondan girenler mobil görünüme gider (uygulamayı indirmeden tarayıcıda kullanılsın).
  // "Bilgisayar görünümü" seçilirse (?masaustu=1) bu tarayıcıda hatırlanır; /mobil açılınca tercih silinir.
  try {
    const u = new URL(location.href), q = u.searchParams;
    // Eski forum bağlantıları (/?forum=<konu>) artık forum sayfasında açılır.
    if (location.pathname === "/" && /^t[0-9a-z]{1,40}$/.test(q.get("forum") || "")) { location.replace("/forum/" + q.get("forum")); return; }
    if (q.get("masaustu") === "1") { LS.set("zm-gorunum", "masaustu"); q.delete("masaustu"); history.replaceState(null, "", u.pathname + u.search + u.hash); }
    const telefon = /Android|iPhone|iPod|Mobile/i.test(navigator.userAgent) || (matchMedia("(pointer:coarse)").matches && Math.min(screen.width, screen.height) < 600);
    if (location.pathname === "/" && telefon && !/Electron/.test(navigator.userAgent) && !q.has("pop") && !q.has("mobil") && LS.get("zm-gorunum") !== "masaustu") {
      const konu = q.get("forum"); // profil sayfasındaki forum bağlantısı: telefonda mobil forumda açılır
      location.replace(konu ? "/mobil#forum-konu/" + encodeURIComponent(konu) : location.hash.length > 1 ? "/?mobil=1" + location.hash : "/mobil");
      return;
    }
  } catch (e) {}

  // ?pop=harita gibi: bu pencere tek bir bölümü gösteren ayrı penceredir.
  try { const v = new URL(location.href).searchParams.get("pop"); if (/^[a-z]+$/.test(v || "")) window.ZM_POP = v; } catch (e) {}

  // ?owner=ANAHTAR ile gelindiyse sahip anahtarını sakla ve adresten sil.
  try {
    const u = new URL(location.href), k = u.searchParams.get("owner");
    if (k) { LS.set("zm-owner", k); u.searchParams.delete("owner"); history.replaceState(null, "", u.pathname + u.search + u.hash); }
  } catch (e) {}

  /* ---------------- Bağlantı ---------------- */
  let ws = null, open = false, seq = 0, ME = null, TOKEN = null, IS_OWNER = false, AI = false, MY_PEER = null, HESAP = "istege-bagli";
  const waiting = new Map(); // istek no -> {res, rej, onText}
  const outbox = [];
  const subs = new Map(); // sid -> {msg, apply(m)}
  let peers = [];
  const peerFns = new Set(), topicFns = new Map();
  // Sunucunun kendiliğinden gönderdiği olaylar (ör. sesli sohbet: "ses", "sesSinyal") ve her bağlantıdan sonra
  // çalışacak işler (yeniden bağlanınca sesli sohbete yeniden katılmak gibi): zmSunucu.olay / zmSunucu.baglaninca.
  const olayFns = new Map(), baglanFns = new Set();
  let readyRes; const ready = new Promise(r => (readyRes = r));
  let banner = null;

  function wsUrl() { return (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws"; }
  function rawSend(m) { if (open) ws.send(JSON.stringify(m)); else outbox.push(m); }
  function call(op, args, extra) {
    const id = ++seq;
    return new Promise((res, rej) => { waiting.set(id, { res, rej, ...(extra || {}) }); rawSend({ id, op, ...args }); });
  }
  function helloMsg(form) {
    return { op: "hello", userId: LS.get("zm-uid"), secret: LS.get("zm-secret"), name: form.name, color: form.color, password: form.password || LS.get("zm-pass") || "", ownerKey: LS.get("zm-owner") || "" };
  }

  function connect(form, onFirst) {
    ws = new WebSocket(wsUrl());
    const t0 = Date.now();
    ws.onopen = () => {
      const id = ++seq;
      waiting.set(id, {
        res: r => {
          ME = r.me; TOKEN = r.token; IS_OWNER = r.isOwner; AI = r.ai; MY_PEER = r.peer; peers = r.peers || []; HESAP = r.hesap || HESAP;
          LS.set("zm-uid", r.me.id); LS.set("zm-secret", r.secret); LS.set("zm-name", r.me.name); LS.set("zm-color", r.me.color);
          if (form.password) LS.set("zm-pass", form.password);
          open = true; setBanner(null);
          for (const s of subs.values()) ws.send(JSON.stringify(s.msg)); // yeniden bağlanınca abonelikleri tazele
          while (outbox.length) ws.send(JSON.stringify(outbox.shift()));
          emitPeers([], []);
          for (const f of baglanFns) try { f(); } catch (e) { console.error(e); }
          if (onFirst) { const f = onFirst; onFirst = null; f(null); }
        },
        rej: e => {
          if (onFirst) { const f = onFirst; onFirst = null; f(e); }
          // Yeniden bağlanırken oturum geçersiz kaldıysa (şifre başka cihazda değişti) giriş ekranına dön.
          else if (e.code === "login_required" || e.code === "eposta_gerekli" || e.code === "askida") location.reload();
          ws.onclose = null; ws.close();
        },
      });
      ws.send(JSON.stringify({ id, ...helloMsg(form) }));
    };
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.re != null && !m.ev) { const w = waiting.get(m.re); if (!w) return; waiting.delete(m.re); m.error ? w.rej(err(m.error.code, m.error.message)) : w.res(m.result); return; }
      if (m.ev === "aiText") { const w = waiting.get(m.re); if (w && w.onText) w.onText({ text: m.text }); return; }
      if (m.ev === "snap") { const s = subs.get(m.sid); if (s) s.apply(m); return; }
      if (m.ev === "peers") { peers = m.peers; emitPeers(m.joined || [], m.left || []); return; }
      // Tek kişinin imleç güncellemesi (sunucu bütün listeyi yeniden göndermez).
      if (m.ev === "pres") { const p = peers.find(x => x.peer === m.peer); if (p) { p.presence = m.presence; emitPeers([], []); } return; }
      if (m.ev && olayFns.has(m.ev)) { for (const f of olayFns.get(m.ev)) try { f(m); } catch (e) { console.error(e); } return; }
      if (m.ev === "msg") { const fs = topicFns.get(m.topic); if (fs) for (const f of fs) try { f({ data: m.data, peer: m.peer, by: m.by, isMe: false, topic: m.topic }); } catch (e) { console.error(e); } }
    };
    ws.onclose = ev => {
      const was = open; open = false;
      if (ev && ev.code !== 1000 && ev.code !== 4001) gunlukYaz({ kod: ev.code, neden: ev.reason || "", acikti: was, ms: Date.now() - t0 });
      if (onFirst) { const f = onFirst; onFirst = null; f(err("network", ev && ev.code && ev.code !== 1006 ? `Sunucuya bağlanılamadı (kod ${ev.code})` : "Sunucuya bağlanılamadı")); return; }
      for (const [id, w] of waiting) if (!w.keep) { waiting.delete(id); w.rej(err("network", "Bağlantı kesildi")); }
      if (was) setBanner("Sunucu bağlantısı koptu, yeniden bağlanılıyor…");
      setTimeout(() => connect({ name: LS.get("zm-name"), color: LS.get("zm-color") }), 1500);
    };
  }

  // Bağlantı hataları bu tarayıcıda saklanır; /baglanti sayfası bunları gösterir (sorun ararken işe yarar).
  function gunlukYaz(x) {
    try {
      const g = JSON.parse(localStorage.getItem("zm-baglanti-gunluk") || "[]");
      g.unshift({ t: Date.now(), sayfa: location.pathname, ...x });
      localStorage.setItem("zm-baglanti-gunluk", JSON.stringify(g.slice(0, 20)));
    } catch (e) {}
  }

  function setBanner(text) {
    if (!text) { if (banner) { banner.remove(); banner = null; } return; }
    if (!banner) { banner = document.createElement("div"); banner.setAttribute("role", "status");
      banner.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:200;background:var(--bad);color:var(--surface);padding:8px 14px;border-radius:6px;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.25)"; document.body.appendChild(banner); }
    banner.textContent = text;
  }

  // Sayfa açılırken sunucu kısa bir an ulaşılamazsa (yeniden başlıyor, bağlantı sınırı, ağ geçişi) hemen giriş
  // ekranına düşme: birkaç kez yeniden dene, ancak hâlâ olmuyorsa hatayı göster.
  async function baglanTekrarla(form) {
    let e = null;
    for (const bekle of [0, 700, 1500, 3000, 5000]) {
      if (bekle) { setBanner("Sunucuya bağlanılıyor…"); await new Promise(r => setTimeout(r, bekle)); }
      e = await new Promise(r => connect(form, r));
      if (!e || e.code !== "network") break;
    }
    setBanner(null);
    return e;
  }

  /* ---------------- Katılım ekranı ---------------- */
  async function start() {
    let info = { name: "Zar Masası", needsPassword: false };
    for (const bekle of [0, 700, 1500, 3000, 5000]) {
      if (bekle) { setBanner("Sunucuya bağlanılıyor…"); await new Promise(r => setTimeout(r, bekle)); }
      try { info = await (await fetch("/api/info")).json(); break; } catch (e) {}
    }
    setBanner(null);
    const saved = { name: LS.get("zm-name"), color: LS.get("zm-color") };
    if (info.hesap === "zorunlu") {
      // Hesaplı sunucu: kayıtlı oturumla bağlan, olmazsa kullanıcı adı + şifre sor.
      if (LS.get("zm-uid") && LS.get("zm-secret")) {
        const e = await baglanTekrarla(saved);
        if (!e) return readyRes();
        if (e.code === "eposta_gerekli") return showEposta(info);
        if (e.code === "network" || e.code === "askida") return showGiris(info, { hata: e.message });
      }
      return showGiris(info);
    }
    if (saved.name && (!info.needsPassword || LS.get("zm-pass") || LS.get("zm-owner") || LS.get("zm-hesap"))) {
      const e = await baglanTekrarla(saved);
      if (!e) return readyRes();
      if (e.code === "bad_password") LS.set("zm-pass", "");
    }
    showJoin(info);
  }

  /* ---------------- Hesap: giriş ve kayıt ekranı ---------------- */
  // Kayıt: kullanıcı adı, e-posta ve şifre; e-postaya gelen 6 haneli kod girilince hesap açılır (sunucuda e-posta
  // açıksa). Aynı bağlantıdan art arda kayıt denenirse "insan mısın?" resmi sorulur. Bu cihazda daha önce hesapsız
  // oynandıysa o kimlik (masalar, karakterler) yeni hesaba bağlanır.
  async function hesapIstek(tur, body) {
    const r = await fetch("/api/hesap/" + tur, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw err(j.code || "failed", j.message || "Olmadı, tekrar dene");
    return j;
  }
  const kacir = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const KOD_ALANI = `<label><span class="lbl">Doğrulama kodu</span><input class="f" name="kod" required inputmode="numeric" pattern="[0-9 ]{6,7}" maxlength="7" autocomplete="one-time-code" placeholder="6 haneli kod" style="font-size:22px;letter-spacing:6px;text-align:center"></label>`;
  const INSAN_ALANI = x => `<div class="zm-insan" style="display:grid;gap:6px"><span class="lbl">İnsan mısın? Resimdeki harfleri yaz</span>
      <div style="display:flex;gap:8px;align-items:center"><img src="${x.resim}" alt="Harflerin olduğu doğrulama resmi" width="240" height="80" style="max-width:100%;height:auto;border-radius:6px;border:1px solid var(--line);background:#eee"><button type="button" class="btn" data-insan-yeni title="Yeni resim" aria-label="Yeni resim">↻</button></div>
      <input class="f" name="insanCevap" required maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Harfler (büyük-küçük fark etmez)"></div>`;
  // Yeniden gönder düğmesi 60 saniye bekler.
  function geriSayim(btn, sn) {
    if (!btn) return;
    const yaz = () => { btn.disabled = sn > 0; btn.textContent = sn > 0 ? `Yeni kod (${sn} sn)` : "Kodu yeniden gönder"; };
    yaz(); const t = setInterval(() => { sn--; yaz(); if (sn <= 0 || !btn.isConnected) clearInterval(t); }, 1000);
  }
  async function oturumuAc(info, r) {
    LS.set("zm-uid", r.userId); LS.set("zm-secret", r.secret); LS.set("zm-name", r.kullanici); LS.set("zm-hesap", r.kullanici);
    if (!LS.get("zm-color")) LS.set("zm-color", COLORS[Math.floor(Math.random() * COLORS.length)]);
    if (ME) { location.reload(); return true; } // hesapsız bağlıyken giriş yapıldı: yeni kimlikle baştan aç
    const x = await new Promise(res => connect({ name: r.kullanici, color: LS.get("zm-color") }, res));
    if (x && x.code === "eposta_gerekli") return "eposta";
    if (x) throw x;
    return true;
  }

  function showGiris(info, o) {
    o = o || {};
    const desk = window.zmDesktop, eposta = !!info.eposta;
    // mod: giris | kayit | kod (kayıt kodu) | unuttum | yeni (sıfırlama kodu + yeni şifre)
    let mod = o.kayit ? "kayit" : "giris", insan = null, bekleyen = null, maske = "", sifirlaEposta = "";
    const deger = { kullanici: LS.get("zm-hesap") || "" };
    const ov = document.createElement("div"); ov.className = "joinov zm-giris";
    const bitir = async r => {
      const s = await oturumuAc(info, r);
      ov.remove();
      if (s === "eposta") return showEposta(info);
      readyRes();
    };
    const ciz = (hataMetni, bilgi) => {
      const sekme = mod === "giris" || mod === "kayit";
      const aciklama = {
        giris: eposta ? "Kullanıcı adın (ya da e-postan) ve şifrenle gir." : "Kullanıcı adın ve şifrenle gir.",
        kayit: eposta ? "Kullanıcı adı, e-posta ve şifre belirle. E-postana bir doğrulama kodu göndereceğiz." : "Bir kullanıcı adı ve şifre belirle. Başka bilgi gerekmez.",
        kod: `<b>${kacir(maske)}</b> adresine 6 haneli bir kod gönderdik. Gelen kutunu (ve spam klasörünü) kontrol et.`,
        unuttum: "Hesabındaki e-posta adresini yaz. Şifreni yenilemen için bir kod göndereceğiz.",
        yeni: `<b>${kacir(maske)}</b> adresine bu e-postayla açılmış bir hesap varsa kod gönderildi. Kodu ve yeni şifreni yaz.`,
      }[mod];
      const dugme = { giris: "Giriş yap", kayit: eposta ? "Devam et" : "Hesabı oluştur", kod: "Doğrula ve hesabı aç", unuttum: "Kod gönder", yeni: "Şifreyi yenile" }[mod];
      ov.innerHTML = `<form class="joincard" autocomplete="on"><h2 data-noi18n></h2><p class="zm-slogan" data-noi18n style="margin:-8px 0 2px;font-size:12px;letter-spacing:.04em;opacity:.7">Free Tabletop Platform</p>
        ${sekme ? `<div class="zm-gsek" role="tablist"><button type="button" role="tab" data-gmod="giris" aria-selected="${mod === "giris"}">Giriş yap</button><button type="button" role="tab" data-gmod="kayit" aria-selected="${mod === "kayit"}">Hesap oluştur</button></div>` : `<h3 style="margin:0;font-size:17px">${mod === "kod" ? "E-postanı doğrula" : "Şifremi unuttum"}</h3>`}
        <p>${aciklama}</p>
        ${mod === "giris" || mod === "kayit" ? `<label><span class="lbl">${mod === "giris" && eposta ? "Kullanıcı adı ya da e-posta" : "Kullanıcı adı"}</span><input class="f" name="kullanici" maxlength="${mod === "giris" ? 254 : 20}" required autocomplete="username" autocapitalize="none" spellcheck="false"></label>` : ""}
        ${(mod === "kayit" && eposta) || mod === "unuttum" ? `<label><span class="lbl">E-posta</span><input class="f" name="eposta" type="email" maxlength="254" required autocomplete="email" autocapitalize="none" spellcheck="false"></label>` : ""}
        ${mod === "kod" || mod === "yeni" ? KOD_ALANI : ""}
        ${mod === "giris" || mod === "kayit" || mod === "yeni" ? `<label><span class="lbl">${mod === "yeni" ? "Yeni şifre" : "Şifre"}</span><input class="f" name="sifre" type="password" required minlength="${mod === "giris" ? 1 : 8}" autocomplete="${mod === "giris" ? "current-password" : "new-password"}"></label>` : ""}
        ${mod === "kayit" || mod === "yeni" ? `<label><span class="lbl">Şifre (tekrar)</span><input class="f" name="sifre2" type="password" required autocomplete="new-password"></label>` : ""}
        ${mod === "kayit" ? `<p class="hint" style="font-size:12px">Kullanıcı adı 3-20 karakter: harf, rakam, _ . - kullanılabilir. Şifre en az 8 karakter olmalı, kullanıcı adını içermemeli.${eposta ? " E-posta adresin kimseye gösterilmez; şifreni unutursan onunla yenilersin." : " Şifreni unutma: e-posta olmadığı için sıfırlanamaz."}</p>` : ""}
        ${insan && (mod === "kayit" || mod === "unuttum") ? INSAN_ALANI(insan) : ""}
        <p class="zm-gbilgi" role="status" style="color:var(--good,#2e7d32)" ${bilgi ? "" : "hidden"}></p>
        <p class="jerr" role="alert" hidden></p>
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
          ${mod === "giris" && eposta ? `<button type="button" class="btn" data-git="unuttum" style="margin-right:auto">Şifremi unuttum</button>` : ""}
          ${mod === "kod" || mod === "yeni" ? `<button type="button" class="btn" data-yeniden style="margin-right:auto">Kodu yeniden gönder</button>` : ""}
          ${!sekme ? `<button type="button" class="btn" data-git="${mod === "kod" ? "kayit" : "giris"}">Geri</button>` : ""}
          ${sekme && desk ? `<button type="button" class="btn" data-back>Başka sunucu</button>` : ""}${sekme && o.istege ? `<button type="button" class="btn" data-hesapsiz>Hesapsız devam et</button>` : ""}
          <button class="btn pri">${dugme}</button></div></form>`;
      ov.querySelector("h2").textContent = info.name || "Zar Masası";
      const f = ov.querySelector("form"), er = ov.querySelector(".jerr"), bl = ov.querySelector(".zm-gbilgi");
      // Resim yenilenince ya da hata gösterilince yazılanlar kaybolmasın (şifreler yalnızca bu kart açıkken tutulur).
      for (const k of ["kullanici", "eposta", "sifre", "sifre2"]) if (f[k] && deger[k]) f[k].value = deger[k];
      if (hataMetni) { er.textContent = hataMetni; er.hidden = false; }
      if (bilgi) bl.textContent = bilgi;
      if (mod === "kod" || mod === "yeni") geriSayim(f.querySelector("[data-yeniden]"), 60);
      f.addEventListener("submit", async e => {
        e.preventDefault(); er.hidden = true; bl.hidden = true;
        const btn = f.querySelector(".btn.pri"); btn.disabled = true;
        for (const k of ["kullanici", "eposta"]) if (f[k]) deger[k] = f[k].value.trim();
        for (const k of ["sifre", "sifre2"]) deger[k] = f[k] ? f[k].value : "";
        const insanCevap = f.insanCevap ? { id: insan.id, cevap: f.insanCevap.value } : undefined;
        try {
          if (f.sifre2 && f.sifre.value !== f.sifre2.value) throw err("invalid_argument", "Şifreler aynı değil");
          if (mod === "giris") return await bitir(await hesapIstek("giris", { kullanici: deger.kullanici, sifre: f.sifre.value }));
          if (mod === "kayit") {
            const body = { kullanici: deger.kullanici, sifre: f.sifre.value, eposta: deger.eposta, insan: insanCevap, userId: LS.get("zm-uid"), secret: LS.get("zm-secret") };
            const r = await hesapIstek("kayit", body);
            if (!r.dogrulama) return await bitir(r);
            bekleyen = r.bekleyen; maske = r.eposta; insan = null; mod = "kod"; return ciz();
          }
          if (mod === "kod") return await bitir(await hesapIstek("kayitDogrula", { bekleyen, kod: f.kod.value }));
          if (mod === "unuttum") {
            const r = await hesapIstek("sifirla", { eposta: deger.eposta, insan: insanCevap });
            sifirlaEposta = deger.eposta; maske = r.eposta; insan = null; mod = "yeni"; return ciz();
          }
          if (mod === "yeni") return await bitir(await hesapIstek("sifirlaTamam", { eposta: sifirlaEposta, kod: f.kod.value, sifre: f.sifre.value }));
        } catch (x) {
          if (x.code === "insan_gerekli" || x.code === "insan_yanlis") {
            try { insan = await (await fetch("/api/hesap/insan")).json(); } catch (y) {}
            return ciz(x.code === "insan_yanlis" ? x.message : "Bu bağlantıdan art arda kayıt denendi. Devam etmek için resimdeki harfleri yaz.");
          }
          if (insan && f.insanCevap) { try { insan = await (await fetch("/api/hesap/insan")).json(); } catch (y) {} return ciz(x.message || "Olmadı"); }
          er.textContent = x.message || "Olmadı"; er.hidden = false; btn.disabled = false;
        }
      });
      const odak = () => { const g = [...f.querySelectorAll("input")].find(i => !i.value) || f.querySelector("input"); if (g) g.focus(); };
      if (ov.isConnected) odak(); else setTimeout(odak, 0);
    };
    ov.addEventListener("click", async e => {
      const m = e.target.closest("[data-gmod]") || e.target.closest("[data-git]");
      if (m) { mod = m.dataset.gmod || m.dataset.git; deger.sifre = deger.sifre2 = ""; ciz(); return; }
      if (e.target.closest("[data-insan-yeni]")) { try { insan = await (await fetch("/api/hesap/insan")).json(); const img = ov.querySelector(".zm-insan img"); if (img) img.src = insan.resim; const i = ov.querySelector("[name=insanCevap]"); if (i) { i.value = ""; i.focus(); } } catch (x) {} return; }
      const y = e.target.closest("[data-yeniden]");
      if (y) {
        y.disabled = true;
        try {
          if (mod === "kod") await hesapIstek("kayitKod", { bekleyen });
          else await hesapIstek("sifirla", { eposta: sifirlaEposta });
          ciz(null, "Yeni kod gönderildi.");
        } catch (x) { if (x.code === "not_found") { mod = "kayit"; return ciz(x.message); } const er = ov.querySelector(".jerr"); er.textContent = x.message; er.hidden = false; y.disabled = false; }
        return;
      }
      if (e.target.closest("[data-back]")) desk.backToLauncher();
      if (e.target.closest("[data-hesapsiz]")) { ov.remove(); showJoin(info); }
    });
    ciz(o.hata);
    const mount = () => document.body.appendChild(ov);
    document.body ? mount() : document.addEventListener("DOMContentLoaded", mount);
  }

  // E-postası olmayan (eski) hesaplar: sunucu e-posta isterse önce adres eklenir ve kodla doğrulanır.
  function showEposta(info) {
    const desk = window.zmDesktop;
    let adim = "adres", maske = "", adres = "";
    const ov = document.createElement("div"); ov.className = "joinov zm-giris";
    const kimlik = () => ({ userId: LS.get("zm-uid"), secret: LS.get("zm-secret") });
    const ciz = (hataMetni, bilgi) => {
      ov.innerHTML = `<form class="joincard"><h2 data-noi18n></h2><h3 style="margin:0;font-size:17px">E-posta adresini ekle</h3>
        <p>${adim === "adres" ? `Merhaba <b>${kacir(LS.get("zm-hesap") || "")}</b>. Hesabını korumak ve şifreni unutursan geri alabilmen için artık her hesapta doğrulanmış bir e-posta adresi gerekiyor. Adresin kimseye gösterilmez.` : `<b>${kacir(maske)}</b> adresine 6 haneli bir kod gönderdik. Gelen kutunu (ve spam klasörünü) kontrol et.`}</p>
        ${adim === "adres" ? `<label><span class="lbl">E-posta</span><input class="f" name="eposta" type="email" maxlength="254" required autocomplete="email" autocapitalize="none" spellcheck="false"></label>` : KOD_ALANI}
        <p class="zm-gbilgi" role="status" style="color:var(--good,#2e7d32)" ${bilgi ? "" : "hidden"}></p>
        <p class="jerr" role="alert" hidden></p>
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
          ${adim === "kod" ? `<button type="button" class="btn" data-yeniden style="margin-right:auto">Kodu yeniden gönder</button><button type="button" class="btn" data-adres>Adresi değiştir</button>` : `<button type="button" class="btn" data-cikis style="margin-right:auto">Çıkış yap</button>${desk ? `<button type="button" class="btn" data-back>Başka sunucu</button>` : ""}`}
          <button class="btn pri">${adim === "adres" ? "Kod gönder" : "Doğrula"}</button></div></form>`;
      ov.querySelector("h2").textContent = info.name || "Zar Masası";
      const f = ov.querySelector("form"), er = ov.querySelector(".jerr"), bl = ov.querySelector(".zm-gbilgi");
      if (f.eposta) f.eposta.value = adres;
      if (hataMetni) { er.textContent = hataMetni; er.hidden = false; }
      if (bilgi) bl.textContent = bilgi;
      if (adim === "kod") geriSayim(f.querySelector("[data-yeniden]"), 60);
      f.addEventListener("submit", async e => {
        e.preventDefault(); er.hidden = true;
        const btn = f.querySelector(".btn.pri"); btn.disabled = true;
        try {
          if (adim === "adres") { adres = f.eposta.value.trim(); const r = await hesapIstek("epostaEkle", { ...kimlik(), eposta: adres }); maske = r.eposta; adim = "kod"; return ciz(); }
          await hesapIstek("epostaDogrula", { ...kimlik(), kod: f.kod.value });
          const x = await new Promise(res => connect({ name: LS.get("zm-name"), color: LS.get("zm-color") }, res));
          if (x) throw x;
          ov.remove(); readyRes();
        } catch (x) {
          if (x.code === "login_required") { ov.remove(); return showGiris(info, { hata: "Oturumun kapanmış, yeniden giriş yap." }); }
          er.textContent = x.message || "Olmadı"; er.hidden = false; btn.disabled = false;
        }
      });
      setTimeout(() => { const i = f.querySelector("input"); if (i) i.focus(); }, 0);
    };
    ov.addEventListener("click", async e => {
      if (e.target.closest("[data-adres]")) { adim = "adres"; return ciz(); }
      if (e.target.closest("[data-back]")) return desk.backToLauncher();
      if (e.target.closest("[data-cikis]")) { for (const k of ["zm-uid", "zm-secret"]) try { localStorage.removeItem(k); } catch (x) {} ov.remove(); return showGiris(info); }
      const y = e.target.closest("[data-yeniden]");
      if (y) { y.disabled = true; try { await hesapIstek("epostaEkle", { ...kimlik(), eposta: adres }); ciz(null, "Yeni kod gönderildi."); } catch (x) { const er = ov.querySelector(".jerr"); er.textContent = x.message; er.hidden = false; y.disabled = false; } }
    });
    ciz();
    const mount = () => document.body.appendChild(ov);
    document.body ? mount() : document.addEventListener("DOMContentLoaded", mount);
  }

  function showJoin(info, errorText) {
    const desk = window.zmDesktop;
    const ov = document.createElement("div"); ov.className = "joinov";
    let color = LS.get("zm-color") || COLORS[Math.floor(Math.random() * COLORS.length)];
    ov.innerHTML = `<form class="joincard"><h2 data-noi18n></h2><p>Masaya katılmak için adını ve rengini seç.</p>
      <label><span class="lbl">Adın</span><input class="f" name="name" maxlength="40" required autocomplete="nickname"></label>
      <div><span class="lbl">Rengin</span><div class="jcolors">${COLORS.map(c => `<button type="button" class="jc" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div></div>
      ${info.needsPassword && !LS.get("zm-owner") ? `<label><span class="lbl">Masa şifresi</span><input class="f" name="password" type="password" required></label>` : ""}
      <p class="jerr" hidden></p>
      <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">${desk ? `<button type="button" class="btn" data-back>Başka sunucu</button>` : ""}<button type="button" class="btn" data-hesapla>Hesabımla gir</button><button class="btn pri">Masaya otur</button></div></form>`;
    ov.querySelector("h2").textContent = info.name || "Zar Masası";
    const f = ov.querySelector("form"), er = ov.querySelector(".jerr");
    f.name.value = LS.get("zm-name") || "";
    const paint = () => ov.querySelectorAll(".jc").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.c === color)));
    paint();
    ov.addEventListener("click", e => {
      const b = e.target.closest(".jc"); if (b) { color = b.dataset.c; paint(); }
      if (e.target.closest("[data-back]")) desk.backToLauncher();
      if (e.target.closest("[data-hesapla]")) { ov.remove(); showGiris(info, { istege: true }); }
    });
    if (errorText) { er.textContent = errorText; er.hidden = false; }
    f.addEventListener("submit", async e => {
      e.preventDefault(); er.hidden = true;
      const btn = f.querySelector(".btn.pri"); btn.disabled = true;
      const form = { name: f.name.value.trim(), color, password: f.password ? f.password.value : "" };
      const x = await new Promise(r => connect(form, r));
      btn.disabled = false;
      if (x) { er.textContent = x.message || "Bağlanılamadı"; er.hidden = false; return; }
      ov.remove(); readyRes();
    });
    const mount = () => { document.body.appendChild(ov); f.name.focus(); };
    document.body ? mount() : document.addEventListener("DOMContentLoaded", mount);
  }

  /* ---------------- db ---------------- */
  let sidN = 0;
  const meta = { fromCache: false, hasPendingWrites: false };
  const dobj = (id, data) => ({ id, exists: data != null, data: () => data, metadata: meta });
  const sortDocs = (docs, f, dir, n) => {
    if (f) { const m = dir === "desc" ? -1 : 1; docs.sort((x, y) => { const u = x.data()?.[f], v = y.data()?.[f]; return (u > v ? 1 : u < v ? -1 : 0) * m; }); }
    return n ? docs.slice(0, n) : docs;
  };
  const snapOf = (docs, changes) => ({ docs, size: docs.length, empty: !docs.length, docChanges: () => changes, forEach: fn => docs.forEach(fn), metadata: meta });
  const newId = () => "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function docRef(path) {
    return {
      id: path.split("/").pop(), path,
      get: async () => { const r = await call("get", { path }); return dobj(path.split("/").pop(), r.exists ? r.data : undefined); },
      set: d => call("set", { path, data: clone(d) }),
      update: d => call("update", { path, data: clone(d) }),
      delete: () => call("delete", { path }),
      collection: c => query(path + "/" + c),
      onSnapshot(fn, onErr) {
        const sid = "s" + ++sidN, msg = { id: 0, op: "sub", kind: "doc", path, sid };
        subs.set(sid, { msg, apply: m => { try { fn(dobj(m.doc.id, m.doc.exists ? m.doc.data : undefined)); } catch (e) { console.error(e); } } });
        call("sub", { kind: "doc", path, sid }).catch(e => onErr && onErr(e));
        return () => { subs.delete(sid); if (open) call("unsub", { sid }).catch(() => {}); };
      },
    };
  }

  function query(path, f, dir, n) {
    return {
      path,
      orderBy: (f2, d2 = "asc") => query(path, f2, d2, n),
      limit: n2 => query(path, f, dir, n2),
      doc: id => docRef(path + "/" + (id || newId())),
      add: async d => { const r = docRef(path + "/" + newId()); await r.set(d); return r; },
      get: async () => { const rows = await call("query", { path, orderBy: f, dir, limit: n }); const docs = rows.map(r => dobj(r.id, r.data)); return snapOf(docs, docs.map(d => ({ type: "added", doc: d }))); },
      onSnapshot(fn, onErr) {
        const sid = "s" + ++sidN, cache = new Map(), msg = { id: 0, op: "sub", kind: "col", path, sid };
        const apply = m => {
          let ch = [];
          if (m.initial && cache.size) { // yeniden bağlanma: önbellekle karşılaştır
            const now = new Map(m.changes.map(c => [c.id, c.data]));
            for (const [id, d] of cache) if (!now.has(id)) ch.push({ type: "removed", id, data: d });
            for (const [id, d] of now) if (!cache.has(id)) ch.push({ type: "added", id, data: d }); else if (JSON.stringify(cache.get(id)) !== JSON.stringify(d)) ch.push({ type: "modified", id, data: d });
          } else ch = m.changes;
          for (const c of ch) c.type === "removed" ? cache.delete(c.id) : cache.set(c.id, c.data);
          if (!ch.length && !m.initial) return;
          const docs = sortDocs([...cache].map(([id, d]) => dobj(id, d)), f, dir, n);
          try { fn(snapOf(docs, ch.map(c => ({ type: c.type, doc: dobj(c.id, c.data) })))); } catch (e) { console.error(e); }
        };
        subs.set(sid, { msg, apply });
        call("sub", { kind: "col", path, sid }).catch(e => onErr && onErr(e));
        return () => { subs.delete(sid); if (open) call("unsub", { sid }).catch(() => {}); };
      },
    };
  }
  const db = { collection: c => query(c), doc: docRef };

  /* ---------------- assets ---------------- */
  // Yüklenen dosyanın hangi oyuna ait olduğu ("Yüklediklerim" sayfası için): çağıran söylerse o, yoksa sayfanın
  // söylediği (window.ZM_YUKLEME_YERI), yoksa ana uygulamada açık olan oyun (G.id).
  function yuklemeYeri(o) {
    if (o && o.yer) return String(o.yer);
    try { if (typeof window.ZM_YUKLEME_YERI === "function") { const y = window.ZM_YUKLEME_YERI(); if (y) return y; } } catch (e) {}
    try { if (typeof G !== "undefined" && G && G.id) return "games/" + G.id; } catch (e) {}
    return null;
  }
  const assets = {
    async upload(file, o) {
      const type = (o && o.type) || file.type || "application/octet-stream";
      const yer = yuklemeYeri(o), head = { "Content-Type": type, "x-zm-token": TOKEN, "x-filename": encodeURIComponent(file.name || "") };
      if (yer) head["x-zm-yer"] = yer;
      const r = await fetch("/api/assets", { method: "POST", headers: head, body: file });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw err(j.code || "upload_failed", j.message || "Dosya yüklenemedi");
      return { id: j.id, url: j.url, type: j.type, size: j.size };
    },
    async delete(id) { const r = await fetch("/api/assets/" + encodeURIComponent(id), { method: "DELETE", headers: { "x-zm-token": TOKEN } }); if (!r.ok) throw err("delete_failed", "Dosya silinemedi"); },
  };

  /* ---------------- user ---------------- */
  const user = {
    me: async () => ({ ...ME }),
    id: async () => ME.id,
    isOwner: async () => IS_OWNER,
    can: async () => true,
    profiles: ids => call("profiles", { ids }),
  };

  /* ---------------- room ---------------- */
  const withMe = () => peers.map(p => ({ ...p, isMe: p.peer === MY_PEER }));
  function emitPeers(joined, left) { const ps = withMe(); for (const f of peerFns) try { f({ peers: ps, joined, left }); } catch (e) { console.error(e); } }
  const room = {
    peers: () => withMe(),
    onPeers(fn) { peerFns.add(fn); return () => peerFns.delete(fn); },
    on(topic, fn) { if (!topicFns.has(topic)) topicFns.set(topic, new Set()); topicFns.get(topic).add(fn); return () => topicFns.get(topic).delete(fn); },
    emit: (topic, data) => call("emit", { topic, data }),
    presence: p => call("presence", { data: p }),
  };

  /* ---------------- chat (masa sohbeti) ---------------- */
  const chat = {
    send: (game, d) => call("chatSend", { game, text: d.text || "", gif: d.gif || "", to: d.to || null }),
    clear: game => call("chatClear", { game }),
  };

  /* ---------------- sample (Claude) ---------------- */
  function ai(input, o, json) {
    o = o || {};
    const id = ++seq;
    return new Promise((res, rej) => {
      const sig = o.signal;
      if (sig && sig.aborted) return rej(Object.assign(new Error("İptal edildi"), { name: "AbortError" }));
      const onAbort = () => { if (!waiting.has(id)) return; waiting.delete(id); rawSend({ id: ++seq, op: "aiAbort", target: id }); rej(Object.assign(new Error("İptal edildi"), { name: "AbortError" })); };
      if (sig) sig.addEventListener("abort", onAbort, { once: true });
      waiting.set(id, { res: r => { if (sig) sig.removeEventListener("abort", onAbort); res(r); }, rej, onText: o.onText });
      rawSend({ id, op: "ai", input, json: !!json });
    });
  }
  function parseJson(text) {
    const t = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    try { return JSON.parse(t); } catch (e) {}
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw err("bad_json", "Claude geçerli JSON döndürmedi");
  }
  const sample = Object.assign((input, o) => ai(input, o, false), { json: async (input, o) => parseJson((await ai(input, o, true)).text) });

  /* ---------------- forum ---------------- */
  // Forum iletileri sunucu işlemleriyle yazılır (yazar kimlikten gelir); okuma db aboneliğiyle yapılır.
  window.zmForum = {
    ready,
    isOwner: () => IS_OWNER,
    me: () => ME,
    topic: a => ready.then(() => call("forumTopic", a)),
    reply: a => ready.then(() => call("forumReply", a)),
    remove: a => ready.then(() => call("forumDelete", a)),
    pin: a => ready.then(() => call("forumPin", a)),
  };

  /* ---------------- Hesap ve sosyal işlemler (profil, arkadaşlar, özel mesajlar) ---------------- */
  window.zmSunucu = {
    ready,
    call: (op, a) => ready.then(() => call(op, a || {})),
    me: () => ME,
    hesapli: () => !!(ME && ME.kullanici),
    hesapModu: () => HESAP,
    isOwner: () => IS_OWNER,
    peer: () => MY_PEER, // bu bağlantının kimliği (her yeniden bağlanışta değişir)
    olay(ev, fn) { if (!olayFns.has(ev)) olayFns.set(ev, new Set()); olayFns.get(ev).add(fn); return () => olayFns.get(ev).delete(fn); },
    baglaninca(fn) { baglanFns.add(fn); return () => baglanFns.delete(fn); },
    token: () => TOKEN, // hata kaydı hatanın kimde olduğunu görsün diye (web/ortak.js)
    db: () => db,
    upload: (file, o) => ready.then(() => assets.upload(file, o)),
    sil: id => ready.then(() => assets.delete(id)),
    // Oyun yedeğini (.zip) geri yükle: sunucu yeni bir oyun açar ve { tur, id, yer, ad, dosya, boyut, uyarilar } döner.
    yedekYukle: blob => ready.then(async () => {
      const r = await fetch("/api/oyun-yedek", { method: "POST", headers: { "Content-Type": "application/zip", "x-zm-token": TOKEN }, body: blob });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw err(j.code || "upload_failed", j.message || "Yedek yüklenemedi");
      return j;
    }),
    girisEkrani: (o) => fetch("/api/info").then(r => r.json()).catch(() => ({})).then(info => showGiris(info, Object.assign({ istege: HESAP !== "zorunlu" }, o))),
    async cikis() {
      try { await call("cikis", {}); } catch (e) {}
      for (const k of ["zm-uid", "zm-secret", "zm-name"]) LS.set(k, "");
      try { localStorage.removeItem("zm-uid"); localStorage.removeItem("zm-secret"); } catch (e) {}
      location.reload();
    },
  };

  /* ---------------- Kişi adları: tıklanınca o kişinin profil sayfası açılır ---------------- */
  // zmKisi(kimlik, ad) bir adı tıklanabilir yapar (bağlantı). Bir düğmenin ya da tıklanan bir satırın içindeyse
  // { ic: true } ile <span> olur; tıklama satırın kendi işine gitmez. Botlar ve hesapsız adlar düz metin kalır.
  const KISI_ID = /^u-[0-9a-f]{8,}$/;
  const escH = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const profilAdresi = id => "/profil" + (id ? "?kisi=" + encodeURIComponent(id) : "");
  function kisiHtml(id, ad, o) {
    o = o || {}; const a = escH(ad);
    if (!KISI_ID.test(String(id || ""))) return a;
    const ort = ` class="zm-kisi${o.cls ? " " + escH(o.cls) : ""}" data-zm-kisi="${escH(id)}" data-noi18n title="${escH(String(ad || "") + " · " + (window.tr ? tr("profilini aç") : "profilini aç"))}"`;
    return o.ic ? `<span role="link"${ort}>${a}</span>` : `<a href="${profilAdresi(id)}"${ort}>${a}</a>`;
  }
  // Oyun masasındayken (FRP ya da masa oyunu) profil yeni sekmede/pencerede açılır, masa kapanmasın.
  function profilAc(id, yeni) {
    const url = profilAdresi(id);
    let w = window; try { if (window.top !== window && window.top.location.origin === location.origin) w = window.top; } catch (e) {}
    const l = w.location, mobil = /[?&]mobil=1/.test(l.search) || l.pathname.startsWith("/mobil");
    const oyunda = ((l.pathname === "/" || l.pathname.startsWith("/oyunlar")) && l.hash.length > 1) || /[?&]pop=/.test(l.search);
    if (yeni || (oyunda && !mobil)) { const y = w.open(url, "_blank", "noopener"); if (y !== null || yeni) return; }
    l.href = url;
  }
  document.addEventListener("click", e => {
    const el = e.target && e.target.closest && e.target.closest("[data-zm-kisi]"); if (!el) return;
    e.stopPropagation();
    if (el.tagName === "A" && (e.ctrlKey || e.metaKey || e.shiftKey)) return; // tarayıcı yeni sekmede açar
    e.preventDefault(); profilAc(el.dataset.zmKisi, e.ctrlKey || e.metaKey);
  }, true);
  document.addEventListener("keydown", e => {
    const el = e.target; if (!(e.key === "Enter" || e.key === " ") || !el || !el.matches || !el.matches("span[data-zm-kisi]")) return;
    e.preventDefault(); e.stopPropagation(); profilAc(el.dataset.zmKisi);
  }, true);
  try {
    const st = document.createElement("style");
    st.textContent = ".zm-kisi{color:inherit;text-decoration:none;cursor:pointer;border-radius:3px}.zm-kisi:hover{text-decoration:underline;text-underline-offset:2px;color:var(--accent,inherit)}";
    (document.head || document.documentElement).appendChild(st);
  } catch (e) {}
  window.zmKisi = kisiHtml; window.zmProfilAc = profilAc;
  Object.assign(window.zmSunucu, { kisiHtml, profilAc, profilAdresi });

  /* ---------------- window.claude ---------------- */
  window.claude = {
    async use(name) {
      await ready;
      switch (name) {
        case "db": return db;
        case "assets": return assets;
        case "user": return user;
        case "room": return room;
        case "chat": return chat;
        case "sample": if (!AI) throw err("unavailable", "Yapay zekâ bu sunucuda kapalı"); return sample;
        default: throw err("unknown_capability", name);
      }
    },
  };
  start();
})();
