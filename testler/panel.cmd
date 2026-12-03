@echo off
rem Zar Masasi test paneli: cift tiklayinca kurulumu yapar ve paneli tarayicida acar.
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kur, sonra bu dosyaya tekrar cift tikla.
  pause
  exit /b 1
)
if not exist "..\node_modules" (
  echo Ilk acilis: uygulamanin paketleri kuruluyor...
  pushd ..
  call npm ci
  popd
)
if not exist "node_modules" (
  echo Ilk acilis: test paketleri kuruluyor...
  call npm ci
)
title Zar Masasi test paneli - kapatmak icin bu pencereyi kapat
node panel\sunucu.js
pause
