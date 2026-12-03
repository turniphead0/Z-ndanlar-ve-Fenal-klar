# Sesli sohbet: sunucu kurulumu

Sesli sohbette ses sunucudan geçmez. Oyuncular birbirine doğrudan bağlanır. Bazı ağlarda doğrudan bağlantı kurulamaz (mobil operatör ağları, sıkı ev modemleri, okul ve şirket ağları). O oyuncuların sesi sunucudaki **aktarıcıdan (TURN, coturn)** geçer. Aktarıcı sesi çözemez, yalnızca şifreli paketleri iletir.

`zm-guncelle` aktarıcıyı kendiliğinden kurar. Senin yapman gereken tek şey, Lightsail güvenlik duvarında portları açmak.

## 1. Lightsail'de portları aç (bir kez)

1. lightsail.aws.amazon.com adresinde sunucuya tıkla, sonra **Networking** (Ağ) sekmesine geç.
2. **IPv4 Firewall** bölümünde **+ Add rule** ile şu üç kuralı ekle:

| Application | Protocol | Port |
|---|---|---|
| Custom | UDP | 3478 |
| Custom | TCP | 3478 |
| Custom | UDP | 49160 - 49200 |

3. Her kuralı **Create** ile kaydet.

## 2. Sunucuyu güncelle

Lightsail tarayıcı terminalinde şunu yaz:

```
zm-guncelle
```

Çıktıda "Sesli sohbet aktarıcısı (coturn) çalışıyor" satırını görmelisin.

## 3. Dene

- Sesli sohbet her masada, masa oyununda ve forum başlığında sol alttaki **Sesli sohbet** düğmesinde.
- İki farklı ağdan dene (biri telefonun mobil verisi olsun). İkisi de birbirini duyuyorsa aktarıcı çalışıyor.
- Aktarıcının kayıtlarına bakmak için: `sudo docker logs coturn --tail 30`

## Ayarlar (~/zm.env)

- `ZM_TURN_SECRET`: Aktarıcının gizli anahtarı. İlk kurulumda kendiliğinden üretilir. **Kimseyle paylaşma.**
- `ZM_TURN`: Başka bir aktarıcı kullanmak istersen adresleri (virgülle). Yazılmazsa bu sunucu kullanılır.
- Aktarıcıyı hiç kurmamak için: `ZM_TURN_KUR=0 zm-guncelle`. Sesli sohbet yine çalışır, ama bazı ağlardaki oyuncular bağlanamaz.

## Trafik ve sınırlar

- Doğrudan bağlanan oyuncular sunucu trafiği harcamaz.
- Aktarıcıdan geçen bir oyuncu saatte yaklaşık 20–40 MB harcar. Lightsail'in aylık 2 TB kotası için bu önemsiz.
- Aktarıcı aynı anda en çok 60 bağlantı taşır (kişi başı 12). Yerel ağlara ve sunucunun kendisine aktarım kapalı.

## Bilinen sınır: şirket ağları

UDP'yi ve 3478 portunu kapatan şirket ağlarında aktarıcıya da ulaşılamayabilir. Bunun çözümü, aktarıcıyı 443 portundan TLS ile açmak. Bu sonraki bir adım olarak planlandı.
