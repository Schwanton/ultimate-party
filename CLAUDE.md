# UP! – Ultimate Party

Party-Spiele für zu Hause: Der Fernseher zeigt das Spiel, alle spielen mit dem Handy im Browser.
Diese Datei liest Claude Code automatisch. Sie gilt für die Arbeit auf Antons Mac im Ordner
`/Users/anton/Documents/ultimate-party-main`.

## Zusammenarbeit

- Sprache: **Deutsch**.
- Anton programmiert nicht selbst. Erklärungen ohne Fachjargon. Claude erledigt Code, Tests und Veröffentlichung.
- Nach jedem Schritt den nächsten sinnvollen Schritt empfehlen.
- Kleine, klare Änderungswünsche direkt umsetzen, ohne vorher nachzufragen.
- Größere neue Spiele: erst Konzept, dann Design, dann Code. Fragen nummerieren, damit Anton mit Nummern
  antworten kann. Die Fragen immer auch direkt in den Chat schreiben, nicht nur ins Konzeptdokument.
- Sparsam mit Nutzung: keine automatischen Screenshot-Serien. Höchstens wenige Prüf-Screenshots,
  am besten zu einem Bild zusammengefasst.

## Gedächtnis: das Projektdokument

- Vor jeder Aufgabe das Dokument **„UP! – Arbeitsweise und Projektstand“** lesen:
  https://claude.ai/artifact/AJPVdSTdPAmbu3WDxt55fb
  Zuerst nur den Reiter „Kurzfassung“, danach nur den Reiter des betroffenen Spiels (unter „Spiele“).
  Bei Lobby, Endbildschirm, Rückblick, Olympia, Filmen, Updates oder Technik den Reiter „Plattform“.
  Es ist ein Claude-Dokument: lesen und ändern mit den Claude-Docs-Werkzeugen von claude.ai.
  Sind diese Werkzeuge nicht verfügbar, Anton bitten, den Connector „Claude Docs“ in Claude Code
  freizuschalten (`/mcp`), statt ohne das Dokument weiterzuarbeiten.
- Nach jeder Änderung dort Version, Stand und neue Regeln nachtragen.
- Absprachen, Pläne und Notizen gehören in die Dokumente, **nicht ins Repository**.

## Repository

- GitHub: `Schwanton/ultimate-party`, Branch `main`. Veröffentlicht wird direkt auf `main`.
- Vor jeder Programmier-Aufgabe den neuesten Stand holen (`git pull`), damit nichts Älteres überschrieben wird.
- **Einmalige Einrichtung:** Falls der Ordner noch kein Git-Ordner ist (`git status` meldet einen Fehler,
  z. B. weil er als ZIP heruntergeladen wurde), ihn gemeinsam mit Anton anschließen:
  `git init -b main`, `git remote add origin https://github.com/Schwanton/ultimate-party.git`,
  `git fetch origin main`, `git reset origin/main` (behält die Dateien, verbindet nur die Geschichte).
  Für das Hochladen muss Anton bei GitHub angemeldet sein, am einfachsten mit `gh auth login`
  (GitHub CLI, z. B. per `brew install gh`). Jeden Schritt kurz und verständlich erklären.
- Nicht ins Repository: `.up-data/` (Einstellungen, API-Schlüssel, Spielstände), `node_modules/`, `spiele/`.

## Lokale Befehle

```bash
npm install                    # Pakete installieren (nach neuen Paketen in package.json)
npm run typecheck              # Typprüfung
npx tsx scripts/simulate.ts <spiel>   # Bot-Test für ein Spiel, z. B. hochstapler (ohne Angabe: alle Spiele)
npm run dev                    # Entwicklermodus: http://localhost:3000/dev (TV + simulierte Handys)
PORT=3123 npm run dev          # Testserver auf anderem Port, wenn UP! gerade normal läuft
npm run new-game <name>        # neues Spiel aus der Vorlage
npm run check-packs            # Content-Packs prüfen
```

Wie Spiele aufgebaut sind, steht in `docs/SPIELE-ENTWICKELN.md` und `docs/INHALTE.md`.

## Veröffentlichen (Checkliste)

Wenn eine Arbeit fertig ist, immer: testen → Version erhöhen → committen → auf `main` pushen.

1. Typprüfung (`npm run typecheck`) und Bot-Tests (`npx tsx scripts/simulate.ts <spiel>`) für die geänderten Spiele.
2. Version in `package.json` erhöhen (bei geänderten Spielen auch `"version"` in `games/<spiel>/manifest.json`).
3. Abschnitt in `CHANGELOG.md`, verständlich für Spieler (die TV-Lobby zeigt ihn beim Update an).
4. Commit und Push auf `main`. Anton installiert das Update auf anderen Geräten per Klick in der TV-Lobby.

## Bilder

- Titelbilder: Anton gibt Screenshots und sagt, zu welchem Spiel. Daraus wird
  `games/<spiel>/bilder/titelbild.webp` (ca. 1280 px breit), danach veröffentlichen.
- Antons OpenAI-Schlüssel wird **nie** in den Chat kopiert, nie ausgegeben und nie ins Repository geschrieben.
