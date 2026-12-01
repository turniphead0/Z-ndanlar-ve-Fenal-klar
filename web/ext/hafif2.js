/* Masaüstü eklentileri (11): açık lisanslı hafif sistemler, ikinci bölüm.
   - Demir Yemin: Ironsworn (Shawn Tomkin, CC BY 4.0) kurallarıyla uyumlu. Kehanet tabloları Ironsworn'dan Türkçeye çevrilmiştir ve CC BY 4.0 ile dağıtılır.
   - PbtA Zindan: Dungeon World (Sage LaTorra ve Adam Koebel, CC BY 3.0) kurallarıyla uyumlu.
   - 4dF Aspekt: Fate Core System ve Fate Accelerated Edition'a (Evil Hat Productions, CC BY 3.0) dayanır.
   Yardımcılar hafif.js'ten gelir (window.HAFIF.ui). Kural özetleri bu uygulama için Türkçe yazılmıştır. */
(function () {
  "use strict";
  const U = window.HAFIF?.ui; if (!U) return;
  const { I, T, SEL, boxes, toggleN, log, who, guideBox, credit, noInit, save1, saveMo, trayHost } = U;
  const cur = () => S.chars[S.charId];
  const pick = a => a[rnd(a.length) - 1];
  const d100 = () => rnd(100);
  const fromTable = (rows, r) => rows.find(([lo, hi]) => r >= lo && r <= hi)[2];
  const sgnN = n => (n >= 0 ? "+" + n : String(n));
  const M = (o, k, ph, cls = "f", type = "text") => I(o, k, ph, cls, type, "data-mo");
  const monFoot = (extra = "") => `<div class="stfoot">${extra}<span style="flex:1"></span><button class="btn pri" data-act="mon-place">Haritaya ekle</button><button class="btn" data-act="mon-dup">Kopyala</button><button class="btn danger" data-act="mon-del">Sil</button></div>`;

  /* =====================================================================
     DEMİR YEMİN (Ironsworn uyumlu, CC BY 4.0)
     ===================================================================== */
  const IS_STATS = [["edge", "Çeviklik", "Hız, el becerisi, uzaktan saldırı"], ["heart", "Yürek", "Cesaret, irade, empati, sosyallik"], ["iron", "Demir", "Güç, dayanıklılık, yakın dövüş"],
    ["shadow", "Gölge", "Gizlilik, aldatma, kurnazlık"], ["wits", "Zekâ", "Uzmanlık, bilgi, gözlem"]];
  const IS_METERS = [["health", "Sağlık"], ["spirit", "Ruh"], ["supply", "Erzak"]];
  const IS_SN = Object.fromEntries([...IS_STATS, ...IS_METERS].map(([k, n]) => [k, n]));
  const IS_DEB = [["wounded", "Yaralı"], ["shaken", "Sarsılmış"], ["unprepared", "Hazırlıksız"], ["encumbered", "Yüklü"], ["maimed", "Sakat (kalıcı)"], ["corrupted", "Yozlaşmış (kalıcı)"], ["cursed", "Lanetli (yük)"], ["tormented", "Azap içinde (yük)"]];
  const IS_RANK = [["troublesome", "Sıkıntılı", 12], ["dangerous", "Tehlikeli", 8], ["formidable", "Zorlu", 4], ["extreme", "Aşırı", 2], ["epic", "Destansı", 1]];
  // Hamleler: [anahtar, ad, kullanılabilen değerler, tetik, güçlü vuruş, zayıf vuruş, ıska]. Metinler kısa Türkçe özetlerdir.
  const IS_MOVES = [
    ["Macera", [
      ["face_danger", "Tehlikeyle yüzleş", "edge heart iron shadow wits", "Riskli bir şey denediğinde ya da yakın bir tehdide karşılık verdiğinde. Hızla Çeviklik, cesaretle Yürek, zorla Demir, gizlice Gölge, dikkatle Zekâ.", "Başarırsın, +1 momentum.", "Başarırsın ama bedeli var: −1 momentum, −1 sağlık, −1 ruh ya da −1 erzak gibi bir dert.", "Başaramazsın ya da ilerlemen ağır bir bedel ister. Bedeli öde."],
      ["secure_advantage", "Üstünlük sağla", "edge heart iron shadow wits", "Durumu tartar, hazırlık yapar ya da bir koz ararken.", "Üstünlük kazanırsın: +2 momentum ya da sonraki hamlende +1 ve +1 momentum.", "Üstünlüğün kısa sürer: +1 momentum.", "Başaramazsın ya da varsayımın seni yanıltır. Bedeli öde."],
      ["gather_info", "Bilgi topla", "wits", "Bir yeri arar, soru sorar, iz sürer ya da araştırırken.", "Yararlı bir şey bulursun, durum netleşir. +2 momentum.", "Bilgi işleri karıştırır ya da yeni bir tehlikeyi gösterir. +1 momentum.", "Arayışın kötü bir gerçeği ortaya çıkarır ya da bir tehlikeye yol açar. Bedeli öde."],
      ["heal", "İyileştir", "wits iron", "Bir yarayı ya da hastalığı tedavi ederken (kendini Demir ya da Zekâ ile, başkasını Zekâ ile).", "Tedavi işe yarar: sağlığa +2 (ya da yaralı durumunu kaldırıp +1).", "Yukarıdaki gibi, ama −1 erzak ya da −1 momentum öde.", "Yardımın işe yaramaz, durum kötüleşir. Bedeli öde."],
      ["resupply", "Erzak bul", "wits", "Avlanır, toplayıcılık yapar ya da yağmalarken.", "Erzağa +2.", "Erzak bulmak için yorulursun: erzağa en çok +2 al, aynı miktarda momentum kaybet.", "Bir şey bulamazsın ya da bir tehlikeyle karşılaşırsın. Bedeli öde."],
      ["make_camp", "Kamp kur", "supply", "Vahşi doğada birkaç saat dinlenirken (Erzak değerini kullanır).", "İki seç: iyileş (+1 sağlık), yemek ye (−1 erzak, +1 sağlık), dinlen (+1 ruh), düşün (+1 ruh), hazırlan (yolculuğa çıkınca +1).", "Bir seç.", "Dinlenemezsin. Bedeli öde."],
      ["journey", "Yolculuğa çık", "wits", "Tehlikeli ya da bilinmeyen topraklarda yol alırken.", "Bir yer işareti varsın: yolculuk ilerlemesini işaretle ve +1 momentum ya da erzak harcamadan ilerle.", "Varırsın ama −1 erzak ya da −1 momentum öde. İlerlemeyi işaretle.", "Yolda bir tehlikeyle karşılaşırsın. Bedeli öde."],
      ["reach_destination", "Hedefe var (ilerleme)", "progress", "Yolculuk bittiğinde. Yolculuk ilerleme puanıyla atılır.", "Hedefe güvenle varırsın, avantajlısın.", "Varırsın ama bir karışıklık ya da beklenmedik bir durum var.", "Yanlış yerdesin ya da yeni bir tehlike çıkar."]]],
    ["İlişki", [
      ["compel", "İkna et", "heart iron shadow", "Birini bir şey yapmaya ikna etmeye çalıştığında: dostça Yürek, tehditle Demir, yalanla Gölge.", "İstediğini yapar. +1 momentum.", "Yapar ama karşılığında bir şey ister.", "Reddeder ya da bedel ağırdır. Bedeli öde."],
      ["sojourn", "Konakla", "heart", "Bir toplulukta yardım ve dinlenme ararken.", "Bir topluluk iki ihtiyacını karşılar (iyileş, dinlen, erzak, plan yap…).", "Bir ihtiyaç karşılanır ya da önce bir istek yerine getirilmeli.", "Topluluk seni geri çevirir ya da bir sorun çıkar."],
      ["draw_circle", "Düelloya çık", "heart", "Resmî bir düelloya meydan okuduğunda ya da kabul ettiğinde.", "Başlangıç sende, +1 momentum ve bir avantaj seç.", "Başlangıç sende.", "Rakibin başlar; şartları o belirler."],
      ["forge_bond", "Bağ kur", "heart", "Bir kişiyle ya da toplulukla uzun zaman geçirdiğinde, zor anları paylaştığında.", "Bağ kurulur: bağ izini işaretle, +1 ruh ya da +2 momentum.", "Önce bir istek ya da ödev yerine getirilmeli.", "Bağ kurulmaz; neden reddedildiğini düşün. Bedeli öde."],
      ["test_bond", "Bağı sına", "heart", "Bir bağ çatışmayla, ihanetle ya da koşullarla sınandığında.", "Bağ sağlam kalır.", "Bağ zedelenir; onu kurtarmak için bir yemin et ya da bağı kaybet.", "Bağ kopar."]]],
    ["Dövüş", [
      ["enter_fray", "Çatışmaya gir", "heart shadow wits", "Dövüş başladığında: yüzleşirken Yürek, pusu kurarken Gölge, tetikteyken Zekâ.", "+2 momentum ve başlangıç sende.", "Ya +2 momentum ya da başlangıç sende, birini seç.", "Düşman başlar."],
      ["strike", "Vur", "iron edge", "Başlangıç sendeyken yakın dövüşte Demir, uzaktan Çeviklik ile saldırırken.", "Düşmanın ilerlemesine (rütbe kadar) +1 işaretle ve başlangıcı koru; ya da daha fazla ilerleme için başlangıcı ver.", "İlerleme işaretle ama düşman karşılık verir; başlangıç ona geçer.", "Düşman karşılık verir, başlangıç ona geçer. Bedeli öde."],
      ["clash", "Kapış", "iron edge", "Düşman başlangıçtayken onunla kapıştığında.", "İlerleme işaretle, başlangıç sana geçer ve +1 momentum ya da +1 ilerleme.", "İlerleme işaretle ama sen de zarar görürsün; başlangıç düşmanda kalır.", "Düşman üstün gelir: bedeli öde, başlangıç onda kalır."],
      ["battle", "Savaş", "edge heart iron shadow wits", "Bir çatışmayı tek zarla çözmek istediğinde.", "Hedefine ulaşırsın.", "Ulaşırsın ama bir bedeli olur.", "Kaybedersin ya da hedefe ulaşamazsın. Bedeli öde."],
      ["end_fight", "Dövüşü bitir (ilerleme)", "progress", "Dövüşü bitirmek için. Düşmanın ilerleme puanıyla atılır.", "Düşman yenilir.", "Düşman yenilir ama bir bedeli olur (yaralanırsın, bir şey kaybedersin, düşman kaçar…).", "Düşman üstün gelir ya da yeni bir tehlike çıkar."]]],
    ["Bedel", [
      ["endure_harm", "Hasara katlan", "health iron", "Fiziksel zarar gördüğünde: sağlığı azalt, sonra Sağlık ya da Demir'in yüksek olanıyla at.", "Silkinip toparlanırsın: +1 sağlık ya da +1 momentum.", "Dişini sıkarsın, devam edersin.", "−1 momentum. Sağlık 0 ise yaralı ya da sakat ol, ya da ölümle yüzleş."],
      ["face_death", "Ölümle yüzleş", "heart", "Ölümün eşiğindeyken.", "Ölüm seni geri çevirir.", "Ölüm geri dönmen için bir bedel ister: bir yemin et ya da öl.", "Ölürsün."],
      ["endure_stress", "Strese katlan", "spirit heart", "Ruhsal sarsıntı yaşadığında: ruhu azalt, sonra Ruh ya da Yürek'in yüksek olanıyla at.", "Kendini toplarsın: +1 ruh ya da +1 momentum.", "Devam edersin.", "−1 momentum. Ruh 0 ise sarsılmış ya da yozlaşmış ol, ya da ıssızlıkla yüzleş."],
      ["face_desolation", "Issızlıkla yüzleş", "heart", "Umutsuzluğun eşiğindeyken.", "Bir kıvılcım seni kurtarır.", "Gördüğün bir korku seni sarsar: bir yemin et ya da teslim ol.", "Kendini kaybedersin; hikâyen burada biter."]]],
    ["Yemin", [
      ["swear_vow", "Demir yemin et", "heart", "Demir bir yemin ettiğinde. Yemini ve rütbesini aşağıya yaz.", "Yolun açık: +2 momentum.", "Ne yapacağını biliyorsun ama önünde engel var: +1 momentum.", "Önünde büyük bir engel var; −2 momentum."],
      ["fulfill_vow", "Yemini tamamla (ilerleme)", "progress", "Yemininin hedefine ulaştığında. Yemin ilerleme puanıyla atılır.", "Yemin tamamlanır; rütbeye göre deneyim al.", "Yemin tamamlanır ama işler sandığın gibi değil; deneyimin bir rütbe azdır ya da yeni bir yemin gerekir.", "Yemin başarısız; işler korkunç biçimde değişti."]]],
  ];
  const IS_MOVE = Object.fromEntries(IS_MOVES.flatMap(([, l]) => l.map(m => [m[0], m])));
  const IS_ODDS = [["almost", "Neredeyse kesin", 11], ["likely", "Muhtemel", 26], ["fifty", "Yarı yarıya", 51], ["unlikely", "Pek sanmam", 76], ["small", "Küçük ihtimal", 91]];
  const IS_ACTION = ["Entrika kur", "Çatış", "Zayıflat", "Başlat", "Yarat", "Ant iç", "Öç al", "Nöbet tut", "Yen", "Denetle", "Kır", "Göze al", "Teslim ol", "Gözden geçir", "Baskın yap", "Sıyrıl", "Saldır", "Savuştur", "Tehdit et", "Hücum et",
    "Ayrıl", "Muhafaza et", "Yönlendir", "Kaldır", "Ortadan kaldır", "Geri çekil", "Terk et", "Soruştur", "Elde tut", "Odaklan", "Açığa çıkar", "Gedik aç", "Yardım et", "Sahip çık", "Bocala", "Bastır", "Avla", "Paylaş", "Yok et", "Kaçın",
    "Reddet", "Talep et", "Keşfet", "Takviye et", "Ele geçir", "Yas tut", "İfşa et", "Topla", "Karşı gel", "Dönüştür", "Sebat et", "Hizmet et", "Başla", "Harekete geç", "Koordine et", "Diren", "Bekle", "Hayran bırak", "Al", "Karşı çık",
    "Yakala", "Ez geç", "Meydan oku", "Edin", "Koru", "Bitir", "Güçlendir", "Onar", "İlerle", "Buyur", "Geri çevir", "Bul", "Teslim et", "Gizle", "Tahkim et", "İhanet et", "Güvenceye al", "Var", "Etkile", "Değiştir",
    "Savun", "Tartış", "Destek ol", "Peşine düş", "İnşa et", "Yerini bul", "Katlan", "Serbest bırak", "Kaybet", "Azalt", "Tırmandır", "Dikkat dağıt", "Yolculuk et", "Eşlik et", "Öğren", "İletişim kur", "Yola çık", "Ara", "Atıl", "Çağır"];
  const IS_THEME = ["Risk", "Yetenek", "Bedel", "Müttefik", "Çarpışma", "Güvenlik", "Hayatta kalma", "Silah", "Yara", "Sığınak", "Önder", "Korku", "Zaman", "Görev", "Sır", "Masumiyet", "Şan", "Yön", "Ölüm", "Onur",
    "Emek", "Çözüm", "Alet", "Denge", "Aşk", "Engel", "Yaratım", "Çürüme", "Ticaret", "Bağ", "Umut", "Batıl inanç", "Barış", "Aldatmaca", "Tarih", "Dünya", "Yemin", "Koruma", "Doğa", "Görüş",
    "Yük", "İntikam", "Fırsat", "Hizip", "Tehlike", "Yozlaşma", "Özgürlük", "Borç", "Nefret", "Mülk", "Yabancı", "Geçit", "Toprak", "Yaratık", "Hastalık", "Üstünlük", "Kan", "Dil", "Söylenti", "Zayıflık",
    "Açgözlülük", "Aile", "Kaynak", "Yapı", "Düş", "Topluluk", "Savaş", "Alamet", "Ödül", "Kader", "İvme", "Güç", "Anı", "Yıkıntı", "Gizemcilik", "Rakip", "Sorun", "Fikir", "Kısas", "Sağlık",
    "Yoldaşlık", "Düşman", "Din", "Ruh", "Ün", "Issızlık", "Kuvvet", "Bilgi", "Gerçek", "Arayış", "Gurur", "Kayıp", "Yasa", "Yol", "Uyarı", "İlişki", "Servet", "Yuva", "Strateji", "Erzak"];
  const IS_PRICE = [[1, 2, "Yeniden at ve sonucu daha da kötüleştir. Bu sonuç bir daha gelirse arayışının yönünü değiştiren korkunç bir şey olur."],
    [3, 5, "Güvendiğin bir kişi ya da topluluk sana olan inancını yitirir ya da sana karşı davranır."], [6, 9, "Değer verdiğin bir kişi ya da topluluk tehlikeye düşer."],
    [10, 16, "Bir şeyden ya da birinden ayrı düşersin."], [17, 23, "Eyleminin beklenmedik bir etkisi olur."], [24, 32, "Değerli bir şey kaybolur ya da yok olur."],
    [33, 41, "Mevcut durum kötüleşir."], [42, 50, "Yeni bir tehlike ya da düşman ortaya çıkar."], [51, 59, "Gecikmeye yol açar ya da seni dezavantajlı duruma düşürür."],
    [60, 68, "Zarar verir."], [69, 76, "Strese sokar."], [77, 85, "Şaşırtıcı bir gelişme arayışını karmaşıklaştırır."], [86, 90, "Kaynakları boşa harcar."],
    [91, 94, "Seni iyi niyetine aykırı davranmaya zorlar."], [95, 98, "Bir dost, yoldaş ya da müttefik tehlikeye düşer (yalnızsan sen)."],
    [99, 100, "Bu tabloda iki kez daha at; ikisi de olur. Aynı sonuç gelirse daha da kötüleştir."]];
  const isDebN = c => IS_DEB.filter(([k]) => c.deb?.[k]).length;
  const isMomMax = c => 10 - isDebN(c);
  const isMomReset = c => Math.max(0, 2 - isDebN(c));
  const isScore = ticks => Math.min(10, Math.floor((+ticks || 0) / 4));
  function isNew() {
    return { id: uid("c"), name: "Yeni Yeminli", player: "", look: "", edge: 1, heart: 2, iron: 3, shadow: 1, wits: 2, health: 5, spirit: 5, supply: 5, momentum: 2, deb: {},
      vows: [{ name: "Arka plan yemini: ", rank: "epic", ticks: 0 }], bonds: 0, xp: 0, xpSpent: 0, assets: "", gear: "", notes: "", hp: 5, hpMax: 5 };
  }
  // Eylem zarı: d6 + değer + ek (en çok 10) iki d10 meydan okuma zarına karşı. Negatif momentum eylem zarına eşitse eylem zarı sayılmaz.
  function isAction(stat, adds, momentum, dice) {
    const [a, c1, c2] = dice || [rnd(6), rnd(10), rnd(10)];
    const cancel = momentum < 0 && a === -momentum, score = Math.min(10, (cancel ? 0 : a) + stat + adds);
    const beats = (score > c1) + (score > c2), band = beats === 2 ? "strong" : beats === 1 ? "weak" : "miss";
    const mb = (momentum > c1) + (momentum > c2), burn = momentum > 0 && mb > beats ? (mb === 2 ? "strong" : "weak") : null;
    return { a, c1, c2, score, cancel, band, match: c1 === c2, burn };
  }
  function isProgress(ticks, dice) {
    const [c1, c2] = dice || [rnd(10), rnd(10)], score = isScore(ticks), beats = (score > c1) + (score > c2);
    return { c1, c2, score, band: beats === 2 ? "strong" : beats === 1 ? "weak" : "miss", match: c1 === c2 };
  }
  const IS_BAND = { strong: "Güçlü vuruş", weak: "Zayıf vuruş", miss: "Iska" };
  function isRollMove(c, key, stat) {
    const m = IS_MOVE[key]; const adds = +S.isAdds || 0;
    const val = +c[stat] || 0, res = isAction(val, adds, +c.momentum || 0), out = { strong: m[4], weak: m[5], miss: m[6] }[res.band];
    log(`${who(c)}${m[1]} (${IS_SN[stat]})`, `d6+${val}${adds ? "+" + adds : ""} / 2d10`, res.score,
      `Eylem ${res.a}${res.cancel ? " (negatif momentum siler)" : ""} → ${res.score} · meydan okuma [${res.c1}, ${res.c2}] → ${IS_BAND[res.band]}${res.match ? " · EŞLEŞME: beklenmedik bir gelişme" : ""}. ${out}${res.burn ? ` · Momentumu yakarsan: ${IS_BAND[res.burn]}` : ""}`);
    if (adds) S.isAdds = 0;
    S.isLast = res.burn ? { cid: c.id } : null; render();
  }
  function isRollProgress(c, label, ticks, m) {
    const res = isProgress(ticks), out = m ? { strong: m[4], weak: m[5], miss: m[6] }[res.band] : "";
    log(`${who(c)}${label}`, "ilerleme / 2d10", res.score, `İlerleme ${res.score} · meydan okuma [${res.c1}, ${res.c2}] → ${IS_BAND[res.band]}${res.match ? " · EŞLEŞME" : ""}${out ? ". " + out : ""}`);
  }
  const isTrack = (ticks, act, lab, extra) => `<span class="is-prog" aria-label="${esc(lab)}">${Array.from({ length: 10 }, (_, j) => { const t = Math.max(0, Math.min(4, (+ticks || 0) - j * 4));
    return `<button type="button" class="is-box t${t}" data-act="${act}" data-j="${j}" ${extra} aria-label="${esc(lab)} kutu ${j + 1}: ${t}/4"></button>`; }).join("")}</span>`;
  function isSheet(c) {
    const mom = +c.momentum || 0, mmax = isMomMax(c);
    return `<div class="sheet hf is">
  <div class="panel"><input class="cname" data-k="name" value="${esc(c.name)}" aria-label="Ad">
    <div class="idrow hf-id"><label><span class="lbl">Oyuncu</span>${I(c, "player")}</label><label><span class="lbl">Görünüş</span>${I(c, "look", "örn. Kurt postu pelerin, yorgun gözler")}</label></div>
    <div class="chips" style="margin-top:8px"><button class="btn sm" data-act="is-guide">Nasıl oynanır?</button><button class="btn sm" data-act="is-oracle" data-o="at">Kehanet: eylem + tema</button><button class="btn sm" data-act="is-oracle" data-o="price">Bedeli öde</button></div></div>
  <div class="hf-abil">${IS_STATS.map(([k, n, d]) => `<div class="hf-ab"><button class="mw-rb" data-act="is-stat" data-s="${k}" title="d6+${esc(n)} at">${sgnN(+c[k] || 0)}</button><div><b>${n}</b><small>${esc(d)}</small></div>
      <label><span class="lbl">Değer</span><input class="f num score" type="number" min="0" max="4" data-k="${k}" value="${+c[k] || 0}" aria-label="${n}"></label></div>`).join("")}</div>
  <div class="cols hf-cols">
    <div class="panel"><h3>Göstergeler</h3>
      ${IS_METERS.map(([k, n]) => `<div class="hf-row"><b>${n}</b>${boxes(+c[k] || 0, 5, "is-meter", n, `data-m="${k}"`)}<span class="num">${+c[k] || 0}/5</span></div>`).join("")}
      <div class="hf-row"><b>Momentum</b><button class="btn sm" data-act="is-mom" data-d="-1" aria-label="Momentum azalt">−</button><b class="num is-mom">${sgnN(mom)}</b><button class="btn sm" data-act="is-mom" data-d="1" aria-label="Momentum artır">+</button>
        <small>en çok ${sgnN(mmax)}, sıfırlama ${sgnN(isMomReset(c))}</small><button class="btn sm" data-act="is-burn">Momentumu yak</button></div>
      <p class="hint">Momentum −6 ile en çok değer arasındadır. Yakınca o anki momentum eylem puanının yerine geçer, sonra sıfırlama değerine döner. Her olumsuz durum en çok değeri 1 azaltır.</p></div>
    <div class="panel"><h3>Olumsuz durumlar</h3><div class="hf-checks">${IS_DEB.map(([k, n]) => `<label class="toggle"><input type="checkbox" data-k="deb.${k}" ${c.deb?.[k] ? "checked" : ""}> ${n}</label>`).join("")}</div>
      <p class="hint">Yaralı ya da sarsılmışken sağlık ya da ruh artmaz; hazırlıksızken erzak artmaz.</p></div>
  </div>
  <div class="panel"><h3>Yeminler <span class="sp"></span><button class="btn sm" data-act="is-addvow">+ Yemin</button></h3>
    ${(c.vows || []).map((v, i) => `<div class="is-vow"><input class="f" data-k="vows.${i}.name" value="${esc(v.name)}" placeholder="Ne için yemin ettin?" aria-label="Yemin">
      ${SEL(c, `vows.${i}.rank`, IS_RANK.map(([k, n]) => [k, n]))}${isTrack(v.ticks, "is-vtick", "Yemin ilerlemesi", `data-i="${i}"`)}
      <span class="is-vbtn"><button class="btn sm" data-act="is-mark" data-i="${i}" title="Rütbeye göre ilerleme işaretle">İlerle</button><button class="btn sm pri" data-act="is-fulfill" data-i="${i}">Tamamla</button><button class="btn sm danger" data-act="is-delvow" data-i="${i}" aria-label="Sil">×</button></span></div>`).join("") || `<p class="hint">Yemin yok.</p>`}
    <p class="hint">İlerleme: sıkıntılı 3 kutu, tehlikeli 2, zorlu 1, aşırı 2 çentik, destansı 1 çentik. Bir kutu dört çentiktir; ilerleme puanı dolu kutu sayısıdır.</p></div>
  <div class="panel"><h3>Hamleler</h3><p class="hint">Bir değerin düğmesine basınca d6 + değer + ek, iki d10'a karşı atılır. Ek eklemek için zar tepsisini kullan.</p>
    ${IS_MOVES.map(([g, list]) => `<h4>${g}</h4><div class="is-moves">${list.map(m => `<div class="is-move"><div><b>${m[1]}</b><small>${esc(m[3])}</small></div><span class="${m[2].split(" ").length > 2 ? "many" : ""}">${m[2] === "progress" ? "" :
      m[2].split(" ").map(s => `<button class="btn sm pri" data-act="is-move" data-m="${m[0]}" data-s="${s}">${IS_SN[s]}</button>`).join("")}</span></div>`).join("")}</div>`).join("")}</div>
  <div class="cols hf-cols">
    <div class="panel"><h3>Bağlar</h3>${isTrack(c.bonds, "is-btick", "Bağlar", "")}<div class="chips" style="margin-top:6px"><button class="btn sm" data-act="is-bond">+1 bağ</button><button class="btn sm" data-act="is-epilogue">Son söz (ilerleme)</button></div></div>
    <div class="panel"><h3>Deneyim</h3><div class="hf-row"><b>Kazanılan</b>${I(c, "xp", "0", "f num", "number")}<b>Harcanan</b>${I(c, "xpSpent", "0", "f num", "number")}</div>
      <p class="hint">Yemin tamamlayınca rütbeye göre deneyim kazanırsın. Yeni bir yetenek 3, var olanı geliştirmek 2 deneyimdir.</p></div>
  </div>
  <div class="two"><div class="panel"><h3>Yetenekler (varlıklar)</h3>${T(c, "assets", "Yol, yoldaş, ritüel ya da hüner: adı ve işaretli yetenekleri")}</div><div class="panel"><h3>Eşyalar</h3>${T(c, "gear")}</div></div>
  <div class="panel"><h3>Notlar</h3>${T(c, "notes")}</div>
  ${credit("Ironsworn uyumlu. Kurallar ve kehanet tabloları Ironsworn'a (Shawn Tomkin, CC BY 4.0) dayanır; tabloların Türkçesi de CC BY 4.0 ile dağıtılır. Bu uygulama Shawn Tomkin ile bağlantılı değildir.")}</div>`;
  }
  function isMonNew() { return { id: uid("mo"), name: "Yeni düşman", meta: "Rütbe · tür", rank: "dangerous", ticks: 0, features: "", drives: "", tactics: "", notes: "", hp: 1, hpMax: 1, size: 1 }; }
  function isStat(mo) {
    return `<article class="stat hf-stat">
    <input class="stname" data-mo="name" value="${esc(mo.name)}" aria-label="Ad"><input class="stmeta" data-mo="meta" value="${esc(mo.meta)}" placeholder="Tür" aria-label="Tür"><hr>
    <div class="strow"><b>Rütbe</b>${SEL(mo, "rank", IS_RANK.map(([k, n]) => [k, n]), "data-mo")}</div>
    <div class="strow"><b>İlerleme</b>${isTrack(mo.ticks, "is-mtick", "Düşman ilerlemesi", "")}</div>
    <div class="chips"><button class="btn sm" data-act="is-mmark">Vuruş: ilerle</button><button class="btn sm pri" data-act="is-mend">Dövüşü bitir</button></div>
    <h4>Özellikler</h4>${T(mo, "features", "Nasıl görünür, neyi vardır?", "data-mo", 2)}
    <h4>Dürtüler</h4>${T(mo, "drives", "Ne ister?", "data-mo", 2)}
    <h4>Taktikler</h4>${T(mo, "tactics", "Nasıl dövüşür?", "data-mo", 2)}
    <h4>Notlar</h4>${T(mo, "notes", "", "data-mo")}
    ${monFoot(`<button class="btn" data-act="is-oracle" data-o="odds" data-k="fifty">Kehanete sor</button>`)}</article>`;
  }
  const rankStep = r => IS_RANK.find(x => x[0] === r)?.[2] || 8;
  function isOracle(kind, odds) {
    if (kind === "at") { const a = d100(), t = d100(); log("Kehanet · eylem + tema", "2×d100", a, `${a}: ${IS_ACTION[a - 1]} · ${t}: ${IS_THEME[t - 1]}`); return; }
    if (kind === "price") { const r = d100(); log("Kehanet · bedeli öde", "d100", r, fromTable(IS_PRICE, r)); return; }
    const o = IS_ODDS.find(x => x[0] === odds) || IS_ODDS[2], r = d100(), yes = r >= o[2], ex = r % 11 === 0;
    log(`Kehanete sor · ${o[1]}`, "d100", r, `${yes ? "Evet" : "Hayır"}${ex ? " · çift sayı: aşırı bir sonuç ya da ilginç bir dönemeç" : ""}`);
  }
  function isActionH(a, b, e, c, mo) {
    if (!a || !a.startsWith("is-")) return false;
    switch (a) {
      case "is-stat": isRollMove(c, "battle", b.dataset.s); return true;
      case "is-move": isRollMove(c, b.dataset.m, b.dataset.s); return true;
      case "is-meter": { const k = b.dataset.m; c[k] = toggleN(c, k, +b.dataset.j); if (k === "health") c.hp = c[k]; save1(c, [k, "hp"]); return true; }
      case "is-mom": { c.momentum = Math.max(-6, Math.min(isMomMax(c), (+c.momentum || 0) + +b.dataset.d)); save1(c, ["momentum"]); return true; }
      case "is-burn": { const m = +c.momentum || 0; log(`${who(c)}Momentumu yakar`, "", m, `Momentum ${sgnN(m)} eylem puanının yerine geçer; momentum ${sgnN(isMomReset(c))} olur.`); c.momentum = isMomReset(c); save1(c, ["momentum"]); return true; }
      case "is-addvow": (c.vows = c.vows || []).push({ name: "", rank: "dangerous", ticks: 0 }); save1(c, ["vows"]); return true;
      case "is-delvow": c.vows.splice(+b.dataset.i, 1); save1(c, ["vows"]); return true;
      case "is-vtick": { const v = c.vows[+b.dataset.i], j = +b.dataset.j, t = +v.ticks || 0; v.ticks = t >= (j + 1) * 4 ? j * 4 : (j + 1) * 4; save1(c, ["vows"]); return true; }
      case "is-mark": { const v = c.vows[+b.dataset.i]; v.ticks = Math.min(40, (+v.ticks || 0) + rankStep(v.rank)); save1(c, ["vows"]); return true; }
      case "is-fulfill": { const v = c.vows[+b.dataset.i]; isRollProgress(c, `Yemini tamamla: ${v.name || "yemin"}`, v.ticks, IS_MOVE.fulfill_vow); return true; }
      case "is-btick": { const j = +b.dataset.j, t = +c.bonds || 0; c.bonds = t >= (j + 1) * 4 ? j * 4 : (j + 1) * 4; save1(c, ["bonds"]); return true; }
      case "is-bond": c.bonds = Math.min(40, (+c.bonds || 0) + 1); save1(c, ["bonds"]); return true;
      case "is-epilogue": isRollProgress(c, "Son sözünü yaz", c.bonds, ["", "", "", "", "Huzur bulursun; hayatın anlam kazanır.", "Huzur bulursun ama bir şey eksik kalır.", "Yalnızlık ya da pişmanlık seni bekler."]); return true;
      case "is-mtick": { const j = +b.dataset.j, t = +mo.ticks || 0; mo.ticks = t >= (j + 1) * 4 ? j * 4 : (j + 1) * 4; saveMo(mo, ["ticks"]); return true; }
      case "is-mmark": mo.ticks = Math.min(40, (+mo.ticks || 0) + rankStep(mo.rank)); saveMo(mo, ["ticks"]); return true;
      case "is-mend": isRollProgress(cur() && canEditChar(cur()) ? cur() : null, `Dövüşü bitir: ${mo.name}`, mo.ticks, IS_MOVE.end_fight); return true;
      case "is-oracle": isOracle(b.dataset.o, b.dataset.k); return true;
      case "is-guide": isGuide(); return true;
    }
    return false;
  }
  function isTray(on) {
    const adds = +S.isAdds || 0;
    trayHost("isTray", on, `<div class="seg seg5" role="group" aria-label="Ek">${[0, 1, 2, 3].map(v => `<button data-isadd="${v}" aria-pressed="${adds === v}">${v ? "+" + v : "±0"}</button>`).join("")}</div>
      <div class="exprrow">${IS_ODDS.map(([k, n]) => `<button class="btn sm" data-isodds="${k}" title="Kehanete sor: ${n}">${n}</button>`).join("")}</div>
      <div class="exprrow"><button class="btn sm" data-isor="at">Eylem + tema</button><button class="btn sm" data-isor="price">Bedeli öde</button><button class="btn sm" data-isch="1">Meydan okuma zarları</button></div>
      <p class="hint" style="margin:-4px 0 10px">Ek bir sonraki hamleye eklenir. Kehanet: olasılığı seç, d100 atılır. Çift sayı (11, 22…) aşırı bir sonuç ya da dönemeç demektir.</p>`);
  }
  function isGuide() {
    guideBox("isGuide", "Demir Yemin nasıl oynanır?", `<p>Karanlık, sert bir dünyada demir yeminler eden kahramanları oynarsınız. Tek başına, bir dostla ya da bir grupla oynanabilir; yönetici şart değildir, kehanet tabloları sorulara cevap verir.</p>
      <ol class="zw-list"><li><b>Hamle:</b> Kurgu bir hamlenin tetiğine uyunca o hamleyi yap. d6 + değer + ek atılır, iki d10'a karşılaştırılır.</li>
      <li><b>Sonuç:</b> İkisini de geçersen güçlü vuruş, birini geçersen zayıf vuruş, hiçbirini geçemezsen ıska. Eşit olmak geçmek sayılmaz. İki d10 aynı gelirse beklenmedik bir şey olur.</li>
      <li><b>Momentum:</b> Hamlelerden momentum kazanır ya da kaybedersin. Momentumun meydan okuma zarlarını geçiyorsa onu yakıp sonucu iyileştirebilirsin.</li>
      <li><b>Yeminler:</b> Bir yemin edip rütbesini seç. İlerledikçe kutuları doldur. Hazır olunca ilerleme puanıyla (dolu kutular) yemini tamamla.</li>
      <li><b>Kehanet:</b> Yanıtını bilmediğin bir soruyu olasılığıyla birlikte sor ya da eylem + tema atıp ilham al.</li>
      <li><b>Bedel:</b> Bir ıskada ne olacağını bilmiyorsan Bedeli öde tablosunu at.</li></ol>`);
  }

  /* =====================================================================
     PbtA ZİNDAN (Dungeon World uyumlu, CC BY 3.0)
     ===================================================================== */
  const DW_STATS = [["str", "GÜÇ", "weak", "Zayıf"], ["dex", "ÇEV", "shaky", "Titrek"], ["con", "DAY", "sick", "Hasta"], ["int", "ZEK", "stunned", "Sersem"], ["wis", "BİL", "confused", "Şaşkın"], ["cha", "KAR", "scarred", "Yaralı yüz"]];
  const DW_SN = Object.fromEntries(DW_STATS.map(([k, n]) => [k, n]));
  // [anahtar, ad, hasar zarı, temel KK, temel yük]
  const DW_CLASS = [["bard", "Ozan", 6, 6, 9], ["cleric", "Rahip", 6, 8, 10], ["druid", "Doğa büyücüsü", 6, 6, 6], ["fighter", "Savaşçı", 10, 10, 12], ["paladin", "Kutsal şövalye", 10, 10, 12],
    ["ranger", "İz sürücü", 8, 8, 11], ["thief", "Hırsız", 8, 6, 9], ["wizard", "Büyücü", 4, 4, 7]];
  const DW_ALIGN = [["good", "İyi"], ["lawful", "Yasalı"], ["neutral", "Yansız"], ["chaotic", "Kaotik"], ["evil", "Kötü"]];
  const dwMod = s => (s <= 3 ? -3 : s <= 5 ? -2 : s <= 8 ? -1 : s <= 12 ? 0 : s <= 15 ? 1 : s <= 17 ? 2 : 3);
  const dwStatMod = (c, k) => dwMod(+c[k] || 0) - (c.deb?.[DW_STATS.find(x => x[0] === k)[2]] ? 1 : 0);
  const dwClass = c => DW_CLASS.find(x => x[0] === c.cls) || DW_CLASS[3];
  // [anahtar, ad, değer, tetik, 10+, 7-9]. 6- her zaman: GM bir hamle yapar, sen 1 deneyim alırsın.
  const DW_MOVES = [
    ["hack", "Vur ve kır", "str", "Yakın dövüşte bir düşmana saldırdığında.", "Hasarını verirsin ve karşı saldırıdan kaçınırsın; ya da +1d6 hasar verip karşı saldırıya açık kalırsın.", "Hasarını verirsin, düşman da sana saldırır."],
    ["volley", "Ok yağdır", "dex", "Uzaktan nişan alıp ateş ettiğinde.", "İsabet: hasarını verirsin.", "Hasar verirsin ama birini seç: tehlikeye girersin, cephanen azalır (−1 cephane) ya da daha az hasar (−1d6)."],
    ["defy", "Tehlikeye meydan oku", "", "Bir tehlikeyi göğüslediğinde ya da bir felaketi atlatmaya çalıştığında. Nasıl yaptığına göre değeri seç.", "Başarırsın, tehdit gerçekleşmez.", "Başarırsın ama tökezlersin: GM sana daha kötü bir sonuç, zor bir seçim ya da bedel sunar."],
    ["defend", "Koru", "con", "Bir kişiyi, eşyayı ya da yeri saldırıya karşı koruduğunda.", "3 tut. Korurken 1 harcayarak: saldırıyı kendine yönelt, hasarı yarıya indir, saldırganı açıkta bırak (+1 sonraki) ya da hasar ver.", "1 tut."],
    ["lore", "Bilgi dök", "int", "Biriktirdiğin bilgilere başvurduğunda.", "GM ilginç ve işe yarar bir şey söyler.", "GM yalnızca ilginç bir şey söyler; işe yarar hâle getirmek sana kalır."],
    ["discern", "Gerçeği sez", "wis", "Bir durumu ya da kişiyi dikkatle incelediğinde.", "GM'ye 3 soru sor: Az önce ne oldu? Ne olmak üzere? Neye dikkat etmeliyim? İşime yarayacak ne var? Burada asıl kim yetkili? Burada göründüğü gibi olmayan ne?", "1 soru sor. Cevaba göre davranınca +1 sonraki."],
    ["parley", "Pazarlık", "cha", "Elinde bir koz varken birini bir şeye ikna etmeye çalıştığında.", "İstediğini yapar, yeter ki sözünü tut.", "İstediğini yapar ama önce somut bir güvence ister."],
    ["aid", "Yardım et ya da engelle", "bond", "Başka birinin zarına yardım ettiğinde ya da onu engellediğinde. O kişiyle bağın kadar eklenir.", "Onun zarına +1 ya da −2.", "Yine +1 ya da −2, ama sen de bir tehlikeye, bedele ya da karşı saldırıya açık kalırsın."],
    ["camp", "Nöbet tut", "wis", "Kampta nöbet tutarken bir şey yaklaşırsa.", "Uyarıyı verirsin ve kamp hazırlıklıdır: herkes +1 sonraki alır.", "Son anda fark edersin; kamp uyanır ama hazırlıksızdır."],
    ["journey", "Tehlikeli yolculuk", "wis", "Tehlikeli bir yoldan geçerken (yol gösterici BİL ile).", "Yolculuk kısalır ve tehlikeler önceden görülür.", "Yolculuk planlandığı gibi geçer."],
    ["carouse", "Eğlen", "cha", "Bir kasabaya dönüp parasını eğlenceye harcadığında (100 altın başına +1).", "Üç seç: bir yararlı kişiyle tanışırsın, bir fırsat duyarsın, bilgi edinirsin, başına bir dert açılmaz.", "Bir seç."],
    ["last", "Son nefes", "none", "KK 0'a düştüğünde; ölüm seni ziyaret eder (değer eklenmez).", "Ölüm seni geri gönderir; toparlanırsın.", "Ölüm bir pazarlık önerir: kabul edersen dönersin, etmezsen ölürsün."],
  ];
  const DW_MOVE = Object.fromEntries(DW_MOVES.map(m => [m[0], m]));
  function dwNew() {
    return { id: uid("c"), name: "Yeni Kahraman", player: "", cls: "fighter", race: "", align: "good", look: "", level: 1, xp: 0, str: 16, dex: 13, con: 15, int: 8, wis: 12, cha: 9,
      deb: {}, hp: 25, hpMax: 25, armor: 0, coin: 0, load: 0, bonds: [{ who: "", txt: "", v: 0 }], gear: "", moves: "", notes: "" };
  }
  const dwHpMax = c => dwClass(c)[3] + (+c.con || 0);
  const dwLoadMax = c => dwClass(c)[4] + dwStatMod(c, "str");
  // Sonuç: 2d6 + değer. 10+ tam başarı, 7-9 bedelli başarı, 6- GM hamlesi ve 1 deneyim.
  function dwRoll(mod, dice) { const [a, b] = dice || [rnd(6), rnd(6)], t = a + b + mod; return { a, b, t, band: t >= 10 ? "full" : t >= 7 ? "partial" : "miss" }; }
  const DW_BAND = { full: "10+ tam başarı", partial: "7-9 bedelli başarı", miss: "6- ıska: GM bir hamle yapar, 1 deneyim al" };
  function dwRollMove(c, key, stat) {
    const m = DW_MOVE[key], fwd = +S.dwFwd || 0;
    let mod = 0, lab = "";
    if (stat === "bond") { mod = +S.dwBond || 0; lab = "bağ"; }
    else if (stat && stat !== "none") { mod = dwStatMod(c, stat); lab = DW_SN[stat]; }
    const res = dwRoll(mod + fwd), out = res.band === "full" ? m[4] : res.band === "partial" ? m[5] : "";
    log(`${who(c)}${m[1]}${lab ? " (" + lab + ")" : ""}`, `2d6${sgnN(mod)}${fwd ? sgnN(fwd) : ""}`, res.t, `[${res.a}, ${res.b}] → ${DW_BAND[res.band]}${out ? ". " + out : ""}`);
    if (res.band === "miss" && canEditChar(c)) { c.xp = (+c.xp || 0) + 1; save1(c, ["xp"]); }
    if (fwd) { S.dwFwd = 0; render(); }
  }
  function dwSheet(c) {
    const k = dwClass(c), hpm = dwHpMax(c), lm = dwLoadMax(c), need = (+c.level || 1) + 7;
    return `<div class="sheet hf dw">
  <div class="panel"><input class="cname" data-k="name" value="${esc(c.name)}" aria-label="Ad">
    <div class="idrow hf-id"><label><span class="lbl">Sınıf</span>${SEL(c, "cls", DW_CLASS.map(x => [x[0], x[1]]))}</label><label><span class="lbl">Halk</span>${I(c, "race", "örn. İnsan, Cüce, Elf, Buçukluk")}</label>
      <label><span class="lbl">Tutum</span>${SEL(c, "align", DW_ALIGN)}</label><label><span class="lbl">Oyuncu</span>${I(c, "player")}</label>
      <label><span class="lbl">Seviye</span>${I(c, "level", "1", "f num", "number")}</label><label><span class="lbl">Deneyim (${need} gerekir)</span>${I(c, "xp", "0", "f num", "number")}</label></div>
    <label class="hf-look"><span class="lbl">Görünüş</span>${I(c, "look", "örn. Delici gözler, yamalı zırh, ince yapılı")}</label>
    <div class="chips" style="margin-top:8px"><button class="btn sm" data-act="dw-guide">Nasıl oynanır?</button>${+c.xp >= need ? `<button class="btn sm pri" data-act="dw-level">Seviye atla</button>` : ""}</div></div>
  <div class="hf-abil">${DW_STATS.map(([s, n, dk, dn]) => { const m = dwStatMod(c, s); return `<div class="hf-ab"><button class="mw-rb" data-act="dw-stat" data-s="${s}" title="2d6${sgnN(m)}">${sgnN(m)}</button><div><b>${n}</b><small>${c.deb?.[dk] ? dn + ": −1" : ""}</small></div>
      <label><span class="lbl">Değer</span><input class="f num score" type="number" min="1" max="18" data-k="${s}" value="${+c[s] || 0}" aria-label="${n}"><label class="toggle"><input type="checkbox" data-k="deb.${dk}" ${c.deb?.[dk] ? "checked" : ""}> ${dn}</label></label></div>`; }).join("")}</div>
  <p class="hint">Başlangıç değerleri: 16, 15, 13, 12, 9, 8 sayılarını istediğin değere dağıt. Olumsuz durum o değerin düzeltmesini 1 azaltır.</p>
  <div class="cols hf-cols">
    <div class="panel"><h3>Can ve zırh</h3><div class="hf-row"><b>KK</b>${I(c, "hp", "0", "f num", "number")}<span>/ ${hpm}</span><small>(${k[3]} + DAY değeri)</small></div>
      <div class="hf-row"><b>Zırh</b>${I(c, "armor", "0", "f num", "number")}<b>Hasar</b><button class="btn sm pri" data-act="dw-dmg">d${k[2]}</button></div>
      <div class="hf-row"><b>Hasar al</b><input class="f num" type="number" id="dwHurt" value="4" aria-label="Gelen hasar" style="width:70px"><button class="btn sm" data-act="dw-hurt">Zırh düşülsün</button></div></div>
    <div class="panel"><h3>Yük ve para</h3><div class="hf-row"><b>Yük</b>${I(c, "load", "0", "f num", "number")}<span>/ ${lm}</span><small>${+c.load > lm + 2 ? "çok yüklü: her hamleye −1" : +c.load > lm ? "yüklü: −1 sonraki" : ""}</small></div>
      <div class="hf-row"><b>Altın</b>${I(c, "coin", "0", "f num", "number")}</div>${T(c, "gear", "Eşyalar ve yükleri (örn. Kılıç, 1 yük)")}</div>
  </div>
  <div class="panel"><h3>Hamleler</h3><p class="hint">Kurgu bir hamleyi tetikleyince 2d6 + değer at: 10+ tam başarı, 7-9 bedelli başarı, 6- ıskada GM hamle yapar ve 1 deneyim alırsın (kendiliğinden yazılır).</p>
    <div class="is-moves">${DW_MOVES.map(m => `<div class="is-move"><div><b>${m[1]}</b><small>${esc(m[3])}</small></div><span class="${m[2] === "" ? "many" : ""}">${m[2] === "" ? DW_STATS.map(([s, n]) => `<button class="btn sm pri" data-act="dw-move" data-m="${m[0]}" data-s="${s}">${n}</button>`).join("")
      : `<button class="btn sm pri" data-act="dw-move" data-m="${m[0]}" data-s="${m[2]}">${m[2] === "bond" ? "Bağ" : m[2] === "none" ? "At" : DW_SN[m[2]]}</button>`}</span></div>`).join("")}</div></div>
  <div class="panel"><h3>Bağlar <span class="sp"></span><button class="btn sm" data-act="dw-addbond">+ Bağ</button></h3>
    ${(c.bonds || []).map((b, i) => `<div class="dw-bond">${I(c, `bonds.${i}.who`, "Kiminle?")}${I(c, `bonds.${i}.txt`, "örn. ... bana hayatını borçlu.")}<input class="f num" type="number" data-k="bonds.${i}.v" value="${+b.v || 0}" aria-label="Bağ değeri"><button class="btn sm danger" data-act="dw-delbond" data-i="${i}" aria-label="Sil">×</button></div>`).join("") || `<p class="hint">Bağ yok.</p>`}</div>
  <div class="two"><div class="panel"><h3>Sınıf hamleleri</h3>${T(c, "moves", "Sınıfından seçtiğin hamleler ve büyüler")}</div><div class="panel"><h3>Notlar</h3>${T(c, "notes")}</div></div>
  ${credit("Dungeon World uyumlu. Kurallar Dungeon World'e (Sage LaTorra ve Adam Koebel, CC BY 3.0) dayanır; yazarlarıyla bağlantılı değildir.")}</div>`;
  }
  function dwMonNew() { return { id: uid("mo"), name: "Yeni yaratık", meta: "Grup · küçük · istifçi", hp: 6, hpMax: 6, armor: 0, dmg: "d6", tags: "", instinct: "", mmoves: "", notes: "", size: 1 }; }
  function dwStat(mo) {
    return `<article class="stat hf-stat">
    <input class="stname" data-mo="name" value="${esc(mo.name)}" aria-label="Ad"><input class="stmeta" data-mo="meta" value="${esc(mo.meta)}" placeholder="Etiketler (yalnız, grup, sürü, büyük…)" aria-label="Etiketler"><hr>
    <div class="strow"><b>KK</b>${M(mo, "hp", "6", "f num n", "number")}<span>/</span>${M(mo, "hpMax", "6", "f num n", "number")}<b style="min-width:auto">Zırh</b>${M(mo, "armor", "0", "f num n", "number")}</div>
    <div class="strow"><b>Hasar</b>${M(mo, "dmg", "örn. d8+1")}<button class="btn sm pri" data-act="dw-mdmg">At</button></div>
    <div class="strow"><b>Saldırı etiketleri</b>${M(mo, "tags", "örn. yakın, delici 1")}</div>
    <div class="strow"><b>İçgüdü</b>${M(mo, "instinct", "örn. Hazinesini korumak")}</div>
    <h4>Hamleler</h4>${T(mo, "mmoves", "GM'nin bu yaratıkla yapabileceği hamleler", "data-mo")}
    <h4>Notlar</h4>${T(mo, "notes", "", "data-mo")}
    ${monFoot()}</article>`;
  }
  // "d8+1", "2d6", "b[2d6]" (iki zardan yükseği) gibi kısa ifadeleri atar.
  function dwDice(expr) {
    const s = String(expr || "d6").replace(/\s/g, "").toLowerCase(), best = /^b\[/.test(s), w = /^w\[/.test(s), core = s.replace(/^[bw]\[|\]/g, "");
    const m = core.match(/^(\d*)d(\d+)([+-]\d+)?$/); if (!m) return { t: 0, d: [], expr: s };
    const n = +(m[1] || 1), f = +m[2], add = +(m[3] || 0), d = Array.from({ length: n }, () => rnd(f));
    const base = best ? Math.max(...d) : w ? Math.min(...d) : d.reduce((x, y) => x + y, 0);
    return { t: base + add, d, expr: s };
  }
  function dwActionH(a, b, e, c, mo) {
    if (!a || !a.startsWith("dw-")) return false;
    switch (a) {
      case "dw-stat": dwRollMove(c, "defy", b.dataset.s); return true;
      case "dw-move": dwRollMove(c, b.dataset.m, b.dataset.s); return true;
      case "dw-dmg": { const k = dwClass(c), r = rnd(k[2]); log(`${who(c)}Hasar`, `d${k[2]}`, r, `${k[1]} hasar zarı`); return true; }
      case "dw-hurt": { const n = Math.max(0, (+$("#dwHurt")?.value || 0) - (+c.armor || 0)); c.hp = Math.max(0, (+c.hp || 0) - n); save1(c, ["hp"]);
        log(`${who(c)}Hasar alır`, "", n, `zırh ${+c.armor || 0} düşüldü · KK ${c.hp}${c.hp === 0 ? " · Son nefes!" : ""}`); return true; }
      case "dw-level": { c.xp = (+c.xp || 0) - ((+c.level || 1) + 7); c.level = (+c.level || 1) + 1; save1(c, ["xp", "level"]);
        toast("Seviye atladın: bir değeri 1 artır (en çok 18) ve yeni bir sınıf hamlesi seç."); return true; }
      case "dw-addbond": (c.bonds = c.bonds || []).push({ who: "", txt: "", v: 0 }); save1(c, ["bonds"]); return true;
      case "dw-delbond": c.bonds.splice(+b.dataset.i, 1); save1(c, ["bonds"]); return true;
      case "dw-mdmg": { const r = dwDice(mo.dmg); log(`${mo.name} · hasar`, r.expr, r.t, `[${r.d.join(",")}]${mo.tags ? " · " + mo.tags : ""}`, true); return true; }
      case "dw-guide": dwGuide(); return true;
    }
    return false;
  }
  function dwTray(on) {
    const fwd = +S.dwFwd || 0, bond = +S.dwBond || 0;
    trayHost("dwTray", on, `<div class="seg seg5" role="group" aria-label="Sonraki">${[-1, 0, 1, 2].map(v => `<button data-dwfwd="${v}" aria-pressed="${fwd === v}">${v ? sgnN(v) + " sonraki" : "±0"}</button>`).join("")}</div>
      <div class="exprrow"><span class="lbl">Yardımda bağ</span><input class="f num" type="number" id="dwBond" value="${bond}" aria-label="Bağ" style="width:64px"><button class="btn sm" data-dwroll="1">2d6 at</button></div>
      <p class="hint" style="margin:-4px 0 10px">"Sonraki" bir sonraki hamleye eklenir. 10+ tam başarı, 7-9 bedelli başarı, 6- ıska.</p>`);
  }
  function dwGuide() {
    guideBox("dwGuide", "PbtA Zindan nasıl oynanır?", `<p>Klasik zindan macerası, "Apocalypse" tarzı hamlelerle oynanır. Önce kurgu gelir: ne yaptığını anlat, bir hamle tetiklenirse zar at.</p>
      <ol class="zw-list"><li><b>Zar:</b> 2d6 + ilgili değerin düzeltmesi. 10+ tam başarı, 7-9 bedelli başarı, 6- ıska.</li>
      <li><b>GM hamleleri:</b> Iskada ya da oyuncular GM'ye fırsat verince GM bir hamle yapar: hasar verir, kaynak tüketir, kötü bir haber verir, zor bir seçim sunar.</li>
      <li><b>Hasar:</b> Sınıfın hasar zarını at. Düşmanın zırhı düşülür. KK 0 olunca Son nefes hamlesi gelir.</li>
      <li><b>Deneyim:</b> Her ıskada 1 deneyim. Seviye + 7 deneyime ulaşınca seviye atlarsın.</li>
      <li><b>Bağlar:</b> Yoldaşlarınla olan bağın, onlara yardım ederken zara eklenir.</li></ol>`);
  }

  /* =====================================================================
     4dF ASPEKT (Fate Core System, Evil Hat Productions, CC BY 3.0)
     ===================================================================== */
  const FT_SKILLS = [["athletics", "Atletizm"], ["burglary", "Hırsızlık"], ["contacts", "Bağlantılar"], ["crafts", "Zanaat"], ["deceive", "Aldatma"], ["drive", "Sürüş"], ["empathy", "Empati"], ["fight", "Dövüş"], ["investigate", "Soruşturma"],
    ["lore", "İrfan"], ["notice", "Fark etme"], ["physique", "Bünye"], ["provoke", "Kışkırtma"], ["rapport", "Yakınlık"], ["resources", "Varlık"], ["shoot", "Atış"], ["stealth", "Gizlilik"], ["will", "İrade"]];
  const FT_SN = Object.fromEntries(FT_SKILLS);
  const FT_LADDER = { 8: "Efsanevi", 7: "Destansı", 6: "Fevkalade", 5: "Üstün", 4: "Harika", 3: "İyi", 2: "Makul", 1: "Ortalama", 0: "Vasat", "-1": "Zayıf", "-2": "Berbat" };
  const ftLad = n => `${sgnN(n)} ${FT_LADDER[Math.max(-2, Math.min(8, n))]}${n > 8 ? "+" : n < -2 ? "−" : ""}`;
  const FT_ACTS = [["overcome", "Aş"], ["advantage", "Avantaj yarat"], ["attack", "Saldır"], ["defend", "Savun"]];
  const ftBoxes = (c, sk) => { const r = +c.skills?.[sk] || 0; return r >= 3 ? 4 : r >= 1 ? 3 : 2; };
  function ftNew() {
    return { id: uid("c"), name: "Yeni Karakter", player: "", hc: "", trouble: "", asp: ["", "", ""], skills: { athletics: 2, fight: 3, notice: 2, will: 1, physique: 1, rapport: 1 },
      refresh: 3, fp: 3, stunts: "", phys: 0, ment: 0, cons: { mild: "", moderate: "", severe: "" }, notes: "", hp: 3, hpMax: 3 };
  }
  // 4dF: her zar −1, 0 ya da +1.
  function ftRoll(bonus, dice) { const d = dice || Array.from({ length: 4 }, () => rnd(3) - 2), s = d.reduce((x, y) => x + y, 0); return { d, s, t: s + bonus }; }
  const ftFace = d => d.map(x => (x > 0 ? "+" : x < 0 ? "−" : "0")).join(" ");
  function ftOutcome(t, diff) { const sh = t - diff; return sh >= 3 ? `başarı ve üstünlük (${sh} kayma)` : sh > 0 ? `başarı (${sh} kayma)` : sh === 0 ? "berabere: küçük bir bedelle başarı" : `başarısızlık (${sh} kayma)`; }
  function ftRollSkill(c, name, rating) {
    const inv = +S.ftInv || 0, diff = +S.ftDiff || 0, act = FT_ACTS.find(x => x[0] === (S.ftAct || "overcome"))[1], res = ftRoll(rating + inv * 2);
    log(`${who(c)}${name} · ${act}`, `4dF${sgnN(rating)}${inv ? ` +${inv * 2} çağrı` : ""}`, res.t, `[${ftFace(res.d)}] = ${ftLad(res.t)} · zorluk ${ftLad(diff)} → ${ftOutcome(res.t, diff)}`);
    if (inv) { if (c && canEditChar(c) && c.fp !== undefined) { c.fp = Math.max(0, (+c.fp || 0) - inv); save1(c, ["fp"]); } S.ftInv = 0; render(); }
  }
  function ftSheet(c) {
    const pb = ftBoxes(c, "physique"), mb = ftBoxes(c, "will"), rated = [4, 3, 2, 1].map(r => [r, FT_SKILLS.filter(([k]) => (+c.skills?.[k] || 0) === r)]);
    return `<div class="sheet hf ft">
  <div class="panel"><input class="cname" data-k="name" value="${esc(c.name)}" aria-label="Ad">
    <div class="idrow hf-id"><label><span class="lbl">Ana kavram</span>${I(c, "hc", "örn. Kovulmuş saray büyücüsü")}</label><label><span class="lbl">Dert</span>${I(c, "trouble", "örn. Geçmişim peşimi bırakmaz")}</label><label><span class="lbl">Oyuncu</span>${I(c, "player")}</label></div>
    <div class="idrow hf-id" style="margin-top:8px">${[0, 1, 2].map(i => `<label><span class="lbl">Aspekt ${i + 3}</span>${I(c, `asp.${i}`, "Kısa, iki yönlü bir cümle")}</label>`).join("")}</div>
    <div class="chips" style="margin-top:8px"><button class="btn sm" data-act="ft-guide">Nasıl oynanır?</button></div></div>
  <div class="cols hf-cols">
    <div class="panel"><h3>Yetenekler</h3>
      ${rated.map(([r, l]) => `<div class="ft-tier"><b>${ftLad(r)}</b><span>${l.map(([k, n]) => `<button class="btn sm pri" data-act="ft-roll" data-s="${k}">${n}</button>`).join("") || "<small>—</small>"}</span></div>`).join("")}
      <details style="margin-top:8px"><summary>Yetenek değerlerini düzenle</summary><div class="hf-skills" style="margin-top:6px">${FT_SKILLS.map(([k, n]) => `<div class="hf-sk"><span>${n}</span><select class="f" data-k="skills.${k}" data-num="1" aria-label="${n}">${[0, 1, 2, 3, 4, 5].map(v => `<option value="${v}" ${(+c.skills?.[k] || 0) === v ? "selected" : ""}>${v ? "+" + v : "—"}</option>`).join("")}</select></div>`).join("")}</div>
      <p class="hint">Başlangıç piramidi: bir Harika (+4), iki İyi (+3), üç Makul (+2), dört Ortalama (+1). Listede olmayan yetenek Vasat (+0) sayılır.</p></details>
      <div class="chips" style="margin-top:6px"><button class="btn sm" data-act="ft-roll" data-s="">Vasat (+0) at</button></div></div>
    <div class="panel"><h3>Kader puanı</h3><div class="hf-row"><b>Puan</b><button class="btn sm" data-act="ft-fp" data-d="-1" aria-label="Azalt">−</button><b class="num is-mom">${+c.fp || 0}</b><button class="btn sm" data-act="ft-fp" data-d="1" aria-label="Artır">+</button>
      <b>Yenilenme</b>${I(c, "refresh", "3", "f num", "number")}<button class="btn sm" data-act="ft-refresh">Oturum başı</button></div>
      <p class="hint">Bir aspekti çağırmak 1 kader puanıdır: zara +2 ya da yeniden atış. Tepsiden "+2 çağrı" seçersen puan kendiliğinden düşülür. Bir aspektin başına dert açmasını kabul edersen 1 puan kazanırsın.</p>
      <h3>Hünerler</h3>${T(c, "stunts", "örn. Kılıç ustası: Dövüş ile savunurken +2.")}</div>
  </div>
  <div class="cols hf-cols">
    <div class="panel"><h3>Stres</h3><div class="hf-row"><b>Fiziksel</b>${boxes(+c.phys || 0, pb, "ft-st", "Fiziksel stres", 'data-t="phys"')}</div><div class="hf-row"><b>Zihinsel</b>${boxes(+c.ment || 0, mb, "ft-st", "Zihinsel stres", 'data-t="ment"')}</div>
      <p class="hint">Bünye ve İrade stres kutularını belirler (+1 ya da +2: 3 kutu, +3 ve üzeri: 4 kutu). Sahne sonunda stres temizlenir.</p></div>
    <div class="panel"><h3>Sonuçlar</h3>
      <div class="hf-harm"><b>2</b>${I(c, "cons.mild", "Hafif (örn. Morarmış kol)")}<small>bir sahne</small></div>
      <div class="hf-harm"><b>4</b>${I(c, "cons.moderate", "Orta")}<small>bir oturum</small></div>
      <div class="hf-harm"><b>6</b>${I(c, "cons.severe", "Ağır")}<small>bir senaryo</small></div>
      <p class="hint">Sonuç, o kadar kaymayı karşılar ve yeni bir aspekt olur; rakibin onu bir kez bedavaya çağırabilir.</p></div>
  </div>
  <div class="panel"><h3>Notlar</h3>${T(c, "notes")}</div>
  ${credit("This work is based on Fate Core System and Fate Accelerated Edition (found at http://www.faterpg.com/), products of Evil Hat Productions, LLC, developed, authored, and edited by Leonard Balsera, Brian Engard, Jeremy Keller, Ryan Macklin, Mike Olson, Clark Valentine, Amanda Valentine, Fred Hicks, and Rob Donoghue, and licensed for our use under the Creative Commons Attribution 3.0 Unported license (http://creativecommons.org/licenses/by/3.0/).")}</div>`;
  }
  function ftMonNew() { return { id: uid("mo"), name: "Yeni karakter", meta: "Destek karakteri", aspects: "", sk: [{ k: "fight", v: 2 }, { k: "notice", v: 1 }], stress: 0, boxesN: 2, cons: "", notes: "", hp: 2, hpMax: 2, size: 1 }; }
  function ftStat(mo) {
    return `<article class="stat hf-stat">
    <input class="stname" data-mo="name" value="${esc(mo.name)}" aria-label="Ad"><input class="stmeta" data-mo="meta" value="${esc(mo.meta)}" placeholder="Silik, destek ya da ana karakter" aria-label="Tür"><hr>
    <h4>Aspektler</h4>${T(mo, "aspects", "Her satıra bir aspekt", "data-mo", 2)}
    <h4>Yetenekler <button class="btn sm" data-act="ft-addsk">+</button></h4>
    ${(mo.sk || []).map((s, i) => `<div class="ft-msk">${SEL(mo, `sk.${i}.k`, FT_SKILLS, "data-mo")}<input class="f num" type="number" data-mo="sk.${i}.v" value="${+s.v || 0}" aria-label="Değer"><button class="btn sm pri" data-act="ft-mroll" data-i="${i}">At</button><button class="btn sm danger" data-act="ft-delsk" data-i="${i}" aria-label="Sil">×</button></div>`).join("")}
    <div class="strow"><b>Stres</b>${boxes(+mo.stress || 0, +mo.boxesN || 2, "ft-mst", "Stres")}${M(mo, "boxesN", "2", "f num n", "number")}</div>
    <h4>Sonuçlar</h4>${T(mo, "cons", "", "data-mo", 2)}
    <h4>Notlar</h4>${T(mo, "notes", "", "data-mo")}
    ${monFoot()}</article>`;
  }
  function ftActionH(a, b, e, c, mo) {
    if (!a || !a.startsWith("ft-")) return false;
    switch (a) {
      case "ft-roll": { const k = b.dataset.s; ftRollSkill(c, k ? FT_SN[k] : "Vasat", k ? +c.skills?.[k] || 0 : 0); return true; }
      case "ft-fp": c.fp = Math.max(0, (+c.fp || 0) + +b.dataset.d); save1(c, ["fp"]); return true;
      case "ft-refresh": c.fp = Math.max(+c.fp || 0, +c.refresh || 0); c.phys = 0; c.ment = 0; save1(c, ["fp", "phys", "ment"]); toast("Kader puanı yenilendi, stres temizlendi."); return true;
      case "ft-st": { const t = b.dataset.t; c[t] = toggleN(c, t, +b.dataset.j); if (t === "phys") { c.hp = ftBoxes(c, "physique") - c.phys; c.hpMax = ftBoxes(c, "physique"); } save1(c, [t, "hp", "hpMax"]); return true; }
      case "ft-addsk": (mo.sk = mo.sk || []).push({ k: "athletics", v: 1 }); saveMo(mo, ["sk"]); return true;
      case "ft-delsk": mo.sk.splice(+b.dataset.i, 1); saveMo(mo, ["sk"]); return true;
      case "ft-mroll": { const s = mo.sk[+b.dataset.i], res = ftRoll(+s.v || 0), diff = +S.ftDiff || 0;
        log(`${mo.name} · ${FT_SN[s.k] || s.k}`, `4dF${sgnN(+s.v || 0)}`, res.t, `[${ftFace(res.d)}] = ${ftLad(res.t)} · zorluk ${ftLad(diff)} → ${ftOutcome(res.t, diff)}`, true); return true; }
      case "ft-mst": mo.stress = toggleN(mo, "stress", +b.dataset.j); mo.hp = Math.max(0, (+mo.boxesN || 2) - mo.stress); mo.hpMax = +mo.boxesN || 2; saveMo(mo, ["stress", "hp", "hpMax"]); return true;
      case "ft-guide": ftGuide(); return true;
    }
    return false;
  }
  function ftTray(on) {
    const inv = +S.ftInv || 0, diff = +S.ftDiff || 0, act = S.ftAct || "overcome";
    trayHost("ftTray", on, `<div class="seg" role="group" aria-label="Eylem">${FT_ACTS.map(([k, n]) => `<button data-ftact="${k}" aria-pressed="${act === k}">${n}</button>`).join("")}</div>
      <div class="seg seg5" role="group" aria-label="Çağrı">${[0, 1, 2].map(v => `<button data-ftinv="${v}" aria-pressed="${inv === v}">${v ? "+" + v * 2 + " çağrı" : "çağrı yok"}</button>`).join("")}</div>
      <div class="exprrow"><span class="lbl">Zorluk</span><select class="f" id="ftDiff" aria-label="Zorluk">${[-2, -1, 0, 1, 2, 3, 4, 5, 6].map(v => `<option value="${v}" ${diff === v ? "selected" : ""}>${ftLad(v)}</option>`).join("")}</select><button class="btn sm pri" data-ftroll="1">4dF at</button></div>
      <p class="hint" style="margin:-4px 0 10px">Dört Fate zarı (−, 0, +) toplanır ve yeteneğe eklenir. Zorluğu geçtiğin her basamak bir kaymadır; 3 ve üzeri kayma üstünlük kazandırır.</p>`);
  }
  function ftGuide() {
    guideBox("ftGuide", "4dF Aspekt nasıl oynanır?", `<p>Anlatı ağırlıklı, her türe uyan bir sistem. Karakteri aspektler (kısa tanımlayıcı cümleler), yetenekler ve hünerler anlatır.</p>
      <ol class="zw-list"><li><b>Zar:</b> Dört Fate zarı at (her biri −1, 0 ya da +1), yetenek değerini ekle. Sonuç basamak cetveline göre okunur: +4 Harika, +3 İyi, +2 Makul, +1 Ortalama.</li>
      <li><b>Dört eylem:</b> Bir engeli aş, avantaj yarat (yeni bir aspekt), saldır ya da savun.</li>
      <li><b>Aspektler:</b> Uygun bir aspekti çağırıp 1 kader puanı harcayarak +2 alır ya da yeniden atarsın. GM bir aspektin başına dert açmasını önerirse kabul edip 1 puan kazanırsın.</li>
      <li><b>Stres ve sonuçlar:</b> Saldırının kayması kadar stres kutusu işaretlenir ya da bir sonuç alınır. Karşılayamazsan oyundan çıkarsın.</li></ol>`);
  }

  /* =====================================================================
     d100 EVRENSEL (Basic Roleplaying Universal Game Engine, Chaosium, ORC License)
     ===================================================================== */
  const BR_CH = [["str", "GÜÇ", "3d6"], ["con", "DAY", "3d6"], ["siz", "BOY", "2d6+6"], ["int", "ZEK", "2d6+6"], ["pow", "İRA", "3d6"], ["dex", "ÇEV", "3d6"], ["cha", "KAR", "3d6"]];
  const BR_SN = Object.fromEntries(BR_CH.map(([k, n]) => [k, n]));
  const BR_ROLLS = [["str", "Efor"], ["con", "Dayanım"], ["int", "Fikir"], ["pow", "Şans"], ["dex", "Çeviklik"]];
  // [anahtar, ad, temel yüzde]; "dex2" ÇEV×2, "int5" ZEK×5.
  const BR_SKILLS = [["appraise", "Değer biç", 15], ["art", "Sanat", 5], ["brawl", "Yumruk dövüşü", 25], ["climb", "Tırman", 40], ["dodge", "Kaçın", "dex2"], ["fasttalk", "Laf ebeliği", 5],
    ["firstaid", "İlk yardım", 30], ["grapple", "Güreş", 25], ["hide", "Saklan", 10], ["insight", "Sezgi", 5], ["jump", "Zıpla", 25], ["knowledge", "Bilgi", 5], ["language", "Ana dil", "int5"],
    ["listen", "Dinle", 25], ["medicine", "Tıp", 5], ["persuade", "İkna", 15], ["research", "Araştır", 25], ["ride", "Bin", 5], ["sense", "Kokla, tat al", 10], ["spot", "Gözle", 25],
    ["stealth", "Sessiz hareket", 10], ["swim", "Yüz", 25], ["throw", "Fırlat", 25], ["track", "İz sür", 10]];
  const brBase = (c, b) => (b === "dex2" ? (+c.dex || 0) * 2 : b === "int5" ? (+c.int || 0) * 5 : b);
  const brHp = c => Math.ceil(((+c.con || 0) + (+c.siz || 0)) / 2);
  function brDb(c) { const s = (+c.str || 0) + (+c.siz || 0); return s <= 12 ? "-1d6" : s <= 16 ? "-1d4" : s <= 24 ? "" : s <= 32 ? "+1d4" : s <= 40 ? "+1d6" : "+" + (2 + Math.floor((s - 41) / 16)) + "d6"; }
  // Başarı düzeyleri: kritik beceri/20, özel beceri/5, başarı, başarısızlık, fiyasko (başarısızlık payının 1/20'si). 01-05 hep başarı, 96-00 hep başarısız.
  function brLevel(skill, r) {
    const s = Math.max(0, skill), crit = Math.max(1, Math.round(s / 20)), spec = Math.max(1, Math.round(s / 5)), fum = 100 - Math.max(1, Math.round((100 - Math.min(s, 99)) / 20)) + 1;
    if (r <= crit) return "crit"; if (r <= spec) return "special"; if (r >= fum) return "fumble";
    if (r <= 5) return "success"; if (r >= 96) return "fail"; return r <= s ? "success" : "fail";
  }
  const BR_LV = { crit: "Kritik başarı", special: "Özel başarı", success: "Başarı", fail: "Başarısızlık", fumble: "Fiyasko" };
  function brRoll(c, label, skill, secret) { const r = rnd(100), lv = brLevel(skill, r); log(`${who(c)}${label}`, `d100 ≤ ${skill}%`, r, `${BR_LV[lv]}`, secret); return lv; }
  function brNew() {
    return { id: uid("c"), name: "Yeni Kahraman", player: "", job: "", age: "", look: "", str: 12, con: 12, siz: 13, int: 13, pow: 11, dex: 12, cha: 10, hp: 13, hpMax: 13, pp: 11, armor: 0,
      skills: {}, extra: [{ n: "", v: 0 }], weapons: [{ n: "Bıçak", v: 25, d: "1d4" }], powers: "", gear: "", notes: "" };
  }
  function brSheet(c) {
    const hpm = brHp(c), db = brDb(c);
    return `<div class="sheet hf br">
  <div class="panel"><input class="cname" data-k="name" value="${esc(c.name)}" aria-label="Ad">
    <div class="idrow hf-id"><label><span class="lbl">Meslek</span>${I(c, "job", "örn. Asker, Hekim, Dedektif")}</label><label><span class="lbl">Yaş</span>${I(c, "age")}</label><label><span class="lbl">Oyuncu</span>${I(c, "player")}</label></div>
    <label class="hf-look"><span class="lbl">Görünüş</span>${I(c, "look")}</label>
    <div class="chips" style="margin-top:8px"><button class="btn sm" data-act="br-gen">Özellikleri zarla</button><button class="btn sm" data-act="br-guide">Nasıl oynanır?</button></div></div>
  <div class="hf-abil">${BR_CH.map(([k, n, d]) => `<div class="hf-ab"><span class="mw-rb">${+c[k] || 0}</span><div><b>${n}</b><small>${d}</small></div>
      <label><span class="lbl">Değer</span><input class="f num score" type="number" min="1" max="30" data-k="${k}" value="${+c[k] || 0}" aria-label="${n}"></label></div>`).join("")}</div>
  <div class="panel"><h3>Özellik zarları</h3><div class="chips">${BR_ROLLS.map(([k, n]) => `<button class="btn sm pri" data-act="br-ch" data-s="${k}">${n} ${(+c[k] || 0) * 5}%</button>`).join("")}</div>
    <p class="hint">Özellik × 5 yüzdesine karşı d100. Karşılıklı güç sınaması (örn. GÜÇ'e karşı GÜÇ) için zar tepsisindeki direnç tablosunu kullan.</p></div>
  <div class="cols hf-cols">
    <div class="panel"><h3>Can ve güç</h3><div class="hf-row"><b>KK</b>${I(c, "hp", "0", "f num", "number")}<span>/ ${hpm}</span><small>(DAY + BOY) / 2</small></div>
      <div class="hf-row"><b>Güç puanı</b>${I(c, "pp", "0", "f num", "number")}<span>/ ${+c.pow || 0}</span></div>
      <div class="hf-row"><b>Zırh</b>${I(c, "armor", "0", "f num", "number")}<b>Hasar değ.</b><span class="num">${db || "yok"}</span></div>
      <div class="hf-row"><b>Hasar al</b><input class="f num" type="number" id="brHurt" value="4" aria-label="Gelen hasar"><button class="btn sm" data-act="br-hurt">Zırh düşülsün</button></div>
      <p class="hint">Tek darbede KK'nin yarısı ya da fazlası: ağır yara. KK 0: bilinç kaybı, eksi değerde ölüm tehlikesi.</p></div>
    <div class="panel"><h3>Silahlar <span class="sp"></span><button class="btn sm" data-act="br-addw">+</button></h3>
      ${(c.weapons || []).map((w, i) => `<div class="hf-atk">${I(c, `weapons.${i}.n`, "Silah")}${I(c, `weapons.${i}.v`, "%", "f num", "number")}${I(c, `weapons.${i}.d`, "1d6")}<span style="display:flex;gap:4px"><button class="btn sm pri" data-act="br-atk" data-i="${i}">At</button><button class="btn sm danger" data-act="br-delw" data-i="${i}" aria-label="Sil">×</button></span></div>`).join("")}
      <p class="hint">Saldırı başarılıysa hasar kendiliğinden atılır (hasar değiştiricisi eklenir). Özel başarı silahı deler ya da sersemletir, kritik zırhı yok sayar.</p></div>
  </div>
  <div class="panel"><h3>Beceriler</h3><div class="hf-skills">${BR_SKILLS.map(([k, n, b]) => { const v = c.skills?.[k] ?? brBase(c, b); return `<div class="hf-sk"><button class="btn sm" data-act="br-sk" data-s="${k}">${n} <b class="num">${v}%</b></button><input class="f num" type="number" data-k="skills.${k}" value="${v}" aria-label="${n}"></div>`; }).join("")}</div>
    <h4>Ek beceriler <button class="btn sm" data-act="br-adde">+</button></h4>
    ${(c.extra || []).map((s, i) => `<div class="hf-atk">${I(c, `extra.${i}.n`, "örn. Pilotluk, Bilgisayar")}${I(c, `extra.${i}.v`, "%", "f num", "number")}<button class="btn sm pri" data-act="br-ex" data-i="${i}">At</button><button class="btn sm danger" data-act="br-dele" data-i="${i}" aria-label="Sil">×</button></div>`).join("")}</div>
  <div class="two"><div class="panel"><h3>Güçler ve büyüler</h3>${T(c, "powers", "Büyü, psişik güç, mutasyon ya da süper güç: adı, bedeli (GP), etkisi")}</div><div class="panel"><h3>Eşyalar</h3>${T(c, "gear")}</div></div>
  <div class="panel"><h3>Notlar</h3>${T(c, "notes")}</div>
  ${credit("Basic Roleplaying Universal Game Engine'e (Chaosium Inc., ORC License) dayanır. Chaosium ile bağlantılı değildir ve onun tarafından desteklenmez.")}</div>`;
  }
  function brMonNew() { return { id: uid("mo"), name: "Yeni yaratık", meta: "Tür", str: 12, con: 12, siz: 13, pow: 10, dex: 10, hp: 13, hpMax: 13, armor: 0, move: 10, atk: [{ n: "Isırık", v: 40, d: "1d6" }], notes: "", size: 1 }; }
  function brStat(mo) {
    return `<article class="stat hf-stat">
    <input class="stname" data-mo="name" value="${esc(mo.name)}" aria-label="Ad"><input class="stmeta" data-mo="meta" value="${esc(mo.meta)}" placeholder="Tür" aria-label="Tür"><hr>
    <div class="strow">${["str", "con", "siz", "pow", "dex"].map(k => `<b style="min-width:auto">${BR_SN[k]}</b>${M(mo, k, "10", "f num n", "number")}`).join("")}</div>
    <div class="strow"><b>KK</b>${M(mo, "hp", "0", "f num n", "number")}<span>/</span>${M(mo, "hpMax", "0", "f num n", "number")}<b style="min-width:auto">Zırh</b>${M(mo, "armor", "0", "f num n", "number")}<b style="min-width:auto">Hareket</b>${M(mo, "move", "10", "f num n", "number")}</div>
    <h4>Saldırılar <button class="btn sm" data-act="br-maddw">+</button></h4>
    ${(mo.atk || []).map((w, i) => `<div class="hf-atk">${M(mo, `atk.${i}.n`, "Saldırı")}${M(mo, `atk.${i}.v`, "%", "f num", "number")}${M(mo, `atk.${i}.d`, "1d6")}<span style="display:flex;gap:4px"><button class="btn sm pri" data-act="br-matk" data-i="${i}">At</button><button class="btn sm danger" data-act="br-mdelw" data-i="${i}" aria-label="Sil">×</button></span></div>`).join("")}
    <h4>Notlar</h4>${T(mo, "notes", "", "data-mo")}
    ${monFoot()}</article>`;
  }
  function brAttack(c, w, db, label, secret) {
    const lv = brRoll(c, label, +w.v || 0, secret); if (lv === "fail" || lv === "fumble") return;
    const r = dwDice(w.d), extra = db ? dwDice(db.replace(/^\+/, "")) : null, sign = db.startsWith("-") ? -1 : 1;
    const t = Math.max(0, r.t + (extra ? sign * Math.abs(extra.t) : 0)), max = lv === "crit" ? " · kritik: zırh yok sayılır" : lv === "special" ? " · özel: deler ya da sersemletir" : "";
    log(`${who(c)}${w.n || "Saldırı"} · hasar`, `${w.d}${db}`, t, `[${r.d.join(",")}]${extra ? ` ${db}: ${sign * Math.abs(extra.t)}` : ""}${max}`, secret);
  }
  function brActionH(a, b, e, c, mo) {
    if (!a || !a.startsWith("br-")) return false;
    switch (a) {
      case "br-ch": brRoll(c, BR_ROLLS.find(x => x[0] === b.dataset.s)[1], (+c[b.dataset.s] || 0) * 5); return true;
      case "br-sk": { const k = b.dataset.s, s = BR_SKILLS.find(x => x[0] === k); brRoll(c, s[1], +(c.skills?.[k] ?? brBase(c, s[2]))); return true; }
      case "br-ex": { const s = c.extra[+b.dataset.i]; brRoll(c, s.n || "Beceri", +s.v || 0); return true; }
      case "br-adde": (c.extra = c.extra || []).push({ n: "", v: 0 }); save1(c, ["extra"]); return true;
      case "br-dele": c.extra.splice(+b.dataset.i, 1); save1(c, ["extra"]); return true;
      case "br-addw": (c.weapons = c.weapons || []).push({ n: "", v: 25, d: "1d6" }); save1(c, ["weapons"]); return true;
      case "br-delw": c.weapons.splice(+b.dataset.i, 1); save1(c, ["weapons"]); return true;
      case "br-atk": brAttack(c, c.weapons[+b.dataset.i], brDb(c), c.weapons[+b.dataset.i].n || "Saldırı"); return true;
      case "br-hurt": { const n = Math.max(0, (+$("#brHurt")?.value || 0) - (+c.armor || 0)); c.hp = (+c.hp || 0) - n; save1(c, ["hp"]);
        log(`${who(c)}Hasar alır`, "", n, `zırh ${+c.armor || 0} düşüldü · KK ${c.hp}${n >= brHp(c) / 2 ? " · ağır yara" : ""}${c.hp <= 0 ? " · bilinç kaybı" : ""}`); return true; }
      case "br-gen": { const r3 = () => rnd(6) + rnd(6) + rnd(6), r2 = () => rnd(6) + rnd(6) + 6;
        BR_CH.forEach(([k, , d]) => { c[k] = d === "3d6" ? r3() : r2(); }); c.hpMax = brHp(c); c.hp = c.hpMax; c.pp = c.pow;
        save1(c, BR_CH.map(x => x[0]).concat(["hp", "hpMax", "pp"])); log(`${who(c)}Özellikler`, "3d6 / 2d6+6", c.hp, BR_CH.map(([k, n]) => `${n} ${c[k]}`).join(", ")); return true; }
      case "br-maddw": (mo.atk = mo.atk || []).push({ n: "", v: 30, d: "1d6" }); saveMo(mo, ["atk"]); return true;
      case "br-mdelw": mo.atk.splice(+b.dataset.i, 1); saveMo(mo, ["atk"]); return true;
      case "br-matk": { const w = mo.atk[+b.dataset.i]; brAttack({ name: mo.name }, w, brDb(mo), w.n || "Saldırı", true); return true; }
      case "br-guide": brGuide(); return true;
    }
    return false;
  }
  function brTray(on) {
    trayHost("brTray", on, `<div class="exprrow"><span class="lbl">Yüzde</span><input class="f num" type="number" id="brPct" value="50" aria-label="Yüzde"><button class="btn sm pri" data-brpct="1">d100 at</button></div>
      <div class="exprrow"><span class="lbl">Direnç</span><input class="f num" type="number" id="brAct" value="10" aria-label="Etkin" title="Etkin değer"><span>/</span><input class="f num" type="number" id="brPas" value="10" aria-label="Edilgen" title="Karşı değer"><button class="btn sm" data-brres="1">Sına</button></div>
      <p class="hint" style="margin:-4px 0 10px">Direnç: şans = 50 + (etkin − edilgen) × 5. Kritik beceri/20, özel beceri/5 ve altında; fiyasko başarısızlık payının en üst 1/20'si.</p>`);
  }
  function brGuide() {
    guideBox("brGuide", "d100 Evrensel nasıl oynanır?", `<p>Her türe uyan yüzdelik bir sistem: fantastik, tarihî, modern, bilimkurgu ya da süper kahraman. Sınıf ve seviye yoktur; beceriler kullandıkça gelişir.</p>
      <ol class="zw-list"><li><b>Zar:</b> d100 at; beceri yüzdesine eşit ya da altındaysa başarı. 01-05 hep başarı, 96-00 hep başarısızlık.</li>
      <li><b>Başarı düzeyleri:</b> Becerinin 1/5'i ve altı özel başarı, 1/20'si ve altı kritik başarı. Başarısızlık payının en üst 1/20'si fiyaskodur.</li>
      <li><b>Özellik zarları:</b> Efor (GÜÇ×5), Dayanım (DAY×5), Fikir (ZEK×5), Şans (İRA×5), Çeviklik (ÇEV×5).</li>
      <li><b>Direnç tablosu:</b> İki özellik karşılaşınca şans 50 + (etkin − edilgen) × 5'tir.</li>
      <li><b>Savaş:</b> ÇEV sırasıyla davranılır. Saldırı başarılıysa savunan kaçın ya da karşılama yapabilir. Hasardan zırh düşülür.</li></ol>`);
  }

  /* =====================================================================
     ESKİ OKUL d20 (Basic Fantasy Role-Playing Game 4e, CC BY-SA 4.0)
     ===================================================================== */
  const BF_AB = [["str", "GÜÇ"], ["dex", "ÇEV"], ["con", "DAY"], ["int", "ZEK"], ["wis", "BİL"], ["cha", "KAR"]];
  const BF_CLASS = [["fighter", "Savaşçı", 8], ["cleric", "Rahip", 6], ["mu", "Büyücü", 4], ["thief", "Hırsız", 4]];
  const BF_RACE = [["human", "İnsan"], ["dwarf", "Cüce"], ["elf", "Elf"], ["halfling", "Buçukluk"]];
  const BF_SAVES = [["death", "Ölüm ışını ya da zehir"], ["wands", "Sihirli değnekler"], ["para", "Felç ya da taşlaşma"], ["breath", "Ejderha nefesi"], ["spells", "Büyüler"]];
  const BF_THIEF = [["locks", "Kilit aç"], ["traps", "Tuzak sök"], ["pockets", "Yankesicilik"], ["silent", "Sessiz yürü"], ["climb", "Duvara tırman"], ["hide", "Gölgede saklan"], ["listen", "Dinle"]];
  const bfMod = dwMod;
  const bfClass = c => BF_CLASS.find(x => x[0] === c.cls) || BF_CLASS[0];
  function bfNew() {
    return { id: uid("c"), name: "Yeni Maceracı", player: "", cls: "fighter", race: "human", level: 1, xp: 0, str: 13, dex: 11, con: 12, int: 9, wis: 10, cha: 10, hp: 8, hpMax: 8, ac: 11, ab: 1,
      saves: {}, thief: {}, weapons: [{ n: "Kılıç", d: "1d8", r: false }], gold: 0, gear: "", spells: "", notes: "" };
  }
  function bfSheet(c) {
    const k = bfClass(c), m = s => bfMod(+c[s] || 10);
    return `<div class="sheet hf bf">
  <div class="panel"><input class="cname" data-k="name" value="${esc(c.name)}" aria-label="Ad">
    <div class="idrow hf-id"><label><span class="lbl">Sınıf</span>${SEL(c, "cls", BF_CLASS.map(x => [x[0], x[1]]))}</label><label><span class="lbl">Irk</span>${SEL(c, "race", BF_RACE)}</label>
      <label><span class="lbl">Seviye</span>${I(c, "level", "1", "f num", "number")}</label><label><span class="lbl">Deneyim</span>${I(c, "xp", "0", "f num", "number")}</label><label><span class="lbl">Oyuncu</span>${I(c, "player")}</label></div>
    <div class="chips" style="margin-top:8px"><button class="btn sm" data-act="bf-gen">Yetenekleri zarla (3d6)</button><button class="btn sm" data-act="bf-guide">Nasıl oynanır?</button></div></div>
  <div class="hf-abil">${BF_AB.map(([s, n]) => `<div class="hf-ab"><button class="mw-rb" data-act="bf-ab" data-s="${s}" title="d20 ≤ ${n}">${sgnN(m(s))}</button><div><b>${n}</b></div>
      <label><span class="lbl">Değer</span><input class="f num score" type="number" min="3" max="18" data-k="${s}" value="${+c[s] || 0}" aria-label="${n}"></label></div>`).join("")}</div>
  <div class="cols hf-cols">
    <div class="panel"><h3>Savaş</h3>
      <div class="hf-row"><b>KK</b>${I(c, "hp", "0", "f num", "number")}<span>/</span>${I(c, "hpMax", "0", "f num", "number")}<button class="btn sm" data-act="bf-hd">d${k[2]} at</button></div>
      <div class="hf-row"><b>ZS</b>${I(c, "ac", "11", "f num", "number")}<small>zırhsız 11 + ÇEV</small></div>
      <div class="hf-row"><b>Saldırı bonusu</b>${I(c, "ab", "1", "f num", "number")}</div>
      ${(c.weapons || []).map((w, i) => `<div class="hf-atk">${I(c, `weapons.${i}.n`, "Silah")}${I(c, `weapons.${i}.d`, "1d6")}<label class="toggle"><input type="checkbox" data-k="weapons.${i}.r" ${w.r ? "checked" : ""}> Uzak</label><span style="display:flex;gap:4px"><button class="btn sm pri" data-act="bf-atk" data-i="${i}">At</button><button class="btn sm danger" data-act="bf-delw" data-i="${i}" aria-label="Sil">×</button></span></div>`).join("")}
      <button class="btn sm" data-act="bf-addw">+ Silah</button>
      <p class="hint">Saldırı: d20 + saldırı bonusu + GÜÇ (yakın) ya da ÇEV (uzak); hedefin ZS'sine eşit ya da üstü isabet. Hasara yakın dövüşte GÜÇ eklenir. Doğal 20 her zaman, doğal 1 hiçbir zaman isabet etmez.</p></div>
    <div class="panel"><h3>Kurtarma zarları</h3>${BF_SAVES.map(([s, n]) => `<div class="hf-row"><b style="min-width:170px">${n}</b>${I(c, `saves.${s}`, "", "f num", "number")}<button class="btn sm pri" data-act="bf-save" data-s="${s}">At</button></div>`).join("")}
      <p class="hint">d20 at; yazdığın değere eşit ya da üstüyse kurtulursun. Değerleri sınıfının ve seviyenin tablosundan yaz; ırk bonuslarını ekle.</p></div>
  </div>
  ${c.cls === "thief" ? `<div class="panel"><h3>Hırsız becerileri</h3><div class="hf-skills">${BF_THIEF.map(([s, n]) => `<div class="hf-sk"><button class="btn sm" data-act="bf-th" data-s="${s}">${n} <b class="num">${+c.thief?.[s] || 0}%</b></button><input class="f num" type="number" data-k="thief.${s}" value="${+c.thief?.[s] || 0}" aria-label="${n}"></div>`).join("")}</div>
    <p class="hint">d100 at; yüzdeye eşit ya da altı başarı. Değerleri seviye tablosundan yaz.</p></div>` : ""}
  <div class="two"><div class="panel"><h3>Eşyalar ve altın</h3><div class="hf-row"><b>Altın</b>${I(c, "gold", "0", "f num", "number")}</div>${T(c, "gear")}</div>
    <div class="panel"><h3>Büyüler</h3>${T(c, "spells", c.cls === "mu" || c.cls === "cleric" ? "Hazırladığın büyüler" : "Büyücü ve rahipler büyü hazırlar")}</div></div>
  <div class="panel"><h3>Notlar</h3>${T(c, "notes")}</div>
  ${credit("Basic Fantasy Role-Playing Game 4. baskıya (Chris Gonnerman ve katkıda bulunanlar, CC BY-SA 4.0) dayanır. Bu bölümün Türkçe metinleri de CC BY-SA 4.0 ile dağıtılır.")}</div>`;
  }
  function bfMonNew() { return { id: uid("mo"), name: "Yeni canavar", meta: "Tür", ac: 12, hd: "1", hp: 5, hpMax: 5, ab: 1, atk: [{ n: "Silah", d: "1d6" }], move: "12 m", morale: 7, xpv: 25, notes: "", size: 1 }; }
  function bfStat(mo) {
    return `<article class="stat hf-stat">
    <input class="stname" data-mo="name" value="${esc(mo.name)}" aria-label="Ad"><input class="stmeta" data-mo="meta" value="${esc(mo.meta)}" placeholder="Tür" aria-label="Tür"><hr>
    <div class="strow"><b>ZS</b>${M(mo, "ac", "12", "f num n", "number")}<b style="min-width:auto">Zar (HD)</b>${M(mo, "hd", "1", "f num n")}<b style="min-width:auto">KK</b>${M(mo, "hp", "0", "f num n", "number")}<span>/</span>${M(mo, "hpMax", "0", "f num n", "number")}</div>
    <div class="strow"><b>Saldırı bonusu</b>${M(mo, "ab", "1", "f num n", "number")}<b style="min-width:auto">Moral</b>${M(mo, "morale", "7", "f num n", "number")}<b style="min-width:auto">TP</b>${M(mo, "xpv", "25", "f num n", "number")}</div>
    <div class="strow"><b>Hareket</b>${M(mo, "move", "12 m")}</div>
    <h4>Saldırılar <button class="btn sm" data-act="bf-maddw">+</button></h4>
    ${(mo.atk || []).map((w, i) => `<div class="hf-inv">${M(mo, `atk.${i}.n`, "Saldırı")}${M(mo, `atk.${i}.d`, "1d6")}<span style="display:flex;gap:4px"><button class="btn sm pri" data-act="bf-matk" data-i="${i}">At</button><button class="btn sm danger" data-act="bf-mdelw" data-i="${i}" aria-label="Sil">×</button></span></div>`).join("")}
    <h4>Notlar</h4>${T(mo, "notes", "", "data-mo")}
    ${monFoot(`<button class="btn" data-act="bf-morale">Moral (2d6)</button>`)}</article>`;
  }
  function bfAttack(name, bonus, w, dmgMod, secret) {
    const r = rnd(20), t = r + bonus, tgt = +S.bfAc || 0, hit = r === 20 || (r !== 1 && (!tgt || t >= tgt));
    const dm = hit ? dwDice(w.d) : null, dt = dm ? Math.max(1, dm.t + dmgMod) : 0;
    log(`${name}${w.n || "Saldırı"}`, `d20${sgnN(bonus)}`, t, `[${r}]${tgt ? ` · ZS ${tgt}: ${hit ? "isabet" : "ıska"}` : r === 20 ? " · doğal 20" : r === 1 ? " · doğal 1" : ""}${dm ? ` · hasar ${w.d}${dmgMod ? sgnN(dmgMod) : ""} = ${dt}` : ""}`, secret);
  }
  function bfActionH(a, b, e, c, mo) {
    if (!a || !a.startsWith("bf-")) return false;
    switch (a) {
      case "bf-ab": { const s = b.dataset.s, v = +c[s] || 0, r = rnd(20); log(`${who(c)}${BF_AB.find(x => x[0] === s)[1]} sınaması`, `d20 ≤ ${v}`, r, r <= v ? "Başarı" : "Başarısızlık"); return true; }
      case "bf-save": { const s = b.dataset.s, v = +c.saves?.[s] || 0, r = rnd(20); log(`${who(c)}Kurtarma: ${BF_SAVES.find(x => x[0] === s)[1]}`, `d20 ≥ ${v || "?"}`, r, v ? (r >= v ? "Kurtuldu" : "Kurtulamadı") : "Değer yazılmamış"); return true; }
      case "bf-th": { const s = b.dataset.s, v = +c.thief?.[s] || 0, r = rnd(100); log(`${who(c)}${BF_THIEF.find(x => x[0] === s)[1]}`, `d100 ≤ ${v}%`, r, r <= v ? "Başarı" : "Başarısızlık", s === "hide" || s === "silent"); return true; }
      case "bf-hd": { const d = bfClass(c)[2], r = Math.max(1, rnd(d) + bfMod(+c.con || 10)); log(`${who(c)}Can zarı`, `d${d}${sgnN(bfMod(+c.con || 10))}`, r, "Yeni seviyede azami KK'ye ekle (en az 1)."); return true; }
      case "bf-atk": { const w = c.weapons[+b.dataset.i], am = bfMod(+(w.r ? c.dex : c.str) || 10); bfAttack(who(c), (+c.ab || 0) + am, w, w.r ? 0 : bfMod(+c.str || 10)); return true; }
      case "bf-addw": (c.weapons = c.weapons || []).push({ n: "", d: "1d6", r: false }); save1(c, ["weapons"]); return true;
      case "bf-delw": c.weapons.splice(+b.dataset.i, 1); save1(c, ["weapons"]); return true;
      case "bf-gen": { BF_AB.forEach(([s]) => { c[s] = rnd(6) + rnd(6) + rnd(6); }); const d = bfClass(c)[2]; c.hpMax = Math.max(1, d + bfMod(c.con)); c.hp = c.hpMax; c.ac = 11 + bfMod(c.dex);
        save1(c, BF_AB.map(x => x[0]).concat(["hp", "hpMax", "ac"])); log(`${who(c)}Yetenekler`, "3d6 ×6", c.hpMax, BF_AB.map(([s, n]) => `${n} ${c[s]}`).join(", ")); return true; }
      case "bf-maddw": (mo.atk = mo.atk || []).push({ n: "", d: "1d6" }); saveMo(mo, ["atk"]); return true;
      case "bf-mdelw": mo.atk.splice(+b.dataset.i, 1); saveMo(mo, ["atk"]); return true;
      case "bf-matk": bfAttack(mo.name + " · ", +mo.ab || 0, mo.atk[+b.dataset.i], 0, true); return true;
      case "bf-morale": { const a2 = rnd(6), b2 = rnd(6), t = a2 + b2; log(`${mo.name} · moral`, `2d6 ≤ ${+mo.morale || 0}`, t, `[${a2}, ${b2}] → ${t <= (+mo.morale || 0) ? "savaşmaya devam eder" : "kaçar ya da teslim olur"}`, true); return true; }
      case "bf-guide": bfGuide(); return true;
    }
    return false;
  }
  function bfTray(on) {
    trayHost("bfTray", on, `<div class="exprrow"><span class="lbl">Hedef ZS</span><input class="f num" type="number" id="bfAc" value="${+S.bfAc || ""}" placeholder="—" aria-label="Hedef ZS"><button class="btn sm" data-bfreact="1">Tepki (2d6)</button></div>
      <p class="hint" style="margin:-4px 0 10px">Hedef ZS yazarsan saldırılar isabet ya da ıska diye yazılır. Tepki zarı: karşılaşılan yaratıkların tavrı (2 düşmanca, 12 dostça).</p>`);
  }
  function bfGuide() {
    guideBox("bfGuide", "Eski Okul d20 nasıl oynanır?", `<p>Klasik zindan keşfi: sınıflar, seviyeler, zırh sınıfı ve kurtarma zarları. Hızlı karakter yaratma, ölümcül maceralar.</p>
      <ol class="zw-list"><li><b>Yetenekler:</b> 3d6 ile sırayla atılır. Düzeltme 3'te −3, 4-5'te −2, 6-8'de −1, 9-12'de 0, 13-15'te +1, 16-17'de +2, 18'de +3.</li>
      <li><b>Saldırı:</b> d20 + saldırı bonusu + düzeltme, hedefin ZS'sine eşit ya da üstüyse isabet.</li>
      <li><b>Kurtarma:</b> Tehlikeye karşı d20; sınıfın tablosundaki değere eşit ya da üstü kurtarır.</li>
      <li><b>Moral ve tepki:</b> Canavarlar 2d6 ile moral, karşılaşmalar 2d6 ile tepki zarı atar.</li>
      <li><b>Deneyim:</b> Canavar yenmek ve hazine toplamak deneyim kazandırır.</li></ol>`);
  }

  /* ---------------- Tepsi olayları ---------------- */
  document.addEventListener("click", e => {
    const t = e.target;
    const ia = t.closest("[data-isadd]"); if (ia) { S.isAdds = +ia.dataset.isadd; isTray(true); return; }
    const io = t.closest("[data-isodds]"); if (io) { isOracle("odds", io.dataset.isodds); return; }
    const ir = t.closest("[data-isor]"); if (ir) { isOracle(ir.dataset.isor); return; }
    if (t.closest("[data-isch]")) { const a = rnd(10), b = rnd(10); log("Meydan okuma zarları", "2d10", Math.max(a, b), `[${a}, ${b}]${a === b ? " · eşleşme" : ""}`); return; }
    const df = t.closest("[data-dwfwd]"); if (df) { S.dwFwd = +df.dataset.dwfwd; dwTray(true); return; }
    if (t.closest("[data-dwroll]")) { const bond = +$("#dwBond")?.value || 0, fwd = +S.dwFwd || 0, r = dwRoll(bond + fwd); log("2d6", `2d6${sgnN(bond + fwd)}`, r.t, `[${r.a}, ${r.b}] → ${DW_BAND[r.band]}`); if (fwd) { S.dwFwd = 0; dwTray(true); } return; }
    const fa = t.closest("[data-ftact]"); if (fa) { S.ftAct = fa.dataset.ftact; ftTray(true); return; }
    const fi = t.closest("[data-ftinv]"); if (fi) { S.ftInv = +fi.dataset.ftinv; ftTray(true); return; }
    if (t.closest("[data-brpct]")) { const v = +$("#brPct")?.value || 0, r = rnd(100); log("d100", `d100 ≤ ${v}%`, r, BR_LV[brLevel(v, r)]); return; }
    if (t.closest("[data-brres]")) { const ac = +$("#brAct")?.value || 0, pa = +$("#brPas")?.value || 0, ch = Math.max(5, Math.min(95, 50 + (ac - pa) * 5)), r = rnd(100);
      log("Direnç sınaması", `d100 ≤ ${ch}%`, r, `${ac} / ${pa} → ${r <= ch ? "etkin taraf kazanır" : "edilgen taraf direnir"}`); return; }
    if (t.closest("[data-bfreact]")) { const a = rnd(6), b = rnd(6), x = a + b; log("Tepki zarı", "2d6", x, `[${a}, ${b}] → ${x <= 2 ? "düşmanca, saldırır" : x <= 5 ? "dostça değil" : x <= 8 ? "kararsız" : x <= 11 ? "ilgili" : "dostça, yardımcı"}`, true); return; }
    if (t.closest("[data-ftroll]")) { const r = ftRoll(0), diff = +S.ftDiff || 0; log("4dF", "4dF", r.t, `[${ftFace(r.d)}] = ${ftLad(r.t)} · zorluk ${ftLad(diff)} → ${ftOutcome(r.t, diff)}`); return; }
  });
  document.addEventListener("change", e => {
    const el = e.target;
    if (el.id === "dwBond") { S.dwBond = +el.value || 0; return; }
    if (el.id === "ftDiff") { S.ftDiff = +el.value || 0; return; }
    if (el.id === "bfAc") { S.bfAc = +el.value || 0; return; }
    const k = el.dataset?.k || "", sys = sysKey();
    if (sys === "isw" && /^(deb\..+|edge|heart|iron|shadow|wits|vows\.\d+\.rank)$/.test(k)) setTimeout(render, 0);
    if (sys === "dw" && /^(cls|con|str|dex|int|wis|cha|level|xp|load|deb\..+)$/.test(k)) { const c = cur(); if (c && (k === "con" || k === "cls")) { c.hpMax = dwHpMax(c); if (+c.hp > c.hpMax || k === "cls") c.hp = c.hpMax; save("chars", c, ["hp", "hpMax"]); } setTimeout(render, 0); }
    if (sys === "fate" && /^skills\..+$/.test(k)) setTimeout(render, 0);
    if (sys === "brp" && /^(str|con|siz|int|pow|dex|cha|skills\..+)$/.test(k)) { const c = cur(); if (c && (k === "con" || k === "siz")) { c.hpMax = brHp(c); save("chars", c, ["hpMax"]); } setTimeout(render, 0); }
    if (sys === "bfrpg" && /^(cls|str|dex|con|int|wis|cha)$/.test(k)) setTimeout(render, 0);
  });

  /* ---------------- Rehber ipuçları ---------------- */
  if (typeof TIPS === "object") {
    const add = (view, k, list) => { TIPS[view] = TIPS[view] || {}; TIPS[view][k] = list; };
    add("karakterler", "isw", ["Hamle düğmeleri d6 + değer atar ve iki d10 ile karşılaştırır; sonuç ve hamlenin etkisi kayda yazılır.", "Momentum meydan okuma zarlarını geçiyorsa kayıt bunu söyler; Momentumu yak ile kullan.", "Yönetici yoksa tepsideki kehanet düğmeleri sorulara cevap verir."]);
    add("karakterler", "dw", ["Iskada deneyim kendiliğinden yazılır. Seviye + 7 deneyime ulaşınca Seviye atla düğmesi çıkar.", "Sınıf değişince KK sınıfın temel KK'si ile DAY değerinden yeniden hesaplanır."]);
    add("karakterler", "fate", ["Zar atmadan önce tepsiden eylemi, zorluğu ve çağrıyı seç; çağrı kader puanından düşülür.", "Yetenek piramidini Yetenek değerlerini düzenle bölümünden kur."]);
    add("savas", "isw", ["Her düşmanın rütbesine göre bir ilerleme izi vardır. Vuruşlarda ilerle, sonra Dövüşü bitir ile at.", "Sıra yerine başlangıç (inisiyatif) vardır: kimde olduğu hamlelerle değişir."]);
    add("savas", "dw", ["Sıra yoktur; GM oyunculara sırayla 'Ne yaparsın?' diye sorar.", "Yaratığın hasarını kartındaki At düğmesiyle at; zırh oyuncu kağıdında düşülür."]);
    add("savas", "fate", ["Sıra için çatışmada Fark etme (fiziksel) ya da Empati (sosyal) yeteneğine bakılır.", "Destek karakterlerinin yetenekleri kartta; At düğmesi tepsideki zorluğu kullanır."]);
  }

  window.ZSYS = window.ZSYS || {};
  window.ZSYS.isw = { newChar: isNew, sheet: isSheet, updateDerived: () => {}, statBlock: isStat, newMonster: isMonNew, action: isActionH, tray: isTray, ...noInit,
    monChip: m => `<small>${isScore(m.ticks)}/10</small>` };
  window.ZSYS.dw = { newChar: dwNew, sheet: dwSheet, updateDerived: c => { c.hpMax = dwHpMax(c); }, statBlock: dwStat, newMonster: dwMonNew, action: dwActionH, tray: dwTray, ...noInit,
    monChip: m => `<small>${+m.hp || 0} KK</small>` };
  window.ZSYS.fate = { newChar: ftNew, sheet: ftSheet, updateDerived: () => {}, statBlock: ftStat, newMonster: ftMonNew, action: ftActionH, tray: ftTray,
    initChar: ch => ({ init: +ch.skills?.notice || 0, dex: +ch.skills?.athletics || 0, txt: ch.name }), initMon: m => ({ init: +(m.sk || []).find(s => s.k === "notice")?.v || 0, dex: 0 }), initLabel: "Fark etme",
    monChip: m => `<small>${+m.stress || 0}/${+m.boxesN || 2}</small>` };
  window.ZSYS.brp = { newChar: brNew, sheet: brSheet, updateDerived: c => { c.hpMax = brHp(c); }, statBlock: brStat, newMonster: brMonNew, action: brActionH, tray: brTray,
    initChar: ch => ({ init: +ch.dex || 0, dex: +ch.dex || 0, txt: ch.name }), initMon: m => ({ init: +m.dex || 0, dex: +m.dex || 0 }), initLabel: "ÇEV", monChip: m => `<small>${+m.hp || 0} KK</small>` };
  window.ZSYS.bfrpg = { newChar: bfNew, sheet: bfSheet, updateDerived: () => {}, statBlock: bfStat, newMonster: bfMonNew, action: bfActionH, tray: bfTray,
    initChar: ch => ({ init: rnd(6) + bfMod(+ch.dex || 10), dex: +ch.dex || 0, txt: ch.name }), initMon: () => ({ init: rnd(6), dex: 0 }), initLabel: "d6 + ÇEV", monChip: m => `<small>ZS ${+m.ac || 0}</small>` };
  window.HAFIF2 = { brLevel, brDb, isAction, isProgress, dwRoll, dwMod, dwDice, ftRoll, ftOutcome, IS_ACTION, IS_THEME };
})();
