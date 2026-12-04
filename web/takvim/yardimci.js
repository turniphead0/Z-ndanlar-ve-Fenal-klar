/* Takvim yardımcıları: kampanya takvimi (/takvim) ve profildeki takvim sekmesi birlikte kullanır.
   Saatler sunucuda "saat" tamsayısıyla tutulur (UTC ms / 3 600 000); burada tarayıcının yerel saatine çevrilir.
   Ayrıca oturumu kişinin kendi takvimine eklemek için .ics dosyası ve Google Takvim bağlantısı hazırlar. */
(function () {
  "use strict";
  const SAAT = 3600000, GUN = 24 * SAAT, DK = 60000;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const en = () => (typeof window.LANG === "function" ? window.LANG() : "tr") === "en";
  const yerel = () => (en() ? "en-GB" : "tr-TR");
  const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Istanbul"; } catch (e) { return "Europe/Istanbul"; } };
  const p2 = n => String(n).padStart(2, "0");

  const gunBasi = d => { d = new Date(d); d.setHours(0, 0, 0, 0); return d; };
  // Haftalar pazartesi başlar.
  const haftaBasi = d => { d = gunBasi(d); const g = (d.getDay() + 6) % 7; d.setDate(d.getDate() - g); return d; };
  const gunEkle = (d, n) => { d = new Date(d); d.setDate(d.getDate() + n); return d; };
  const ayniGun = (a, b) => { a = new Date(a); b = new Date(b); return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); };
  // Yerel günün belli saatinin "saat" numarası.
  const slot = (gun, h) => { const d = new Date(gun); d.setHours(h, 0, 0, 0); return Math.floor(d.getTime() / SAAT); };
  const anahtar = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

  const saatStr = ms => new Date(ms).toLocaleTimeString(yerel(), { hour: "2-digit", minute: "2-digit" });
  const tarihStr = (ms, o) => new Date(ms).toLocaleDateString(yerel(), o || { weekday: "long", day: "numeric", month: "long" });
  const kisaGun = d => new Date(d).toLocaleDateString(yerel(), { weekday: "short" });
  const ayAdi = d => new Date(d).toLocaleDateString(yerel(), { month: "long", year: "numeric" });
  const gunAdlari = () => { const b = haftaBasi(new Date(2026, 0, 7)); return [0, 1, 2, 3, 4, 5, 6].map(i => kisaGun(gunEkle(b, i))); };
  function sureStr(dk) {
    const s = Math.floor(dk / 60), d = dk % 60;
    if (en()) return s && d ? `${s} h ${d} min` : s ? `${s} h` : `${d} min`;
    return s && d ? `${s} sa ${d} dk` : s ? `${s} saat` : `${d} dk`;
  }
  // "Bugün 20:00", "Yarın 20:00", "5 Aralık Cuma 20:00"
  function ne(ms) {
    const bugun = gunBasi(Date.now()), g = gunBasi(ms), fark = Math.round((g - bugun) / GUN);
    const gunu = fark === 0 ? (en() ? "Today" : "Bugün") : fark === 1 ? (en() ? "Tomorrow" : "Yarın") : fark === -1 ? (en() ? "Yesterday" : "Dün") : tarihStr(ms);
    return gunu + " " + saatStr(ms);
  }
  // "3 gün sonra", "2 saat sonra"
  function kalan(ms) {
    const f = ms - Date.now(), E = en();
    if (f < 0) return E ? "started" : "başladı";
    if (f < SAAT) return E ? `in ${Math.max(1, Math.round(f / DK))} min` : `${Math.max(1, Math.round(f / DK))} dk sonra`;
    if (f < GUN) return E ? `in ${Math.round(f / SAAT)} h` : `${Math.round(f / SAAT)} saat sonra`;
    const g = Math.round(f / GUN); return E ? `in ${g} day${g > 1 ? "s" : ""}` : `${g} gün sonra`;
  }

  /* ---------------- Kendi takvimine ekle ---------------- */
  const icsTarih = ms => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const icsMetin = s => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  // 75 baytı aşan satırlar katlanır (RFC 5545).
  const katla = l => { const out = []; let s = l; while (s.length > 70) { out.push(s.slice(0, 70)); s = " " + s.slice(70); } out.push(s); return out.join("\r\n"); };
  function ics(olaylar) {
    const l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Zar Masasi//Takvim//TR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    for (const o of olaylar) {
      l.push("BEGIN:VEVENT", "UID:" + o.id + "@zar-masasi", "DTSTAMP:" + icsTarih(Date.now()), "DTSTART:" + icsTarih(o.bas), "DTEND:" + icsTarih(o.bas + Math.max(o.sure || 60, 15) * DK),
        "SUMMARY:" + icsMetin(o.baslik), ...(o.aciklama ? ["DESCRIPTION:" + icsMetin(o.aciklama)] : []), ...(o.url ? ["URL:" + o.url] : []),
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsMetin(o.baslik), "TRIGGER:-PT1H", "END:VALARM", "END:VEVENT");
    }
    l.push("END:VCALENDAR");
    return l.map(katla).join("\r\n") + "\r\n";
  }
  function indir(ad, metin) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([metin], { type: "text/calendar;charset=utf-8" }));
    a.download = ad.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().replace(/\s+/g, "-").slice(0, 60) + ".ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const google = o => "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(o.baslik) +
    "&dates=" + icsTarih(o.bas) + "/" + icsTarih(o.bas + Math.max(o.sure || 60, 15) * DK) + "&details=" + encodeURIComponent([o.aciklama, o.url].filter(Boolean).join("\n\n"));

  window.zmTakvimYardim = { SAAT, GUN, DK, esc, en, yerel, tz, gunBasi, haftaBasi, gunEkle, ayniGun, slot, anahtar, saatStr, tarihStr, kisaGun, ayAdi, gunAdlari, sureStr, ne, kalan, ics, indir, google, p2 };
})();
