/* Takvim: FRP masasının "Oyun" sayfasına bir Takvim bölümü ekler.
   Sıradaki oturumu ve kişinin katılım yanıtını gösterir; kampanya takvimine (/takvim?oyun=…) götürür:
   orada herkes uygun saatlerini işaretler ve DM oturum planlar. Sunucu tarafı: server/takvim.js. */
(function () {
  "use strict";
  if (window.ZM_POP) return;
  const Z = window.zmSunucu; if (!Z) return;
  const durum = new Map(); // oyun -> takvimOyun yanıtı ya da "yukleniyor"
  const DK = 60000;
  const stil = document.createElement("style");
  stil.textContent = "#ztPanel a.btn{color:inherit;text-decoration:none}#ztPanel a.btn.pri{color:var(--accent-ink,#fff)}";
  document.head.appendChild(stil);
  const en = () => (typeof window.LANG === "function" ? window.LANG() : "tr") === "en";
  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ""; } };
  const e = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zaman = ms => new Date(ms).toLocaleString(en() ? "en-GB" : "tr-TR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const adres = (gid, ek) => "/takvim?oyun=" + encodeURIComponent(gid) + (ek || "");

  function yukle(gid, zorla) {
    if (!zorla && durum.has(gid)) return;
    durum.set(gid, "yukleniyor");
    Z.call("takvimOyun", { game: gid, tz: tz() }).then(r => { durum.set(gid, r); yenile(); }).catch(() => durum.set(gid, { yok: true }));
  }
  function yenile() { if (typeof S !== "undefined" && S.view === "oyun" && typeof softRender === "function") softRender(); }

  function bolum(gid) {
    const d = durum.get(gid);
    if (!d || d === "yukleniyor" || d.yok) return "";
    const simdi = Date.now(), sonraki = d.oturumlar.find(o => o.bas + o.sure * DK > simdi);
    const ben = d.kisiler.find(k => k.id === d.ben), isaretli = ben && (ben.uygun.length || ben.belki.length);
    const isaretleyen = d.kisiler.filter(k => k.uygun.length || k.belki.length).length;
    const cevap = { evet: "Geliyorum", belki: "Belki", hayir: "Gelemem" };
    const gelen = sonraki ? d.kisiler.filter(k => sonraki.katilim[k.id] === "evet").length : 0;
    return `<section class="panel" id="ztPanel"><h3>📅 Takvim</h3>
      ${sonraki ? `<p style="margin:0 0 6px"><b>Sıradaki oturum:</b> <span data-noi18n>${e(zaman(sonraki.bas))}</span>${sonraki.baslik ? ` · <span data-noi18n>${e(sonraki.baslik)}</span>` : ""}</p>
        <p class="hint" style="margin:0 0 8px">${gelen}/${d.kisiler.length} kişi geliyor${sonraki.benim ? ` · Senin yanıtın: <b>${cevap[sonraki.benim]}</b>` : " · Henüz yanıt vermedin"}</p>`
        : `<p class="hint" style="margin:0 0 8px">${d.dm ? "Henüz planlanmış bir oturum yok. Takvimde herkesin uygun olduğu saati görüp oturum planlayabilirsin." : "Henüz planlanmış bir oturum yok."}</p>`}
      <p class="hint" style="margin:0 0 8px">${isaretleyen}/${d.kisiler.length} kişi uygun saatlerini işaretledi.${isaretli ? "" : " Sen henüz işaretlemedin."}</p>
      <div class="chips"><a class="btn sm${isaretli ? "" : " pri"}" href="${adres(gid)}">${isaretli ? "Takvimi aç" : "Uygun saatlerimi işaretle"}</a>${d.dm ? `<a class="btn sm" href="${adres(gid, "&g=ortak")}">Ortak uygunluk</a><a class="btn sm" href="${adres(gid, "&yeni=1")}">+ Oturum planla</a>` : ""}</div>
    </section>`;
  }

  let onceki = "";
  function ciz() {
    if (typeof S === "undefined") return;
    const simdi = S.view + ":" + (G.id || ""), yeniGiris = simdi !== onceki; onceki = simdi;
    if (S.view !== "oyun" || !G.id) return;
    if (!Z.hesapli || !Z.hesapli()) return;
    const gset = document.querySelector("#main .gset"); if (!gset) return;
    yukle(G.id, yeniGiris && durum.get(G.id) !== "yukleniyor");
    const html = bolum(G.id), eski = gset.querySelector("#ztPanel");
    if (eski) eski.remove();
    if (!html) return;
    // Oyun sayfasının üst kısmında, ayarlardan önce görünsün.
    const ilk = gset.querySelector(".panel"); if (ilk) ilk.insertAdjacentHTML("afterend", html); else gset.insertAdjacentHTML("afterbegin", html);
  }
  const _render = window.render;
  window.render = function () { const r = _render.apply(this, arguments); try { ciz(); } catch (x) { console.error(x); } return r; };
})();
