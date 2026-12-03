// Yük testi sonucunu tek dosyalık bir HTML rapora çevirir (dış kaynak yok; tarayıcıda açılır, e-postayla gönderilebilir).
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ms = n => (n == null ? "—" : n >= 1000 ? (n / 1000).toFixed(2) + " sn" : Math.round(n) + " ms");

// Basit çizgi grafik (SVG): zamana göre bir ya da iki seri.
function grafik(seri, alanlar, baslik) {
  const G = 640, Y = 180, P = 36;
  if (!seri.length) return "";
  const xMax = Math.max(1, ...seri.map(s => s.t));
  const yMax = Math.max(1, ...seri.flatMap(s => alanlar.map(a => s[a.k] || 0))) * 1.1;
  const x = t => P + (t / xMax) * (G - P - 10), y = v => Y - 24 - (v / yMax) * (Y - 40);
  const cizgiler = alanlar.map(a => `<polyline fill="none" stroke="${a.renk}" stroke-width="2" points="${seri.map(s => `${x(s.t).toFixed(1)},${y(s[a.k] || 0).toFixed(1)}`).join(" ")}"/>`).join("");
  const eksen = [0, 0.5, 1].map(f => `<text x="4" y="${y(yMax * f / 1.1) + 4}" font-size="10" fill="currentColor" opacity=".6">${Math.round(yMax * f / 1.1)}</text><line x1="${P}" x2="${G - 10}" y1="${y(yMax * f / 1.1)}" y2="${y(yMax * f / 1.1)}" stroke="currentColor" opacity=".12"/>`).join("");
  const lejant = alanlar.map((a, i) => `<tspan x="${P + i * 170}" dy="0" fill="${a.renk}">■</tspan><tspan> ${esc(a.ad)}</tspan>`).join("");
  return `<figure><figcaption>${esc(baslik)}</figcaption><svg viewBox="0 0 ${G} ${Y}" role="img" aria-label="${esc(baslik)}">${eksen}${cizgiler}<text x="${P}" y="${Y - 4}" font-size="11" fill="currentColor">${lejant}</text><text x="${G - 10}" y="${Y - 4}" font-size="10" text-anchor="end" fill="currentColor" opacity=".6">${xMax} sn</text></svg></figure>`;
}

function html(o) {
  const kart = (ad, deger, alt) => `<div class="kart"><span>${esc(ad)}</span><b>${esc(deger)}</b>${alt ? `<small>${esc(alt)}</small>` : ""}</div>`;
  const satirlar = o.islemler.map(x => `<tr><td>${esc(x.ad)}</td><td>${x.n}</td><td class="${x.hata ? "kotu" : ""}">${x.hata}</td><td>${ms(x.p50)}</td><td>${ms(x.p95)}</td><td>${ms(x.p99)}</td><td>${ms(x.max)}</td></tr>`).join("");
  const hatalar = Object.entries(o.hatalar || {}).map(([k, n]) => `<li><b>${n}×</b> ${esc(k)}</li>`).join("");
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Yük testi · ${esc(o.profil)}</title>
<style>
:root{--bg:#f6f7f5;--fg:#1d2321;--kart:#fff;--cizgi:#dfe3df;--iyi:#1f7a4d;--kotu:#b3261e}
@media (prefers-color-scheme:dark){:root{--bg:#141816;--fg:#e6ebe8;--kart:#1d2321;--cizgi:#2c3430}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}main{max-width:900px;margin:0 auto;padding:24px 16px}
h1{font-size:22px;margin:0 0 4px}.alt{opacity:.7;margin:0 0 18px}.sonuc{display:inline-block;padding:4px 12px;border-radius:99px;font-weight:700;color:#fff;background:${o.basarili ? "var(--iyi)" : "var(--kotu)"}}
.kartlar{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:18px 0}.kart{background:var(--kart);border:1px solid var(--cizgi);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column}
.kart span{font-size:12px;opacity:.7}.kart b{font-size:20px;font-variant-numeric:tabular-nums}.kart small{opacity:.6}
table{width:100%;border-collapse:collapse;background:var(--kart);border:1px solid var(--cizgi);border-radius:10px;overflow:hidden;font-variant-numeric:tabular-nums}
th,td{padding:7px 10px;border-bottom:1px solid var(--cizgi);text-align:right}th:first-child,td:first-child{text-align:left}.kotu{color:var(--kotu);font-weight:700}
figure{margin:18px 0;background:var(--kart);border:1px solid var(--cizgi);border-radius:10px;padding:10px}figcaption{font-weight:600;margin-bottom:4px}svg{width:100%;height:auto}
.tablo{overflow-x:auto}pre{white-space:pre-wrap;background:var(--kart);border:1px solid var(--cizgi);padding:10px;border-radius:8px;font-size:12px}
</style></head><body><main>
<h1>Zar Masası yük testi: ${esc(o.profil)}</h1>
<p class="alt">${esc(o.hedef)} · ${esc(new Date(o.tarih).toLocaleString("tr-TR"))} · ${o.vu} sanal oyuncu · ${o.sure} sn</p>
<span class="sonuc">${o.basarili ? "GEÇTİ" : "KALDI"}</span> <small>Eşik: p95 ≤ ${o.esik.p95} ms, hata ≤ %${o.esik.hataYuzde}, bağlantı hatası yok</small>
${(o.uyarilar || []).map(u => `<p>⚠ ${esc(u)}</p>`).join("")}
<div class="kartlar">
${kart("Saniyede işlem", o.islemSn)}${kart("Hata oranı", "%" + o.hataOrani, o.baglantiHatasi ? o.baglantiHatasi + " bağlanamadı" : "")}
${kart("Cevap süresi p50", ms(o.p50))}${kart("Cevap süresi p95", ms(o.p95))}${kart("Cevap süresi p99", ms(o.p99))}
${kart("Mesaj ulaşma p95", ms(o.yayilmaP95), "öteki oyunculara")}
${o.sunucuEnCokBellekMb != null ? kart("Sunucu belleği", o.sunucuEnCokBellekMb + " MB", "başta " + o.sunucuIlkBellekMb + " MB") + kart("Sunucu işlemcisi", "%" + o.sunucuEnCokIslemci, "en çok, tek çekirdek = %100") : ""}
</div>
${grafik(o.seri, [{ k: "vu", ad: "bağlı oyuncu", renk: "#2f8f86" }, { k: "islemSn", ad: "işlem/sn", renk: "#c07a12" }], "Yük")}
${grafik(o.seri, [{ k: "p95", ad: "p95 cevap süresi (ms)", renk: "#b3261e" }], "Cevap süresi (5 sn'lik pencereler)")}
${o.seri.some(s => s.rssMb) ? grafik(o.seri, [{ k: "rssMb", ad: "bellek (MB)", renk: "#5b5bd6" }, { k: "cpu", ad: "işlemci (%)", renk: "#c07a12" }], "Sunucu") : ""}
<h2>İşlemler</h2><div class="tablo"><table><thead><tr><th>İşlem</th><th>Sayı</th><th>Hata</th><th>p50</th><th>p95</th><th>p99</th><th>En çok</th></tr></thead><tbody>${satirlar}</tbody></table></div>
${hatalar ? `<h2>En sık hatalar</h2><ul>${hatalar}</ul>` : ""}
${o.sunucuGunlugu ? `<h2>Sunucu günlüğünün sonu</h2><pre>${esc(o.sunucuGunlugu)}</pre>` : ""}
</main></body></html>`;
}

module.exports = { html };
