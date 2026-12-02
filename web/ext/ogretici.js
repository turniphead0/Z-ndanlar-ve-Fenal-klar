/* Sistem öğreticileri: her oyun sistemi için oyuncuya ve yöneticiye ayrı, etkileşimli dersler.
   - Pencere: ders adımları solda, adım içeriği sağda. Rol (oyuncu / yönetici) üstten değişir.
   - Zar denemesi: sistemin temel atışı değerleri değiştirerek denenir; sonuç o sistemin kurallarıyla okunur.
     Denemeler masaya, zar geçmişine ya da diğer oyunculara gitmez.
   - Soru: kısa bir kontrol sorusu, cevabın nedeniyle.
   - Masada göster: pencere kapanır, uygulamanın gerçek düğmeleri parlayan bir çerçeveyle sırayla gösterilir
     (web/ext/kurulum.js'teki spot ışığı), bitince ders kaldığı yerden sürer.
   - Ders metinleri web/ext/ogretici-veri.js'te, Türkçe ve İngilizce yan yana. Kurallar sistemlerin açık lisanslı
     SRD'lerinden özetlenmiştir; örnekler bilerek kısa ve nötr tutulur.
   Giriş noktaları: zar tepsisinin üstündeki "nasıl oynanır?" düğmesi, Destek kutusu, lobideki Destek kutusu ve
   oyun kurulum sihirbazının sistem adımı. Bir sistemi ilk kez açan kişiye düğme bir kez kendini tanıtır. */
// i18n-yok{
(function () {
  "use strict";
  if (typeof S === "undefined" || typeof render !== "function") return;

  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  const EN = () => !!(window.LANG && LANG() === "en");
  const L = x => Array.isArray(x) ? (EN() && x[1] != null ? x[1] : x[0]) : (x == null ? "" : String(x));
  const tr = s => (EN() && window.I18N && I18N.t) ? I18N.t(s) : s;
  const az = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
  const sgn = n => (n >= 0 ? "+" : "−") + Math.abs(n);
  const zar = n => rnd(n);
  const VERI = () => window.OGRETICI_VERI || { sistemler: {}, ortak: {} };
  const GM_EN = { "Yönetici": "Warden", "Rehber": "Guide" };
  const gmAd = sys => { const g = (window.GMT && GMT[sys]) || (typeof gmT === "function" ? gmT(sys) : "DM"); return EN() ? (GM_EN[g] || g) : g; };
  const sysAd = sys => tr((SYSINFO[sys] || {}).name || sys);
  const sysKisa = sys => tr((SYSINFO[sys] || {}).short || sys);
  // Metin: [tr, en] ya da düz metin. {gm} yöneticinin adı, {sistem} sistemin adı olur. **kalın** desteklenir.
  const yaz = (x, sys) => esc(L(x)).replace(/\{gm\}/g, esc(gmAd(sys))).replace(/\{sistem\}/g, esc(sysAd(sys))).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const duz = (x, sys) => L(x).replace(/\{gm\}/g, gmAd(sys)).replace(/\{sistem\}/g, sysAd(sys)).replace(/\*\*(.+?)\*\*/g, "$1");

  /* ================= Zar denemeleri ================= */
  // Her deneme: varsayılan durum (st), denetimler (ui) ve at(st) → { zarlar, satir, toplam, bant, bantYazi, neden, zorla? }
  // bant: krit | iyi | orta | kotu | felaket (renk için).
  const Z = (v, s, ek) => Object.assign({ v, s }, ek || {});
  const num = (k, l, min, max, isaret) => ({ tip: "num", k, l, min, max, isaret });
  const seg = (k, l, o) => ({ tip: "seg", k, l, o });
  const BANT = { krit: ["Kritik", "Critical"], iyi: ["Başarı", "Success"], orta: ["Bedelli", "Mixed"], kotu: ["Başarısız", "Failure"], felaket: ["Felaket", "Disaster"] };

  const SIM = {
    // 5e: d20 + değiştirici, zorluğa ya da zırh sınıfına karşı; avantaj iki zarın yükseği.
    d20: {
      st: { tur: "kontrol", mod: 3, hedef: 15, adv: 0 },
      ui: st => [seg("tur", ["Atış", "Roll"], [["kontrol", ["Yetenek kontrolü", "Ability check"]], ["saldiri", ["Saldırı", "Attack"]]]),
        num("mod", ["Değiştirici", "Modifier"], -2, 12, true),
        num("hedef", st.tur === "saldiri" ? ["Hedefin Zırh Sınıfı", "Target's Armor Class"] : ["Zorluk", "Difficulty (DC)"], 5, 30),
        seg("adv", ["Durum", "Mode"], [[-1, ["Dezavantaj", "Disadvantage"]], [0, ["Normal", "Normal"]], [1, ["Avantaj", "Advantage"]]])],
      at(st) {
        const a = zar(20), b = st.adv ? zar(20) : null, v = st.adv > 0 ? Math.max(a, b) : st.adv < 0 ? Math.min(a, b) : a, t = v + st.mod;
        const zarlar = [Z(a, 20, { off: b != null && v !== a }), ...(b != null ? [Z(b, 20, { off: v !== b || a === b })] : [])];
        const sal = st.tur === "saldiri";
        let bant, neden;
        if (sal && v === 20) { bant = "krit"; neden = ["Doğal 20: saldırı her zaman isabet eder ve kritik vuruştur. Hasar zarlarını iki kez atarsın.", "Natural 20: the attack always hits and is a critical hit. Roll the damage dice twice."]; }
        else if (sal && v === 1) { bant = "felaket"; neden = ["Doğal 1: saldırı değiştirici ne olursa olsun ıskalar.", "Natural 1: the attack misses no matter the modifier."]; }
        else if (t >= st.hedef) { bant = "iyi"; neden = sal ? [`${t} ≥ ${st.hedef}: isabet. Şimdi silahının hasar zarını at.`, `${t} ≥ ${st.hedef}: hit. Now roll your weapon's damage.`] : [`${t} ≥ ${st.hedef}: başarı. Eşit gelmek de başarıdır.`, `${t} ≥ ${st.hedef}: success. Meeting the number counts.`]; }
        else { bant = "kotu"; neden = sal ? [`${t} < ${st.hedef}: ıska.`, `${t} < ${st.hedef}: miss.`] : [`${t} < ${st.hedef}: başarısız. Yetenek kontrolünde doğal 20 ya da 1 özel bir şey yapmaz.`, `${t} < ${st.hedef}: failure. On ability checks a natural 20 or 1 has no special effect.`]; }
        if (st.adv) neden = [L(neden) + (EN() ? (st.adv > 0 ? " Advantage: the higher die counts." : " Disadvantage: the lower die counts.") : (st.adv > 0 ? " Avantaj: yüksek zar sayılır." : " Dezavantaj: düşük zar sayılır.")), null];
        return { zarlar, satir: `d20 ${sgn(st.mod)} = ${t} · ${sal ? (EN() ? "AC" : "ZS") : (EN() ? "DC" : "zorluk")} ${st.hedef}`, toplam: t, bant, neden };
      }
    },
    // Üç eylemli d20: dört başarı derecesi, doğal 20/1 bir derece kaydırır, aynı turdaki saldırılara ceza.
    pf2: {
      st: { mod: 7, dc: 18, map: 0, cevik: 0 },
      ui: () => [num("mod", ["Değiştirici", "Modifier"], -2, 20, true), num("dc", ["Zorluk (ZK) ya da ZS", "DC or AC"], 5, 40),
        seg("map", ["Bu turdaki saldırı", "Attack this turn"], [[0, ["1.", "1st"]], [1, ["2.", "2nd"]], [2, ["3.", "3rd"]]]),
        seg("cevik", ["Silah", "Weapon"], [[0, ["Normal", "Normal"]], [1, ["Çevik", "Agile"]]])],
      at(st) {
        const ceza = st.map === 0 ? 0 : st.cevik ? (st.map === 1 ? 4 : 8) : (st.map === 1 ? 5 : 10);
        const d = zar(20), t = d + st.mod - ceza;
        const ham = t >= st.dc + 10 ? 3 : t >= st.dc ? 2 : t <= st.dc - 10 ? 0 : 1;
        const g = window.PF2 && PF2.degree ? PF2.degree(t, st.dc, d) : Math.max(0, Math.min(3, ham + (d === 20 ? 1 : d === 1 ? -1 : 0)));
        const AD = [["Kritik başarısızlık", "Critical failure"], ["Başarısızlık", "Failure"], ["Başarı", "Success"], ["Kritik başarı", "Critical success"]];
        const bant = ["felaket", "kotu", "iyi", "krit"][g];
        let n = EN() ? `Total ${t} against DC ${st.dc}. ` : `Toplam ${t}, zorluk ${st.dc}. `;
        n += EN() ? "Beat the DC by 10 or more for a critical success; miss it by 10 or more for a critical failure." : "Zorluğu 10 ya da daha fazla geçersen kritik başarı, 10 ya da daha fazla altında kalırsan kritik başarısızlık.";
        if (g !== ham) n += EN() ? ` Natural ${d}: the result moves one degree ${d === 20 ? "up" : "down"}.` : ` Doğal ${d}: sonuç bir derece ${d === 20 ? "yukarı" : "aşağı"} kayar.`;
        if (ceza) n += EN() ? ` Multiple attack penalty −${ceza}.` : ` Aynı turdaki ${st.map + 1}. saldırı cezası −${ceza}.`;
        return { zarlar: [Z(d, 20)], satir: `d20 ${sgn(st.mod)}${ceza ? " − " + ceza : ""} = ${t}`, toplam: t, bant, bantYazi: AD[g], neden: [n, null] };
      }
    },
    // d100 kozmik korku: beceri değerinin altına at; yarısı zor, beşte biri olağanüstü; bonus/ceza onlar zarı.
    coc: {
      st: { deger: 50, zor: 1, bz: 0 },
      ui: () => [num("deger", ["Beceri değeri", "Skill value"], 5, 95), seg("zor", ["Gereken başarı", "Required"], [[1, ["Normal", "Regular"]], [2, ["Zor (yarısı)", "Hard (half)"]], [5, ["Olağanüstü (beşte biri)", "Extreme (fifth)"]]]),
        seg("bz", ["Bonus / ceza zarı", "Bonus / penalty die"], [[-2, ["Ceza 2", "Penalty 2"]], [-1, ["Ceza 1", "Penalty 1"]], [0, ["Yok", "None"]], [1, ["Bonus 1", "Bonus 1"]], [2, ["Bonus 2", "Bonus 2"]]])],
      at(st, zorlanmis) {
        const u = zar(10) - 1, onlar = Array.from({ length: 1 + Math.abs(st.bz) }, () => zar(10) - 1);
        const vals = onlar.map(t => { const v = t * 10 + u; return v === 0 ? 100 : v; });
        const pick = st.bz > 0 ? Math.min(...vals) : st.bz < 0 ? Math.max(...vals) : vals[0];
        const T = st.deger, fum = T < 50 ? pick >= 96 : pick === 100;
        const lv = pick === 1 ? 4 : fum ? -1 : pick <= Math.floor(T / 5) ? 3 : pick <= Math.floor(T / 2) ? 2 : pick <= T ? 1 : 0;
        const gerek = st.zor === 5 ? 3 : st.zor === 2 ? 2 : 1, ok = lv >= gerek;
        const AD = { 4: ["Kritik başarı (01)", "Critical success (01)"], 3: ["Olağanüstü başarı", "Extreme success"], 2: ["Zor başarı", "Hard success"], 1: ["Normal başarı", "Regular success"], 0: ["Başarısız", "Failure"], "-1": ["Felaket", "Fumble"] };
        const pi = vals.indexOf(pick);
        const zarlar = [...onlar.map((t, i) => Z(String(t * 10).padStart(2, "0"), 100, { off: onlar.length > 1 && i !== pi, etk: EN() ? "tens" : "onlar" })), Z(u, 10, { etk: EN() ? "units" : "birler" })];
        let n = EN() ? `Rolled ${pick}. Thresholds: regular ≤ ${T}, hard ≤ ${Math.floor(T / 2)}, extreme ≤ ${Math.floor(T / 5)}. ` : `Atılan ${pick}. Eşikler: normal ≤ ${T}, zor ≤ ${Math.floor(T / 2)}, olağanüstü ≤ ${Math.floor(T / 5)}. `;
        n += L(AD[lv]) + (lv > 0 ? (ok ? (EN() ? " — enough for this roll." : " — bu atış için yeterli.") : (EN() ? " — but this roll needed more." : " — ama bu atış daha fazlasını istiyordu.")) : "") + ".";
        if (st.bz) n += EN() ? ` ${Math.abs(st.bz) + 1} tens dice: ${st.bz > 0 ? "the lowest" : "the highest"} counts.` : ` ${Math.abs(st.bz) + 1} onlar zarı: ${st.bz > 0 ? "en düşüğü" : "en yükseği"} sayılır.`;
        if (lv === -1) n += EN() ? (T < 50 ? " With a skill under 50, 96–100 is a fumble." : " 100 is always a fumble.") : (T < 50 ? " Beceri 50'nin altındayken 96-100 felakettir." : " 100 her zaman felakettir.");
        if (zorlanmis) n += EN() ? (ok ? " The pushed roll succeeded." : " The pushed roll failed: the Keeper now brings a severe consequence.") : (ok ? " Zorlanmış atış başarılı." : " Zorlanmış atış da başarısız: Keeper şimdi ağır bir bedel getirir.");
        return { zarlar, satir: `d100 = ${pick} · ${EN() ? "target" : "hedef"} ${gerek === 3 ? Math.floor(T / 5) : gerek === 2 ? Math.floor(T / 2) : T}`, toplam: pick, bant: lv === -1 ? "felaket" : lv === 4 || lv === 3 ? (ok ? "krit" : "kotu") : ok ? "iyi" : "kotu",
          bantYazi: ok ? AD[lv] : lv === -1 ? AD[-1] : ["Başarısız", "Failed"], neden: [n, null], zorla: !ok && lv !== -1 && !zorlanmis };
      }
    },
    // d100 evrensel: beceri yüzdesi; 1/5 özel, 1/20 kritik, başarısızlık payının üst 1/20'si fiyasko. Direnç tablosu.
    brp: {
      st: { mod: "beceri", deger: 60, aktif: 12, edilgen: 10 },
      ui: st => [seg("mod", ["Atış", "Roll"], [["beceri", ["Beceri", "Skill"]], ["direnc", ["Direnç tablosu", "Resistance table"]]]),
        ...(st.mod === "direnc" ? [num("aktif", ["Etkin özellik", "Active characteristic"], 1, 30), num("edilgen", ["Edilgen özellik", "Passive characteristic"], 1, 30)] : [num("deger", ["Beceri yüzdesi", "Skill %"], 5, 99)])],
      at(st) {
        const lvf = window.HAFIF2 && HAFIF2.brLevel ? HAFIF2.brLevel : ((s, r) => r <= s ? "success" : "fail");
        const sans = st.mod === "direnc" ? Math.max(0, Math.min(100, 50 + (st.aktif - st.edilgen) * 5)) : st.deger;
        const r = zar(100), lv = lvf(sans, r);
        const AD = { crit: ["Kritik başarı", "Critical success"], special: ["Özel başarı", "Special success"], success: ["Başarı", "Success"], fail: ["Başarısızlık", "Failure"], fumble: ["Fiyasko", "Fumble"] };
        const kr = Math.max(1, Math.round(sans / 20)), oz = Math.max(1, Math.round(sans / 5));
        let n = st.mod === "direnc" ? (EN() ? `Chance = 50 + (${st.aktif} − ${st.edilgen}) × 5 = ${sans}%. ` : `Şans = 50 + (${st.aktif} − ${st.edilgen}) × 5 = %${sans}. `) : "";
        n += EN() ? `Rolled ${r}. Critical ≤ ${kr}, special ≤ ${oz}, success ≤ ${sans}. 01–05 always succeeds, 96–00 always fails.` : `Atılan ${r}. Kritik ≤ ${kr}, özel ≤ ${oz}, başarı ≤ ${sans}. 01-05 her zaman başarı, 96-00 her zaman başarısızlık.`;
        return { zarlar: [Z(r, 100)], satir: `d100 = ${r} · ${EN() ? "target" : "hedef"} ${sans}%`, toplam: r, bant: { crit: "krit", special: "krit", success: "iyi", fail: "kotu", fumble: "felaket" }[lv], bantYazi: AD[lv], neden: [n, null] };
      }
    },
    // d6 zar havuzu: her 6 bir başarı; zorlanınca 6 ve 1 olmayanlar yeniden atılır, temel zardaki 1'ler hasar olur.
    yze: {
      st: { oz: 3, bec: 2, ekip: 1 },
      ui: () => [num("oz", ["Özellik (temel zar)", "Attribute (base dice)"], 1, 6), num("bec", ["Beceri zarı", "Skill dice"], 0, 5), num("ekip", ["Ekipman zarı", "Gear dice"], 0, 3)],
      at(st, zorlanmis, once) {
        const yeni = (n, eski, kilit) => eski ? eski.map(v => v === 6 || (kilit && v === 1) ? v : zar(6)) : Array.from({ length: n }, () => zar(6));
        const b = yeni(st.oz, once && once.b, true), s = yeni(st.bec, once && once.s, false), g = yeni(st.ekip, once && once.g, true);
        const say = [...b, ...s, ...g].filter(v => v === 6).length, b1 = b.filter(v => v === 1).length, g1 = g.filter(v => v === 1).length;
        const zarlar = [...b.map(v => Z(v, 6, { renk: "temel" })), ...s.map(v => Z(v, 6, { renk: "beceri" })), ...g.map(v => Z(v, 6, { renk: "ekip" }))];
        let n = EN() ? `${say} six${say === 1 ? "" : "es"} = ${say} success${say === 1 ? "" : "es"}. Most actions need just one; extra sixes buy stunts.` : `${say} tane 6 = ${say} başarı. Çoğu iş için 1 başarı yeter; fazlası ek etki (gösteri) satın alır.`;
        if (zorlanmis) n += EN() ? ` Pushed: every die that wasn't a 6 (or a 1 on base/gear dice) was re-rolled. Base-die 1s: ${b1} damage to the attribute; gear-die 1s: gear bonus −${g1}.` : ` Zorlandı: 6 olmayan zarlar (temel ve ekipmandaki 1'ler hariç) yeniden atıldı. Temel zardaki 1'ler: özelliğe ${b1} hasar; ekipmandaki 1'ler: ekipman bonusu −${g1}.`;
        return { zarlar, satir: `${st.oz + st.bec + st.ekip}d6`, toplam: say, bant: say >= 2 ? "krit" : say === 1 ? "iyi" : "kotu", bantYazi: say ? [`${say} başarı`, `${say} success${say > 1 ? "es" : ""}`] : ["Başarı yok", "No success"],
          neden: [n, null], zorla: !zorlanmis, hafiza: { b, s, g } };
      }
    },
    // PbtA: 2d6 + değer. 10+ tam, 7-9 bedelli, 6- ıska ve yönetici hamlesi.
    pbta: {
      st: { deger: 1, ileri: 0 },
      ui: () => [num("deger", ["Değer", "Stat"], -3, 3, true), num("ileri", ["İleri (bir sonraki atışa)", "Forward"], -2, 3, true)],
      at(st, z, o, sys) {
        const a = zar(6), b = zar(6), t = a + b + st.deger + st.ileri, gm = gmAd(sys);
        const bant = t >= 10 ? "iyi" : t >= 7 ? "orta" : "kotu";
        const n = bant === "iyi" ? [`${t}: tam başarı. İstediğini alırsın; hamlenin 10+ satırına bak.`, `${t}: strong hit. You get what you wanted; read the move's 10+ line.`]
          : bant === "orta" ? [`${t}: başarırsın ama bir bedel, zor bir seçim ya da daha az etki gelir (7-9 satırı).`, `${t}: you do it, but with a cost, a hard choice or less effect (the 7–9 line).`]
            : [`${t}: ıska. ${gm} bir hamle yapar ve deneyim işaretlersin.`, `${t}: miss. The ${gm} makes a move, and you mark experience.`];
        return { zarlar: [Z(a, 6), Z(b, 6)], satir: `2d6 ${sgn(st.deger)}${st.ileri ? " " + sgn(st.ileri) : ""} = ${t}`, toplam: t, bant, bantYazi: bant === "iyi" ? ["10+ tam başarı", "10+ strong hit"] : bant === "orta" ? ["7-9 bedelli başarı", "7–9 weak hit"] : ["6- ıska", "6− miss"], neden: n };
      }
    },
    // Forged in the Dark: eylem noktası kadar d6, en yüksek; 0 noktada iki zarın düşüğü. Pozisyon bedelin ağırlığını, etki işin ne kadarını belirler.
    fitd: {
      st: { nokta: 2, bonus: 0, poz: "riskli", etki: "standart" },
      ui: () => [num("nokta", ["Eylem noktası", "Action rating"], 0, 4), num("bonus", ["Ek zar (yardım, zorlama, şeytanla pazarlık)", "Bonus dice (assist, push, devil's bargain)"], 0, 3),
        seg("poz", ["Pozisyon", "Position"], [["kontrollu", ["Kontrollü", "Controlled"]], ["riskli", ["Riskli", "Risky"]], ["caresiz", ["Çaresiz", "Desperate"]]]),
        seg("etki", ["Etki", "Effect"], [["sinirli", ["Sınırlı", "Limited"]], ["standart", ["Standart", "Standard"]], ["buyuk", ["Büyük", "Great"]]])],
      at(st) {
        const n0 = st.nokta + st.bonus, k = n0 <= 0 ? 2 : n0, d = Array.from({ length: k }, () => zar(6)), top = n0 <= 0 ? Math.min(...d) : Math.max(...d);
        const krit = n0 > 0 && d.filter(x => x === 6).length >= 2;
        const bant = krit ? "krit" : top === 6 ? "iyi" : top >= 4 ? "orta" : "kotu";
        const POZ = { kontrollu: ["küçük bir bedel; geri çekilip başka yoldan deneyebilirsin", "a minor cost; you may withdraw and try another way"], riskli: ["zarar, bir komplikasyon ya da pozisyonun kötüleşmesi", "harm, a complication or a worse position"], caresiz: ["ciddi zarar, büyük bir komplikasyon ya da fırsatı kaybetmek", "severe harm, a serious complication or a lost opportunity"] };
        const ETK = { sinirli: ["işin bir kısmını görür", "gets part of the job done"], standart: ["beklenen işi görür", "does what you'd expect"], buyuk: ["beklenenden fazlasını yapar", "achieves more than usual"] };
        let n = n0 <= 0 ? (EN() ? "Zero dice: roll two and take the lower. " : "Sıfır zar: iki zar atılır, düşüğü alınır. ") : (EN() ? `${k} dice, the highest counts. ` : `${k} zar, en yüksek sayılır. `);
        n += bant === "krit" ? (EN() ? `Two sixes: critical — success with increased effect.` : `İki 6: kritik, artırılmış etkiyle başarı.`)
          : bant === "iyi" ? (EN() ? `6: full success; your action ${L(ETK[st.etki])}.` : `6: tam başarı; eylemin ${L(ETK[st.etki])}.`)
            : bant === "orta" ? (EN() ? `4–5: you do it, and a consequence comes too. Risky/desperate scale: ${L(POZ[st.poz])}.` : `4-5: başarırsın ama bir sonuç da gelir. Pozisyona göre: ${L(POZ[st.poz])}.`)
              : (EN() ? `1–3: things go badly. Consequence for this position: ${L(POZ[st.poz])}. You can resist it with an attribute roll and stress.` : `1-3: işler ters gider. Bu pozisyonda sonuç: ${L(POZ[st.poz])}. Bir özellikle direnip stres karşılığında hafifletebilirsin.`);
        if (st.poz === "caresiz") n += EN() ? " Desperate roll: mark XP in that attribute." : " Çaresiz atış: o özelliğe deneyim işaretle.";
        return { zarlar: d.map(v => Z(v, 6, { off: n0 > 0 ? false : v !== top })), satir: `${n0 <= 0 ? "0" : n0}d6 → ${top}`, toplam: top, bant, bantYazi: bant === "krit" ? ["Kritik", "Critical"] : bant === "iyi" ? ["6 tam başarı", "6 full success"] : bant === "orta" ? ["4-5 bedelli başarı", "4–5 partial success"] : ["1-3 kötü sonuç", "1–3 bad outcome"], neden: [n, null] };
      }
    },
    // Cairn: d20 ≤ değer kurtarma; saldırı hep isabet, hasar − zırh önce KK'den sonra GÜÇ'ten.
    cairn: {
      st: { mod: "kurtarma", deger: 12, zarb: 8, zirh: 1, kk: 4, guc: 12 },
      ui: st => [seg("mod", ["Atış", "Roll"], [["kurtarma", ["Kurtarma", "Save"]], ["hasar", ["Saldırı ve hasar", "Attack and damage"]]]),
        ...(st.mod === "hasar" ? [seg("zarb", ["Silah zarı", "Weapon die"], [[4, "d4"], [6, "d6"], [8, "d8"], [10, "d10"], [12, "d12"]]), num("zirh", ["Hedefin zırhı", "Target's Armor"], 0, 3), num("kk", ["Hedefin KK'si", "Target's HP"], 0, 12), num("guc", ["Hedefin GÜÇ'ü", "Target's STR"], 3, 18)]
          : [num("deger", ["Değer (GÜÇ, ÇEV ya da İRA)", "Attribute (STR, DEX or WIL)"], 3, 18)])],
      at(st) {
        if (st.mod !== "hasar") {
          const d = zar(20), ok = d === 1 || (d !== 20 && d <= st.deger);
          const n = d === 1 ? ["1 her zaman başarıdır.", "A 1 is always a success."] : d === 20 ? ["20 her zaman başarısızlıktır.", "A 20 is always a failure."] : ok ? [`${d} ≤ ${st.deger}: kurtarırsın.`, `${d} ≤ ${st.deger}: you pass the save.`] : [`${d} > ${st.deger}: kurtaramazsın; sonucu yaşarsın.`, `${d} > ${st.deger}: you fail and face the consequence.`];
          return { zarlar: [Z(d, 20)], satir: `d20 = ${d} · ${EN() ? "target" : "hedef"} ≤ ${st.deger}`, toplam: d, bant: ok ? "iyi" : "kotu", neden: n };
        }
        const d = zar(st.zarb), hasar = Math.max(0, d - st.zirh);
        let kk = st.kk, guc = st.guc, n, bant, zarlar = [Z(d, st.zarb)];
        if (hasar === 0) { bant = "kotu"; n = EN() ? `${d} − ${st.zirh} armor = 0: the armor stops the whole blow.` : `${d} − ${st.zirh} zırh = 0: zırh darbenin tamamını durdurur.`; }
        else if (hasar < kk) { kk -= hasar; bant = "iyi"; n = EN() ? `Attacks always hit. ${d} − ${st.zirh} armor = ${hasar} damage. HP ${st.kk} → ${kk}.` : `Saldırı zarsız isabet eder. ${d} − ${st.zirh} zırh = ${hasar} hasar. KK ${st.kk} → ${kk}.`; }
        else if (hasar === kk) { bant = "orta"; n = EN() ? `${hasar} damage takes HP to exactly 0: roll on the scars table. Most scars make the character tougher once healed.` : `${hasar} hasar KK'yi tam 0'a indirir: yara izi tablosuna bakılır. Çoğu yara izi iyileşince karakteri güçlendirir.`; }
        else {
          const fazla = hasar - kk; guc = Math.max(0, guc - fazla); const s = zar(20), ok = guc > 0 && (s === 1 || (s !== 20 && s <= guc));
          zarlar.push(Z(s, 20, { etk: EN() ? "STR save" : "GÜÇ kurt." }));
          bant = ok ? "orta" : "felaket";
          n = EN() ? `${hasar} damage: HP drops to 0 and ${fazla} goes to STR (${st.guc} → ${guc}). STR save: ${s} ${ok ? "≤" : ">"} ${guc} — ${ok ? "still standing." : "critical damage: out of action until tended, and dies within the hour without help."}`
            : `${hasar} hasar: KK 0'a iner, ${fazla} GÜÇ'ten düşer (${st.guc} → ${guc}). GÜÇ kurtarması: ${s} ${ok ? "≤" : ">"} ${guc}, ${ok ? "hâlâ ayakta." : "kritik hasar: bakılana kadar savaş dışı, yardım gelmezse bir saat içinde ölür."}`;
        }
        return { zarlar, satir: `d${st.zarb} − ${st.zirh} = ${hasar}`, toplam: hasar, bant, bantYazi: hasar === 0 ? ["Zırh tuttu", "Armor held"] : bant === "felaket" ? ["Kritik hasar", "Critical damage"] : bant === "orta" ? (hasar === st.kk ? ["Yara izi", "Scar"] : ["GÜÇ hasarı", "STR damage"]) : ["KK hasarı", "HP damage"], neden: [n, null] };
      }
    },
    // 24XX: beceri zarı (d4-d12) + ek d6'lar, en yüksek. 1-2 felaket, 3-4 aksilik, 5+ başarı.
    s24: {
      st: { zarb: 6, ek: 0 },
      ui: () => [seg("zarb", ["Beceri zarı", "Skill die"], [[4, ["d4 (engelli)", "d4 (hindered)"]], [6, ["d6 (eğitimsiz)", "d6 (untrained)"]], [8, "d8"], [10, "d10"], [12, "d12"]]), num("ek", ["Ek d6 (koşullar, dost yardımı)", "Extra d6 (circumstances, help)"], 0, 2)],
      at(st) {
        const d = [zar(st.zarb), ...Array.from({ length: st.ek }, () => zar(6))], top = Math.max(...d);
        const bant = top >= 5 ? "iyi" : top >= 3 ? "orta" : "felaket";
        const n = bant === "iyi" ? [`En yüksek ${top}: başarı.`, `Highest ${top}: success.`] : bant === "orta" ? [`En yüksek ${top}: aksilik. Kısmi başarı ya da küçük bir bedel; ölüm riskinde sakatlık.`, `Highest ${top}: setback. Partial success or a minor cost; if death was on the line, an injury.`] : [`En yüksek ${top}: felaket. Riskin tamamı gerçekleşir; ölüm riskindeysen karakter ölür.`, `Highest ${top}: disaster. The full risk happens; if death was on the line, the character dies.`];
        return { zarlar: d.map((v, i) => Z(v, i === 0 ? st.zarb : 6)), satir: `d${st.zarb}${st.ek ? " + " + st.ek + "d6" : ""} → ${top}`, toplam: top, bant, bantYazi: bant === "iyi" ? ["5+ başarı", "5+ success"] : bant === "orta" ? ["3-4 aksilik", "3–4 setback"] : ["1-2 felaket", "1–2 disaster"], neden: n };
      }
    },
    // Demir Yemin: eylem zarı d6 + değer + ek, iki d10 meydan okuma zarına karşı; momentum yakılabilir.
    isw: {
      st: { deger: 2, ek: 0, mom: 2 },
      ui: () => [num("deger", ["Değer", "Stat"], 1, 4), num("ek", ["Ek", "Adds"], 0, 3), num("mom", ["Momentum", "Momentum"], -6, 10, true)],
      at(st, z, o) {
        const r = o && o.r ? o.r : (window.HAFIF2 && HAFIF2.isAction ? HAFIF2.isAction(st.deger, st.ek, st.mom) : (() => { const a = zar(6), c1 = zar(10), c2 = zar(10), score = Math.min(10, a + st.deger + st.ek), beats = (score > c1) + (score > c2); return { a, c1, c2, score, band: beats === 2 ? "strong" : beats ? "weak" : "miss", match: c1 === c2, burn: null }; })());
        const band = o && o.yak ? r.burn : r.band;
        const AD = { strong: ["Güçlü vuruş", "Strong hit"], weak: ["Zayıf vuruş", "Weak hit"], miss: ["Iska", "Miss"] };
        let n = EN() ? `Action score ${o && o.yak ? `momentum ${st.mom}` : `${r.cancel ? 0 : r.a} + ${st.deger} + ${st.ek} = ${r.score}`} against challenge dice ${r.c1} and ${r.c2}. Beat both: strong hit; one: weak hit; none: miss. Ties don't beat.`
          : `Eylem puanı ${o && o.yak ? `momentum ${st.mom}` : `${r.cancel ? 0 : r.a} + ${st.deger} + ${st.ek} = ${r.score}`}, meydan okuma zarları ${r.c1} ve ${r.c2}. İkisini de geçersen güçlü, birini geçersen zayıf vuruş, hiçbirini geçemezsen ıska. Eşitlik geçmek sayılmaz.`;
        if (r.cancel) n += EN() ? " Negative momentum equal to the action die cancels it." : " Eksi momentum eylem zarına eşit: eylem zarı sıfırlanır.";
        if (r.match) n += EN() ? " The challenge dice match: something unexpected happens." : " Meydan okuma zarları aynı: beklenmedik bir şey olur.";
        if (o && o.yak) n += EN() ? ` Momentum burned: result becomes ${L(AD[band]).toLowerCase()}, momentum resets to +2.` : ` Momentum yakıldı: sonuç ${L(AD[band]).toLowerCase()} oldu, momentum +2'ye sıfırlanır.`;
        const zarlar = [Z(r.a, 6, { etk: EN() ? "action" : "eylem", off: r.cancel || (o && o.yak) }), Z(r.c1, 10, { etk: EN() ? "challenge" : "meydan" }), Z(r.c2, 10, { etk: EN() ? "challenge" : "meydan" })];
        return { zarlar, satir: `${o && o.yak ? st.mom : r.score} vs ${r.c1}, ${r.c2}`, toplam: o && o.yak ? st.mom : r.score, bant: band === "strong" ? "iyi" : band === "weak" ? "orta" : "kotu", bantYazi: AD[band], neden: [n, null], yak: !(o && o.yak) && r.burn ? r.burn : null, hafiza: { r } };
      }
    },
    // 4dF: dört Fate zarı + yetenek, karşı değere göre kayma. Aspekt çağırmak +2.
    fate: {
      st: { yet: 2, zor: 2, cagri: 0 },
      ui: () => [num("yet", ["Yetenek", "Skill"], 0, 5, true), num("zor", ["Zorluk ya da karşı atış", "Difficulty or opposition"], -2, 8, true), num("cagri", ["Çağrılan aspekt (+2 her biri)", "Invoked aspects (+2 each)"], 0, 2)],
      at(st) {
        const d = Array.from({ length: 4 }, () => zar(3) - 2), t = d.reduce((a, b) => a + b, 0) + st.yet + st.cagri * 2, k = t - st.zor;
        const LAD = { 8: ["Efsanevi", "Legendary"], 7: ["Destansı", "Epic"], 6: ["Fevkalade", "Fantastic"], 5: ["Üstün", "Superb"], 4: ["Harika", "Great"], 3: ["İyi", "Good"], 2: ["Makul", "Fair"], 1: ["Ortalama", "Average"], 0: ["Vasat", "Mediocre"], "-1": ["Zayıf", "Poor"], "-2": ["Berbat", "Terrible"] };
        const lad = v => L(LAD[Math.max(-2, Math.min(8, v))]) + ` (${sgn(v)})`;
        const bant = k >= 3 ? "krit" : k > 0 ? "iyi" : k === 0 ? "orta" : "kotu";
        let n = EN() ? `Result ${lad(t)} against ${lad(st.zor)}: ${k} shift${Math.abs(k) === 1 ? "" : "s"}. ` : `Sonuç ${lad(t)}, karşısında ${lad(st.zor)}: ${k} kayma. `;
        n += bant === "krit" ? (EN() ? "3+ shifts: success with style." : "3+ kayma: üstünlükle başarı.") : bant === "iyi" ? (EN() ? "Success." : "Başarı.") : bant === "orta" ? (EN() ? "Tie: success at a minor cost (or a boost when attacking)." : "Berabere: küçük bir bedelle başarı (saldırıda bir destek).") : (EN() ? "Failure — or success at a serious cost, if the GM offers it." : "Başarısızlık; ya da GM önerirse ciddi bir bedelle başarı.");
        if (st.cagri) n += EN() ? ` Each invoke cost a fate point (or a free invoke) and added +2.` : ` Her çağrı 1 kader puanına (ya da bedava çağrıya) mal oldu ve +2 ekledi.`;
        return { zarlar: d.map(v => Z(v, "F")), satir: `4dF ${sgn(st.yet)}${st.cagri ? " +" + st.cagri * 2 : ""} = ${sgn(t)}`, toplam: sgn(t), bant, bantYazi: bant === "krit" ? ["Üstünlükle başarı", "Success with style"] : bant === "iyi" ? ["Başarı", "Success"] : bant === "orta" ? ["Berabere", "Tie"] : ["Başarısızlık", "Failure"], neden: [n, null] };
      }
    },
    // Eski okul d20: saldırı ZS'ye karşı, kurtarma tablodaki sayıya karşı, canavar morali 2d6.
    bf: {
      st: { mod: "saldiri", ab: 1, dm: 1, zs: 14, kurt: 12, moral: 8 },
      ui: st => [seg("mod", ["Atış", "Roll"], [["saldiri", ["Saldırı", "Attack"]], ["kurtarma", ["Kurtarma", "Saving throw"]], ["moral", ["Moral (yönetici)", "Morale (GM)"]]]),
        ...(st.mod === "saldiri" ? [num("ab", ["Saldırı bonusu", "Attack bonus"], 0, 10, true), num("dm", ["Yetenek düzeltmesi", "Ability modifier"], -3, 3, true), num("zs", ["Hedefin ZS'si", "Target's AC"], 10, 22)]
          : st.mod === "kurtarma" ? [num("kurt", ["Tablodaki kurtarma değeri", "Save target from the table"], 5, 20)] : [num("moral", ["Moral", "Morale"], 2, 12)])],
      at(st) {
        if (st.mod === "moral") {
          const a = zar(6), b = zar(6), t = a + b, ok = t <= st.moral;
          return { zarlar: [Z(a, 6), Z(b, 6)], satir: `2d6 = ${t} · ${EN() ? "morale" : "moral"} ${st.moral}`, toplam: t, bant: ok ? "iyi" : "kotu", bantYazi: ok ? ["Savaşır", "Fights on"] : ["Kaçar ya da teslim olur", "Flees or surrenders"],
            neden: [ok ? `${t} ≤ ${st.moral}: canavarlar direnir. İlk kayıpta ve sayıları yarıya inince yeniden atılır.` : `${t} > ${st.moral}: canavarlar kaçar ya da teslim olur. Moral 2 hiç savaşmaz, 12 hiç kaçmaz.`,
              ok ? `${t} ≤ ${st.moral}: the monsters stand. Check again at the first death and when half are down.` : `${t} > ${st.moral}: they flee or surrender. Morale 2 never fights, 12 never flees.`] };
        }
        const d = zar(20);
        if (st.mod === "kurtarma") { const ok = d >= st.kurt; return { zarlar: [Z(d, 20)], satir: `d20 = ${d} · ${EN() ? "need" : "gereken"} ${st.kurt}+`, toplam: d, bant: ok ? "iyi" : "kotu", neden: ok ? [`${d} ≥ ${st.kurt}: kurtarırsın; etki önlenir ya da yarıya iner.`, `${d} ≥ ${st.kurt}: you save; the effect is avoided or halved.`] : [`${d} < ${st.kurt}: kurtaramazsın.`, `${d} < ${st.kurt}: you fail the save.`] }; }
        const t = d + st.ab + st.dm, hit = d === 20 || (d !== 1 && t >= st.zs);
        return { zarlar: [Z(d, 20)], satir: `d20 ${sgn(st.ab)} ${sgn(st.dm)} = ${t} · ${EN() ? "AC" : "ZS"} ${st.zs}`, toplam: t, bant: hit ? "iyi" : "kotu", bantYazi: hit ? ["İsabet", "Hit"] : ["Iska", "Miss"],
          neden: d === 20 ? ["Doğal 20 her zaman isabet eder.", "A natural 20 always hits."] : d === 1 ? ["Doğal 1 her zaman ıskalar.", "A natural 1 always misses."] : hit ? [`${t} ≥ ${st.zs}: isabet. Silahın hasar zarını at.`, `${t} ≥ ${st.zs}: hit. Roll your weapon's damage.`] : [`${t} < ${st.zs}: ıska.`, `${t} < ${st.zs}: miss.`] };
      }
    }
  };

  /* ================= Pencere ================= */
  let OG = null; // { sys, rol, i, ov, gorulen:Set, sim:{anahtar:{st,son,hafiza}}, cevap:{} }
  const ROLLER = sys => [["oyuncu", ["Oyuncu", "Player"]], ["dm", [gmAd(sys), gmAd(sys)]]];
  const ders = () => {
    const v = VERI(), d = (v.sistemler[OG.sys] || {})[OG.rol] || [];
    return d.map(a => typeof a === "string" && a[0] === "@" ? v.ortak[a.slice(1)] : a).filter(Boolean);
  };
  const masada = () => !!(G.id && sysKey() === OG.sys);
  const bittiKey = (sys, rol) => `zm-og-bitti:${sys}:${rol}`;

  function ac(sys, rol, adim) {
    sys = sys && SYSINFO[sys] ? sys : (G.id ? sysKey() : (LS.get("zm-og-son") || "dnd5e"));
    rol = rol === "dm" || rol === "oyuncu" ? rol : (G.id && G.role === "dm" && sysKey() === sys ? "dm" : "oyuncu");
    kapat(true);
    const ov = document.createElement("div"); ov.id = "ogOv"; ov.className = "joinov zw-ov og-ov"; ov.setAttribute("data-noi18n", "");
    document.body.appendChild(ov);
    OG = { sys, rol, i: Math.max(0, +adim || 0), ov, gorulen: new Set([0]), sim: {}, cevap: {} };
    LS.set("zm-og-son", sys); LS.set("zm-og-tanit:" + sys, "1");
    ciz(true);
  }
  function kapat(sessiz) {
    if (!OG) return; const ov = OG.ov; OG = null;
    if (sessiz || az()) { ov.remove(); return; }
    ov.classList.add("og-out"); setTimeout(() => ov.remove(), 200);
  }
  function ciz(ilk) {
    if (!OG) return;
    const l = ders(), n = l.length; OG.i = Math.min(OG.i, Math.max(0, n - 1));
    const a = l[OG.i] || { t: ["Bu ders henüz yok", "No lesson yet"], x: [["Bu sistem için ders hazırlanmadı.", "There is no lesson for this system yet."]] };
    const sysSec = !G.id || !masada();
    OG.ov.innerHTML = `<div class="zw og ${ilk && !az() ? "og-gir" : ""}" role="dialog" aria-modal="true" aria-label="${esc(EN() ? "Tutorial" : "Öğretici")}">
      <header class="zw-h og-h"><div class="og-bas"><span class="og-ust">${EN() ? "How to play" : "Nasıl oynanır"}</span>
        ${sysSec ? `<select class="f og-sis" data-og-sis aria-label="${EN() ? "System" : "Sistem"}">${Object.keys(SYSINFO).map(k => `<option value="${k}" ${k === OG.sys ? "selected" : ""}>${esc(sysAd(k))}</option>`).join("")}</select>` : `<h2>${esc(sysAd(OG.sys))}</h2>`}</div>
        <div class="seg og-rol" role="group" aria-label="${EN() ? "Perspective" : "Bakış"}">${ROLLER(OG.sys).map(([k, ad]) => `<button type="button" data-og-rol="${k}" aria-pressed="${OG.rol === k}">${esc(L(ad))}${LS.get(bittiKey(OG.sys, k)) ? ` <span class="og-tik" aria-label="${EN() ? "completed" : "tamamlandı"}">✓</span>` : ""}</button>`).join("")}</div>
        <button class="btn sm" data-og-kapat aria-label="${EN() ? "Close" : "Kapat"}">×</button></header>
      <div class="og-ic">
        <nav class="og-yol" aria-label="${EN() ? "Lesson steps" : "Ders adımları"}"><ol>${l.map((b, j) => `<li><button type="button" data-og-git="${j}" class="${j === OG.i ? "on" : OG.gorulen.has(j) ? "gecti" : ""}" ${j === OG.i ? 'aria-current="step"' : ""}><span class="num">${j + 1}</span>${esc(duz(b.t, OG.sys))}</button></li>`).join("")}</ol></nav>
        <div class="zw-b og-b" tabindex="-1">${adimHtml(a)}</div>
      </div>
      <footer class="zw-f og-f"><span class="og-ilerle" aria-hidden="true"><i style="width:${n ? Math.round((OG.i + 1) / n * 100) : 0}%"></i></span><span class="og-say num">${OG.i + 1}/${n}</span><span style="flex:1"></span>
        ${OG.i > 0 ? `<button class="btn" data-og-adim="-1">${EN() ? "Back" : "Geri"}</button>` : ""}
        <button class="btn pri" data-og-adim="1">${OG.i + 1 < n ? (EN() ? "Next" : "İleri") : (EN() ? "Finish" : "Bitir")}</button></footer></div>`;
    const b = $(".og-b", OG.ov); if (b) b.scrollTop = 0;
    const odak = $('[data-og-adim="1"]', OG.ov); odak && odak.focus({ preventScroll: true });
    $(".og-yol .on", OG.ov)?.scrollIntoView({ block: "nearest" });
  }
  function adimHtml(a) {
    const sys = OG.sys, x = a.x || []; // x: paragraflar, her biri [tr, en]
    let h = `${a.etiket ? `<span class="og-etiket">${yaz(a.etiket, sys)}</span>` : ""}<h3>${yaz(a.t, sys)}</h3>${x.map(p => `<p>${yaz(p, sys)}</p>`).join("")}`;
    if (a.liste) h += `<ul class="og-liste">${a.liste.map(p => `<li>${yaz(p, sys)}</li>`).join("")}</ul>`;
    if (a.dene) h += simHtml(a);
    if (a.soru) h += soruHtml(a);
    if (a.kart) h += `<dl class="og-kart">${a.kart.map(([k, v]) => `<div><dt>${yaz(k, sys)}</dt><dd>${yaz(v, sys)}</dd></div>`).join("")}</dl>`;
    if (a.goster) h += masada() ? `<div class="og-goster"><button class="btn pri" data-og-goster>${ikonGoz}${EN() ? "Show me on the table" : "Masada göster"}</button><span class="hint">${EN() ? "The window closes, the real buttons light up one by one, then the lesson continues." : "Pencere kapanır, gerçek düğmeler sırayla parlar, sonra ders kaldığı yerden sürer."}</span></div>`
      : `<div class="og-goster"><span class="hint">${G.id ? (EN() ? `Open this lesson inside a ${esc(sysKisa(sys))} game to see these buttons on the table.` : `Bu düğmeleri masada görmek için dersi bir ${esc(sysKisa(sys))} oyununun içinden aç.`) : (EN() ? `Inside a ${esc(sysKisa(sys))} game, this step lights up the real buttons on the table.` : `Bir ${esc(sysKisa(sys))} oyununun içinde bu adım masadaki gerçek düğmeleri parlatarak gösterir.`)}</span></div>`;
    return h;
  }
  const ikonGoz = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`;

  // Deneme kutusu: denetimler, "At" düğmesi ve son sonuç.
  function simDurum(a) {
    const k = a.dene + ":" + OG.i, def = SIM[a.dene];
    if (!OG.sim[k]) OG.sim[k] = { st: Object.assign({}, def.st, a.st || {}), son: null, hafiza: null, sayi: 0 };
    return OG.sim[k];
  }
  function simHtml(a) {
    const def = SIM[a.dene]; if (!def) return "";
    const d = simDurum(a), st = d.st;
    const kont = def.ui(st).filter(c => !(a.gizle || []).includes(c.k)).map(c => c.tip === "num"
      ? `<div class="og-kn"><span class="og-kl">${esc(L(c.l))}</span><span class="og-stp"><button type="button" class="btn sm" data-og-n="${c.k}" data-d="-1" ${st[c.k] <= c.min ? "disabled" : ""} aria-label="${EN() ? "Decrease" : "Azalt"}">−</button><b class="num">${c.isaret ? sgn(st[c.k]) : st[c.k]}</b><button type="button" class="btn sm" data-og-n="${c.k}" data-d="1" ${st[c.k] >= c.max ? "disabled" : ""} aria-label="${EN() ? "Increase" : "Artır"}">+</button></span></div>`
      : `<div class="og-kn og-kseg"><span class="og-kl">${esc(L(c.l))}</span><span class="seg og-seg" role="group">${c.o.map(([v, ad]) => `<button type="button" data-og-s="${c.k}" data-v="${esc(String(v))}" aria-pressed="${String(st[c.k]) === String(v)}">${esc(L(ad))}</button>`).join("")}</span></div>`).join("");
    const r = d.son;
    return `<section class="og-sim" aria-label="${EN() ? "Try it" : "Dene"}"><div class="og-sim-h"><b>${EN() ? "Try it" : "Dene"}</b><span class="hint">${a.denex ? yaz(a.denex, OG.sys) : (EN() ? "Change the numbers and roll. Practice rolls stay here; nobody else sees them." : "Değerleri değiştir ve at. Deneme atışları burada kalır, kimse görmez.")}</span></div>
      <div class="og-kont">${kont}</div>
      <div class="og-at"><button type="button" class="btn pri og-atbtn" data-og-at>${EN() ? "Roll" : "At"}</button>${r && r.zorla ? `<button type="button" class="btn" data-og-zorla>${EN() ? "Push the roll" : "Zorla"}</button>` : ""}${r && r.yak ? `<button type="button" class="btn" data-og-yak>${EN() ? "Burn momentum" : "Momentumu yak"}</button>` : ""}${d.sayi ? `<span class="hint num">${d.sayi} ${EN() ? "rolls" : "atış"}</span>` : ""}</div>
      <div class="og-sonuc ${r ? "b-" + r.bant : "bos"}" aria-live="polite">${r ? sonucHtml(r, d.yeni) : `<span class="hint">${EN() ? "Press Roll to see how a result is read." : "Bir sonucun nasıl okunduğunu görmek için At'a bas."}</span>`}</div></section>`;
  }
  function zarHtml(z, i, yeni) {
    const yuz = z.s === "F" ? (z.v > 0 ? "+" : z.v < 0 ? "−" : "&nbsp;") : esc(String(z.v));
    return `<span class="og-zarw"><span class="og-zar og-d${z.s}${z.off ? " off" : ""}${z.renk ? " r-" + z.renk : ""}${yeni && !az() ? " yuvarla" : ""}" style="--i:${i}" title="${z.s === "F" ? "dF" : z.s === 100 ? "d100" : "d" + z.s}">${yuz}</span>${z.etk ? `<small>${esc(z.etk)}</small>` : `<small>${z.s === "F" ? "dF" : z.s === 100 ? "d%" : "d" + z.s}</small>`}</span>`;
  }
  function sonucHtml(r, yeni) {
    return `<div class="og-zarlar">${r.zarlar.map((z, i) => zarHtml(z, i, yeni)).join("")}</div>
      <div class="og-oku"><span class="og-satir num">${esc(r.satir)}</span><span class="og-bant">${esc(L(r.bantYazi || BANT[r.bant]))}</span><p>${esc(L(r.neden))}</p></div>`;
  }
  function soruHtml(a) {
    const s = a.soru, c = OG.cevap[OG.i];
    return `<section class="og-soru" aria-label="${EN() ? "Check" : "Kontrol sorusu"}"><b class="og-sb">${EN() ? "Quick check" : "Kısa soru"}</b><p>${yaz(s.q, OG.sys)}</p>
      <div class="og-sec">${s.c.map((x, j) => `<button type="button" class="og-secenek ${c != null ? (j === s.d ? "dogru" : j === c ? "yanlis" : "") : ""}" data-og-cevap="${j}" ${c != null ? "disabled" : ""}><span class="og-harf">${"ABCD"[j]}</span>${yaz(x, OG.sys)}</button>`).join("")}</div>
      ${c != null ? `<p class="og-geri ${c === s.d ? "dogru" : "yanlis"}" role="status"><b>${c === s.d ? (EN() ? "Right." : "Doğru.") : (EN() ? "Not quite." : "Tam değil.")}</b> ${yaz(s.a, OG.sys)}</p>` : ""}</section>`;
  }
  function simAt(a, tur) {
    const def = SIM[a.dene], d = simDurum(a);
    const once = tur === "zorla" ? d.hafiza : tur === "yak" ? Object.assign({}, d.hafiza, { yak: true }) : null;
    const r = def.at(d.st, tur === "zorla", once, OG.sys);
    d.son = r; d.hafiza = r.hafiza || d.hafiza; d.sayi++; d.yeni = true;
    const kutu = $(".og-sim", OG.ov); if (kutu) { kutu.outerHTML = simHtml(a); }
    d.yeni = false;
    try { if (typeof diceSound === "function" && !(window.S && S.muted)) diceSound({ total: r.toplam }); } catch (e) { }
  }
  function goster(a) {
    if (!window.ZM_KURULUM || !ZM_KURULUM.spot || !masada()) return;
    const sys = OG.sys, adimlar = [].concat(a.goster).map(g => Object.assign({}, g, { t: duz(g.t, sys), x: duz(g.x, sys), once: g.once || (g.kagit ? karakterSec : g.canavar ? canavarSec : null) }));
    const ov = OG.ov, i = OG.i; ov.hidden = true;
    ZM_KURULUM.spot(adimlar, duz(a.t, sys), () => { if (OG && OG.ov === ov) { ov.hidden = false; OG.i = i; ciz(); } });
  }
  // Kart adımları için: seçili canavar kartı yoksa ilkini aç.
  function canavarSec() {
    if (S.monId && S.monsters && S.monsters[S.monId]) return;
    const m = Object.values(S.monsters || {})[0]; if (m) { S.monId = m.id; render(); }
  }
  // Kağıt adımları için: seçili karakter yoksa masadaki ilk (oyuncuysa kendi) karakteri aç.
  function karakterSec() {
    if (S.charId && S.chars[S.charId]) return;
    const l = Object.values(S.chars || {}); const c = l.find(x => x.owner === ME.id) || l[0];
    if (c) { S.charId = c.id; render(); }
  }

  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest("[data-og]");
    if (t) { e.preventDefault(); ac(t.dataset.ogSys || null, t.dataset.ogRolAc || null); return; }
    if (!OG || !OG.ov.contains(e.target)) return;
    if (e.target === OG.ov) return kapat();
    const b = e.target.closest("button, select"); if (!b) return;
    const l = ders(), a = l[OG.i];
    if (b.hasAttribute("data-og-kapat")) return kapat();
    if (b.dataset.ogRol) { if (b.dataset.ogRol !== OG.rol) { OG.rol = b.dataset.ogRol; OG.i = 0; OG.gorulen = new Set([0]); OG.sim = {}; OG.cevap = {}; ciz(); } return; }
    if (b.dataset.ogGit != null) { OG.i = +b.dataset.ogGit; OG.gorulen.add(OG.i); return ciz(); }
    if (b.dataset.ogAdim) {
      const d = +b.dataset.ogAdim;
      if (d > 0 && OG.i + 1 >= l.length) { LS.set(bittiKey(OG.sys, OG.rol), "1"); toast(EN() ? "Tutorial complete. Good game!" : "Öğretici tamamlandı. İyi oyunlar!"); return kapat(); }
      OG.i = Math.max(0, Math.min(l.length - 1, OG.i + d)); OG.gorulen.add(OG.i); return ciz();
    }
    if (b.dataset.ogN && a && a.dene) { const d = simDurum(a), c = SIM[a.dene].ui(d.st).find(x => x.k === b.dataset.ogN); d.st[c.k] = Math.max(c.min, Math.min(c.max, d.st[c.k] + +b.dataset.d)); d.son = null; $(".og-sim", OG.ov).outerHTML = simHtml(a); $(`[data-og-n="${c.k}"][data-d="${b.dataset.d}"]`, OG.ov)?.focus(); return; }
    if (b.dataset.ogS && a && a.dene) { const d = simDurum(a), c = SIM[a.dene].ui(d.st).find(x => x.k === b.dataset.ogS); const v = c.o.find(([x]) => String(x) === b.dataset.v)[0]; d.st[c.k] = v; d.son = null; $(".og-sim", OG.ov).outerHTML = simHtml(a); $(`[data-og-s="${c.k}"][data-v="${b.dataset.v}"]`, OG.ov)?.focus(); return; }
    if (b.hasAttribute("data-og-at") && a) { simAt(a); $("[data-og-at]", OG.ov)?.focus(); return; }
    if (b.hasAttribute("data-og-zorla") && a) { simAt(a, "zorla"); $("[data-og-at]", OG.ov)?.focus(); return; }
    if (b.hasAttribute("data-og-yak") && a) { simAt(a, "yak"); $("[data-og-at]", OG.ov)?.focus(); return; }
    if (b.dataset.ogCevap != null && a && a.soru) { OG.cevap[OG.i] = +b.dataset.ogCevap; const s = $(".og-soru", OG.ov); if (s) s.outerHTML = soruHtml(a); $(".og-geri", OG.ov)?.scrollIntoView({ block: "nearest" }); return; }
    if (b.hasAttribute("data-og-goster") && a) return goster(a);
  });
  document.addEventListener("change", e => { if (OG && e.target.matches && e.target.matches("[data-og-sis]")) { const sys = e.target.value; OG.sys = sys; OG.i = 0; OG.gorulen = new Set([0]); OG.sim = {}; OG.cevap = {}; LS.set("zm-og-son", sys); ciz(); } });
  document.addEventListener("keydown", e => {
    if (!OG || OG.ov.hidden || document.querySelector(".zk-spot")) return;
    if (e.key === "Escape") { e.preventDefault(); kapat(); return; }
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); $('[data-og-adim="1"]', OG.ov)?.click(); }
    if (e.key === "ArrowLeft") { e.preventDefault(); $('[data-og-adim="-1"]', OG.ov)?.click(); }
  });
  // Dil değişince açık pencere yeni dille yeniden çizilir.
  addEventListener("zm-lang", () => setTimeout(() => { if (OG) ciz(); tepsiDugmesi(true); }, 0));

  /* ================= Giriş noktaları ================= */
  function tepsiDugmesi(yenile) {
    const tray = $("#tray"); if (!tray) return;
    let b = $("#ogTray", tray);
    if (!G.id) { if (b) b.hidden = true; return; }
    const sys = sysKey(), metin = EN() ? `How to play ${sysKisa(sys)}` : `${sysKisa(sys)} nasıl oynanır?`;
    if (!b) { b = document.createElement("button"); b.id = "ogTray"; b.type = "button"; b.className = "og-tray"; b.dataset.og = "1"; b.setAttribute("data-noi18n", ""); const h = $("h2", tray); h ? h.after(b) : tray.prepend(b); }
    b.hidden = false;
    const bitti = LS.get(bittiKey(sys, G.role === "dm" ? "dm" : "oyuncu"));
    if (yenile || b.dataset.sys !== sys || b.dataset.lang !== (EN() ? "en" : "tr") || b.dataset.bitti !== String(!!bitti)) {
      b.dataset.sys = sys; b.dataset.lang = EN() ? "en" : "tr"; b.dataset.bitti = String(!!bitti);
      b.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5M22 9v6"/></svg><span>${esc(metin)}</span><small>${bitti ? (EN() ? "Done ✓" : "Bitti ✓") : (EN() ? "Interactive tutorial" : "Etkileşimli öğretici")}</small>`;
    }
  }
  // Bir sistemi ilk kez açan kişiye düğme bir kez kendini tanıtır (Destek tanıtımıyla çakışmaz).
  let sonOyun = null;
  function ilkTanit() {
    const sys = sysKey();
    if (!G.id || OG || LS.get("zm-og-tanit:" + sys) === "1" || [...document.querySelectorAll(".zk-spot, .joinov")].some(x => !x.hidden && x.getClientRects().length)) return;
    const b = $("#ogTray"); if (!b || !b.offsetParent || !window.ZM_KURULUM) return;
    LS.set("zm-og-tanit:" + sys, "1");
    ZM_KURULUM.spot([{ sel: "#ogTray", t: EN() ? `New to ${sysKisa(sys)}?` : `${sysKisa(sys)} ile ilk oyunun mu?`, x: EN() ? `This tutorial teaches the system step by step, separately for players and for the ${gmAd(sys)}, with practice rolls.` : `Bu öğretici sistemi adım adım, oyuncu ve ${gmAd(sys)} için ayrı ayrı, deneme atışlarıyla öğretir.` }], EN() ? "Tutorial" : "Öğretici");
  }
  const _render = window.render;
  window.render = function () {
    const r = _render.apply(this, arguments);
    try {
      tepsiDugmesi();
      if (G.id !== sonOyun) { sonOyun = G.id; if (G.id) setTimeout(ilkTanit, G.role === "dm" ? 2600 : 1200); }
    } catch (e) { console.error(e); }
    return r;
  };
  // Destek kutusu: o sistemin yönetici dersi.
  const _helpBox = window.helpBox;
  if (typeof _helpBox === "function") window.helpBox = function () {
    const h = _helpBox.apply(this, arguments); if (!h || !G.id) return h;
    const btn = `<button class="btn sm" data-og="1" data-og-rol-ac="dm">${EN() ? "System tutorial" : "Sistem öğreticisi"}</button>`;
    return h.includes('<div class="zk-hsat">') ? h.replace('<div class="zk-hsat">', '<div class="zk-hsat">' + btn) : h.replace(/<\/aside>\s*$/, `<div class="zk-hsat">${btn}</div></aside>`);
  };
  // Lobideki Destek kutusu: bütün sistemlerin öğreticileri.
  const _renderLobby = window.renderLobby;
  if (typeof _renderLobby === "function") window.renderLobby = function () {
    const r = _renderLobby.apply(this, arguments);
    try {
      const hb = $("#lobby .helpbox");
      if (hb && !$('[data-og]', hb)) { const d = document.createElement("div"); d.className = "zk-hsat"; d.setAttribute("data-noi18n", ""); d.innerHTML = `<button class="btn sm" data-og="1">${EN() ? "System tutorials" : "Sistem öğreticileri"}</button><span class="hint" style="margin:0">${EN() ? "Learn how each system plays, for players and game masters, with practice rolls." : "Her sistemin oyuncu ve yönetici için nasıl oynandığını deneme atışlarıyla öğretir."}</span>`; hb.appendChild(d); }
    } catch (e) { console.error(e); }
    return r;
  };

  window.ZM_OGRETICI = { ac, kapat, SIM, get acik() { return !!OG; } };
})();
// i18n-yok}
