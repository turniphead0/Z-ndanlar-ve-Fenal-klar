#!/bin/sh
# macOS/Linux: paneli acar (gerekirse paketleri kurar).
cd "$(dirname "$0")"
[ -d ../node_modules ] || (cd .. && npm ci)
[ -d node_modules ] || npm ci
exec node panel/sunucu.js
