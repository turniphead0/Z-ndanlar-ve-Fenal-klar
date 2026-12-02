#!/usr/bin/env bash
# Zar Masası'nı HTTPS ile kurar ya da günceller (Ubuntu + Docker). Önünde Caddy durur ve Let's Encrypt
# sertifikasını kendisi alıp yeniler. Veriler (zar-masasi-veri birimi) ve ~/zm.env ayarları korunur.
#
# Kullanım (sudo OLMADAN):
#   zm-guncelle                           her yerden: GitHub'daki son kodu çeker ve sunucuyu yeniden kurar
#   bash deploy/kur.sh                    aynısı, depo klasöründen (zm-guncelle komutunu da ilk seferde bu kurar)
#   bash deploy/kur.sh masa.ornek.com     kendi alan adın (DNS kaydı bu sunucunun IP'sini göstermeli)
#   ZM_GUNCELLEME=0 bash deploy/kur.sh    kodu çekmeden, klasördeki haliyle kur (ör. bir dalı denemek için)
# Seçilen alan adı ~/zm-alan-adi dosyasına yazılır; sonraki güncellemelerde yine o kullanılır.
# Yalnızca depo klasöründeki kod değişir; ~/zm.env, ~/zm-yedek.env, ~/zm-alan-adi, ~/zm-yedekler ve
# Docker birimlerindeki veriler (zar-masasi-veri, caddy-veri) olduğu gibi kalır.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
KOK="$PWD"

# 0) Önce GitHub'daki main dalının son halini çek. Bu dosya da değişebileceği için güncelleme bitince betik
# kendini yeni haliyle baştan başlatır (ZM_GUNCELLENDI=1 tekrar çekmesini önler). Bash betiği okurken
# satır satır ilerlediğinden bu bölüm { } içinde: dosya değişmeden önce tamamı okunmuş olur.
{
  if [ "${ZM_GUNCELLEME:-1}" != 0 ] && [ -z "${ZM_GUNCELLENDI:-}" ] && [ -d "$KOK/.git" ]; then
    echo "0/4 Son kod GitHub'dan çekiliyor…"
    ONCE="$(git -C "$KOK" rev-parse --short HEAD 2>/dev/null || echo yok)"
    if git -C "$KOK" fetch -q origin refs/heads/main && git -C "$KOK" reset -q --hard FETCH_HEAD; then
      SONRA="$(git -C "$KOK" rev-parse --short HEAD)"
      if [ "$ONCE" = "$SONRA" ]; then echo "    Kod zaten güncel ($SONRA)."; else echo "    Kod güncellendi: $ONCE → $SONRA"; fi
      export ZM_GUNCELLENDI=1
      exec bash "$KOK/deploy/kur.sh" "$@"
    else
      echo "    Kod çekilemedi (internet ya da GitHub sorunu?). Klasördeki mevcut kodla devam ediliyor."
    fi
  fi
}

# Kısa komut: "zm-guncelle" her klasörden bu betiği çalıştırır (her kurulumda yeniden yazılır).
printf '#!/usr/bin/env bash\n# Zar Masası: son kodu çek ve sunucuyu yeniden kur (deploy/kur.sh yazdı)\nexec bash %q "$@"\n' "$KOK/deploy/kur.sh" \
  | sudo tee /usr/local/bin/zm-guncelle >/dev/null && sudo chmod 755 /usr/local/bin/zm-guncelle \
  || echo "zm-guncelle komutu kurulamadı; güncellemek için: bash $KOK/deploy/kur.sh"
AYAR="$HOME/zm-alan-adi"

ALAN="${1:-${ZM_ALAN_ADI:-}}"
if [ -z "$ALAN" ] && [ -s "$AYAR" ]; then ALAN="$(cat "$AYAR")"; fi
if [ -z "$ALAN" ]; then
  IP="$(curl -fsS --max-time 10 https://checkip.amazonaws.com | tr -d '[:space:]')"
  if ! [[ "$IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then echo "Sunucunun dış IP adresi bulunamadı."; exit 1; fi
  ALAN="${IP//./-}.sslip.io"
fi
ALAN="${ALAN#http://}"; ALAN="${ALAN#https://}"; ALAN="${ALAN%%/*}"; ALAN="${ALAN,,}"
if ! [[ "$ALAN" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ && "$ALAN" == *.* ]]; then echo "Alan adı anlaşılamadı: $ALAN"; exit 1; fi
echo "$ALAN" > "$AYAR"
touch "$HOME/zm.env"

# Küçük sunucularda (Lightsail 512 MB - 1 GB) bellek dolunca her şey çok yavaşlar ya da süreç ölür.
# Takas alanı (swap) yoksa bir kez 1 GB'lık bir takas dosyası açılır; derleme ve yoğun anlar rahatlar.
if [ "$(awk '/MemTotal/ {print $2}' /proc/meminfo)" -lt 2000000 ] && [ "$(awk '/SwapTotal/ {print $2}' /proc/meminfo)" -eq 0 ] && [ ! -e /swapfile ]; then
  echo "Bellek az ve takas alanı yok: 1 GB takas dosyası açılıyor (bir kerelik)…"
  sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile \
    && (grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null) \
    || echo "Takas dosyası açılamadı, devam ediliyor."
fi

echo "1/4 Zar Masası derleniyor…"
sudo docker build -q -t zar-masasi "$KOK" >/dev/null
echo "2/4 Ağ hazırlanıyor…"
sudo docker network inspect zm-ag >/dev/null 2>&1 || sudo docker network create zm-ag >/dev/null
echo "3/4 Sunucu ve Caddy yeniden başlatılıyor (veriler korunur)…"
sudo docker rm -f zar-masasi caddy >/dev/null 2>&1 || true
# Node sunucusu artık dışarıya port açmaz; yalnızca Caddy ona ulaşır. ZM_VEKIL=1: gerçek ziyaretçi adresi
# Caddy'nin eklediği X-Forwarded-For başlığından okunur (deneme sınırları için).
sudo docker run -d --name zar-masasi --restart unless-stopped --network zm-ag --log-opt max-size=10m --log-opt max-file=3 \
  -v zar-masasi-veri:/data --env-file "$HOME/zm.env" -e ZM_VEKIL=1 zar-masasi >/dev/null
sudo docker run -d --name caddy --restart unless-stopped --network zm-ag --log-opt max-size=10m --log-opt max-file=3 \
  -p 80:80 -p 443:443 -e ZM_ALAN_ADI="$ALAN" \
  -v "$KOK/deploy/Caddyfile:/etc/caddy/Caddyfile:ro" -v caddy-veri:/data -v caddy-ayar:/config \
  caddy:2 >/dev/null
sudo docker image prune -f >/dev/null 2>&1 || true # eski derlemeler diski doldurmasın

# Otomatik yedek: her gece sunucu saatiyle 01:17'de (Türkiye saatiyle 04:17) deploy/yedek.sh çalışır. Yedekler
# şifreli olarak ~/zm-yedekler/ klasörüne yazılır ve ~/zm-yedek.env'de ayarlandıysa sunucunun dışına kopyalanır.
YENI_AYAR=0; [ -s "$HOME/zm-yedek.env" ] || YENI_AYAR=1
mkdir -p "$HOME/zm-yedekler"
printf '# Zar Masası otomatik yedek (deploy/kur.sh yazdı; değiştirmek için kur.sh yeniden çalıştırılır)\nSHELL=/bin/bash\nPATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n17 1 * * * %s bash %s/deploy/yedek.sh >> %s/zm-yedekler/yedek.log 2>&1\n' \
  "$(id -un)" "$KOK" "$HOME" | sudo tee /etc/cron.d/zar-masasi-yedek >/dev/null
sudo chmod 644 /etc/cron.d/zar-masasi-yedek
if ! ls "$HOME"/zm-yedekler/zar-masasi-*.tar.gz.enc >/dev/null 2>&1; then
  echo "    İlk yedek alınıyor…"
  bash "$KOK/deploy/yedek.sh" >> "$HOME/zm-yedekler/yedek.log" 2>&1 && echo "    İlk yedek hazır: ~/zm-yedekler/" || echo "    İlk yedek alınamadı; ayrıntı: tail ~/zm-yedekler/yedek.log"
fi
if [ "$YENI_AYAR" = 1 ]; then
  echo
  echo "ÖNEMLİ: Yedekler şifreli. Şifreyi bilgisayarına kaydet (sunucu kaybolursa yedeği yalnızca bununla açabilirsin):"
  grep '^ZM_YEDEK_SIFRE=' "$HOME/zm-yedek.env"
  echo "Yedekleri ücretsiz olarak sunucunun dışına da kopyalamak için: ~/zm-yedek.env (otomatik-yedek/kurulum.md)"
  echo
fi

echo "4/4 Sertifika alınıyor ve deneniyor (en fazla 2 dakika)…"
for _ in $(seq 1 24); do
  if curl -fsS --max-time 5 "https://$ALAN/api/info" >/dev/null 2>&1; then
    echo
    echo "Hazır: https://$ALAN/"
    echo "Oyuncular bu adresi kullanır. Eski http://IP adresi de otomatik olarak buraya yönlenir."
    echo "Bir dahaki güncelleme için her klasörden yalnızca şunu yaz: zm-guncelle"
    exit 0
  fi
  sleep 5
done
echo
echo "HTTPS henüz çalışmıyor. En sık sebep: Lightsail güvenlik duvarında 443 (HTTPS) portu kapalı."
echo "Portu açtıktan sonra zm-guncelle komutunu yeniden çalıştır. Ayrıntı için: sudo docker logs caddy --tail 30"
exit 1
