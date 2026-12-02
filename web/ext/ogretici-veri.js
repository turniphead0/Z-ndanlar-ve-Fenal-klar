/* Sistem öğreticilerinin ders metinleri (motor: web/ext/ogretici.js).
   Her sistem için iki ders: oyuncu ve yönetici. Her adım [Türkçe, İngilizce] çiftleriyle yazılır.
   Kurallar sistemlerin açık lisanslı kural metinlerinden (SRD 5.1 CC BY 4.0, ORC lisanslı kural metinleri, Blades in the Dark SRD
   CC BY 3.0, Cairn 2e CC BY-SA 4.0, 24XX CC BY 4.0, Ironsworn CC BY 4.0 bölümleri, Dungeon World CC BY 3.0, Fate Core CC BY 3.0,
   Basic Fantasy CC BY-SA 4.0, Year Zero Engine SRD) özetlenmiştir. Örnekler bilerek kısa ve nötr tutulur; hikâye ya da macera içermez.
   Adım alanları:
     t: başlık · x: paragraflar · liste: maddeler · etiket: üst küçük başlık
     dene: zar denemesi (ogretici.js SIM anahtarı), st: başlangıç değerleri, denex: denemenin altındaki ipucu
     soru: { q, c: seçenekler, d: doğru seçeneğin sırası, a: açıklama }
     goster: masadaki gerçek düğmeleri sırayla gösteren adımlar { view, sel, t, x, kagit: karakter kağıdı açılsın, canavar: kart açılsın, ust: vurgulanacak üst öğe }
     kart: özet kartı [[başlık, metin], …]
   {gm} yöneticinin o sistemdeki adı, {sistem} sistemin adı olur. "@ad" ortak bir adımı çağırır. */
// i18n-yok{
(function () {
  "use strict";
  const T = (tr, en) => [tr, en];

  /* ---------------- Ortak adımlar ---------------- */
  const ortak = {
    tepsi: { t: T("Zar tepsisi ve geçmiş", "Dice tray and history"),
      x: [T("Kağıdındaki bir değere ya da düğmeye tıklayınca zar kendiliğinden atılır ve doğru değiştiriciler eklenir. Sonuç sağdaki tepside büyük yazılır; zar geçmişine düşer ve masadaki herkes görür.", "Click a value or a button on your sheet and the dice are rolled for you with the right modifiers. The result shows large in the tray on the right, lands in the roll history, and everyone at the table sees it."),
        T("Elle bir ifade de yazabilirsin: örneğin 2d6+1. Zar atmadan önce {gm} sana neyi riske attığını söylesin; emin değilsen sor.", "You can also type an expression by hand, such as 2d6+1. Before you roll, the {gm} should tell you what is at stake; if you're not sure, ask.")],
      goster: [{ sel: "#tray .result", t: T("Son sonuç", "Last result"), x: T("Son atılan zar burada büyük yazılır, altında nasıl okunduğu yazar.", "The last roll shows here, with how to read it underneath.") },
        { sel: "#exprForm", t: T("Elle zar", "Manual roll"), x: T("İstediğin zar ifadesini yazıp At'a bas.", "Type any dice expression and press Roll.") },
        { sel: "#log", t: T("Zar geçmişi", "Roll history"), x: T("Masadaki herkesin atışları burada sırayla durur.", "Everyone's rolls stay here in order.") }] },
    harita: { t: T("Haritada jetonun", "Your token on the map"),
      x: [T("Sahne bir haritada geçiyorsa karakterini jetonla haritaya koyarsın ve sürükleyerek yürütürsün. {gm} sisi açtıkça yeni yerler görünür.", "When a scene uses a map, you place your character's token and drag it to move. As the {gm} lifts the fog, new areas appear."),
        T("İşaret et aracıyla haritada bir yere tıklarsan herkes orayı görür: \"Ben şu kapıya bakıyorum.\"", "With the ping tool, click a spot and everyone sees it: \"I'm checking that door.\"")],
      goster: [{ view: "harita", sel: ['[data-act="addchars"]', "#main .vhead"], t: T("Jetonunu ekle", "Add your token"), x: T("Karakterini haritaya koyar.", "Puts your character on the map.") },
        { view: "harita", sel: '[data-tool="ping"]', t: T("İşaret et", "Ping"), x: T("Haritada bir yeri herkese gösterir.", "Shows a spot to everyone.") }] },
    gizli: { t: T("Gizli zar ve oyuncu görünümü", "Secret rolls and player view"),
      x: [T("Bazı zarları oyuncuların görmemesi gerekir: bir NPC'nin yalanı fark edip etmediği ya da gizli bir tuzak. \"Gizli at\" açıkken attığın zarları yalnızca sen görürsün.", "Some rolls should stay hidden: whether an NPC notices a lie, or a hidden trap. With \"Secret roll\" on, only you see your rolls."),
        T("Oyuncu görünümü, masayı oyuncuların gözünden gösterir. Haritayı ve sisi hazırladıktan sonra buna basıp neyin göründüğünü kontrol et.", "Player view shows the table as the players see it. After preparing a map and its fog, switch to it to check what is visible.")],
      goster: [{ sel: "#secretWrap", t: T("Gizli at", "Secret roll"), x: T("Açıkken attığın zarlar yalnızca sende görünür.", "While on, your rolls are visible only to you.") },
        { sel: '[data-vm="player"]', t: T("Oyuncu görünümü", "Player view"), x: T("Masayı oyuncuların gözünden gör.", "See the table through the players' eyes.") }] }
  };
  // Savaş ekranının ortak düğmeleri.
  const savasOyuncu = [{ view: "savas", sel: '[data-act="cadd-chars"]', t: T("Sıraya gir", "Join the order"), x: T("Karakterini savaş sırasına ekler. Sıran gelince tepside görünür.", "Adds your character to the order. Your turn shows in the tray.") }];
  const savasDm = (kart, kartX, ekler) => [
    { view: "savas", sel: '[data-act="newmon"]', t: T("Yeni kart", "New card"), x: kart },
    ...(ekler || []),
    { view: "savas", sel: '[data-act="mon-place"]', canavar: true, t: T("Haritaya ekle", "Add to map"), x: T("Kartın jetonunu haritaya koyar; aynı karttan birden çok jeton olabilir.", "Places the card's token on the map; one card can have several tokens.") },
    { view: "savas", sel: ['[data-act="cadd-chars"]', '[data-act="cstart"]'], t: T("Savaş sırası", "Turn order"), x: kartX }];
  const kagit = (sel, t, x, ust) => ({ view: "karakterler", kagit: true, sel, t, x, ust });
  const kartSel = (sel, t, x) => ({ view: "savas", canavar: true, sel, t, x });

  /* ================= 5e Fantastik ================= */
  const dnd5e = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Bir kahramanı oynarsın. {gm} dünyayı ve karşınıza çıkanları anlatır; sen karakterinin ne yaptığını söylersin. Sonuç belirsizse ve başarısızlığın bir bedeli varsa {gm} zar ister.", "You play a hero. The {gm} describes the world and what you face; you say what your character does. When the outcome is uncertain and failure matters, the {gm} asks for a roll."),
          T("Neredeyse her şey tek bir kurala dayanır: **d20 at, değiştiriciyi ekle, hedef sayıya eşit ya da üstündeysen başarırsın.** Hedef bir zorluk ya da rakibin Zırh Sınıfı olabilir.", "Almost everything uses one rule: **roll a d20, add a modifier, and if you meet or beat the target number, you succeed.** The target is a difficulty or an opponent's Armor Class.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Altı yeteneğin var: Güç, Çeviklik, Dayanıklılık, Zekâ, Bilgelik ve Karizma. Her değerin yanındaki küçük sayı **değiştiricidir**; zara eklenen budur. 10-11 değer +0, her iki puan bir basamak.", "You have six abilities: Strength, Dexterity, Constitution, Intelligence, Wisdom and Charisma. The small number next to each score is the **modifier**, the part you add to rolls. A score of 10–11 is +0, and every two points is one step."),
          T("Yetkin olduğun becerilerde ve kurtarma zarlarında **yeterlik bonusu** da eklenir (1-4. seviyede +2). Kağıt bunları kendi hesaplar; sen yalnızca neye tıklayacağını seçersin.", "On skills and saving throws you're proficient in, you also add your **proficiency bonus** (+2 at levels 1–4). The sheet does the math; you just pick what to click.")],
        goster: [kagit('[data-act="roll-ab"]', T("Yetenekler", "Abilities"), T("Bir yeteneğe tıklamak o yetenekle kontrol atar.", "Click an ability to make a check with it."), ".panel"),
          kagit('[data-act="roll-save"]', T("Kurtarma zarları", "Saving throws"), T("Bir tehlikeden kaçınmak ya da direnmek için atılır.", "Rolled to avoid or resist a danger.")),
          kagit('[data-act="roll-skill"]', T("Beceriler", "Skills"), T("Soldaki nokta yetkinliği açar; yanındaki sayıya tıklamak beceri kontrolü atar.", "The dot toggles proficiency; click the number to roll the skill."), ".panel")] },
      { t: T("Yetenek kontrolü", "Ability checks"), dene: "d20", st: { tur: "kontrol", mod: 3, hedef: 15, adv: 0 },
        x: [T("Bir kapıyı zorlamak, sessizce yürümek, birini ikna etmek: hepsi yetenek kontrolüdür. {gm} zorluğu söyler ya da gizli tutar; sen d20 atıp değiştiricini eklersin.", "Forcing a door, sneaking, persuading someone: all ability checks. The {gm} names the difficulty or keeps it secret; you roll a d20 and add your modifier.")],
        denex: T("Önce +3 ile zorluk 15'e birkaç kez at. Sonra değiştiriciyi artır ve başarı sıklığının nasıl değiştiğine bak.", "Roll a few times with +3 against 15. Then raise the modifier and watch how often you succeed.") },
      { t: T("Avantaj ve dezavantaj", "Advantage and disadvantage"), dene: "d20", st: { tur: "kontrol", mod: 2, hedef: 15, adv: 1 },
        x: [T("İşler senin lehineyse **avantajla** atarsın: iki d20 atılır, yüksek olan sayılır. Aleyhineyse **dezavantaj**: düşük olan sayılır.", "When things favor you, you roll with **advantage**: two d20s, keep the higher. When they're against you, **disadvantage**: keep the lower."),
          T("Birden çok avantaj birikmez; hem avantajın hem dezavantajın varsa ikisi birbirini götürür ve normal atarsın.", "Several advantages don't stack, and if you have both advantage and disadvantage they cancel out.")],
        goster: [{ sel: '[data-adv="1"]', t: T("Avantaj", "Advantage"), x: T("Tepside avantajı seçince bir sonraki d20 iki kez atılır.", "Pick advantage in the tray and your next d20 is rolled twice.") }] },
      { t: T("Saldırı ve hasar", "Attacks and damage"), dene: "d20", st: { tur: "saldiri", mod: 5, hedef: 13, adv: 0 },
        x: [T("Saldırırken d20 + saldırı bonusu atarsın; hedefin **Zırh Sınıfı**na (ZS) eşit ya da üstüyse isabet edersin. İsabet edince silahının hasar zarını atarsın ve yetenek değiştiricini eklersin.", "To attack, roll d20 + attack bonus; if you meet or beat the target's **Armor Class** (AC), you hit. Then roll your weapon's damage die and add your ability modifier."),
          T("Saldırıda **doğal 20** her zaman isabettir ve kritik vuruştur: hasar zarlarını iki kez atarsın. **Doğal 1** her zaman ıskadır.", "On an attack, a **natural 20** always hits and is a critical hit: roll the damage dice twice. A **natural 1** always misses.")] },
      { t: T("Kontrol", "Check"), soru: { q: T("Saldırı zarında 20 geldi ama toplamın hedefin ZS'sinden düşük. Ne olur?", "Your attack die shows a 20, but your total is lower than the target's AC. What happens?"),
        c: [T("Iskalarsın, toplam düşük.", "You miss; the total is too low."), T("İsabet edersin ve kritik vuruştur; hasar zarlarını iki kez atarsın.", "You hit, and it's a critical hit; roll the damage dice twice."), T("Zar yeniden atılır.", "You reroll.")], d: 1,
        a: T("Saldırıda doğal 20 toplamdan bağımsız olarak isabet eder ve kritiktir. Bu yalnızca saldırılar için geçerlidir; yetenek kontrollerinde doğal 20 özel bir şey yapmaz.", "A natural 20 on an attack hits regardless of the total and is a critical. This only applies to attacks; on ability checks a natural 20 is nothing special.") } },
      { t: T("Savaşta sıran", "Your turn in combat"),
        x: [T("Savaş başlarken herkes **inisiyatif** atar (d20 + Çeviklik); sıra büyükten küçüğe gider. Turunda hareket edersin ve bir **eylem** yaparsın: saldırı, büyü, Atıl, Saklan, Yardım et… Bazı yetenekler sana bir **bonus eylem** de verir.", "When combat starts everyone rolls **initiative** (d20 + Dexterity); turns go from highest to lowest. On your turn you move and take one **action**: attack, cast a spell, Dash, Hide, Help… Some features also give you a **bonus action**."),
          T("Turun dışında bir kez **tepki** kullanabilirsin; örneğin yanından kaçan bir düşmana fırsat saldırısı.", "Once per round you can use a **reaction** outside your turn, such as an opportunity attack on a fleeing foe.")],
        goster: [...savasOyuncu, kagit('[data-act="roll-init"]', T("İnisiyatif", "Initiative"), T("Kağıttan da inisiyatif atabilirsin.", "You can also roll initiative from the sheet."))] },
      { t: T("Can puanı ve ölüm kurtarması", "Hit points and death saves"),
        x: [T("Hasar Can Puanını (CP) azaltır. CP 0'a inince bilincini kaybedersin ve her turunda **ölüm kurtarması** atarsın: 10 ve üstü başarı. Üç başarıda durumun düzelir, üç başarısızlıkta ölürsün.", "Damage lowers your Hit Points (HP). At 0 HP you fall unconscious and make a **death saving throw** each turn: 10 or higher is a success. Three successes stabilize you; three failures and you die."),
          T("Doğal 20 ile 1 CP'yle ayağa kalkarsın, doğal 1 iki başarısızlık sayılır. Kısa dinlenmede Can Zarı harcayarak, uzun dinlenmede tamamen iyileşirsin.", "A natural 20 gets you up with 1 HP; a natural 1 counts as two failures. Spend Hit Dice on a short rest to heal; a long rest heals you fully.")],
        goster: [kagit('[data-act="dmg"]', T("Hasar ve iyileşme", "Damage and healing"), T("Aldığın hasarı ya da iyileşmeyi buradan girersin.", "Enter damage or healing here.")),
          kagit('[data-act="roll-ds"]', T("Ölüm kurtarması", "Death save"), T("CP 0'dayken her turunda buna bas.", "Press this each turn while at 0 HP.")),
          kagit('[data-act="longrest"]', T("Uzun dinlenme", "Long rest"), T("CP'yi ve harcanan kaynakları yeniler.", "Restores HP and spent resources."))] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön. Öğreticiyi zar tepsisinin üstündeki düğmeyle istediğin zaman yeniden açabilirsin.", "Come back to this card when you're stuck. Reopen the tutorial any time from the button above the dice tray.")],
        kart: [[T("Temel atış", "Core roll"), T("d20 + değiştirici ≥ hedef", "d20 + modifier ≥ target")], [T("Avantaj", "Advantage"), T("2d20, yüksek olan; dezavantajda düşük olan", "2d20, keep higher; disadvantage keeps lower")],
          [T("Saldırı", "Attack"), T("d20 + bonus ≥ ZS; doğal 20 kritik, doğal 1 ıska", "d20 + bonus ≥ AC; natural 20 crits, natural 1 misses")], [T("Turun", "Your turn"), T("Hareket + eylem (+ bonus eylem), turda bir tepki", "Move + action (+ bonus action), one reaction per round")],
          [T("CP 0", "0 HP"), T("Ölüm kurtarması: 10+; üç başarı ya da üç başarısızlık", "Death saves: 10+; three successes or three failures")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Dünyayı anlatırsın, oyuncular ne yaptıklarını söyler, sen sonucu anlatırsın. Sonuç kesin değilse ve başarısızlığın ilginç bir bedeli varsa zar istersin; kolayca yapılabilecek bir şey için zar istemezsin.", "You describe the world, the players say what they do, and you narrate the result. Ask for a roll only when the outcome is uncertain and failure has an interesting cost; don't ask for rolls on easy tasks."),
          T("Zar istemeden önce iki şeyi söyle: hangi yetenekle (ve becerisiyle) atılacağını ve başarısızlığın ne anlama geleceğini.", "Before a roll, say two things: which ability (and skill) applies, and what failure would mean.")] },
      { t: T("Zorluk seçmek", "Choosing a difficulty"), dene: "d20", st: { tur: "kontrol", mod: 4, hedef: 20, adv: 0 },
        x: [T("Zorluk tablosu: çok kolay 5, kolay 10, orta 15, zor 20, çok zor 25, neredeyse imkânsız 30. Kararsız kalırsan 15 de.", "Difficulty table: very easy 5, easy 10, medium 15, hard 20, very hard 25, nearly impossible 30. When unsure, use 15.")],
        denex: T("Değiştiricisi +4 olan bir karakter zorluk 20'yi ne sıklıkla geçiyor? 15'te ne oluyor?", "How often does a +4 character beat 20? What about 15?") },
      { t: T("Avantaj vermek", "Granting advantage"),
        x: [T("İyi bir plan, uygun bir araç ya da yardım eden bir arkadaş avantaj verir. Karanlık, aceleyle yapılan iş ya da yaralanma dezavantaj getirir. Sayılarla uğraşmak yerine avantaj ya da dezavantaj ver.", "A good plan, the right tool or a helping friend grants advantage. Darkness, haste or injury imposes disadvantage. Give advantage or disadvantage instead of fiddling with numbers.")],
        soru: { q: T("Bir oyuncu arkadaşının kilidi açmasına yardım etmek istiyor. Kural olarak ne olur?", "A player wants to help a friend pick a lock. What does the rule say?"),
          c: [T("Yardım eden de atar, iki sonuç toplanır.", "The helper also rolls and the results are added."), T("Kilidi açan avantajla atar.", "The one picking the lock rolls with advantage."), T("Zorluk 5 düşer.", "The difficulty drops by 5.")], d: 1,
          a: T("Yardım et eylemi, yardım edilen kişiye bir sonraki kontrolünde avantaj verir.", "The Help action gives the helped creature advantage on its next check.") } },
      { t: T("Pasif değerler", "Passive scores"),
        x: [T("Her seferinde zar istemek oyunu yavaşlatır ve sırrı ele verir. **Pasif değer** 10 + o kontrolün değiştiricisidir. Pasif Algı'yı gizli bir tuzağın ya da saklanan bir yaratığın zorluğuyla karşılaştır; tutuyorsa fark ederler.", "Asking for a roll every time slows play and gives secrets away. A **passive score** is 10 + the check's modifier. Compare passive Perception to a hidden trap's or a hiding creature's DC; if it meets it, they notice."),
          T("Oyuncular kağıtlarında pasif Algı'yı görür; masa başlamadan önce herkesinkini bir yere not et.", "Players see passive Perception on their sheets; note everyone's down before you start.")] },
      { t: T("Canavar kartları", "Monster cards"),
        x: [T("Canavar kartları yalnızca sende görünür. Hazır yaratık listesinden bir yaratık seçebilir ya da boş bir kart açabilirsin. Karttaki saldırıya tıklamak saldırı ve hasar zarını atar.", "Monster cards are visible only to you. Pick from the ready-made creature list or start a blank card. Clicking an attack on the card rolls the attack and damage."),
          T("Bir yaratığın **Kademe Derecesi** (KD), o seviyedeki dört kişilik bir grubun onu zorlanarak yenebileceğini kabaca söyler.", "A creature's **Challenge Rating** (CR) roughly means a party of four characters of that level can beat it with some effort.")],
        goster: savasDm(T("Boş bir canavar kartı açar.", "Opens a blank monster card."), T("Önce karakterleri ve haritadaki canavarları sıraya ekle, sonra savaşı başlat. Sıradaki kişi vurgulanır.", "First add the characters and the monsters on the map to the order, then start combat. The current turn is highlighted."),
          [{ view: "savas", sel: '[data-act="mon-lib"]', t: T("Hazır yaratık", "Ready-made creature"), x: T("Açık lisanslı yaratık listesinden kart oluşturur.", "Creates a card from the open-license creature list.") },
            kartSel('[data-act="mon-atk"]', T("Saldır", "Attack"), T("Kartın saldırısını tek tıkla atar.", "Rolls the card's attack in one click."))]) },
      { t: T("Savaşı yürütmek", "Running combat"),
        x: [T("Herkes inisiyatif atar; aynı türden canavarlar tek bir inisiyatifle birlikte davranabilir. Her turda sırası gelen oyuncuya ne yaptığını sor. Canavarın CP'si yarıya inince bunu sayı vermeden anlat: \"Yaralı, geri çekilmeye bakıyor.\"", "Everyone rolls initiative; monsters of the same kind can share one. On each turn ask the active player what they do. When a monster drops below half HP, describe it without numbers: \"It's bloodied and looking for a way out.\""),
          T("Savaş tek seçenek değildir: kaçmak, pazarlık etmek ya da teslim almak da sonuçtur.", "Combat isn't the only option: fleeing, bargaining or taking prisoners are outcomes too.")] },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy during play.")],
        kart: [[T("Zorluklar", "DCs"), T("5 · 10 · 15 · 20 · 25 · 30", "5 · 10 · 15 · 20 · 25 · 30")], [T("Ne zaman zar?", "When to roll?"), T("Sonuç belirsiz ve başarısızlığın bedeli var", "Outcome uncertain and failure matters")],
          [T("Avantaj", "Advantage"), T("Sayı yerine avantaj ya da dezavantaj ver", "Give advantage or disadvantage instead of numbers")], [T("Pasif değer", "Passive score"), T("10 + değiştirici", "10 + modifier")],
          [T("Kritik", "Critical"), T("Saldırıda doğal 20: hasar zarları iki kez", "Natural 20 on an attack: damage dice twice")]] }
    ]
  };

  /* ================= ORC Fantastik (üç eylem) ================= */
  const pf2e = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Her kontrol aynıdır: **d20 + değiştirici, bir Zorluk Kademesine (ZK) karşı.** Farkı, sonucun dört dereceli olmasıdır: kritik başarı, başarı, başarısızlık ve kritik başarısızlık.", "Every check works the same: **d20 + modifier against a Difficulty Class (DC).** The twist is that results come in four degrees: critical success, success, failure and critical failure."),
          T("Turunda **üç eylem** harcarsın; ne yapacağını bu üç eylemle kurarsın.", "On your turn you spend **three actions**, and you build what you do from them.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Değiştirici iki parçadır: yetenek değiştiricisi ve **yeterlik**. Yeterlik rütbeleri: Eğitimsiz +0, Eğitimli seviye + 2, Uzman seviye + 4, Usta seviye + 6, Efsanevi seviye + 8.", "A modifier has two parts: the ability modifier and **proficiency**. Ranks: Untrained +0, Trained level + 2, Expert level + 4, Master level + 6, Legendary level + 8."),
          T("Kağıttaki rütbe harflerine tıklayarak rütbeyi değiştirirsin; sayılar kendiliğinden hesaplanır.", "Click the rank letters on the sheet to change a rank; the numbers update on their own.")],
        goster: [kagit('[data-act="pf-ab"]', T("Yetenekler", "Abilities"), T("Altı yeteneğin değiştiricileri.", "Your six ability modifiers."), ".panel"),
          kagit('[data-act="pf-save"]', T("Kurtarmalar", "Saves"), T("Dayanıklılık, Refleks ve İrade.", "Fortitude, Reflex and Will.")),
          kagit('[data-act="pf-skill"]', T("Beceriler", "Skills"), T("Bir beceriye tıklamak kontrol atar.", "Click a skill to roll it."), ".panel")] },
      { t: T("Dört başarı derecesi", "Four degrees of success"), dene: "pf2", st: { mod: 7, dc: 18, map: 0, cevik: 0 },
        x: [T("ZK'ye eşit ya da üstü **başarı**, 10 ya da daha fazla üstü **kritik başarı**. Altında kalmak **başarısızlık**, 10 ya da daha fazla altında kalmak **kritik başarısızlık**.", "Meet the DC for a **success**, beat it by 10 or more for a **critical success**. Below it is a **failure**, 10 or more below is a **critical failure**."),
          T("Doğal 20 sonucu bir derece yükseltir, doğal 1 bir derece düşürür.", "A natural 20 improves the result by one degree; a natural 1 worsens it by one.")],
        denex: T("Değiştiriciyi ve ZK'yi değiştir; kritik başarı için ne kadar fark gerektiğini gör.", "Change the modifier and DC to see how big a gap a critical needs.") },
      { t: T("Kontrol", "Check"), soru: { q: T("ZK 20. Zar 1 geldi ama değiştiricinle toplam 22. Sonuç ne?", "DC 20. The die shows 1, but your total is 22. What's the result?"),
        c: [T("Başarı, çünkü 22 ≥ 20.", "Success, since 22 ≥ 20."), T("Başarısızlık: başarı bir derece düşer.", "Failure: the success drops one degree."), T("Kritik başarısızlık, doğal 1 her zaman öyledir.", "Critical failure; a natural 1 always is.")], d: 1,
        a: T("Toplam başarı derecesini verir, sonra doğal 1 onu bir derece aşağı çeker: başarı → başarısızlık.", "The total gives a success, then the natural 1 pulls it down one degree: success → failure.") } },
      { t: T("Üç eylem", "Three actions"),
        x: [T("Turunda üç eylemin ve bir **tepkin** vardır. Yürü (Stride), Adım (Step), Saldır (Strike), Kalkanını Kaldır, Bir şey çıkar… her biri genellikle bir eylemdir. Çoğu büyü iki eylem sürer.", "Each turn you have three actions and one **reaction**. Stride, Step, Strike, Raise a Shield, Interact… each usually costs one action. Most spells take two."),
          T("Aynı turda ikinci saldırın −5, üçüncüsü −10 ceza alır (**çoklu saldırı cezası**); çevik silahla −4 ve −8. Bu yüzden üçüncü eylemi çoğu zaman başka bir şeye harcamak akıllıcadır.", "Your second attack in a turn takes −5 and the third −10 (**multiple attack penalty**); with an agile weapon −4 and −8. That's why the third action is often better spent on something else.")],
        dene: "pf2", st: { mod: 9, dc: 18, map: 1, cevik: 0 }, denex: T("Aynı saldırıyı 1., 2. ve 3. olarak dene; isabet oranının nasıl düştüğüne bak.", "Try the same attack as the 1st, 2nd and 3rd; watch how the hit chance falls.") },
      { t: T("Kahraman puanı", "Hero Points"),
        x: [T("Oturumu genellikle 1 Kahraman puanıyla başlarsın. Bir puan harcayıp bir kontrolü yeniden atarsın ve ikinci sonucu kullanırsın. Tüm puanlarını harcayarak ölmek üzereyken kurtulabilirsin.", "You usually start each session with 1 Hero Point. Spend one to reroll a check and use the second result. Spend all of them to avoid death when you're dying.")],
        goster: [kagit('[data-act="pf-hero"]', T("Kahraman puanı", "Hero Points"), T("Puanlarını buradan işaretlersin.", "Mark your points here.")),
          kagit('[data-act="pf-reroll"]', T("Yeniden at", "Reroll"), T("Son kontrolü bir puan karşılığı yeniden atar.", "Rerolls your last check for a point."))] },
      { t: T("Yaralanma ve koşullar", "Wounds and conditions"),
        x: [T("Can 0'a inince **Ölmek üzere 1** olursun (kritik vuruşla 2) ve Yaralı değerin buna eklenir. Her turunun başında ZK 10 + ölmek üzere değeriyle bir kurtarma kontrolü atarsın. Ölmek üzere 4'te karakter ölür.", "At 0 HP you become **dying 1** (2 from a critical hit), plus your wounded value. At the start of each turn you make a recovery check against DC 10 + your dying value. At dying 4 the character dies."),
          T("Sayılı koşullar (Korkmuş 2 gibi) değerleri kadar ceza verir. Kağıttaki koşul düğmeleri bunları kendiliğinden hesaba katar.", "Valued conditions (like frightened 2) apply a penalty equal to their value. The condition buttons on the sheet account for them automatically.")],
        goster: [kagit('[data-act="pf-hurt"]', T("Hasar al", "Take damage"), T("Hasarı buradan düşersin.", "Subtract damage here.")),
          kagit('[data-act="pf-cv"]', T("Ölmek üzere ve Yaralı", "Dying and Wounded"), T("Değerleri artırıp azaltırsın.", "Raise and lower these values.")),
          kagit('[data-act="pf-cond"]', T("Koşullar", "Conditions"), T("Etkin koşulları işaretlersin; cezalar kontrollere eklenir.", "Mark active conditions; their penalties apply to checks."))] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Temel atış", "Core roll"), T("d20 + değiştirici, ZK'ye karşı", "d20 + modifier vs DC")], [T("Dereceler", "Degrees"), T("±10 kritik; doğal 20/1 bir derece kaydırır", "±10 is a critical; natural 20/1 shifts one degree")],
          [T("Turun", "Your turn"), T("3 eylem + 1 tepki", "3 actions + 1 reaction")], [T("Çoklu saldırı", "Multiple attacks"), T("−5 / −10 (çevik −4 / −8)", "−5 / −10 (agile −4 / −8)")],
          [T("Yeterlik", "Proficiency"), T("Seviye + 2 / 4 / 6 / 8", "Level + 2 / 4 / 6 / 8")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Sahneyi anlatırsın, oyuncuların eylemleri için ZK belirlersin ve dört başarı derecesinin her birinin ne anlama geldiğini anlatırsın. Kritik başarı ve kritik başarısızlık ek bir şey getirmeli.", "You describe scenes, set DCs for actions, and narrate what each of the four degrees means. Critical successes and failures should add something extra.")] },
      { t: T("ZK belirlemek", "Setting DCs"), dene: "pf2", st: { mod: 6, dc: 15, map: 0, cevik: 0 },
        x: [T("Basit ZK'ler: eğitimsiz biri için 10, eğitimli 15, uzman 20, usta 30, efsanevi 40. Seviyeye bağlı bir iş için seviye ZK tablosunu kullan (seviye 1'de 15, 5'te 20, 10'da 27).", "Simple DCs: untrained 10, trained 15, expert 20, master 30, legendary 40. For level-based tasks use the level DC table (15 at level 1, 20 at 5, 27 at 10)."),
          T("Zorluğu ayarlamak için: çok kolay −5, kolay −2, zor +2, çok zor +5.", "To adjust: very easy −5, easy −2, hard +2, very hard +5.")] },
      { t: T("Karşılaşma dengesi", "Encounter balance"),
        x: [T("Dört kişilik grup için deneyim bütçesi: önemsiz 40, düşük 60, orta 80, ağır 120, aşırı 160. Her yaratığın değeri grubun seviyesine göre: 2 alt seviye 20, 1 alt 30, aynı seviye 40, 1 üst 60, 2 üst 80.", "Experience budget for a party of four: trivial 40, low 60, moderate 80, severe 120, extreme 160. Each creature's cost depends on party level: −2 is 20, −1 is 30, same level 40, +1 is 60, +2 is 80.")],
        soru: { q: T("Grup 3. seviye. Karşılarına 3. seviye iki yaratık çıkarıyorsun. Karşılaşma ne kadar zor?", "The party is level 3. You use two level-3 creatures. How tough is the encounter?"),
          c: [T("Düşük (60)", "Low (60)"), T("Orta (80)", "Moderate (80)"), T("Aşırı (160)", "Extreme (160)")], d: 1,
          a: T("Aynı seviyedeki her yaratık 40 değerinde; ikisi 80, yani orta bir karşılaşma.", "Each same-level creature costs 40; two make 80, a moderate encounter.") } },
      { t: T("Yaratık kartları ve savaş", "Creature cards and combat"),
        x: [T("İnisiyatif genellikle Algı kontrolüdür; gizlice yaklaşan biri Gizlilik ile atabilir. Kartlar yalnızca sende görünür ve saldırıların çoklu saldırı cezası kartta yazar.", "Initiative is usually a Perception check; someone sneaking up can roll Stealth instead. Cards are visible only to you and show attacks with their multiple attack penalties.")],
        goster: savasDm(T("Boş bir yaratık kartı açar.", "Opens a blank creature card."), T("Karakterleri ve haritadaki yaratıkları sıraya ekle, sonra başlat.", "Add characters and the creatures on the map, then start."),
          [kartSel('[data-act="pfm-atk"]', T("Saldırılar", "Strikes"), T("İlk, ikinci ve üçüncü saldırı ayrı düğmelerdir.", "First, second and third attacks are separate buttons.")),
            kartSel('[data-act="pfm-check"]', T("Algı ve kurtarmalar", "Perception and saves"), T("Yaratığın kontrollerini buradan atarsın.", "Roll the creature's checks here."))]) },
      { t: T("Kahraman puanı dağıtmak", "Awarding Hero Points"),
        x: [T("Oturum başında herkese 1 Kahraman puanı ver. Cesur, komik ya da grubun yararına bir hareket için oturum boyunca ek puan verebilirsin; bir karakterde en çok 3 puan olur.", "Give everyone 1 Hero Point at the start of a session. Award extra ones for brave, funny or selfless moments; a character holds at most 3.")] },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Basit ZK", "Simple DCs"), T("10 · 15 · 20 · 30 · 40", "10 · 15 · 20 · 30 · 40")], [T("Ayar", "Adjustments"), T("−5 · −2 · +2 · +5", "−5 · −2 · +2 · +5")],
          [T("Bütçe (4 kişi)", "Budget (4 PCs)"), T("40 · 60 · 80 · 120 · 160", "40 · 60 · 80 · 120 · 160")], [T("İnisiyatif", "Initiative"), T("Çoğunlukla Algı", "Usually Perception")]] }
    ]
  };

  /* ================= d100 Kozmik Korku ================= */
  const coc7 = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Sıradan insanları, araştırmacıları oynarsınız. Gizemi çözmeye çalışırken karşınıza anlaşılmaz ve tehlikeli şeyler çıkar. Savaş ölümcüldür; kaçmak ve saklanmak çoğu zaman en akıllıca seçimdir.", "You play ordinary people, investigators. While solving a mystery you face incomprehensible, dangerous things. Combat is deadly; running and hiding is often the smartest choice."),
          T("Temel kural: **d100 at, becerinin değerine eşit ya da altındaysa başarırsın.** Düşük atmak iyidir.", "The core rule: **roll d100; if you roll equal to or under your skill, you succeed.** Low is good.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Sekiz özellik ve onlarca beceri yüzdelik değerdir. Her değerin yanında **yarısı** (zor başarı) ve **beşte biri** (olağanüstü başarı) yazar.", "Eight characteristics and dozens of skills are percentages. Each shows its **half** (hard success) and **fifth** (extreme success)."),
          T("Ayrıca Şans, Akıl Sağlığı (SAN) ve Can Puanın vardır. Bir beceriye tıklamak d100 atar ve başarı düzeyini yazar.", "You also have Luck, Sanity (SAN) and Hit Points. Click a skill to roll d100 and see the level of success.")],
        goster: [kagit('[data-act="coc-ch"]', T("Özellikler", "Characteristics"), T("Özelliğe tıklamak d100 kontrolü atar.", "Click a characteristic to roll it."), ".panel"),
          kagit('[data-act="coc-skill"]', T("Beceriler", "Skills"), T("Başarılı kontrolde kutu işaretlenir; gelişim için gerekir.", "A success ticks the box, which you need for improvement."), ".panel"),
          kagit('[data-act="coc-san"]', T("Akıl sağlığı", "Sanity"), T("SAN kontrolü buradan atılır.", "Sanity rolls are made here."))] },
      { t: T("Başarı düzeyleri", "Levels of success"), dene: "coc", st: { deger: 50, zor: 1, bz: 0 },
        x: [T("Değerin altı **normal**, yarısının altı **zor**, beşte birinin altı **olağanüstü** başarıdır. 01 kritik başarı. Değerin 50'nin altındaysa 96-100, değilse yalnızca 100 **felakettir**.", "Under your value is a **regular** success, under half is **hard**, under a fifth is **extreme**. 01 is a critical. With a value under 50, 96–100 is a **fumble**; otherwise only 100 is."),
          T("{gm} bazen zor ya da olağanüstü başarı ister; o zaman normal başarı yetmez.", "Sometimes the {gm} asks for a hard or extreme success; then a regular success isn't enough.")] },
      { t: T("Bonus ve ceza zarları", "Bonus and penalty dice"), dene: "coc", st: { deger: 45, zor: 1, bz: 1 },
        x: [T("Koşullar lehineyse bir **bonus zarı** alırsın: fazladan bir onlar zarı atılır ve iyi olanı (düşük) kullanılır. Aleyhineyse **ceza zarı**: kötü olanı. Bonus ve ceza zarları birbirini götürür.", "When conditions favor you, you get a **bonus die**: roll an extra tens die and use the better (lower) one. When they're against you, a **penalty die**: use the worse. Bonus and penalty dice cancel out.")],
        goster: [{ sel: ['[data-cm="1"]', "#trayCoc"], t: T("Bonus ve ceza", "Bonus and penalty"), x: T("Tepside seçince bir sonraki d100 atışına eklenir.", "Pick in the tray; it applies to your next d100.") }] },
      { t: T("Atışı zorlamak", "Pushing a roll"), dene: "coc", st: { deger: 40, zor: 1, bz: 0 },
        x: [T("Başarısız bir atışı, ne yaptığını anlatarak bir kez daha deneyebilirsin: daha çok zaman, daha çok risk. Buna **zorlama** denir. Zorlanmış atış da başarısız olursa {gm} ağır bir bedel getirir.", "You can retry a failed roll once by describing what you do differently: more time, more risk. That's **pushing**. If the pushed roll fails too, the {gm} brings a severe consequence."),
          T("Savaş, akıl sağlığı ve şans atışları zorlanamaz.", "Combat, Sanity and Luck rolls can't be pushed.")],
        denex: T("Başarısız olunca Zorla düğmesi çıkar; ikinci sonucun ne getirdiğine bak.", "After a failure a Push button appears; see what the second result brings.") },
      { t: T("Kontrol", "Check"), soru: { q: T("Becerin 60. {gm} zor başarı istiyor. Zar 35 geldi. Sonuç ne?", "Your skill is 60. The {gm} asks for a hard success. You roll 35. What happens?"),
        c: [T("Başarı, çünkü 35 ≤ 60.", "Success, since 35 ≤ 60."), T("Başarısız: zor başarı için 30 ya da altı gerekir.", "Failure: a hard success needs 30 or less."), T("Olağanüstü başarı.", "Extreme success.")], d: 1,
        a: T("Zor başarı becerinin yarısıdır: 60'ın yarısı 30. 35 normal başarı olurdu ama bu atış için yeterli değil.", "A hard success is half the skill: 30. A 35 would be a regular success, which isn't enough here.") } },
      { t: T("Akıl sağlığı", "Sanity"),
        x: [T("Korkunç bir şeyle karşılaşınca SAN kontrolü atarsın: mevcut SAN'ın altına at. Başarıda az, başarısızlıkta çok SAN kaybedersin; kayıp \"0/1d6\" gibi yazılır.", "When you face something horrific you roll Sanity: under your current SAN. You lose a little on a success and more on a failure, written like \"0/1d6\"."),
          T("Tek seferde 5 ya da daha fazla SAN kaybedersen ZEK kontrolü atarsın; başarırsan gördüğünü kavrarsın ve **geçici deliliğe** girersin. Bir günde SAN'ının beşte birini kaybetmek **kalıcı delilik** getirir.", "If you lose 5 or more SAN at once, roll INT; if you succeed, you grasp what you saw and go **temporarily insane**. Losing a fifth of your SAN in one day brings **indefinite insanity**.")] },
      { t: T("Savaş ve gelişim", "Combat and improvement"),
        x: [T("Savaşta sıra ÇEV'e göredir, zar atılmaz. Biri sana saldırınca ya **kaçınırsın** ya da **karşılık verirsin**; iki atışın başarı düzeyleri karşılaştırılır. Tek darbede en yüksek Can'ının yarısını kaybetmek **ağır yaradır**.", "In combat, order follows DEX with no roll. When attacked you either **dodge** or **fight back**; both rolls' success levels are compared. Losing half your max HP in one blow is a **major wound**."),
          T("Başarılı kullandığın becerilerin kutusu işaretlenir. Senaryo sonunda her işaretli beceri için d100 at; becerinden yüksek atarsan 1d10 artar.", "Skills you use successfully get ticked. At the end of a scenario roll d100 for each ticked skill; roll over it and it improves by 1d10.")],
        goster: [...savasOyuncu] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Temel atış", "Core roll"), T("d100 ≤ beceri", "d100 ≤ skill")], [T("Düzeyler", "Levels"), T("Normal ≤ değer · zor ≤ yarısı · olağanüstü ≤ beşte biri", "Regular ≤ value · hard ≤ half · extreme ≤ fifth")],
          [T("Bonus / ceza", "Bonus / penalty"), T("Fazladan onlar zarı; iyisi ya da kötüsü", "Extra tens die; better or worse")], [T("Zorlama", "Pushing"), T("Bir kez daha dene; ikinci başarısızlık ağır bedel", "Try once more; a second failure costs dearly")],
          [T("SAN", "Sanity"), T("5+ kayıp: ZEK kontrolü, geçici delilik", "5+ loss: INT roll, temporary insanity")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Gizemi ve gerilimi yönetirsin. Hikâyenin ilerlemesi için şart olan bir ipucunu tek bir zara bağlama: zar, ipucunun nasıl ve hangi bedelle bulunduğunu belirlesin.", "You run the mystery and the tension. Don't hang a clue the story needs on a single roll; let the roll decide how it's found and at what cost."),
          T("Yalnızca başarısızlığın bir anlamı olduğunda zar iste.", "Ask for rolls only when failure means something.")] },
      { t: T("Zorluk", "Difficulty"), dene: "coc", st: { deger: 55, zor: 2, bz: 0 },
        x: [T("Sıradan durumlarda normal başarı yeter. Yetkin bir rakip ya da zorlu koşullar varsa **zor**, insan sınırlarını zorlayan işlerde **olağanüstü** başarı iste.", "A regular success is enough for ordinary situations. Ask for **hard** against a competent opponent or in tough conditions, and **extreme** for tasks at the edge of human ability."),
          T("İki taraf karşı karşıyaysa (karşıt atış) ikisi de atar; daha yüksek başarı düzeyi kazanır, eşitlikte yüksek değer.", "When two sides oppose each other, both roll; the higher level of success wins, and ties go to the higher value.")] },
      { t: T("Zorlamanın bedeli", "The cost of pushing"),
        x: [T("Oyuncu zorlamak isteyince ne yaptığını anlatmasını iste ve başarısızlığın neye mal olacağını **önceden ima et**. Zorlanmış atış başarısız olursa bu bedeli acımadan uygula: yaralanma, zaman kaybı, bir düşmanın uyanması.", "When a player pushes, have them describe what they do and **hint at the cost beforehand**. If the pushed roll fails, deliver it: an injury, lost time, something waking up.")],
        soru: { q: T("Bir oyuncu başarısız bir Kütüphane Kullanımı atışını zorlamak istiyor. İlk ne yapmalısın?", "A player wants to push a failed Library Use roll. What do you do first?"),
          c: [T("Hemen yeniden attır.", "Let them reroll right away."), T("Ne yaptığını anlatmasını iste ve ikinci başarısızlığın bedelini ima et.", "Ask how they push it and hint at the cost of failing again."), T("Bonus zarı ver.", "Give a bonus die.")], d: 1,
          a: T("Zorlama bir kurgu değişikliği ister; bedeli önceden sezdirmek oyuncunun kararını anlamlı kılar.", "Pushing needs a change in the fiction; hinting the cost makes the choice meaningful.") } },
      { t: T("Akıl sağlığı kayıpları", "Sanity losses"),
        x: [T("Korkunç bir şey görüldüğünde SAN kontrolü iste ve kaybı \"başarı/başarısızlık\" olarak söyle (ör. 1/1d6). Kartın Akıl Kaybı alanına bunu yazarsan unutmazsın.", "When something horrific is seen, ask for a Sanity roll and give the loss as \"success/failure\" (e.g. 1/1d6). Put it in the card's Sanity Loss field so you don't forget."),
          T("Delilik bir oyuncuyu masadan atmamalı; kısa süreli bir panik, takıntı ya da sanrı olarak oynanır.", "Insanity shouldn't remove a player from the game; play it as a short panic, obsession or delusion.")] },
      { t: T("Canavar kartları ve savaş", "Monster cards and combat"),
        x: [T("Sıra ÇEV'e göredir; hazır bir ateşli silahı olan araştırmacı +50 ile önce davranır. Ateşli silaha karşı kaçınılamaz, ancak siper alınabilir.", "Order follows DEX; an investigator with a readied firearm acts at +50. Firearms can't be dodged, only dived away from."),
          T("Kartlar yalnızca sende görünür; saldırıya tıklamak zarı ve hasarı atar.", "Cards are visible only to you; click an attack to roll it and its damage.")],
        goster: savasDm(T("Yeni bir yaratık kartı açar.", "Opens a new creature card."), T("Araştırmacıları ve haritadaki yaratıkları sıraya ekle; sıra ÇEV'e göre dizilir.", "Add investigators and creatures on the map; the order follows DEX."),
          [kartSel('[data-act="cocmon-atk"]', T("Saldırılar", "Attacks"), T("Saldırı ve hasar tek tıkla atılır.", "Attack and damage in one click."))]) },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Zorluk", "Difficulty"), T("Normal · zor (yarısı) · olağanüstü (beşte biri)", "Regular · hard (half) · extreme (fifth)")], [T("İpuçları", "Clues"), T("Şart olan ipucunu zara bağlama", "Don't gate essential clues behind a roll")],
          [T("Zorlama", "Pushing"), T("Bedeli önceden ima et", "Hint the cost first")], [T("SAN kaybı", "Sanity loss"), T("başarı/başarısızlık, ör. 0/1d6", "success/failure, e.g. 0/1d6")], [T("Savaş sırası", "Combat order"), T("ÇEV; hazır ateşli silah +50", "DEX; readied firearm +50")]] }
    ]
  };

  /* ================= d100 Evrensel ================= */
  const brp = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Her türe uyan yüzdelik bir sistem. Sınıf ve seviye yoktur; ne yaptığını beceriler anlatır ve kullandıkça gelişirler.", "A percentile system for any genre. There are no classes or levels; skills describe what you do and improve with use."),
          T("Temel kural: **d100 at, beceri yüzdesine eşit ya da altındaysa başarırsın.**", "The core rule: **roll d100; equal to or under your skill percentage is a success.**")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Özellikler GÜÇ, DAY, BOY, ZEK, İRA, ÇEV ve KAR'dır. Özellik zarları özelliğin beş katıdır: Efor (GÜÇ×5), Dayanım (DAY×5), Fikir (ZEK×5), Şans (İRA×5), Çeviklik (ÇEV×5).", "The characteristics are STR, CON, SIZ, INT, POW, DEX and CHA. Characteristic rolls are five times the value: Effort (STR×5), Stamina (CON×5), Idea (INT×5), Luck (POW×5), Agility (DEX×5).")],
        goster: [kagit('[data-act="br-ch"]', T("Özellik zarları", "Characteristic rolls"), T("Tıklayınca özelliğin beş katına karşı atar.", "Click to roll against five times the value."), ".panel"),
          kagit('[data-act="br-sk"]', T("Beceriler", "Skills"), T("Bir beceriye tıklamak d100 atar.", "Click a skill to roll d100."), ".panel")] },
      { t: T("Başarı düzeyleri", "Levels of success"), dene: "brp", st: { mod: "beceri", deger: 60 },
        x: [T("Becerinin beşte biri ve altı **özel başarı**, yirmide biri ve altı **kritik başarıdır**. Başarısızlık payının en üstteki yirmide biri **fiyaskodur**. 01-05 her zaman başarı, 96-00 her zaman başarısızlıktır.", "A fifth of your skill or less is a **special success**, a twentieth or less is a **critical**. The top twentieth of the failure range is a **fumble**. 01–05 always succeeds, 96–00 always fails.")] },
      { t: T("Kontrol", "Check"), soru: { q: T("Becerin 60. Zar 03 geldi. Sonuç ne?", "Your skill is 60. You roll 03. What's the result?"),
        c: [T("Başarı", "Success"), T("Özel başarı", "Special success"), T("Kritik başarı", "Critical success")], d: 2,
        a: T("60'ın yirmide biri 3'tür; 03 kritik başarıdır. 4-12 arası özel başarı olurdu.", "A twentieth of 60 is 3, so 03 is a critical. 4–12 would be a special success.") } },
      { t: T("Direnç tablosu", "Resistance table"), dene: "brp", st: { mod: "direnc", aktif: 13, edilgen: 10 },
        x: [T("İki özellik karşılaşınca (bir kapıyı kırmak, bir zehre dayanmak) şans **50 + (etkin − edilgen) × 5** yüzdesidir.", "When two characteristics clash (breaking a door, resisting a poison), the chance is **50 + (active − passive) × 5** percent.")] },
      { t: T("Savaş ve gelişim", "Combat and improvement"),
        x: [T("Sıra ÇEV'e göredir. Başarılı bir saldırıya karşı savunan **kaçınabilir** ya da **karşılayabilir**. Özel başarı silahı deler ya da sersemletir, kritik zırhı yok sayar. Zırh hasardan düşülür.", "Order follows DEX. Against a successful attack the defender may **dodge** or **parry**. A special success impales or knocks back, a critical ignores armor. Armor reduces damage."),
          T("Başarıyla kullandığın becerileri işaretle; macera sonunda d100 at, beceriden yüksek gelirse beceri artar.", "Mark skills you use successfully; at the end of an adventure roll d100, and if you beat the skill it improves.")],
        goster: [...savasOyuncu, kagit('[data-act="br-atk"]', T("Silahlar", "Weapons"), T("Saldırı başarılıysa hasar kendiliğinden atılır.", "On a hit, damage is rolled for you."))] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Temel atış", "Core roll"), T("d100 ≤ beceri %", "d100 ≤ skill %")], [T("Özel / kritik", "Special / critical"), T("≤ 1/5 · ≤ 1/20", "≤ 1/5 · ≤ 1/20")],
          [T("Her zaman", "Always"), T("01-05 başarı · 96-00 başarısızlık", "01–05 success · 96–00 failure")], [T("Direnç", "Resistance"), T("50 + (etkin − edilgen) × 5", "50 + (active − passive) × 5")], [T("Özellik zarı", "Characteristic roll"), T("Özellik × 5", "Characteristic × 5")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Sistem her türe uyar; türün havasını sen belirlersin. Zorluğu sayı uydurmak yerine beceri yüzdesini değiştirerek ayarlarsın: **kolay iş becerinin iki katı, zor iş yarısı.**", "The system fits any genre; you set the tone. Adjust difficulty by changing the skill percentage rather than inventing numbers: **easy tasks double the skill, difficult ones halve it.**")],
        soru: { q: T("Becerisi 50 olan bir karakter zor bir işe girişiyor. Hedef kaç?", "A character with skill 50 attempts a difficult task. What's the target?"),
          c: [T("50", "50"), T("25", "25"), T("100", "100")], d: 1, a: T("Zor işte beceri yarıya iner: 25.", "On a difficult task the skill is halved: 25.") } },
      { t: T("Atışları okumak", "Reading rolls"), dene: "brp", st: { mod: "beceri", deger: 45 },
        x: [T("Özel ve kritik başarılar ek bir şey getirmeli: daha çok hasar, daha hızlı sonuç, fazladan bilgi. Fiyasko ise işleri kötüleştirir.", "Specials and criticals should add something: more damage, faster results, extra information. A fumble makes things worse.")] },
      { t: T("Direnç tablosu", "Resistance table"), dene: "brp", st: { mod: "direnc", aktif: 10, edilgen: 14 },
        x: [T("Cansız bir engele ya da bir zehre karşı özellikleri karşılaştır: kapının sağlamlığı GÜÇ'e, zehrin gücü DAY'a karşı.", "Compare characteristics against obstacles or poisons: a door's sturdiness against STR, a poison's potency against CON.")] },
      { t: T("Yaratık kartları", "Creature cards"),
        goster: savasDm(T("Yeni bir yaratık kartı açar.", "Opens a new creature card."), T("Karakterleri ve yaratıkları sıraya ekle; sıra ÇEV'e göre.", "Add characters and creatures; order follows DEX."),
          [kartSel('[data-act="br-matk"]', T("Saldırılar", "Attacks"), T("Yaratığın saldırısını atar.", "Rolls the creature's attack."))]),
        x: [T("Kartlar yalnızca sende görünür. KK, zırh ve saldırı yüzdelerini girersin; saldırıya tıklamak d100 ve hasarı atar.", "Cards are visible only to you. Enter HP, armor and attack percentages; click an attack to roll d100 and damage.")] },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Zorluk", "Difficulty"), T("Kolay ×2 · zor ×½", "Easy ×2 · difficult ×½")], [T("Direnç", "Resistance"), T("50 + (etkin − edilgen) × 5", "50 + (active − passive) × 5")], [T("Sıra", "Order"), T("ÇEV", "DEX")]] }
    ]
  };

  /* ================= d6 Zar Havuzu ================= */
  const yze = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Bir şey denediğinde bir avuç altı yüzlü zar atarsın. **Her 6 bir başarıdır**; çoğu iş için bir başarı yeter.", "When you try something, you roll a handful of six-sided dice. **Every 6 is a success**; most actions need just one."),
          T("Havuz üç parçadan oluşur: özellik (temel zarlar), beceri ve ekipman. Masanın şablonu özelliklerin ve becerilerin adını belirler.", "The pool has three parts: attribute (base dice), skill and gear. The table's template sets the names of attributes and skills.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Özelliklerin hem zar sayısıdır hem de dayanıklılığın: hasar ve stres özelliklerden düşer. Bir özellik 0'a inerse karakter **kırılır** ve yardım almadan toparlanamaz.", "Attributes are both your dice and your resilience: damage and stress reduce them. If one hits 0 the character is **broken** and can't recover without help.")],
        goster: [kagit('[data-act="yze-attr"]', T("Özellikler", "Attributes"), T("Tıklayınca o özellikle bir havuz hazırlanır.", "Click to build a pool from that attribute."), ".panel"),
          kagit('[data-act="yze-skill"]', T("Beceriler", "Skills"), T("Beceri, ilgili özellikle birlikte atılır.", "A skill rolls together with its attribute."), ".panel"),
          kagit('[data-act="yze-usegear"]', T("Ekipman", "Gear"), T("Ekipman bonusu havuza zar ekler.", "Gear bonus adds dice to the pool."))] },
      { t: T("Zar havuzu", "The dice pool"), dene: "yze", st: { oz: 3, bec: 2, ekip: 1 },
        x: [T("Özellik + beceri + ekipman kadar zar atarsın; 6'ları sayarsın. Fazladan 6'lar **gösteri** satın alır: daha çok hasar, fazladan bilgi, birine yardım.", "Roll attribute + skill + gear dice and count the sixes. Extra sixes buy **stunts**: more damage, extra info, helping someone.")],
        denex: T("Renkler: koyu temel, yeşil beceri, sarı ekipman zarı.", "Colors: dark is base, green is skill, yellow is gear.") },
      { t: T("Zorlamak", "Pushing"), dene: "yze", st: { oz: 2, bec: 1, ekip: 1 },
        x: [T("Sonucu beğenmezsen havuzu **zorlayabilirsin**: 6 gelmeyen zarlar yeniden atılır. Ama temel zarlarda 1 kalanlar özelliğine hasar, ekipman zarındaki 1'ler ekipmanına zarar verir.", "If you don't like the result you can **push**: every die that isn't a 6 is rerolled. But 1s on base dice damage your attribute, and 1s on gear dice damage your gear."),
          T("Bir atışı yalnızca bir kez zorlayabilirsin.", "You can push a roll only once.")],
        denex: T("At, sonra Zorla'ya bas; 1'lerin ne getirdiğine bak.", "Roll, then press Push; see what the 1s cost.") },
      { t: T("Kontrol", "Check"), soru: { q: T("Atışını zorladın. Temel zarlarında iki tane 1 var. Ne olur?", "You pushed. Two of your base dice show 1. What happens?"),
        c: [T("Hiçbir şey; 1'ler yalnızca başarısızlıktır.", "Nothing; 1s are just failures."), T("İlgili özelliğin 2 hasar alır.", "The related attribute takes 2 damage."), T("Ekipmanın kırılır.", "Your gear breaks.")], d: 1,
        a: T("Zorlanmış atışta temel zarlardaki her 1 o özelliğe bir hasar verir; ekipman zarındaki 1'ler ekipmana zarar verir.", "On a pushed roll each base-die 1 deals one damage to the attribute; gear-die 1s damage gear.") } },
      { t: T("Savaşta sıran", "Your turn in combat"),
        x: [T("Savaş başlarken herkes 1-10 arası bir inisiyatif kartı çeker; küçük sayı önce davranır. Turunda bir **yavaş** ve bir **hızlı** eylem ya da iki hızlı eylem yaparsın. Saldırmak yavaş, koşmak ya da siper almak hızlı bir eylemdir.", "When combat starts everyone draws an initiative card from 1–10; lowest goes first. On your turn you take one **slow** and one **fast** action, or two fast ones. Attacking is slow; running or taking cover is fast.")],
        goster: [...savasOyuncu, { sel: ['[data-yzroll]', "#trayYze"], t: T("Havuz tepside", "Pool in the tray"), x: T("Havuzu tepsiden de kurup atabilirsin.", "You can also build and roll a pool in the tray.") }] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Temel atış", "Core roll"), T("Özellik + beceri + ekipman d6; her 6 bir başarı", "Attribute + skill + gear d6; each 6 is a success")], [T("Zorlama", "Pushing"), T("6 olmayanları yeniden at; 1'ler hasar", "Reroll non-6s; 1s deal damage")],
          [T("Tur", "Turn"), T("Yavaş + hızlı ya da iki hızlı", "Slow + fast, or two fast")], [T("Kırılma", "Broken"), T("Bir özellik 0'da", "An attribute at 0")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Yalnızca bir risk varken ve başarısızlık ilginç olacaksa zar iste. Zorluk sayıyla değil zar ekleyip çıkararak ayarlanır: iyi koşullar +1 ile +3 zar, kötü koşullar −1 ile −3 zar.", "Ask for a roll only when there's risk and failure is interesting. Difficulty is set by adding or removing dice, not by numbers: good conditions +1 to +3 dice, bad conditions −1 to −3.")] },
      { t: T("Sonucu okumak", "Reading results"), dene: "yze", st: { oz: 3, bec: 1, ekip: 0 },
        x: [T("Hiç 6 yoksa iş başarısız olur; ama oyuncu zorlamayı seçebilir. Zorlamanın bedelini (1'ler) sen anlatırsın: yorgunluk, yaralanma, bozulan ekipman.", "No sixes means failure, but the player may push. You narrate the cost of the 1s: exhaustion, injury, broken gear.")],
        soru: { q: T("Bir oyuncu zorlamadan önce sana ne olacağını soruyor. Ne söylersin?", "Before pushing, a player asks what will happen. What do you say?"),
          c: [T("Hiçbir şey söylemem, sürpriz olsun.", "Nothing; let it be a surprise."), T("1'lerin ne kadar hasar vereceğini ve ekipmanın riskini hatırlatırım.", "I remind them what 1s cost and the risk to their gear."), T("Zorlamayı yasaklarım.", "I forbid pushing.")], d: 1,
          a: T("Zorlama oyuncunun kararıdır; bedelin açık olması kararı anlamlı kılar.", "Pushing is the player's choice; a clear cost makes the choice meaningful.") } },
      { t: T("Canavarlar", "Monsters"),
        x: [T("Canavarların çoğu bir **d6 saldırı tablosuyla** davranır: zar atıp satırı seçersin, böylece sen de ne olacağını bilemezsin. Kartta sağlık, zırh ve saldırı tablosu durur.", "Most monsters act from a **d6 attack table**: roll and pick the row, so even you don't know what's coming. The card holds health, armor and the table.")],
        goster: savasDm(T("Yeni bir canavar kartı açar.", "Opens a new monster card."), T("Karakterleri at ve ekle düğmesi inisiyatif kartlarını kendiliğinden dağıtır.", "The roll-and-add button deals initiative cards automatically."),
          [kartSel('[data-act="yzemon-atk"]', T("Saldırı tablosu", "Attack table"), T("d6 atıp saldırıyı seçer.", "Rolls d6 and picks the attack."))]) },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Zorluk", "Difficulty"), T("±1 ile ±3 zar", "±1 to ±3 dice")], [T("Zorlama", "Pushing"), T("Bedeli sen anlatırsın", "You narrate the cost")], [T("Canavar", "Monster"), T("d6 saldırı tablosu", "d6 attack table")], [T("İnisiyatif", "Initiative"), T("1-10 kart, küçük önce", "1–10 card, lowest first")]] }
    ]
  };

  /* ================= Canavar Avı (PbtA) ================= */
  const motw = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Bir kasabayı tehdit eden canavarı avlayan avcıları oynarsınız. Önce kurgu gelir: ne yaptığını anlatırsın. Yaptığın şey bir **hamlenin** tetiğine uyarsa zar atarsın.", "You play hunters stopping a monster that threatens a town. Fiction comes first: you describe what you do. When that matches a **move**'s trigger, you roll."),
          T("Zar her zaman **2d6 + değer**dir: 10+ tam başarı, 7-9 bedelli başarı, 6- ıska.", "The roll is always **2d6 + a rating**: 10+ full success, 7–9 success with a cost, 6− miss.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Beş değerin var: Cazibe, Soğukkanlılık, Keskinlik, Sertlik ve Tuhaflık; −1 ile +3 arası. Temel hamlelerin her biri bir değere bağlıdır; hamleye tıklamak doğru değerle zar atar.", "You have five ratings: Charm, Cool, Sharp, Tough and Weird, from −1 to +3. Each basic move uses one; clicking the move rolls with the right rating.")],
        goster: [kagit('[data-act="mw-rating"]', T("Değerler", "Ratings"), T("Beş değerin.", "Your five ratings."), ".panel"),
          kagit('[data-act="mw-move"]', T("Temel hamleler", "Basic moves"), T("Hamleye tıklamak 2d6 + değer atar ve sonucu yazar.", "Click a move to roll 2d6 + rating and read the result."), ".panel")] },
      { t: T("Hamle atışı", "Rolling a move"), dene: "pbta", st: { deger: 1, ileri: 0 },
        x: [T("7-9 en sık gelen sonuçtur ve oyunun tadı oradadır: istediğini alırsın ama bir şey ters gider ya da zor bir seçim yaparsın.", "7–9 is the most common result and where the game lives: you get it, but something goes wrong or you face a hard choice.")] },
      { t: T("Kontrol", "Check"), soru: { q: T("Soğukkanlılığın +1, zarlar 3 ve 4. Sonuç ne?", "Your Cool is +1 and you roll 3 and 4. What's the result?"),
        c: [T("Tam başarı", "Full success"), T("Bedelli başarı (7-9)", "Success with a cost (7–9)"), T("Iska", "Miss")], d: 1, a: T("3 + 4 + 1 = 8: bedelli başarı.", "3 + 4 + 1 = 8: success with a cost.") } },
      { t: T("Şans ve zarar", "Luck and harm"),
        x: [T("Yedi şans kutun var ve geri gelmez. Bir şans harcayıp bir atışı 12 sayabilir ya da aldığın bir zararı yok sayabilirsin.", "You have seven Luck boxes and they don't come back. Spend one to count a roll as 12, or to ignore harm you just took."),
          T("Silahların zarar değeri vardır, zırh bunu azaltır. 4 ve üstü zararda durumun **dengesizdir** ve tedavi edilmezse kötüleşir; 8'de avcı ölür.", "Weapons deal harm, armor reduces it. At 4 or more harm you're **unstable** and get worse without treatment; at 8 the hunter dies.")],
        goster: [kagit('[data-act="mw-luck"]', T("Şans", "Luck"), T("Harcadığın şansı işaretlersin.", "Mark spent Luck.")), kagit('[data-act="mw-harm"]', T("Zarar", "Harm"), T("Aldığın zararı işaretlersin.", "Mark harm you take."))] },
      { t: T("Deneyim ve yardım", "Experience and helping"),
        x: [T("Her ıskada bir deneyim işaretlersin; beş deneyimde bir gelişim seçersin. Başarısızlık seni geliştirir.", "Mark experience on every miss; at five you pick an improvement. Failure makes you better."),
          T("Bir avcıya yardım etmek Soğukkanlılıkla atılır: 10+ onun zarına +1, 7-9 yine +1 ama sen de tehlikeye girersin.", "Helping another hunter rolls Cool: 10+ gives them +1, 7–9 also gives +1 but exposes you to trouble.")],
        goster: [kagit('[data-act="mw-xp"]', T("Deneyim", "Experience"), T("Iskalarda kendiliğinden artar.", "Goes up on misses automatically."))] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Temel atış", "Core roll"), T("2d6 + değer", "2d6 + rating")], [T("Sonuç", "Results"), T("10+ tam · 7-9 bedelli · 6- ıska", "10+ full · 7–9 cost · 6− miss")],
          [T("Şans", "Luck"), T("Atışı 12 say ya da zararı yok say", "Count a roll as 12 or ignore harm")], [T("Zarar", "Harm"), T("4+ dengesiz · 8 ölüm", "4+ unstable · 8 dead")], [T("Deneyim", "Experience"), T("Her ıskada 1", "1 per miss")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Gizemi ve canavarı oynarsın. **Zar atmazsın**: zarları oyuncular atar, sen sonuçlarını anlatırsın. Hazırlığın bir gizem: canavar, yardakçıları, kurbanlar, yerler ve bir geri sayım.", "You play the mystery and the monster. **You don't roll**: players roll, you narrate the results. Your prep is a mystery: the monster, its minions, victims, locations and a countdown.")] },
      { t: T("{gm} hamleleri", "{gm} moves"),
        x: [T("Bir oyuncu ıskaladığında ya da sana bir fırsat verdiğinde bir hamle yaparsın. Hamlen kurgunun içinden gelmeli.", "When a player misses or hands you an opportunity, you make a move. Your move should come from the fiction.")],
        liste: [T("Zarar ver ya da bir tehdidi göster", "Inflict harm, or reveal a threat"), T("Avcıları ayır, bir kaynağı tüket", "Separate the hunters, use up a resource"), T("Bir bedel iste ya da zor bir seçim sun", "Demand a cost, or offer a hard choice"), T("Kötü bir haber ver, canavarın gücünü göster", "Deliver bad news, show the monster's power")],
        soru: { q: T("Bir avcı 7-9 aldı. En uygun karşılık hangisi?", "A hunter gets 7–9. Which response fits best?"),
          c: [T("Başarısız olduğunu söylerim.", "I say they fail."), T("Başarırlar ama bir bedel ya da zor bir seçimle.", "They succeed, but with a cost or a hard choice."), T("Hiçbir şey olmaz.", "Nothing happens.")], d: 1,
          a: T("7-9 başarıdır, ama bedeli vardır; hamlenin 7-9 satırı neyi seçeceğini söyler.", "7–9 is a success with a cost; the move's 7–9 line tells you what.") } },
      { t: T("Gizem geri sayımı", "Mystery countdown"),
        x: [T("Avcılar müdahale etmezse olaylar Gün'den Gece yarısı'na doğru kötüleşir. Her basamağa ne olacağını önceden yaz; avcılar oyalandıkça işaretle.", "If the hunters don't step in, things get worse from Day toward Midnight. Write what happens at each step beforehand and mark it as the hunters dawdle.")],
        goster: [{ view: "savas", sel: '[data-act="newmon"]', t: T("Canavar kartı", "Monster card"), x: T("Gizemin canavarı bu kartta durur.", "The mystery's monster lives on this card.") },
          kartSel('[data-act="mwm-count"]', T("Geri sayım", "Countdown"), T("Gün, Gölgeler, Alacakaranlık, Gün batımı, Akşam karanlığı, Gece yarısı.", "Day, Shadows, Dusk, Sunset, Nightfall, Midnight.")),
          kartSel('[data-act="mwm-atk"]', T("Saldırılar", "Attacks"), T("Canavarın saldırılarının zararı.", "The monster's attacks and their harm.")),
          kartSel('[data-act="mwm-harm"]', T("Zarar kapasitesi", "Harm capacity"), T("Canavar zayıflığı kullanılmadan ölmez.", "The monster won't die unless its weakness is used."))] },
      { t: T("Olasılıkları gör", "See the odds"), dene: "pbta", st: { deger: 0, ileri: 0 },
        x: [T("+0 değerle bile sonuçların çoğu 7-9'dur. Oyuncular +2 ve +3'lerini kullandıkça işler hızlanır; zorluk zardan değil, senin hamlelerinden gelir.", "Even at +0 most results are 7–9. As players use their +2s and +3s things speed up; the challenge comes from your moves, not the dice.")] },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Zar", "Dice"), T("{gm} atmaz; oyuncular atar", "The {gm} never rolls")], [T("Iska ya da fırsat", "Miss or opening"), T("Bir hamle yap", "Make a move")], [T("Geri sayım", "Countdown"), T("Gün → Gece yarısı", "Day → Midnight")], [T("Canavar", "Monster"), T("Yalnızca zayıflığıyla ölür", "Only dies to its weakness")]] }
    ]
  };

  /* ================= PbtA Zindan ================= */
  const dw = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Klasik bir zindan macerası, hamlelerle oynanır. Önce kurgu: ne yaptığını anlatırsın; bir hamle tetiklenirse **2d6 + değiştirici** atarsın. 10+ tam başarı, 7-9 bedelli başarı, 6- ıska.", "A classic dungeon adventure played with moves. Fiction first: you describe what you do; if a move triggers, roll **2d6 + modifier**. 10+ full success, 7–9 with a cost, 6− miss.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Altı değerin (GÜÇ, ÇEV, DAY, ZEK, BİL, KAR) birer düzeltmesi vardır: 9-12 arası +0, 13-15 +1, 16-17 +2, 18 +3. Sınıfın hasar zarını, Can Puanını ve yükünü belirler.", "Your six stats (STR, DEX, CON, INT, WIS, CHA) each have a modifier: 9–12 is +0, 13–15 +1, 16–17 +2, 18 +3. Your class sets your damage die, HP and load.")],
        goster: [kagit('[data-act="dw-stat"]', T("Değerler", "Stats"), T("Değerlere tıklayınca düzeltmeyle zar atar.", "Click a stat to roll with its modifier."), ".panel"),
          kagit('[data-act="dw-move"]', T("Temel hamleler", "Basic moves"), T("Hamleye tıklamak doğru değerle atar ve sonucu yazar.", "Click a move to roll with the right stat."), ".panel")] },
      { t: T("Hamle atışı", "Rolling a move"), dene: "pbta", st: { deger: 1, ileri: 0 },
        x: [T("Temel hamleler: Kes ve biç (GÜÇ), Uzaktan saldır (ÇEV), Tehlikeye meydan oku, Savun, Bilgi dök (ZEK), Gerçeği gör (BİL), Pazarlık (KAR), Yardım et ya da engelle (bağ).", "Basic moves: Hack and Slash (STR), Volley (DEX), Defy Danger, Defend, Spout Lore (INT), Discern Realities (WIS), Parley (CHA), Aid or Interfere (bond).")] },
      { t: T("Kontrol", "Check"), soru: { q: T("Kes ve biç'te 7-9 aldın. Ne olur?", "You get 7–9 on Hack and Slash. What happens?"),
        c: [T("Hasar verirsin ve düşman da sana saldırır.", "You deal damage and the enemy attacks you."), T("Iskalarsın.", "You miss."), T("İki kat hasar verirsin.", "You deal double damage.")], d: 0,
        a: T("7-9'da hasarını verirsin ama düşmanın saldırısına açık kalırsın. 10+'da ek hasar ya da saldırıdan kaçınmak arasında seçersin.", "On 7–9 you deal damage but take the enemy's attack. On 10+ you also avoid it or deal extra damage.") } },
      { t: T("Hasar ve son nefes", "Damage and last breath"),
        x: [T("Aldığın hasardan zırhın düşülür. KK 0 olunca **Son nefes** hamlesini atarsın (2d6, değer eklenmez): 10+ hayatta kalırsın, 7-9 Ölüm bir pazarlık önerir, 6- ölürsün.", "Armor reduces damage you take. At 0 HP you make the **Last Breath** move (2d6, no stat): 10+ you live, 7–9 Death offers a bargain, 6− you die.")],
        goster: [kagit('[data-act="dw-hurt"]', T("Hasar", "Damage"), T("Aldığın hasarı buradan düşersin.", "Subtract damage here.")), kagit('[data-act="dw-dmg"]', T("Hasar zarı", "Damage die"), T("Sınıfının hasar zarını atar.", "Rolls your class damage die."))] },
      { t: T("Deneyim ve bağlar", "Experience and bonds"),
        x: [T("Her ıskada 1 deneyim kazanırsın; seviye + 7 deneyime ulaşınca seviye atlarsın. Bağlar yoldaşlarınla ilişkini anlatır; yardım ederken ya da engellerken bağ sayısını eklersin.", "You mark 1 XP on every miss; at level + 7 XP you level up. Bonds describe your ties to companions; you add them when you aid or interfere.")],
        goster: [kagit('[data-act="dw-addbond"]', T("Bağlar", "Bonds"), T("Yeni bir bağ ekler.", "Adds a new bond."))] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Temel atış", "Core roll"), T("2d6 + düzeltme", "2d6 + modifier")], [T("Sonuç", "Results"), T("10+ · 7-9 · 6-", "10+ · 7–9 · 6−")], [T("Son nefes", "Last breath"), T("KK 0'da 2d6", "2d6 at 0 HP")], [T("Deneyim", "XP"), T("Her ıskada 1; seviye + 7'de seviye", "1 per miss; level up at level + 7")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Gündemin: dünyayı fantastik kıl, oyuncuların hayatını maceralarla doldur, ne olacağını görmek için oyna. Oyuncular zar atar; sen yalnızca canavarların hasarını atarsın.", "Your agenda: portray a fantastic world, fill the characters' lives with adventure, play to find out what happens. Players roll; you only roll monster damage.")] },
      { t: T("{gm} hamleleri", "{gm} moves"),
        x: [T("Oyuncular sana baktığında yumuşak bir hamle yaparsın: tehlikeyi göster, bir seçim sun. Bir ıskada ya da altın bir fırsatta sert hamle: hasar ver, bir şeyi al götür, durumu kötüleştir.", "When players look to you, make a soft move: show danger, offer a choice. On a miss or a golden opportunity, make a hard move: deal damage, take something away, make things worse.")],
        liste: [T("Bir tehlikenin işaretini göster", "Show signs of an approaching threat"), T("Hasar ver", "Deal damage"), T("Kaynaklarını tüket", "Use up their resources"), T("Sınıflarının bir dezavantajını öne çıkar", "Point to a downside of their class"), T("Bir bedelle fırsat sun", "Offer an opportunity, with or without cost")],
        soru: { q: T("Sert bir hamleyi ne zaman yaparsın?", "When do you make a hard move?"),
          c: [T("Her turda", "Every turn"), T("Bir ıskada ya da oyuncular altın bir fırsat verdiğinde", "On a miss, or when players hand you a golden opportunity"), T("Hiçbir zaman", "Never")], d: 1,
          a: T("Iska ya da altın fırsat sert hamle içindir; geri kalan zamanlarda yumuşak hamleyle tehlikeyi gösterirsin.", "Misses and golden opportunities are for hard moves; otherwise use soft moves to show danger.") } },
      { t: T("Canavar kartları", "Monster cards"),
        x: [T("Kartta KK, zırh, hasar zarı, etiketler, içgüdü ve canavarın hamleleri durur. Canavar bir oyuncuya zarar verince hasar zarını sen atarsın.", "The card holds HP, armor, damage die, tags, instinct and the monster's moves. When it hurts a player, you roll its damage.")],
        goster: savasDm(T("Yeni bir canavar kartı açar.", "Opens a new monster card."), T("Bu sistemde sabit bir sıra yoktur; sahneyi oyuncular arasında dolaştır. Sıra listesi yalnızca kimin konuştuğunu izlemek için.", "There's no fixed order in this system; move the spotlight between players. The list only tracks who's acting."),
          [kartSel('[data-act="dw-mdmg"]', T("Hasar", "Damage"), T("Canavarın hasar zarını atar.", "Rolls the monster's damage."))]) },
      { t: T("Olasılıkları gör", "See the odds"), dene: "pbta", st: { deger: 0, ileri: 0 }, x: [T("+0 bir karakter yaklaşık her iki atıştan birinde 7-9 alır. Bedelleri çeşitlendirmek oyunu canlı tutar.", "A +0 character gets 7–9 about every other roll. Varying the costs keeps play lively.")] },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Gündem", "Agenda"), T("Fantastik dünya, macera, ne olacağını gör", "Fantastic world, adventure, find out")], [T("Yumuşak hamle", "Soft move"), T("Tehlikeyi göster", "Show the danger")], [T("Sert hamle", "Hard move"), T("Iskada ya da altın fırsatta", "On a miss or golden opportunity")], [T("Zar", "Dice"), T("Yalnızca canavar hasarı", "Only monster damage")]] }
    ]
  };

  /* ================= Forged in the Dark ================= */
  const fitd = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Gizli işler çeviren bir çeteyi oynarsınız. İşler uzun uzun planlanmaz: grup bir plan türü ve bir ayrıntı seçer, sonra doğrudan işin ortasından başlanır.", "You play a crew doing illicit jobs. Jobs aren't planned at length: the group picks a plan type and one detail, then play jumps straight into the action."),
          T("Zar: eylemindeki nokta kadar d6 at, **en yüksek** zara bak. 6 tam başarı, 4-5 bedelli başarı, 1-3 kötü sonuç. İki 6 kritiktir.", "Dice: roll d6s equal to your action rating and read the **highest**. 6 is a full success, 4–5 a partial one, 1–3 a bad outcome. Two 6s is a critical.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("On iki eylem üç özelliğe ayrılır: **Sezgi** (İz sür, İncele, Gözle, Kurcala), **Ustalık** (İncelik, Sinsilik, Çatış, Yık), **İrade** (Uyum, Buyur, Kaynaş, Etkile). Her eylemde 0-4 nokta olur.", "Twelve actions sit under three attributes: **Insight** (Hunt, Study, Survey, Tinker), **Prowess** (Finesse, Prowl, Skirmish, Wreck), **Resolve** (Attune, Command, Consort, Sway). Each has 0–4 dots.")],
        goster: [kagit('[data-act="fd-roll"]', T("Eylemler", "Actions"), T("Eylem adına tıklamak, tepsideki pozisyon ve etkiyle zar atar.", "Click an action name to roll with the position and effect set in the tray."), ".panel"),
          { sel: ["#fdTray", '[data-fdp="risky"]'], t: T("Pozisyon ve etki", "Position and effect"), x: T("{gm} atıştan önce bunları söyler; tepside seçersin.", "The {gm} sets these before the roll; you pick them in the tray.") }] },
      { t: T("Pozisyon ve etki", "Position and effect"), dene: "fitd", st: { nokta: 2, bonus: 0, poz: "riskli", etki: "standart" },
        x: [T("**Pozisyon** işler ters giderse ne kadar kötü olacağını söyler: kontrollü, riskli, çaresiz. **Etki** başarırsan ne kadar iş göreceğini: sınırlı, standart, büyük.", "**Position** says how bad it gets if things go wrong: controlled, risky, desperate. **Effect** says how much you get done if you succeed: limited, standard, great."),
          T("Hiç noktan yoksa iki zar atıp **düşüğünü** alırsın.", "With zero dots you roll two dice and take the **lower**.")],
        denex: T("Noktayı 0'a indirip dene; sonra çaresiz pozisyonda 4-5'in ne getirdiğini oku.", "Try zero dots, then read what a 4–5 means in a desperate position.") },
      { t: T("Kontrol", "Check"), soru: { q: T("Riskli pozisyonda 3 zar attın: 2, 5, 4. Sonuç ne?", "Risky position, three dice: 2, 5, 4. What's the result?"),
        c: [T("Kötü sonuç, çünkü 2 var.", "Bad outcome, because there's a 2."), T("Bedelli başarı: en yüksek 5.", "Partial success: the highest is 5."), T("Tam başarı: toplam 11.", "Full success: the total is 11.")], d: 1,
        a: T("Zarlar toplanmaz; en yüksek zar okunur. 5, bir bedelle başarıdır.", "Dice aren't added; the highest counts. A 5 is success with a consequence.") } },
      { t: T("Direnç ve stres", "Resistance and stress"),
        x: [T("Bir sonucu beğenmezsen **direnirsin**: ilgili özellikteki zar kadar at; 6 eksi en yüksek zar kadar stres alırsın. Sonuç azalır ya da önlenir.", "If you don't like a consequence, **resist** it: roll the related attribute; take 6 minus the highest die in stress. The consequence is reduced or avoided."),
          T("Stresi başka işlere de harcarsın: **zorlamak** (2 stres: +1 zar ya da +1 etki) ve bir arkadaşa **yardım** (1 stres: ona +1 zar). Stres 9'u aşarsa bir **travma** alırsın; dördüncü travmada karakter emekli olur. İşler arasında **kusuruna düşerek** stres silersin.", "Stress fuels other things too: **pushing** yourself (2 stress: +1d or +1 effect) and **assisting** a friend (1 stress: +1d for them). Past 9 stress you take a **trauma**; at four the character retires. Between jobs you **indulge your vice** to clear stress.")],
        goster: [kagit('[data-act="fd-resist"]', T("Diren", "Resist"), T("Özelliğe göre direnç zarı atar ve stresi hesaplar.", "Rolls resistance and works out the stress.")), kagit('[data-act="fd-stress"]', T("Stres", "Stress"), T("Stres kutuların.", "Your stress boxes.")), kagit('[data-act="fd-vice"]', T("Kusur", "Vice"), T("İşler arasında stres siler.", "Clears stress between jobs."))] },
      { t: T("Şeytanla pazarlık ve geri dönüş", "Devil's bargains and flashbacks"),
        x: [T("{gm} ya da masa bir **şeytanla pazarlık** önerebilir: bir bedel karşılığı +1 zar. Kabul etmek senin seçimin.", "The {gm} or the table may offer a **devil's bargain**: +1d in exchange for a cost. Accepting is your choice."),
          T("İş sırasında **geri dönüş** (flashback) ile önceden yaptığın bir hazırlığı anlatabilirsin; ne kadar akla yakınsa o kadar az stres ödersin.", "During a job you can use a **flashback** to reveal earlier preparation; the more plausible it is, the less stress it costs.")] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Temel atış", "Core roll"), T("Nokta kadar d6, en yüksek", "Dots in d6, keep highest")], [T("Sonuç", "Results"), T("6 tam · 4-5 bedelli · 1-3 kötü · 66 kritik", "6 full · 4–5 partial · 1–3 bad · 66 critical")],
          [T("0 nokta", "0 dots"), T("2 zar, düşüğü", "2 dice, keep lower")], [T("Direnç", "Resistance"), T("Stres = 6 − en yüksek", "Stress = 6 − highest")], [T("Zorlama / yardım", "Push / assist"), T("2 stres / 1 stres", "2 stress / 1 stress")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Oyunculara sorular sorar, eylemlerinin sonuçlarını anlatırsın. Her atıştan önce **pozisyonu** ve **etkiyi** söylersin; oyuncu buna göre başka bir yol seçebilir.", "You ask the players questions and narrate the results. Before every roll you set **position** and **effect**; the player may choose another approach because of it.")] },
      { t: T("Pozisyon ve etki seçmek", "Setting position and effect"), dene: "fitd", st: { nokta: 1, bonus: 0, poz: "caresiz", etki: "sinirli" },
        x: [T("Varsayılan riskli ve standarttır. Karakter avantajlıysa kontrollü, açıkça tehlikedeyse çaresiz. Rakip daha güçlüyse (kademe, ölçek) etki düşer.", "The default is risky and standard. Controlled if the character has the upper hand, desperate if they're clearly in danger. Effect drops if the opposition is stronger (tier, scale).")] },
      { t: T("Sonuç türleri", "Kinds of consequences"),
        x: [T("4-5 ya da 1-3'te pozisyona uygun bir sonuç seç:", "On 4–5 or 1–3, pick a consequence that fits the position:")],
        liste: [T("Azalmış etki", "Reduced effect"), T("Komplikasyon (bir saat ilerler, yeni bir sorun)", "Complication (a clock ticks, a new problem)"), T("Kaçan fırsat", "Lost opportunity"), T("Daha kötü pozisyon", "Worse position"), T("Zarar: riskli 2, çaresiz 3. seviye", "Harm: level 2 if risky, level 3 if desperate")],
        soru: { q: T("Riskli bir atışta 4-5 geldi. Hangisi uygun bir bedel?", "A risky roll comes up 4–5. Which consequence fits?"),
          c: [T("Karakter ölür.", "The character dies."), T("Başarır ama 2. seviye zarar alır ya da bir saat iki dilim ilerler.", "They succeed but take level 2 harm, or a clock ticks two segments."), T("Bedel yok, tam başarı.", "No cost, full success.")], d: 1,
          a: T("Riskli pozisyondaki bedel ciddi ama ölümcül olmayan bir şeydir; oyuncu direnerek azaltabilir.", "A risky consequence is serious but not lethal; the player can resist to reduce it.") } },
      { t: T("Saatler", "Clocks"),
        x: [T("Uzun işleri ve büyüyen tehlikeleri 4, 6 ya da 8 dilimli **saatlerle** izlersin: \"Muhafızlar alarm verir\" gibi. Bedeller saati ilerletir; dolunca olur.", "Track long tasks and growing dangers with 4-, 6- or 8-segment **clocks**, like \"The guards raise the alarm\". Consequences tick them; when full, it happens.")],
        goster: [{ view: "savas", sel: '[data-act="newmon"]', t: T("Tehdit kartı", "Threat card"), x: T("Rakip çeteler ve tehlikeler kartlarda durur.", "Rival crews and dangers live on cards.") },
          kartSel('[data-act="hf-addclock"]', T("Saat ekle", "Add a clock"), T("Karta bir ilerleme saati ekler; dilimlere tıklayarak doldurursun.", "Adds a progress clock; click segments to fill it.")),
          kartSel('[data-act="fd-fortune"]', T("Şans zarı", "Fortune roll"), T("Ne olacağına kademeye göre zarla karar verir.", "Decides what happens by tier with a roll."))] },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Atıştan önce", "Before the roll"), T("Pozisyon ve etkiyi söyle", "Set position and effect")], [T("Varsayılan", "Default"), T("Riskli / standart", "Risky / standard")], [T("Zarar", "Harm"), T("Kontrollü 1 · riskli 2 · çaresiz 3", "Controlled 1 · risky 2 · desperate 3")], [T("Saatler", "Clocks"), T("4 · 6 · 8 dilim", "4 · 6 · 8 segments")]] }
    ]
  };

  /* ================= Cairn 2e ================= */
  const cairn = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Eski, tehlikeli bir ormanda dolaşan gezginleri oynarsınız. Sınıf ve seviye yoktur; karakterini ekipmanı ve kararların anlatır. Çoğu sorun zarla değil, akıllıca seçimlerle çözülür.", "You play wanderers in an old, dangerous forest. There are no classes or levels; your gear and choices define you. Most problems are solved by clever choices, not dice."),
          T("Zar gerektiğinde **kurtarma** atarsın: d20, ilgili değerine (GÜÇ, ÇEV, İRA) eşit ya da altındaysa başarı.", "When dice are needed you make a **save**: d20, equal to or under the relevant attribute (STR, DEX, WIL) succeeds.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Üç değerin (GÜÇ, ÇEV, İRA), Koruma Kalkanın (KK), zırhın ve 10 yuvalık envanterin var. KK yara değil, darbeden kaçınma yeteneğidir; çabuk döner.", "You have three attributes (STR, DEX, WIL), Hit Protection (HP), armor and a 10-slot inventory. HP isn't wounds but your knack for avoiding harm; it comes back quickly.")],
        goster: [kagit('[data-act="ca-save"]', T("Kurtarmalar", "Saves"), T("Değere tıklamak kurtarma atar.", "Click an attribute to save."), ".panel"),
          kagit('[data-act="ca-atk"]', T("Saldırı", "Attack"), T("Silahın hasar zarını atar.", "Rolls your weapon's damage."))] },
      { t: T("Kurtarma", "Saves"), dene: "cairn", st: { mod: "kurtarma", deger: 12 },
        x: [T("1 her zaman başarı, 20 her zaman başarısızlıktır. Kurtarma yalnızca bir risk ve belirsizlik varken istenir.", "A 1 always succeeds and a 20 always fails. Saves are only called for when there's risk and uncertainty.")] },
      { t: T("Saldırı ve hasar", "Attacks and damage"), dene: "cairn", st: { mod: "hasar", zarb: 8, zirh: 1, kk: 4, guc: 12 },
        x: [T("**Saldırılar zar atmadan isabet eder.** Silahının hasar zarını at, hedefin zırhını düş; kalan KK'den gider. KK'den fazlası GÜÇ'ten düşer ve hedef **kritik hasar** için GÜÇ kurtarması atar.", "**Attacks always hit.** Roll your weapon die, subtract the target's armor; the rest comes off HP. Anything beyond HP comes off STR, and the target makes a STR save against **critical damage**."),
          T("Aynı hedefe birden çok saldırı varsa bütün zarlar atılır, en yükseği alınır. Güçlendirilmiş saldırı d12, zayıflatılmış saldırı d4 atar.", "If several attackers hit the same target, roll all dice and keep the highest. Enhanced attacks roll d12, impaired ones d4.")],
        denex: T("KK'yi düşürüp ya da silah zarını büyütüp GÜÇ hasarının nasıl başladığını gör.", "Lower HP or raise the weapon die to see STR damage kick in.") },
      { t: T("Kontrol", "Check"), soru: { q: T("Hedefin KK'si 3. Zırhtan sonra 5 hasar aldı. Ne olur?", "The target has 3 HP and takes 5 damage after armor. What happens?"),
        c: [T("KK 0 olur, başka bir şey olmaz.", "HP goes to 0, nothing else."), T("KK 0 olur, 2 hasar GÜÇ'ten düşer ve GÜÇ kurtarması atılır.", "HP drops to 0, 2 damage comes off STR, and it makes a STR save."), T("Hemen ölür.", "It dies at once.")], d: 1,
        a: T("KK'yi aşan hasar GÜÇ'e geçer; ardından kritik hasar için GÜÇ kurtarması gelir. KK tam 0'a inseydi yara izi tablosuna bakılırdı.", "Damage past HP goes to STR, then a STR save against critical damage. Hitting exactly 0 HP would mean a scar.") } },
      { t: T("Envanter, yorgunluk ve dinlenme", "Inventory, fatigue and rest"),
        x: [T("10 yuvan var; hepsi dolarsa KK'n 0 olur. Büyü okumak ya da zorlu bir iş **yorgunluk** verir ve yorgunluk da bir yuva kaplar.", "You have 10 slots; if they're all full your HP drops to 0. Casting or hard exertion causes **fatigue**, which also takes a slot."),
          T("Kısa bir mola KK'yi doldurur ama grubu tehlikeye açar. Değer kaybı ancak güvenli bir yerde bir hafta dinlenmeyle döner.", "A short rest restores HP but leaves the group exposed. Lost attributes return only after a week of rest somewhere safe.")],
        goster: [kagit('[data-act="ca-additem"]', T("Envanter", "Inventory"), T("Eşya eklersin; hantal eşyalar iki yuva kaplar.", "Add items; bulky ones take two slots.")), kagit('[data-act="ca-fat"]', T("Yorgunluk", "Fatigue"), T("Yorgunluk yuvalarını işaretlersin.", "Mark fatigue slots.")), kagit('[data-act="ca-rest"]', T("Dinlen", "Rest"), T("KK'yi doldurur.", "Restores HP."))] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Kurtarma", "Save"), T("d20 ≤ değer; 1 başarı, 20 başarısızlık", "d20 ≤ attribute; 1 passes, 20 fails")], [T("Saldırı", "Attack"), T("Hep isabet; zar − zırh", "Always hits; die − armor")],
          [T("KK'yi aşan", "Past HP"), T("GÜÇ'ten düşer, GÜÇ kurtarması", "Comes off STR, STR save")], [T("KK tam 0", "Exactly 0 HP"), T("Yara izi", "Scar")], [T("Envanter", "Inventory"), T("10 yuva; dolarsa KK 0", "10 slots; full means 0 HP")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Oyunculara bilgiyi açıkça ver, gerçek seçimler sun ve sonuçlarını göster. Tehlike görünür olmalı; tuzak ve canavarlar işaret verir.", "Give players information freely, offer real choices and show consequences. Danger should be visible; traps and monsters leave signs."),
          T("Savaş başlarken her oyuncu bir ÇEV kurtarması atar; başaranlar düşmanlardan önce davranır.", "When combat starts each player makes a DEX save; those who pass act before the enemies.")] },
      { t: T("Ne zaman kurtarma?", "When to call for a save"), dene: "cairn", st: { mod: "kurtarma", deger: 10 },
        x: [T("Yalnızca gerçek bir risk ve belirsizlik varsa. Oyuncu iyi bir plan kurduysa zar istemeden başarsın.", "Only when there's real risk and uncertainty. If a player has a good plan, let it simply work.")] },
      { t: T("Yaratıklar ve moral", "Creatures and morale"),
        x: [T("Yaratıkların KK'si, zırhı, değerleri ve saldırıları vardır. Grubun ilk kaybında ve sayıları yarıya inince bir **İRA kurtarması** at; başarısızsa kaçarlar ya da teslim olurlar.", "Creatures have HP, armor, attributes and attacks. At the group's first loss and when half are down, roll a **WIL save**; on a failure they flee or surrender.")],
        goster: [{ view: "savas", sel: '[data-act="newmon"]', t: T("Yaratık kartı", "Creature card"), x: T("Yeni bir yaratık kartı açar.", "Opens a new creature card.") },
          kartSel('[data-act="cam-save"]', T("Kurtarmalar ve moral", "Saves and morale"), T("Moral bir İRA kurtarmasıdır.", "Morale is a WIL save.")),
          kartSel('[data-act="cam-atk"]', T("Saldırı", "Attack"), T("Hasar zarını atar.", "Rolls damage.")),
          kartSel('[data-act="cam-hurt"]', T("Hasar ver", "Deal damage"), T("Yaratığa hasarı uygular.", "Applies damage to the creature."))],
        soru: { q: T("Yaratık grubundan biri öldü. Ne yaparsın?", "One of the creatures falls. What do you do?"),
          c: [T("Hiçbir şey, savaşırlar.", "Nothing, they keep fighting."), T("Bir İRA kurtarması atarım; başarısızsa kaçarlar.", "Roll a WIL save; on a failure they flee."), T("Hepsi teslim olur.", "They all surrender.")], d: 1,
          a: T("İlk kayıpta moral kontrolü yapılır; ikinci kontrol sayıları yarıya inince gelir.", "Morale is checked at the first loss, and again when half are down.") } },
      { t: T("Hasarı gör", "See damage"), dene: "cairn", st: { mod: "hasar", zarb: 10, zirh: 0, kk: 3, guc: 10 },
        x: [T("Birlikler (grup tek birim) bireylere güçlendirilmiş, alan etkili saldırı yapar. Savaş hızlı ve ölümcüldür; oyuncuların kaçma ve pazarlık seçeneği hep açık olmalı.", "Detachments (a group as one unit) make enhanced, blast attacks against individuals. Combat is fast and deadly; fleeing and bargaining should always be options.")] },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Sıra", "Order"), T("ÇEV kurtarması: başaran önce", "DEX save: passers go first")], [T("Moral", "Morale"), T("İlk kayıp ve yarıya inince İRA", "WIL at first loss and at half")], [T("Kurtarma", "Saves"), T("Yalnızca gerçek risk varsa", "Only with real risk")], [T("Birlik", "Detachment"), T("Güçlendirilmiş, alan etkili", "Enhanced, blast")]] }
    ]
  };

  /* ================= 24XX ================= */
  const s24xx = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Kuralları çok az, hızlı bir bilimkurgu sistemi. **Yalnızca risk varken** zar atılır; {gm} riskleri ve imkânsız olanı zardan önce söyler.", "A fast science-fiction system with very few rules. You roll **only when there's risk**; the {gm} names the risks, and anything impossible, before the roll."),
          T("Beceri zarını at (eğitimin yoksa d6, engelliysen d4). Koşullar yardım ederse ya da biri yardım ederse +d6. **En yüksek zar** sayılır.", "Roll your skill die (d6 if untrained, d4 if hindered). Add a d6 if circumstances help or someone assists. The **highest die** counts.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Becerilerin d4'ten d12'ye zar boyutudur. Bir beceriye tıklamak o zarı atar.", "Your skills are die sizes from d4 to d12. Click a skill to roll its die.")],
        goster: [kagit('[data-act="x-roll"]', T("Beceriler", "Skills"), T("Tıklayınca beceri zarı atılır.", "Click to roll the skill die."), ".panel"), { sel: ["#xTray", "#trayDnd"], t: T("Ek zar", "Extra die"), x: T("Tepsiden ek d6 ekleyebilirsin.", "Add an extra d6 from the tray.") }] },
      { t: T("Zar at", "Roll"), dene: "s24", st: { zarb: 8, ek: 0 },
        x: [T("1-2 **felaket**: riskin tamamı gerçekleşir; ölüm riskindeysen ölürsün. 3-4 **aksilik**: kısmi başarı ya da küçük bir bedel; ölüm riskindeysen sakatlanırsın. 5+ **başarı**.", "1–2 **disaster**: the full risk happens; if death was on the line, you die. 3–4 **setback**: partial success or a minor cost; if death was on the line, an injury. 5+ **success**.")] },
      { t: T("Kontrol", "Check"), soru: { q: T("d8 becerin ve bir dostun yardımıyla +d6 attın: 4 ve 2. Sonuç ne?", "You roll your d8 skill plus a d6 from a friend's help: 4 and 2. What's the result?"),
        c: [T("Başarı, toplam 6.", "Success, total 6."), T("Aksilik: en yüksek zar 4.", "Setback: the highest die is 4."), T("Felaket, bir zar 2.", "Disaster, one die is 2.")], d: 1,
        a: T("Zarlar toplanmaz, en yüksek zar okunur: 4 aksiliktir. Yardım eden dost riski seninle paylaşır.", "Dice aren't added; the highest is read: 4 is a setback. The helping friend shares the risk.") } },
      { t: T("Savunma ve gelişim", "Defense and advancement"),
        x: [T("Bir darbeyi bir eşyanın kırıldığını anlatarak kısa bir engele çevirebilirsin. Her işten sonra bir beceriyi bir basamak artırır (d6 → d8 gibi) ve d6 kredi kazanırsın.", "You can turn a blow into a brief setback by describing a piece of gear breaking. After each job you raise one skill a step (d6 → d8) and gain d6 credits.")],
        goster: [kagit('[data-act="x-adv"]', T("Gelişim", "Advance"), T("Bir beceriyi bir basamak yükseltir.", "Raises a skill one step."))] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Temel atış", "Core roll"), T("Beceri zarı (+d6), en yüksek", "Skill die (+d6), keep highest")], [T("Sonuç", "Results"), T("1-2 felaket · 3-4 aksilik · 5+ başarı", "1–2 disaster · 3–4 setback · 5+ success")], [T("Eğitimsiz / engelli", "Untrained / hindered"), T("d6 / d4", "d6 / d4")], [T("Gelişim", "Advance"), T("İş başına bir basamak + d6 kredi", "One step per job + d6 credits")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Oyuncular bir şey denediğinde riski, imkânsız olanı ve bedeli **zardan önce** söyle. Risk yoksa zar atılmaz. Belirsiz bir kural çıkınca masa birlikte karar verir.", "When players try something, say the risk, what's impossible and the cost **before the roll**. No risk, no roll. When a rule is unclear, the table decides together.")] },
      { t: T("Sonuçları yorumla", "Reading results"), dene: "s24", st: { zarb: 6, ek: 1 },
        x: [T("Aksilikte işi tamamlat ama küçük bir bedel ödet; felakette söylediğin risk gerçekleşsin.", "On a setback let the job get done at a small cost; on a disaster the risk you named happens.")],
        soru: { q: T("Bir oyuncu ölüm riski olan bir atlayışta 3 aldı. Ne olur?", "A player rolls a 3 on a jump with death on the line. What happens?"),
          c: [T("Ölür.", "They die."), T("Sakatlanır ama yaşar.", "They're injured but live."), T("Hiçbir şey olmaz.", "Nothing happens.")], d: 1,
          a: T("3-4 aksiliktir; ölüm riskindeyken aksilik sakatlık demektir. Ölüm ancak 1-2'de gelir.", "3–4 is a setback; with death on the line that means an injury. Death only comes on 1–2.") } },
      { t: T("Tehditler, saatler ve şans", "Threats, clocks and luck"),
        x: [T("Tehdit kartlarına riskleri ve ilerleme saatlerini yazarsın. Ne olacağından emin değilsen **kötü şans zarı** at: 1-2 sorun çıkar, 3-4 belirtileri görünür, 5-6 bir şey olmaz.", "Put risks and progress clocks on threat cards. When you're unsure what happens, roll the **bad luck die**: 1–2 trouble, 3–4 signs of trouble, 5–6 nothing.")],
        goster: [{ view: "savas", sel: '[data-act="newmon"]', t: T("Tehdit kartı", "Threat card"), x: T("Yeni bir tehdit kartı açar.", "Opens a new threat card.") },
          kartSel('[data-act="hf-addclock"]', T("Saat", "Clock"), T("Bir ilerleme saati ekler.", "Adds a progress clock.")), kartSel('[data-act="x-luck"]', T("Kötü şans zarı", "Bad luck die"), T("d6 ile sorun çıkıp çıkmadığını belirler.", "Rolls d6 to see if trouble arrives."))] },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Zardan önce", "Before the roll"), T("Riski ve bedeli söyle", "Name the risk and cost")], [T("Aksilik", "Setback"), T("Küçük bedel; ölüm riskinde sakatlık", "Minor cost; injury if deadly")], [T("Felaket", "Disaster"), T("Risk gerçekleşir", "The risk happens")], [T("Kötü şans", "Bad luck"), T("d6: 1-2 sorun", "d6: 1–2 trouble")]] }
    ]
  };

  /* ================= Demir Yemin ================= */
  const isw = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Karanlık, sert bir dünyada demir yeminler eden kahramanları oynarsınız. Tek başına, bir dostla ya da grupla oynanabilir; {gm} şart değildir, kehanet tabloları sorulara cevap verir.", "You play heroes swearing iron vows in a dark, harsh land. Play solo, with a partner or as a group; a {gm} is optional and oracle tables answer questions."),
          T("Bir **hamle** yaptığında eylem zarı (d6) + değer + ek atarsın ve bunu iki **meydan okuma zarıyla** (d10) karşılaştırırsın.", "When you make a **move** you roll the action die (d6) + stat + adds and compare it with two **challenge dice** (d10).")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Beş değer: Çeviklik, Yürek, Demir, Gölge, Zekâ. Üç gösterge: Sağlık, Ruh, Erzak. Bir de **momentum**: hamlelerle kazanılır ya da kaybedilir.", "Five stats: Edge, Heart, Iron, Shadow, Wits. Three tracks: Health, Spirit, Supply. And **momentum**, gained and lost through moves.")],
        goster: [kagit('[data-act="is-stat"]', T("Değerler", "Stats"), T("Değerlerin.", "Your stats."), ".panel"), kagit('[data-act="is-meter"]', T("Göstergeler", "Tracks"), T("Sağlık, ruh ve erzak.", "Health, spirit and supply."), ".panel"), kagit('[data-act="is-move"]', T("Hamleler", "Moves"), T("Hamleye tıklamak doğru değerle atar.", "Click a move to roll with the right stat."), ".panel")] },
      { t: T("Hamle atışı", "Rolling a move"), dene: "isw", st: { deger: 2, ek: 0, mom: 2 },
        x: [T("Eylem puanın iki meydan okuma zarını da geçerse **güçlü vuruş**, birini geçerse **zayıf vuruş**, hiçbirini geçemezse **ıska**. Eşitlik geçmek sayılmaz. Eylem puanı en çok 10'dur.", "If your action score beats both challenge dice it's a **strong hit**, one is a **weak hit**, neither is a **miss**. Ties don't beat. The action score maxes out at 10."),
          T("İki meydan okuma zarı aynı gelirse beklenmedik bir şey olur: güçlü vuruşta bir fırsat, ıskada bir felaket.", "If the challenge dice match, something unexpected happens: an opportunity on a hit, a twist of fate on a miss.")] },
      { t: T("Momentumu yakmak", "Burning momentum"), dene: "isw", st: { deger: 1, ek: 0, mom: 7 },
        x: [T("Momentumun meydan okuma zarlarını geçiyorsa onu **yakıp** eylem puanının yerine koyabilirsin; sonra momentum sıfırlanır (+2).", "If your momentum beats the challenge dice, you can **burn** it to replace your action score; momentum then resets (+2)."),
          T("Momentum eksideyse ve eylem zarın ona eşitse eylem zarı sıfırlanır.", "If momentum is negative and equals your action die, the action die is cancelled.")],
        denex: T("Yüksek momentumla at; sonuç kötüyse Momentumu yak düğmesi çıkar.", "Roll with high momentum; a Burn momentum button appears when it would help.") },
      { t: T("Kontrol", "Check"), soru: { q: T("Eylem puanın 7, meydan okuma zarları 7 ve 3. Sonuç ne?", "Your action score is 7; the challenge dice are 7 and 3. What's the result?"),
        c: [T("Güçlü vuruş", "Strong hit"), T("Zayıf vuruş", "Weak hit"), T("Iska", "Miss")], d: 1, a: T("7, 3'ü geçer ama 7'yi geçmez; eşitlik sayılmaz. Bir zarı geçmek zayıf vuruştur.", "7 beats 3 but not 7; ties don't count. Beating one die is a weak hit.") } },
      { t: T("Yeminler ve ilerleme", "Vows and progress"),
        x: [T("Bir yemin edip rütbesini seçersin. İlerledikçe kutuları doldurursun: sıkıntılı 3 kutu, tehlikeli 2, zorlu 1, aşırı 2 çentik, destansı 1 çentik (bir kutu dört çentik). Hazır olunca yemini tamamla: **ilerleme puanı** (dolu kutular) iki d10'a karşılaştırılır; momentum yakılamaz.", "Swear a vow and pick its rank. As you progress you fill boxes: troublesome 3 boxes, dangerous 2, formidable 1, extreme 2 ticks, epic 1 tick (four ticks per box). When ready, fulfill it: your **progress score** (filled boxes) is compared to two d10s; momentum can't be burned.")],
        goster: [kagit('[data-act="is-addvow"]', T("Yeni yemin", "New vow"), T("Bir yemin ekler.", "Adds a vow.")), kagit('[data-act="is-mark"]', T("İlerle", "Mark progress"), T("Rütbeye göre kutu ya da çentik doldurur.", "Fills boxes or ticks by rank.")), kagit('[data-act="is-fulfill"]', T("Tamamla", "Fulfill"), T("İlerleme atışını yapar.", "Makes the progress roll."))] },
      { t: T("Kehanet", "Oracles"),
        x: [T("Yanıtını bilmediğin bir soruyu bir olasılıkla sor (neredeyse kesin, muhtemel, yarı yarıya, pek sanmam, küçük ihtimal) ya da ilham için **eylem + tema** at.", "Ask a question with odds (almost certain, likely, 50/50, unlikely, small chance) or roll **action + theme** for inspiration.")],
        goster: [kagit('[data-act="is-oracle"]', T("Kehanet tabloları", "Oracle tables"), T("Eylem + tema ya da Bedeli öde.", "Action + theme, or Pay the Price.")), { sel: ['[data-isodds]', "#isTray"], t: T("Olasılıklı soru", "Yes/no question"), x: T("Olasılığı seç, d100 atılır.", "Pick the odds and d100 is rolled.") }] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Hamle", "Move"), T("d6 + değer + ek, iki d10'a karşı", "d6 + stat + adds vs two d10")], [T("Sonuç", "Results"), T("İkisini geç güçlü · birini zayıf · hiçbiri ıska", "Beat both strong · one weak · none miss")],
          [T("Momentum", "Momentum"), T("Yakınca puanın yerine geçer, +2'ye döner", "Burn to replace the score, resets to +2")], [T("Eşleşme", "Match"), T("Beklenmedik bir şey olur", "Something unexpected happens")], [T("Yemin", "Vow"), T("İlerleme puanı vs 2d10", "Progress score vs 2d10")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Bu oyunda {gm} isteğe bağlıdır. Varsan dünyayı ve tehlikeleri anlatırsın, hamlelerin sonuçlarını yorumlarsın; emin olmadığında sen de kehanete sorarsın.", "In this game a {gm} is optional. If you play one, you describe the world and its dangers and interpret move results; when unsure, you consult the oracles too.")] },
      { t: T("Iskalar ve bedel", "Misses and paying the price"), dene: "isw", st: { deger: 2, ek: 1, mom: 0 },
        x: [T("Iskada oyuncu **bedeli öder**: en kötü olası sonucu seç ya da kehanete sor. Zayıf vuruşta başarı gelir ama bir bedelle ya da daha az etkiyle.", "On a miss the player **pays the price**: pick the most likely bad outcome or ask the oracle. A weak hit succeeds but at a cost or with less effect.")],
        goster: [kagit('[data-act="is-oracle"][data-o="price"]', T("Bedeli öde", "Pay the Price"), T("Ne olacağını bilmiyorsan bu tabloyu at.", "Roll this table if you don't know what happens."))] },
      { t: T("Düşmanlar", "Foes"),
        x: [T("Düşmanların rütbesi ve bir ilerleme kutusu vardır. Oyuncu bir vuruş aldıkça kutuyu doldurursun; hazır olunca **Dövüşü bitir** ile ilerleme atışı yapılır.", "Foes have a rank and a progress track. Mark it as the player lands hits; when ready, **End the Fight** makes the progress roll.")],
        goster: [{ view: "savas", sel: '[data-act="newmon"]', t: T("Düşman kartı", "Foe card"), x: T("Yeni bir düşman kartı açar.", "Opens a new foe card.") },
          kartSel('[data-act="is-mtick"]', T("Vuruş: ilerle", "Hit: mark progress"), T("Rütbeye göre ilerleme işaretler.", "Marks progress by rank.")), kartSel('[data-act="is-mend"]', T("Dövüşü bitir", "End the fight"), T("İlerleme atışı.", "The progress roll."))],
        soru: { q: T("Meydan okuma zarları 4 ve 4 geldi, sonuç ıska. Ne yapmalısın?", "The challenge dice show 4 and 4 and it's a miss. What should you do?"),
          c: [T("Hiçbir şey, sadece ıska.", "Nothing, just a miss."), T("Iskayı beklenmedik, dramatik bir gelişmeyle büyüt.", "Make the miss a surprising, dramatic twist."), T("Yeniden attır.", "Have them reroll.")], d: 1,
          a: T("Eşleşen zarlar beklenmedik bir şey ister: ıskada daha sert bir gelişme, vuruşta bir fırsat.", "Matching dice call for something unexpected: a harsher twist on a miss, an opportunity on a hit.") } },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("{gm}", "{gm}"), T("İsteğe bağlı; kehanet yardım eder", "Optional; oracles help")], [T("Iska", "Miss"), T("Bedeli öde", "Pay the price")], [T("Eşleşme", "Match"), T("Beklenmedik gelişme", "Unexpected twist")], [T("Düşman", "Foe"), T("Rütbe + ilerleme kutusu", "Rank + progress track")]] }
    ]
  };

  /* ================= 4dF Aspekt ================= */
  const fate = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Anlatı ağırlıklı, her türe uyan bir sistem. Karakterini **aspektler** (kısa tanımlayıcı cümleler), **yetenekler** ve **hünerler** anlatır.", "A narrative system for any genre. Your character is defined by **aspects** (short descriptive phrases), **skills** and **stunts**."),
          T("Zar: dört Fate zarı (her biri −1, 0 ya da +1) at, yetenek değerini ekle. Sonuç bir **basamak cetveli** ile okunur: +4 Harika, +3 İyi, +2 Makul, +1 Ortalama, 0 Vasat.", "Dice: roll four Fate dice (each −1, 0 or +1) and add your skill. Results are read on **the ladder**: +4 Great, +3 Good, +2 Fair, +1 Average, 0 Mediocre.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Yeteneklerin bir piramit gibi dizilir: bir tane +4, iki +3, üç +2, dört +1. Bir de kader puanların, yenilenme değerin, stres kutuların ve sonuçların vardır.", "Skills form a pyramid: one at +4, two at +3, three at +2, four at +1. You also have fate points, refresh, stress boxes and consequences.")],
        goster: [kagit('[data-act="ft-roll"]', T("Yetenekler", "Skills"), T("Yeteneğe tıklamak 4dF + değer atar.", "Click a skill to roll 4dF + rating."), ".panel"), kagit('[data-act="ft-fp"]', T("Kader puanı", "Fate points"), T("Harcadıkça ve kazandıkça değiştir.", "Adjust as you spend and earn them.")), kagit('[data-act="ft-st"]', T("Stres", "Stress"), T("Fiziksel ve zihinsel stres kutuları.", "Physical and mental stress boxes."))] },
      { t: T("Basamak cetveli", "The ladder"), dene: "fate", st: { yet: 2, zor: 2, cagri: 0 },
        x: [T("Sonucun zorluğu geçtiği her basamak bir **kaymadır**. Berabere küçük bir bedelle başarı, 1-2 kayma başarı, 3+ kayma **üstünlükle başarı**dır.", "Each step you beat the difficulty by is a **shift**. A tie is success at a minor cost, 1–2 shifts a success, 3+ shifts **success with style**.")] },
      { t: T("Dört eylem", "Four actions"),
        x: [T("Ne yaparsan yap dört eylemden biridir:", "Whatever you do is one of four actions:")],
        liste: [T("**Engeli aş**: bir sorunu geçmek", "**Overcome**: get past an obstacle"), T("**Avantaj yarat**: yeni bir aspekt ve üzerinde bedava çağrı", "**Create an advantage**: a new aspect with a free invoke"), T("**Saldır**: rakibe stres ya da sonuç verdirmek", "**Attack**: inflict stress or consequences"), T("**Savun**: bunlardan birine karşı koymak", "**Defend**: oppose one of these")],
        goster: [{ sel: ['[data-ftact]', "#ftTray"], t: T("Eylem seçimi", "Action choice"), x: T("Atıştan önce tepsiden eylemi seç.", "Pick the action in the tray before rolling.") }] },
      { t: T("Aspekt çağırmak", "Invoking aspects"), dene: "fate", st: { yet: 2, zor: 4, cagri: 1 },
        x: [T("Uygun bir aspekti çağırıp 1 kader puanı harcarsın: +2 alırsın ya da zarları yeniden atarsın. {gm} bir aspektinin başına dert açmasını önerirse (**zorlama**) kabul edip 1 kader puanı kazanırsın.", "Invoke a fitting aspect and spend a fate point: take +2 or reroll. If the {gm} proposes that one of your aspects causes trouble (a **compel**), accept and earn a fate point.")] },
      { t: T("Kontrol", "Check"), soru: { q: T("Zorluk +2 (Makul). Sonucun +5 (Üstün). Ne oldu?", "Difficulty +2 (Fair). You get +5 (Superb). What happened?"),
        c: [T("Berabere", "A tie"), T("Başarı (1-2 kayma)", "Success (1–2 shifts)"), T("Üstünlükle başarı (3 kayma)", "Success with style (3 shifts)")], d: 2, a: T("+5 − +2 = 3 kayma: üstünlükle başarı.", "+5 − +2 = 3 shifts: success with style.") } },
      { t: T("Stres ve sonuçlar", "Stress and consequences"),
        x: [T("Saldırının kayması kadar zarar alırsın; stres kutusu işaretleyerek ya da bir **sonuç** alarak karşılarsın: hafif (2), orta (4), ağır (6). Karşılayamazsan oyundan çıkarsın. Önceden **teslim olursan** ne olacağını sen söylersin ve kader puanı kazanırsın.", "You take harm equal to the attack's shifts and absorb it with stress boxes or a **consequence**: mild (2), moderate (4), severe (6). If you can't, you're taken out. **Concede** first and you decide what happens, and earn fate points.")] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Temel atış", "Core roll"), T("4dF + yetenek", "4dF + skill")], [T("Kayma", "Shifts"), T("0 berabere · 1-2 başarı · 3+ üstünlük", "0 tie · 1–2 success · 3+ style")], [T("Çağrı", "Invoke"), T("1 kader puanı: +2 ya da yeniden at", "1 fate point: +2 or reroll")], [T("Zorlama", "Compel"), T("Kabul et, 1 kader puanı kazan", "Accept, earn a fate point")], [T("Sonuçlar", "Consequences"), T("Hafif 2 · orta 4 · ağır 6", "Mild 2 · moderate 4 · severe 6")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Zorlukları belirler, rakipleri oynar ve oyuncuların aspektlerini **zorlayarak** onlara kader puanı verirsin. Kader puanı ekonomisi oyunun yakıtıdır: verdiklerin, oyuncuların parladığı anlara dönüşür.", "You set difficulties, play the opposition and **compel** the players' aspects to hand out fate points. The fate point economy fuels the game: what you give becomes the players' big moments.")] },
      { t: T("Zorluk seçmek", "Setting difficulty"), dene: "fate", st: { yet: 2, zor: 3, cagri: 0 },
        x: [T("Kolay işler için Vasat (0) ya da Ortalama (+1), sıradan zorluk için Makul (+2), zor için İyi (+3), çok zor için Harika (+4). Zorluk, karakterin yeteneğinden 2 basamak yukarıdaysa iş zordur.", "Mediocre (0) or Average (+1) for easy tasks, Fair (+2) for ordinary ones, Good (+3) for hard, Great (+4) for very hard. Two steps above the character's skill is a real challenge.")] },
      { t: T("Zorlamalar", "Compels"),
        x: [T("Bir aspektin başa dert açacağı bir an gördüğünde öner: \"Bu aspekt yüzünden şunu yapman gerekecek gibi.\" Oyuncu kabul ederse 1 kader puanı alır; reddederse 1 öder.", "When an aspect could cause trouble, propose it: \"Because of this aspect, it seems you'd do this.\" If the player accepts they gain a fate point; if they refuse, they pay one.")],
        soru: { q: T("Bir oyuncu zorlamanı reddediyor. Ne olur?", "A player refuses your compel. What happens?"),
          c: [T("Zorlama yine olur.", "The compel happens anyway."), T("Oyuncu 1 kader puanı öder ve zorlama olmaz.", "The player pays a fate point and the compel doesn't happen."), T("Oyuncu 1 kader puanı kazanır.", "The player earns a fate point.")], d: 1,
          a: T("Reddetmenin bedeli 1 kader puanıdır; kabul etmek 1 puan kazandırır.", "Refusing costs a fate point; accepting earns one.") } },
      { t: T("Rakipler", "Opposition"),
        x: [T("Önemli rakiplerin aspektleri, birkaç yeteneği ve stres kutuları olur; önemsizler tek bir yetenek ve stres kutusuyla geçer.", "Major opponents get aspects, a few skills and stress boxes; nameless ones get one skill and a stress box.")],
        goster: [{ view: "savas", sel: '[data-act="newmon"]', t: T("Rakip kartı", "Opposition card"), x: T("Yeni bir rakip açar.", "Opens a new opponent.") },
          kartSel('[data-act="ft-mroll"]', T("Rakibin atışı", "Opponent's roll"), T("Rakibin yeteneğiyle 4dF atar.", "Rolls 4dF with the opponent's skill.")), kartSel('[data-act="ft-mst"]', T("Rakibin stresi", "Opponent's stress"), T("Stres kutuları.", "Stress boxes."))] },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Zorluk", "Difficulty"), T("0-1 kolay · +2 normal · +3 zor · +4 çok zor", "0–1 easy · +2 normal · +3 hard · +4 very hard")], [T("Zorlama", "Compel"), T("Kabul: +1 FP · ret: −1 FP", "Accept: +1 FP · refuse: −1 FP")], [T("Rakip", "Opposition"), T("Önemli: aspekt + yetenek + stres", "Major: aspects + skills + stress")]] }
    ]
  };

  /* ================= Eski Okul d20 ================= */
  const bfrpg = {
    oyuncu: [
      { t: T("Bu oyun nasıl işler?", "How does this game work?"),
        x: [T("Klasik zindan keşfi: sınıflar, seviyeler, zırh sınıfı ve kurtarma zarları. Karakter yaratmak hızlıdır, maceralar ölümcüldür; dikkatli keşif ve akıllıca kaçış ödüllendirilir.", "Classic dungeon exploration: classes, levels, armor class and saving throws. Characters are quick to make and adventures are deadly; careful exploration and smart retreats pay off."),
          T("Saldırıda **d20 + saldırı bonusu + düzeltme, hedefin ZS'sine eşit ya da üstü** isabettir.", "To attack, **d20 + attack bonus + modifier equal to or above the target's AC** hits.")] },
      { t: T("Karakter kağıdın", "Your character sheet"),
        x: [T("Altı yetenek 3d6 ile sırayla atılır. Düzeltme: 3'te −3, 4-5'te −2, 6-8'de −1, 9-12'de 0, 13-15'te +1, 16-17'de +2, 18'de +3. Sınıfın (Savaşçı, Rahip, Büyücü, Hırsız) can zarını ve kurtarma tablonu belirler.", "Six abilities are rolled 3d6 in order. Modifiers: 3 is −3, 4–5 −2, 6–8 −1, 9–12 0, 13–15 +1, 16–17 +2, 18 +3. Your class (Fighter, Cleric, Magic-User, Thief) sets your hit die and saving throws.")],
        goster: [kagit('[data-act="bf-gen"]', T("Yetenekleri zarla", "Roll abilities"), T("3d6'yı sırayla atar.", "Rolls 3d6 in order.")), kagit('[data-act="bf-ab"]', T("Yetenekler", "Abilities"), T("Düzeltmeler kendiliğinden hesaplanır.", "Modifiers are worked out for you."), ".panel"), kagit('[data-act="bf-save"]', T("Kurtarmalar", "Saving throws"), T("Beş kurtarma türü.", "Five kinds of saves."))] },
      { t: T("Saldırı", "Attacks"), dene: "bf", st: { mod: "saldiri", ab: 1, dm: 1, zs: 14 },
        x: [T("Doğal 20 her zaman isabet eder, doğal 1 her zaman ıskalar. İsabet edince silahın hasar zarını atarsın.", "A natural 20 always hits and a natural 1 always misses. On a hit, roll your weapon's damage.")],
        goster: [kagit('[data-act="bf-atk"]', T("Silahlar", "Weapons"), T("Saldırı ve hasarı atar; tepsiye hedef ZS yazarsan isabeti de söyler.", "Rolls attack and damage; enter a target AC in the tray to see hits."))] },
      { t: T("Kurtarma zarları", "Saving throws"), dene: "bf", st: { mod: "kurtarma", kurt: 12 },
        x: [T("Zehir, felç, ejderha nefesi ya da bir büyü karşısında d20 atarsın; sınıfının tablosundaki değere eşit ya da üstüyse kurtarırsın.", "Against poison, paralysis, dragon breath or a spell, roll d20; meet or beat the number on your class table to save.")] },
      { t: T("Kontrol", "Check"), soru: { q: T("Saldırıda zar 1 geldi; bonuslarla toplam yine de hedefin ZS'sini geçiyor. Sonuç?", "Your attack die shows 1, but with bonuses the total still beats the AC. Result?"),
        c: [T("İsabet", "Hit"), T("Iska", "Miss"), T("Kritik", "Critical")], d: 1, a: T("Doğal 1 her zaman ıskadır.", "A natural 1 always misses.") } },
      { t: T("Zindanda zaman", "Time in the dungeon"),
        x: [T("Zindanda zaman 10 dakikalık **turlarla** geçer. Bir meşale 6 tur yanar; erzak, ışık ve zaman tükendikçe tehlike artar. Canavar yenmek (masanız kullanıyorsa hazine de) deneyim kazandırır.", "Dungeon time passes in 10-minute **turns**. A torch burns for 6 turns; as supplies, light and time run out, danger grows. Defeating monsters (and treasure, if your table uses it) earns experience.")] },
      "@tepsi",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Takıldığında bu karta dön.", "Come back here when you're stuck.")],
        kart: [[T("Saldırı", "Attack"), T("d20 + bonus + düzeltme ≥ ZS", "d20 + bonus + modifier ≥ AC")], [T("Doğal 20 / 1", "Natural 20 / 1"), T("Her zaman isabet / ıska", "Always hit / miss")], [T("Kurtarma", "Save"), T("d20 ≥ tablodaki değer", "d20 ≥ table number")], [T("Düzeltme", "Modifiers"), T("9-12 = 0 · 13-15 +1 · 16-17 +2 · 18 +3", "9–12 = 0 · 13–15 +1 · 16–17 +2 · 18 +3")]] }
    ],
    dm: [
      { t: T("{gm} olarak işin", "Your job as the {gm}"),
        x: [T("Zindanı ve sakinlerini yönetirsin; oyuncular nereye gittiklerini ve neye dokunduklarını söyler. Zaman, ışık ve gezgin canavarlar baskıyı sağlar.", "You run the dungeon and its inhabitants; players say where they go and what they touch. Time, light and wandering monsters provide the pressure.")] },
      { t: T("Tepki zarı", "Reaction roll"),
        x: [T("Bir yaratık grubu karşılaştığında ne yapacağını bilmiyorsan 2d6 at: düşük sonuçlar düşmanca, yüksekler dostça. Her karşılaşma savaş olmak zorunda değil.", "When you don't know how a group reacts on meeting the party, roll 2d6: low is hostile, high is friendly. Not every encounter has to be a fight.")],
        goster: [{ sel: ['[data-bfreact]', "#bfTray"], t: T("Tepki (2d6)", "Reaction (2d6)"), x: T("Tepsiden gizli bir tepki zarı atar.", "Rolls a secret reaction from the tray.") }] },
      { t: T("Moral", "Morale"), dene: "bf", st: { mod: "moral", moral: 8 },
        x: [T("Canavarlar ilk kayıpta ve sayıları yarıya inince 2d6 ile moral atar; sonuç morallerinden büyükse kaçar ya da teslim olurlar. Moral 2 hiç savaşmaz, 12 asla kaçmaz.", "Monsters check morale with 2d6 at the first death and when half are down; if the roll is higher than their morale they flee or surrender. Morale 2 never fights; 12 never flees.")],
        soru: { q: T("Moral 7 olan goblinlerden ilki düştü; 2d6 = 9 geldi. Ne olur?", "Morale-7 creatures lose their first member; you roll 9 on 2d6. What happens?"),
          c: [T("Savaşmaya devam ederler.", "They keep fighting."), T("Kaçarlar ya da teslim olurlar.", "They flee or surrender."), T("Öfkelenip güçlenirler.", "They grow enraged and stronger.")], d: 1,
          a: T("9, 7'den büyük: moral bozulur.", "9 is higher than 7: morale breaks.") } },
      { t: T("Canavar kartları", "Monster cards"),
        x: [T("Kartta ZS, can zarı, saldırı bonusu, moral ve deneyim değeri durur. Saldırıya tıklamak d20 ve hasarı atar.", "The card holds AC, hit dice, attack bonus, morale and XP value. Click an attack to roll d20 and damage.")],
        goster: savasDm(T("Yeni bir canavar kartı açar.", "Opens a new monster card."), T("Karakterleri ve canavarları sıraya ekle, sonra savaşı başlat.", "Add characters and monsters, then start combat."),
          [kartSel('[data-act="bf-matk"]', T("Saldırı", "Attack"), T("d20 + saldırı bonusu ve hasar.", "d20 + attack bonus and damage.")), kartSel('[data-act="bf-morale"]', T("Moral", "Morale"), T("2d6 moral zarını gizlice atar.", "Rolls the 2d6 morale check in secret."))]) },
      "@gizli",
      { t: T("Özet kartı", "Cheat sheet"), x: [T("Oyun sırasında bu kartı açık tutabilirsin.", "Keep this card handy.")],
        kart: [[T("Tepki", "Reaction"), T("2d6: düşük düşmanca, yüksek dostça", "2d6: low hostile, high friendly")], [T("Moral", "Morale"), T("2d6 > moral: kaçar", "2d6 > morale: flees")], [T("Zaman", "Time"), T("Tur = 10 dakika · meşale 6 tur", "Turn = 10 minutes · torch 6 turns")]] }
    ]
  };

  window.OGRETICI_VERI = { ortak, sistemler: { dnd5e, pf2e, coc7, brp, yze, motw, dw, fitd, cairn, s24xx, isw, fate, bfrpg } };
})();
// i18n-yok}
