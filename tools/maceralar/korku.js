// "The Fear that lurks" (Qui Revient de Loin, CC BY-NC-SA 4.0) Türkçe çevirisini web/ext/maceralar/pusudaki-korku.json olarak üretir.
// Çalıştır: node tools/maceralar/korku.js
// Bu çeviri de CC BY-NC-SA 4.0 lisanslıdır: ücretsiz paylaşılabilir, satılamaz, türevleri aynı lisansla paylaşılmalıdır.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const P = "korku-";
const T0 = 1793000000000;

const pages = [
`PUSUDAKİ KORKU
Yol için bir gizem…

Canavar avı oyunları için iki sayfalık bir gizem
Yazan: Qui Revient de Loin (2023) · Türkçe çeviri: Zar Masası
Özgün sürüm: https://qui-revient-de-loin.itch.io/the-fear-that-lurks-a-mystery-for-the-road (CC BY-NC-SA 4.0)

İÇERİK UYARILARI
Dar, karanlık mekânlar; bağımlılık ve uyuşturucu; akıl hastalığı; fare sürüsü; parçalanmış bedenler; beden korkusu; şekil bozukluğu; mikrop ve kötü kokular; hayvanlara eziyet; kaçırılma.

Oynamadan önce masadaki herkesle bu konuları konuş ve istemedikleri bir şey varsa çıkar ya da perdele.

ÖZET (yalnızca Keeper için)
Wisconsin'deki Black Fall Grove kasabasındaki Eichenberg Akıl Hastanesi, yerel zenginlerin akıl hastası yakınlarını kabul eder ve onlara bilimin en ileri tedavilerini sunar. Deneysel ilaçlarla tedavi edilen iki hasta kaçmış ve Black Fall Grove'un kanalizasyonuna yerleşmiştir. Orada, hastanenin gizlice döktüğü aynı ilaçların artıklarıyla zehirlenmiş fareleri kendilerine boyun eğdirmişlerdir. Hastane bu kaçışı gizli tutmakta ve hastalarını sessizce aramaktadır…

Noradrenalin temelli bu ilaç onları bir korku hormonuna, yani bu hormonu salgılayan bezlere, böbrek üstü bezlerine susamış avcılara dönüştürmüştür. Black Fall Grove'un korku filmi festivali Schriek Fest'in açılışı, onlara bölgedeki ineklerden çok daha cazip avlar göstererek onları gölgelerden çıkaracaktır.

KANCA
Birkaç haftadır yerel çiftliklerdeki inek parçalanmaları haberlerde. En son Jamie King, kocası Eric'in bir uzaylı tarafından kaçırıldığını iddia ediyor.

BAZI SORULAR
• Eichenberg Akıl Hastanesi'nde hangi ünlü kişi yatıyor?
• Kasabanın tünellerinin ve borularının geçmişi ne?
• "Büyük Beyaz" araştırmacıları, göldeki UFO avcılarının yerini mi alacak?
• Fare avcısı ve Charlotte Cortez'in seçim kampanyasına bağış yapan Carl Taveau'ya ne oldu?

İZLENİMLER
1. Schriek Fest afişi: "Belediyenin katkılarıyla".
2. Korku filmlerindeki kurbanlar ya da katiller gibi giyinmiş gençler.
3. Festival için kurulmuş çitler, üzerlerinde "Cortez'e oy ver" çıkartması.
4. Liman sahası, üzerinde bir reklam panosu: "Yarının enerjisi, Ashmount Green Energy ve Donanma'yla".
5. Badgers Çiftliği'nin çayırlarında bağırsakları deşilmiş inekler, ürkmüş bir sürü. Böbrekleri sökülmüş.
6. Mahallelerde dolaşan, içinde iri yarı adamlar olan beyaz minibüsler.`,

`KORKU YİYENLER
Ashmount İlaç'ın yasa dışı ilaçları ve elektroşokla tedavi edilmiş Eichenberg Akıl Hastanesi hastaları.
Tür: Yiyici (amacı insanları tüketmek).

Güçler
Adrenalin Susuzluğu: Adrenalinin kokusunu çok uzaktan alır. Bir avcı korku yiyenlerden saklandığında +Soğukkanlılık atar (korkmuşsa −1).
• 10+: Avcı fark edilmez ya da görmezden gelinir.
• 7-9: Korku yiyen avcının bulunduğu bölgeyi bulur ve heyecanlanır.
• 6-: Avcının yerini bulur ve çılgınca saldırır.

Uyuşturan Zehir: Isırılan avcı uyuşur ve 24 saat boyunca −1 ileri alır.

Saldırılar
• Pençeler: 3-zarar, yakın temas
• Isırık: 2-zarar, yakın temas

Zırh: 1 (acıya dayanıklı)
Zarar kapasitesi: 10
Zayıflıklar: uyuşturucu, alkol, elektroşok.

YARDAKÇILAR: FARELER
Çılgın Fare Sürüsü: Uşak (Renfield türü). Kurbanları canavara doğru sürer.
Güçler: Adrenalin Susuzluğu
Saldırılar: Isırıklar: 1-3 zarar (sürü, alan), yakın temas, enfeksiyon.
Zırh: 0
Zarar kapasitesi: 5 (sürü)
Zayıflıklar: kedi, köpek, yoğun ışık, ateş.`,

`ÖZEL HAMLELER
Kanalizasyona girip içinde dolaştığında +Soğukkanlılık at.
• 10+: Fare izleri ve daha büyük bir şeyin izlerini bulursun. Gizemi araştır ya da Durumu oku hamlesine +1 al.
• 7-9: Geçit veren koridorları fark edersin (bu hamlenin bir sonraki zarına +1), ama ikisini seç:
  – farelerin saldırısına uğramazsın,
  – korkuya kapılmazsın,
  – işe yarar bir ekipmanını pis kokulu suya düşürmezsin.

Tünellerde yiyicilerden kaçmaya çalıştığında +Sertlik at.
• 7-9: Tünellerden çıkmayı başarırsın, nereden çıktığınızı lider söyler; ama birini seç:
  – hiçbir şey kaybetmezsin,
  – korku yiyen peşinde değil ya da artık ondan korkmuyorsun.
• 10+: Bir seçenek daha seç.

Çevirmen notu: Özgün metinde bu hamlenin 6- sonucu yazılmamıştır; başarısızlıkta avcılar tünellerde kaybolur ve Keeper bir hamle yapar.`,

`TANIKLAR VE YAN KARAKTERLER
1. Charlotte Cortez: Şüpheci, doğaüstü açıklamaları reddeder. 40 yaşında, Latin kökenli, seçim kampanyası yürüten Black Fall Grove belediye başkanı.
2. Şerif Patty "Longsand" Pepper: Yetkili, şüphelenir. 50 yaşında, Kızılderili kökenli.
3. Olaf Lustigen: Burnunu sokan, başkalarının planlarına karışır. Black Fall Grove Tribune gazetecisi ve BFG Müzesi'nin müdürü.
4. Daniel Zhang: Tanık, bilgi verir. Alkolik bir denizci. Arkadaşının öldürülmesini gördü. İntikam peşinde.
5. Jamie King: Tanık. Ameliyat sonrası valium alıyor, sersem; evlerinde kocasının kaçırılmasına yalnızca şahit olabildi. Kocasını bulmak istiyor.
6. Hanna Thomson: Tanık. UFO meraklısı, yaşadıklarıyla dehşete düşmüş.

MEKÂNLAR
1. Sulama boruları: Labirent, kafa karıştırır ve ayırır. Kanalizasyon: İn, canavarların yuvası.
2. Eski sinema: Ölüm tuzağı, içeri girenlere zarar verir.
3. Siren's Bar: Merkez, bilgi verir. Balıkçılar ve öğrenciler gelir.
4. Eichenberg Akıl Hastanesi: Laboratuvar, tuhaflık yaratır.
5. Michigan Şövalyeleri'nin Parad-Ace topladığı eski konserve fabrikasının rıhtımları: Ölüm tuzağı.
6. Büyük Göller Üçgeni: Merkez. UFO avcılarının, kriptozoologların ve diğer tuhaf meraklıların kulübü.

Black Fall Grove haritası (yazarın Google Haritalar bağlantısı):
https://www.google.com/maps/d/edit?mid=1YhzW_EMSTKRi8gawR3XuExEwGUCjx9A&usp=sharing`,

`GERİ SAYIM
1. Gün: Kasaba sakinleri ve festival misafirleri, çok saldırgan farelerin çoğalmasından şikâyet eder.
2. Gölgeler: Siren's Bar'ın yanında iki sarhoşa saldırılır. Biri ölür, böbrekleri yenmiştir. Daniel Zhang sendeleyerek uzaklaşan beyaz varlığı görür.
3. Alacakaranlık: Aralarında Hank Phillips ve Hanna Thomson'ın da olduğu dört UFO avcısı bir "Büyük Beyaz"la karşılaşır. İkisi ölür, Hank kaçırılır, Hanna sağ kalır.
4. Gün batımı: Belediye başkanı halkı toplar ve Schriek Fest'in devam edeceğini duyurur. Şerifin durumu çözeceğine söz verir.
5. Akşam karanlığı: Jamie King kocasını bulmak için tek başına kanalizasyona girer. Kaçırılır. Uyuşturulmuş Hank Phillips yenir.
6. Gece yarısı: Uyuşturulmuş Jamie ve Eric yenir. Sinemanın çıkışında panik; korku yiyenler vahşi hayvanlar gibi avlanır, birçok ölü vardır.

Geri sayım Keeper'ın canavar kartında (Savaş sekmesi) işaretlenebilir.`,

`ATIF VE LİSANS
"Pusudaki Korku", Qui Revient de Loin'in "The Fear that lurks - A Mystery for the Road" adlı gizeminin Türkçe çevirisidir (2023). Özgün eser Creative Commons Atıf-GayriTicari-AynıLisanslaPaylaş 4.0 (CC BY-NC-SA 4.0) lisanslıdır; bu çeviri de aynı lisansla paylaşılır: https://creativecommons.org/licenses/by-nc-sa/4.0/
Ücretsiz paylaşılabilir ve değiştirilebilir; satılamaz.

Özgün sürüm: https://qui-revient-de-loin.itch.io/the-fear-that-lurks-a-mystery-for-the-road
"A Mystery for the Road" biçimi Nicolas "Gulix" Ronvel'in "A Mystery on the Road" koleksiyonundan esinlenmiştir. Gizem, Nathan Shields'in "Keep Calm and Carry On" adlı eserinden esinlenmiştir.

Görsel: "Fareler!" polaroidi, donjd2'nin "The Rat Wants Out" fotoğrafından (CC BY 2.0) türetilmiştir. Özgün PDF'teki Morbid Enterprises'a ait "Spasm" fotoğrafı açık lisanslı olmadığı için dahil edilmedi.

Değişiklikler: Metin Türkçeye çevrildi ve uygulamanın senaryo bölümüne göre düzenlendi. Canavar kartı, hazır avcılar, el notları ve çevirmen notları bu uygulama için eklendi.

Monster of the Week, Michael Sands'in (Evil Hat Productions) oyunudur. Bu çeviri onlarla bağlantılı değildir.`
];

const scenario = {
  guide: {
    premise: "Eichenberg Akıl Hastanesi'nde Ashmount İlaç'ın noradrenalin temelli yasa dışı ilacıyla tedavi edilen iki hasta kaçıp Black Fall Grove'un kanalizasyonuna yerleşti. Adrenaline, yani böbrek üstü bezlerine susamış 'korku yiyenlere' dönüştüler ve hastanenin döktüğü ilaç artıklarıyla zehirlenen fareleri yönetiyorlar. Şimdiye kadar inekleri avladılar; Schriek Fest korku filmi festivali onlara çok daha cazip avlar gösterecek. Hastane kaçışı gizliyor ve hastalarını sessizce arıyor.",
    hook: "Haftalardır yerel çiftliklerdeki inek parçalanmaları haberlerde. En son Jamie King, kocası Eric'in bir uzaylı tarafından kaçırıldığını iddia ediyor.",
    structure: "İnek parçalanmaları ve 'uzaylı kaçırması' → tanıklar (Jamie King, Daniel Zhang, Hanna Thomson) → festival ve saldırgan fareler → kanalizasyon ve tüneller → akıl hastanesi ve beyaz minibüsler → korku yiyenlerle yüzleşme. Avcılar engellemezse festival gecesi sinemanın çıkışında katliam olur.",
    secrets: ["'Beyaz uzaylı' ya da 'Büyük Beyaz' aslında kaçmış iki akıl hastanesi hastası.", "Akıl hastanesi kaçışı saklıyor; beyaz minibüslerdeki iri yarı adamlar onları arıyor.", "Fareler hastanenin döktüğü ilaç artıklarıyla zehirlendi.", "Korku yiyenlerin zayıflıkları: uyuşturucu, alkol, elektroşok."],
    pacing: ["Oynamadan önce içerik uyarılarını masayla konuş.", "Her sahnede bir 'izlenim' kullanarak kasabanın havasını kur.", "Avcılar oyalandıkça canavar kartındaki geri sayımı ilerlet.", "Hazır avcılar Karakterler bölümünde; rol hamlelerini oyuncular kendi kitaplarından seçer."],
    ifStuck: ["Daniel Zhang intikam için avcılara yardım etmek ister; Siren's Bar'da bulunur.", "Kanalizasyona girmek için özel hamleyi kullan (+Soğukkanlılık).", "Beyaz minibüsü takip etmek avcıları akıl hastanesine götürür.", "Olaf Lustigen'in gazete arşivi kasabanın tünellerinin geçmişini anlatır."],
    ending: "Avcılar korku yiyenleri zayıflıklarıyla (uyuşturucu, alkol, elektroşok) durdurursa festival kurtulur; hastanenin ve Ashmount İlaç'ın sırrı ise yeni bir gizemin kapısını açabilir. Durduramazlarsa Gece yarısı'nda sinemanın çıkışında katliam yaşanır."
  },
  modules: [
    { title: "Kanca: inekler ve uzaylı", pages: [1, 1], summary: "İnek parçalanmaları ve Jamie King'in kocasının 'uzaylı' tarafından kaçırıldığı iddiası avcıları Black Fall Grove'a getirir.", goal: "Kasabaya gelmek, ilk ipuçlarını toplamak.",
      scenes: [{ title: "Badgers Çiftliği", page: 1, note: "Böbrekleri sökülmüş inekler, ürkmüş sürü." }, { title: "Jamie King'in evi", page: 4, note: "Valium etkisinde, sersem; kocasını istiyor." }], npcs: ["Jamie King"], clues: ["Kurbanların böbrekleri (böbrek üstü bezleri) sökülmüş.", "Jamie 'beyaz bir varlık' gördü."], maps: [], handouts: ["Schriek Fest afişi"] },
    { title: "Kasaba ve festival", pages: [1, 4], summary: "Schriek Fest yaklaşıyor; belediye başkanı seçim kampanyasında, şerif şüpheci, gazeteci her şeye karışıyor. Saldırgan fareler çoğalıyor.", goal: "Kasabanın sırlarını ve tanıkları bulmak.",
      scenes: [{ title: "Siren's Bar", page: 4, note: "Merkez: bilgi verir. Daniel Zhang burada." }, { title: "Büyük Göller Üçgeni", page: 4, note: "UFO avcılarının kulübü. Hanna Thomson." }, { title: "Belediye başkanının toplantısı", page: 5, note: "Festival devam edecek." }],
      npcs: ["Charlotte Cortez", "Şerif Patty Pepper", "Olaf Lustigen", "Daniel Zhang", "Hanna Thomson"], clues: ["Daniel sendeleyen beyaz varlığı gördü.", "Fare avcısı Carl Taveau ortadan kayboldu.", "Beyaz minibüsler mahallelerde dolaşıyor."], maps: [], handouts: ["Fareler! (polaroid)"] },
    { title: "Akıl hastanesi", pages: [1, 4], summary: "Eichenberg Akıl Hastanesi kaçışı gizliyor. Ashmount İlaç'ın deneysel ilaçları ve elektroşok tedavisi burada.", goal: "Korku yiyenlerin kim olduğunu ve zayıflığını öğrenmek.",
      scenes: [{ title: "Laboratuvar", page: 4, note: "Tuhaflık yaratır." }, { title: "Beyaz minibüsler", page: 1, note: "Hastanenin adamları hastaları arıyor." }], npcs: [], clues: ["İlaç noradrenalin temelli.", "Zayıflık: uyuşturucu, alkol, elektroşok."], maps: [], handouts: [] },
    { title: "Kanalizasyon ve tüneller", pages: [2, 3], summary: "Sulama boruları labirent, kanalizasyon korku yiyenlerin ini. Fare sürüleri kurbanları canavara sürer.", goal: "İni bulmak ve korku yiyenlerle yüzleşmek.",
      scenes: [{ title: "Kanalizasyona giriş", page: 3, note: "Özel hamle: +Soğukkanlılık." }, { title: "Kaçış", page: 3, note: "Özel hamle: +Sertlik." }, { title: "İn", page: 4, note: "Kaçırılanlar uyuşturulmuş hâlde burada olabilir." }],
      npcs: [], clues: ["Fareler ışıktan, ateşten, kedi ve köpekten korkar."], maps: [], handouts: [] },
    { title: "Festival gecesi", pages: [5, 5], summary: "Geri sayım Gece yarısı'na ulaşırsa sinemanın çıkışında panik ve katliam olur.", goal: "Korku yiyenleri durdurmak.",
      scenes: [{ title: "Eski sinema", page: 4, note: "Ölüm tuzağı." }], npcs: [], clues: [], maps: [], handouts: [] }
  ],
  npcs: [
    { name: "Charlotte Cortez", role: "Belediye başkanı · Şüpheci", page: 4, description: "40 yaşında, Latin kökenli, seçim kampanyasında.", motivation: "Doğaüstü açıklamaları reddetmek, festivali sürdürmek.", secret: "Kampanyasına fare avcısı Carl Taveau bağış yapmıştı." },
    { name: "Şerif Patty \"Longsand\" Pepper", role: "Yetkili · Şüphecil", page: 4, description: "50 yaşında, Kızılderili kökenli.", motivation: "Kasabada düzeni korumak; yabancılardan şüphelenir.", secret: "" },
    { name: "Olaf Lustigen", role: "Burnunu sokan", page: 4, description: "Black Fall Grove Tribune gazetecisi, BFG Müzesi müdürü.", motivation: "Başkalarının planlarına karışmak, haber yapmak.", secret: "Kasabanın tünelleri hakkında arşivi var." },
    { name: "Daniel Zhang", role: "Tanık", page: 4, description: "Alkolik bir denizci.", motivation: "Arkadaşını öldüreninden intikam almak.", secret: "Beyaz varlığı gördü." },
    { name: "Jamie King", role: "Tanık", page: 4, description: "Ameliyat sonrası valium alıyor, sersem.", motivation: "Kocası Eric'i bulmak.", secret: "Geri sayım ilerlerse tek başına kanalizasyona girer." },
    { name: "Hanna Thomson", role: "Tanık · UFO meraklısı", page: 4, description: "Yaşadıklarıyla dehşete düşmüş.", motivation: "Gördüğünü anlamak.", secret: "" },
    { name: "Korku Yiyenler", role: "Canavar · Yiyici", page: 2, description: "Kaçmış iki akıl hastanesi hastası.", motivation: "Adrenalin, yani insanların böbrek üstü bezleri.", secret: "Zayıflık: uyuşturucu, alkol, elektroşok.", card: "yiyen" },
    { name: "Çılgın Fare Sürüsü", role: "Yardakçı · Uşak", page: 2, description: "İlaç artıklarıyla zehirlenmiş fareler.", motivation: "Kurbanları canavara sürmek.", secret: "Kedi, köpek, yoğun ışık, ateş.", card: "fare" }
  ],
  handouts: [
    { title: "Schriek Fest afişi", page: 1, description: "Kasabanın her yerine asılmış festival afişi.", text: "SCHRIEK FEST · Black Fall Grove korku filmi festivali · Belediyenin katkılarıyla" },
    { title: "Fareler! (polaroid)", page: 2, description: "Kanalizasyon ağzında çekilmiş bir fotoğraf.", text: "Fareler!", img: "/ext/maceralar/korku-fareler.jpg" }
  ],
  maps: [],
  clues: []
};

const COUNT = ["Kasaba sakinleri ve festival misafirleri çok saldırgan farelerden şikâyet eder.", "Siren's Bar'ın yanında iki sarhoşa saldırı: biri ölür, böbrekleri yenmiş. Daniel Zhang beyaz varlığı görür.",
  "Dört UFO avcısı 'Büyük Beyaz'la karşılaşır: ikisi ölür, Hank Phillips kaçırılır, Hanna Thomson kurtulur.", "Belediye başkanı festivalin süreceğini duyurur; şerif durumu çözecekmiş.",
  "Jamie King tek başına kanalizasyona girer ve kaçırılır. Uyuşturulmuş Hank Phillips yenir.", "Jamie ve Eric yenir. Sinema çıkışında panik; korku yiyenler avlanır, çok ölü var."];
const monsters = {
  [P + "mo-yiyen"]: { id: P + "mo-yiyen", name: "Korku Yiyenler", meta: "Yiyici · insanları tüketmek", size: 1,
    powers: "Adrenalin Susuzluğu: adrenalinin kokusunu çok uzaktan alır. Saklanan avcı +Soğukkanlılık atar (korkmuşsa −1). 10+ fark edilmez; 7-9 bölgesini bulur ve heyecanlanır; 6- yerini bulur ve çılgınca saldırır.\nUyuşturan Zehir: ısırılan avcı uyuşur, 24 saat −1 ileri.",
    attacks: [{ name: "Pençeler", harm: "3", tags: "yakın temas" }, { name: "Isırık (uyuşturan zehir)", harm: "2", tags: "yakın temas" }],
    armor: 1, hpMax: 10, harm: 0, weakness: "Uyuşturucu, alkol, elektroşok",
    minions: "Çılgın Fare Sürüsü (uşak): kurbanları canavara sürer. Isırıklar 1-3 zarar (sürü, alan, enfeksiyon). Zırh 0, zarar kapasitesi 5. Zayıflık: kedi, köpek, yoğun ışık, ateş.",
    mystery: "Kanca: inek parçalanmaları ve Eric King'in 'uzaylı' tarafından kaçırılması. Gerçek: Eichenberg Akıl Hastanesi'nden kaçan iki hasta, noradrenalin temelli yasa dışı ilaçla adrenalin avcısına dönüştü ve kanalizasyonda yaşıyor. Schriek Fest onları gölgelerden çıkaracak.",
    count: COUNT, countAt: 0, notes: "Özel hamleler (Senaryo > Sayfalar 3): kanalizasyona girmek +Soğukkanlılık, tünellerden kaçmak +Sertlik.", updated: T0 },
  [P + "mo-fare"]: { id: P + "mo-fare", name: "Çılgın Fare Sürüsü", meta: "Uşak · kurbanları canavara sürmek", size: 2,
    powers: "Adrenalin Susuzluğu (korku yiyenlerle aynı).", attacks: [{ name: "Isırıklar", harm: "1-3", tags: "sürü, alan, yakın temas, enfeksiyon" }],
    armor: 0, hpMax: 5, harm: 0, weakness: "Kedi, köpek, yoğun ışık, ateş", minions: "", mystery: "", count: ["", "", "", "", "", ""], countAt: 0, notes: "Hastanenin döktüğü ilaç artıklarıyla zehirlenmiş fareler.", updated: T0 }
};
scenario.npcs = scenario.npcs.map((n, i) => { const { card, ...rest } = n; return { id: P + "np" + i, ...rest, ...(card ? { cardId: P + "mo-" + card } : {}) }; });
scenario.modules = scenario.modules.map((m, i) => ({ id: P + "md" + i, ...m }));
scenario.handouts = scenario.handouts.map((h, i) => ({ id: P + "ho" + i, ...h }));

// Hazır avcılar: rol hamleleri oyuncunun kendi kitabından seçilir.
const base = { player: "Hazır avcı", harm: 0, hp: 7, hpMax: 7, luck: 0, xp: 0, forward: 0, ongoing: 0, adv: {}, armor: 0, improvements: "", impCount: 0, notes: "", playbook: "", updated: T0,
  pbMoves: "Rolünün kitabından hamlelerini seçip buraya yaz." };
const chars = {};
const hunter = (key, o) => chars[P + "c-" + key] = { id: P + "c-" + key, ...base, ...o };
hunter("uzman", { name: "Profesör Selin Akarsu", pbKey: "expert", look: "Tüvit ceket, kalın gözlük, mürekkep lekeli parmaklar",
  ratings: { charm: 0, cool: 1, sharp: 2, tough: -1, weird: 1 }, gear: [{ name: "Gümüş hançer", harm: 1, tags: "el, gümüş" }, { name: "Tabanca", harm: 2, tags: "yakın, gürültülü" }],
  history: "Black Fall Grove Müzesi için Olaf Lustigen'le yazışıyordum; inek parçalanmalarının haberini bana o gönderdi." });
hunter("profesyonel", { name: "Ajan Kaan Yıldız", pbKey: "professional", look: "Koyu takım elbise, rozet, yorgun gözler",
  ratings: { charm: 0, cool: 2, sharp: 1, tough: 1, weird: -1 }, gear: [{ name: "Tabanca", harm: 2, tags: "yakın, gürültülü" }, { name: "Elektroşok tabancası", harm: 1, tags: "yakın, sersemletir" }], armor: 1,
  history: "Kurum beni Eichenberg Akıl Hastanesi'ni izlemem için gönderdi; Ashmount İlaç'ın dosyası masamda." });
hunter("kacak", { name: "Rüzgâr \"Tilki\" Demir", pbKey: "crooked", look: "Deri ceket, sigara kokusu, her şeye dikkat eden bakışlar",
  ratings: { charm: 1, cool: 2, sharp: 0, tough: 1, weird: -1 }, gear: [{ name: "Beyzbol sopası", harm: 1, tags: "el, ağır" }, { name: "Maymuncuk takımı", harm: 0, tags: "kapı açar" }],
  history: "Liman rıhtımlarında Michigan Şövalyeleri'ne mal taşıdım; Daniel Zhang eski bir tanıdığım." });
hunter("siradan", { name: "Ece Kara", pbKey: "mundane", look: "Festival tişörtü, fener, korkmuş ama kararlı",
  ratings: { charm: 2, cool: 1, sharp: 0, tough: 0, weird: -1 }, gear: [{ name: "Güçlü el feneri", harm: 0, tags: "yoğun ışık" }, { name: "Av tüfeği", harm: 2, tags: "uzak, gürültülü" }],
  history: "Schriek Fest için kasabaya geldim; Jamie King'in kuzeniyim." });

const dmnotes = {
  [P + "dn-hazirlik"]: { id: P + "dn-hazirlik", title: "Pusudaki Korku: oturum hazırlığı", pinned: true, updated: T0,
    body: "1. İçerik uyarılarını masayla konuş (Sayfalar 1).\n2. Oyuncular Karakterler bölümünden hazır avcılardan birini sahiplenebilir ya da kendi avcılarını yaratabilir.\n3. Canavar kartı Savaş sekmesinde: geri sayımı oradan işaretle.\n4. El notları: Schriek Fest afişi ve fare polaroidi (Senaryo > El notları).\n5. Black Fall Grove haritası yazarın Google Haritalar bağlantısında (Sayfalar 4)." }
};
const notes = {
  [P + "n-kanca"]: { id: P + "n-kanca", title: "Black Fall Grove", cat: "Mekan", pinned: true, updated: T0,
    body: "Haftalardır çiftliklerde inekler parçalanıyor. Jamie King, kocası Eric'in bir uzaylı tarafından kaçırıldığını söylüyor. Kasaba Schriek Fest korku filmi festivaline hazırlanıyor." }
};

fs.writeFileSync(path.join(ROOT, "web/ext/maceralar/pusudaki-korku.json"), JSON.stringify({ pages, scenario, chars, monsters, maps: {}, dmnotes, notes }));
console.log("pusudaki-korku.json", Object.keys(chars).length, "avcı,", Object.keys(monsters).length, "kart,", pages.length, "sayfa");
