# Zar Masası testleri

Bu klasörde üç tür otomatik test var:

| Tür | Ne yapar | Komut |
|---|---|---|
| **Uçtan uca (Selenium)** | Gerçek bir Chrome açar; kayıt, giriş, oyun kurma sihirbazı, zar, iki tarayıcı arasında sohbet, forum, tavla odası, yönetim paneli, İngilizce arayüz ve telefon görünümünü bir insan gibi tıklayarak dener. | `npm run e2e` |
| **Yük / stres** | Yüzlerce sanal oyuncu bağlar; zar atar, sohbete yazar, imleç gönderir. Cevap sürelerini, hata oranını, mesajın öteki oyunculara ulaşma süresini ve sunucunun belleğini ölçer. | `npm run yuk:duman` (ve diğer profiller) |
| **Sızma (güvenlik)** | Başkasının verisini okuma/yazma, admin işlemleri, oturum hileleri, yol geçişi, XSS, prototip kirletme, sel, dev yük gibi saldırıları dener. Ayrıca OWASP ZAP ile tarama ve `npm audit` ile bağımlılık denetimi. | `npm run guvenlik`, `npm run zap` |

Hiçbir şey ayarlamazsan testler **depodaki sunucuyu geçici bir veri klasörüyle bu bilgisayarda başlatır**, işi bitince kapatır ve klasörü siler. Gerçek veriye ve canlı sunucuya dokunulmaz.

## En kolayı: test paneli

Komut yazmak istemiyorsan `testler` klasöründeki **`panel.cmd`** dosyasına çift tıkla (macOS/Linux: `./panel.sh`, ya da `npm run panel`). İlk açılışta paketleri kendisi kurar, sonra tarayıcıda `http://127.0.0.1:7480/` adresinde paneli açar.

- **Çalıştır:** "Hepsini sırayla çalıştır" ya da tek tek uçtan uca, sızma, birim, yük ve ZAP. Canlı çıktı ve ilerleme çubuğu görünür, istersen durdurursun. Hedef varsayılan olarak bilgisayardaki geçici kopyadır; canlı siteyi seçince yalnızca düşük yük ve zararsız denemeler çalışır.
- **Testler:** bütün testlerin listesi, UAT kodları, son sonucu, son 12 çalıştırmanın renkli izi ve ortalama süresi. ▶ ile tek bir testi ya da dosyayı çalıştırırsın (uçtan uca senaryolar zincir olduğu için önceki adımlar da koşar).
- **Geçmiş:** her çalıştırmanın ayrıntısı: kalan testin hata mesajı, hata anındaki ekran görüntüsü, yük grafikleri, ZAP uyarıları, ham çıktı. "Yalnız kalanları tekrar dene" düğmesi var.
- **Analiz:** başarı oranı eğilimi, şu an kalanlar, kararsız testler, en yavaşlar, dosyalara göre durum, yük testlerinde gecikme ve bellek, UAT kapsaması.

Kayıtlar `testler/raporlar/gecmis/` klasöründe durur. Panel yalnızca bu bilgisayardan açılır (127.0.0.1); başka port için `ZM_PANEL_PORT`.

## Kurulum (bir kez)

1. [Node.js 22](https://nodejs.org/) ve Google Chrome kurulu olsun.
2. Depo kökünde ve bu klasörde bağımlılıkları kur:

```sh
npm ci                 # depo kökünde (sunucunun bağımlılıkları)
cd testler
npm ci                 # Selenium ve WebSocket istemcisi
```

Chrome sürücüsünü (chromedriver) elle indirmen gerekmez: Selenium uygun sürümü kendisi bulur.

## Çalıştırma

`testler` klasöründeyken:

```sh
npm run e2e            # Selenium senaryoları (~1 dakika)
npm run guvenlik       # güvenlik kontrolleri (~10 saniye)
npm run yuk:duman      # 5 sanal oyuncu, 20 saniye
npm run hepsi          # üçü birden
npm run zap            # OWASP ZAP pasif tarama (Docker gerekir)
```

Tarayıcıyı izlemek istersen (pencere açılır):

```sh
ZM_GORUNUR=1 npm run e2e                 # macOS / Linux
$env:ZM_GORUNUR="1"; npm run e2e         # Windows PowerShell
```

Tek bir dosya ya da tek bir senaryo:

```sh
node --test e2e/masa.senaryo.js
node --test --test-name-pattern="sohbet" e2e/masa.senaryo.js
```

### Raporlar

Her çalıştırma `testler/raporlar/` klasörüne yazar (bu klasör Git'e girmez):

- `e2e-junit.xml`, `guvenlik-junit.xml`: senaryoların sonucu (Excel'e, Jenkins'e, GitHub'a aktarılabilir).
- `ekran/`: Selenium'un ekran görüntüleri. Bir senaryo kalırsa `HATA-<senaryo>-1.png` ve o anki tarayıcı konsolu (`.konsol.txt`) buraya düşer.
- `yuk-<profil>-<tarih>.html` ve `.json`: yük testi raporu (grafikli, tarayıcıda açılır).
- `zap-pasif.html`, `zap-tam.html`: ZAP raporları.

Senaryo adlarındaki `[UI-02]`, `[YET-03]` gibi etiketler UAT dokümanındaki senaryo numaralarıdır; otomasyonun hangi kabul testini kapsadığını gösterir.

## Hangi sunucuya karşı?

| Ayar | Anlamı |
|---|---|
| (hiçbir şey) | Depodaki sunucu geçici veriyle başlatılır. Önerilen yol. |
| `ZM_HEDEF=http://localhost:7373` | Zaten çalışan bir sunucu (ör. aşağıdaki Docker kopyası). |
| `ZM_HEDEF=https://zarmasasi.space` + `ZM_CANLI_ONAY=evet` | **Canlı sunucu.** Onay olmadan reddedilir. |

Canlı sunucu 1 GB RAM'li küçük bir makine olduğu için canlıda testler kendini kısıtlar:

- Hesap açılmaz. Önceden açtığın test hesaplarını ver: `ZM_TEST_HESAPLARI="test1:sifre1,test2:sifre2,test3:sifre3"`. Hesap gerektiren senaryolar hesap yoksa atlanır.
- Forumda konu açma, dosya yükleme gibi kalıcı iz bırakan adımlar atlanır.
- Yıkıcı güvenlik denemeleri (hesap kilitleme, adres engelleme, mesaj seli, bağlantı yığma, dev çerçeve) **atlanır**.
- Yük testi en çok 25 sanal oyuncu, 2 dakika ve kişi başı saniyede 0,5 işlemle sınırlanır; `stres` ve `ani` profilleri hiç çalışmaz.
- ZAP yalnızca pasif tarama yapar; `--tam` reddedilir.

Örnek (canlıda kısa bir duman testi):

```sh
ZM_HEDEF=https://zarmasasi.space ZM_CANLI_ONAY=evet ZM_TEST_HESAPLARI="yuktest1:..." npm run yuk:duman
```

### Canlıya benzer kopya (Docker, 1 GB bellek)

Stres testini canlıyı düşürmeden, ona benzer koşullarda yapmak için sunucunun Docker kopyası 1 GB bellek ve 2 işlemciyle sınırlanmış olarak açılır:

```sh
docker compose -f testler/docker-compose.yml up -d --build zar-masasi
cd testler
ZM_HEDEF=http://localhost:7373 npm run yuk:stres
ZM_HEDEF=http://localhost:7373 npm run e2e
docker stats                                       # başka bir pencerede bellek ve işlemci
docker compose -f docker-compose.yml down -v       # bitince kapat ve test verisini sil
```

Bu kopyada testlerin admin hesabı (`e2e_yonetici`) ilk çalıştırmada açılır. Docker'da istekler yerel adresten gelmediği için arayüzden kayıt senaryosu "insan mısın?" resmine takılır ve atlanır; bu beklenen davranıştır.

## Yük ve stres profilleri

| Profil | Sanal oyuncu | Süre | Ne sorar? |
|---|---|---|---|
| `duman` | 5 | 20 sn | Sistem yük altında ayakta mı? |
| `yuk` | 40 | 2 dk | Yoğun bir akşam (8 masa) sorunsuz mu? |
| `stres` | 200 (150 sn'de kademeli) | 3 dk | Sunucu nerede zorlanmaya başlıyor? |
| `ani` | 120 (3 sn'de) | 1 dk | Herkes aynı anda bağlanınca ne oluyor? |
| `uzun` | 25 | 30 dk | Bellek zamanla şişiyor mu (sızıntı)? |

Her ayar elle de verilebilir: `node yuk/yuk.js --profil yuk --vu 80 --sure 300 --artis 60 --hiz 2 --esik-p95 300 --esik-hata 0.5`

Sonuç **GEÇTİ** sayılır, eğer cevap sürelerinin %95'i eşikten (varsayılan 800 ms) kısa, hata oranı eşikten (varsayılan %1) düşük ve bağlanamayan kimse yoksa. Kalırsa komut 1 ile çıkar (otomasyonda kırmızı görünür). Sunucuyu araç kendisi başlattıysa raporda sunucunun belleği ve işlemcisi de vardır.

## Güvenlik testleri

`guvenlik/` klasöründeki dosyalar:

- `kimlik.kontrol.js`: girişsiz işlem, uydurma oturum, çıkıştan sonra eski anahtar, zayıf şifre, kullanıcı adı numaralandırma, hesap kilidi, adres başına deneme sınırı.
- `yetki.kontrol.js`: başkasının kişisel verisi, `..` ve `_sys` yol hileleri, sunucunun yazdığı yollar (sohbet, forum, tahta, mesaj), admin ve tester işlemleri, fısıltı gizliliği, arkadaş olmayana mesaj, başkasının tahtası.
- `http.kontrol.js`: güvenlik başlıkları (HTTPS'te HSTS), yol geçişi, gizli dosyalar, bilgi sızıntısı, dosya yükleme (tür, SVG içinde betik, başkasının dosyasını silme), bozuk ve büyük gövde.
- `girdi.kontrol.js`: bozuk WebSocket mesajları, prototip kirletme, forumda XSS, sohbet seli, tek adresten bağlantı yığma, 16 MB'tan büyük çerçeve.
- `zap.js`: OWASP ZAP. `npm run zap` pasif tarama (zararsız), `node guvenlik/zap.js --tam` etkin saldırı taraması (yalnızca yerel/Docker). Hangi bulgunun testi kaldıracağı `zap-kurallar.conf` dosyasında.

**Bilinen riskler** `todo` olarak işaretlidir: test çalışır ve sorunu gösterir ama toplu sonucu kırmızıya çevirmez. Düzeltildiğinde test kendiliğinden geçer; o zaman `todo` işareti kaldırılmalı. Şu an üç tane var:

1. `[YET-03, YET-04]` Giriş yapmış herhangi biri başka bir oyunun belgesini değiştirebilir, kendini DM yapabilir, o masaya karakter yazabilir ya da oyunu silebilir (sunucu `games/*` yazımında üyelik denetimi yapmıyor).
2. `[YET-07, YET-08]` Uygulamanın kullanmadığı yollara sınırsız boyutta belge yazılabiliyor; bütün veri bellekte durduğu için tek bir hesap küçük sunucunun belleğini doldurabilir.
3. `[ALT-05]` `HEAD /` isteği 404 dönüyor (izleme araçları ve bağlantı önizlemeleri için 200 olmalı).

## Selenium Grid (isteğe bağlı)

Testleri bilgisayardaki Chrome yerine Docker'daki bir Selenium Grid'de çalıştırmak için:

```sh
docker compose -f testler/docker-compose.yml --profile grid up -d
SELENIUM_REMOTE_URL=http://localhost:4444/wd/hub ZM_HEDEF=http://localhost:7373 ZM_TARAYICI_HEDEF=http://zar-masasi:7373 npm run e2e
```

Grid'deki tarayıcıyı canlı izlemek için http://localhost:7900 (şifre `secret`). Firefox için `ZM_TARAYICI=firefox`.

## GitHub Actions

`.github/workflows/testler.yml` her çekme isteğinde (sunucu, web ya da test dosyaları değişince) uçtan uca testleri, güvenlik kontrollerini, `npm audit`'i, duman yük testini ve ZAP pasif taramasını çalıştırır. Raporlar işin sayfasında **test-raporlari** adıyla 7 gün saklanır. Actions sekmesinden **Run workflow** ile elle başlatırken yük profili (`yuk`, `stres`, `ani`) ve etkin ZAP taraması seçilebilir. Bu iş canlı sunucuya hiç dokunmaz.

## Yeni senaryo eklemek

`e2e/` klasörüne `<ad>.senaryo.js` adıyla bir dosya ekle (`.test.js` değil; o adlar depo kökündeki `npm test`'e karışır). En kısa örnek:

```js
const { test, before, after } = require("node:test");
const { hedefHazirla } = require("../ortak/hedef");
const { Hesaplar } = require("../ortak/istemci");
const T = require("../ortak/tarayici");

let H, hesaplar, kisi, d;
const senaryo = T.senaryoSarici(() => [d]);          // kalırsa ekran görüntüsü alır
before(async () => { H = await hedefHazirla(); hesaplar = new Hesaplar(H); kisi = await hesaplar.yeni("ben"); d = await T.tarayiciAc(); });
after(async () => { await d.quit(); await hesaplar.kapat(); await H.kapat(); });

test("[UI-06] Ctrl+K arama kutusu açılır", senaryo("ctrl-k", async () => {
  await T.oturumAc(d, H.url, kisi, "/forum");        // giriş ekranını atlayıp oturum açar
  await T.tikla(d, "[data-zo-ara]");                 // üst menüdeki arama düğmesi
  await T.yaz(d, '.zo-modal input[type="search"]', "tavla");
  await T.gorunurBul(d, ".zo-modal");                 // arama penceresi açık
}));
```

Tam hâli (forumda konu açıp arayan sürüm): `e2e/arama.senaryo.js`.

Yardımcılar (`ortak/tarayici.js`): `tikla`, `yaz`, `gorunurBul`, `metinBekle`, `adresBekle`, `oturumAc`, `pencereleriKapat`, `ekranGoruntusu`, `metinli`. Sunucuya tarayıcısız bağlanmak için `ortak/istemci.js` içindeki `baglan(H.url, hesap)` ve `call(op, arg)`.

## Ortam değişkenleri

| Değişken | Varsayılan | Anlamı |
|---|---|---|
| `ZM_HEDEF` | (boş: yerel sunucu açılır) | Test edilecek sunucunun adresi |
| `ZM_CANLI_ONAY` | — | Yerel olmayan adres için `evet` |
| `ZM_TEST_HESAPLARI` | — | Canlıda kullanılacak `ad:şifre` listesi (virgülle) |
| `ZM_TEST_YONETICI`, `ZM_TEST_YONETICI_SIFRE` | `e2e_yonetici` | Yerel/Docker'da testlerin admin hesabı |
| `ZM_GORUNUR` | — | `1`: tarayıcı penceresi görünür |
| `ZM_TARAYICI` | `chrome` | `firefox` da olur |
| `SELENIUM_REMOTE_URL` | — | Selenium Grid adresi |
| `ZM_TARAYICI_HEDEF` | `ZM_HEDEF` | Tarayıcının sunucuya ulaşacağı adres (Grid Docker'dayken) |
| `CHROME_BIN`, `CHROMEDRIVER` | — | Özel Chrome ve sürücü yolu (internetsiz makineler) |
| `ZM_BEKLEME_MS` | `15000` | Bir öğeyi en çok ne kadar bekleyeceği |
| `ZM_ZAP_IMAJ` | `ghcr.io/zaproxy/zaproxy:stable` | ZAP Docker imajı |
