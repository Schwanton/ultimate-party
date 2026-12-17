#!/bin/bash
# Erzeugt Spielbilder mit der OpenAI-Bild-API (Doppelklick). Nur für die Entwicklung, nicht zum Spielen nötig.
cd "$(dirname "$0")/.."
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js fehlt – starte zuerst einmal „UP starten“."
  read -r -p "Enter zum Schließen"; exit 1
fi
spiele=()
for f in games/*/bilder/auftrag.json; do spiele+=("$(basename "$(dirname "$(dirname "$f")")")"); done
echo "Für welches Spiel sollen Bilder erzeugt werden?"
select spiel in "${spiele[@]}"; do [ -n "$spiel" ] && break; done
node scripts/bilder.mjs "$spiel"
echo ""
read -r -p "Enter zum Schließen"
