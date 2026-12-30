# UP! – Ultimate Party

Party-Spiele für zu Hause: Der Fernseher zeigt das Spiel, alle spielen mit dem Handy im Browser.
Diese Datei lesen Codex (direkt) und Claude Code (über `CLAUDE.md`) automatisch. Sie gilt für die Arbeit auf
Antons Mac im Ordner `/Users/anton/Documents/ultimate-party-main`.

## Zusammenarbeit

- Sprache: **Deutsch**.
- Anton programmiert nicht selbst. Erklärungen ohne Fachjargon. Der Assistent erledigt Code, Tests und Veröffentlichung.
- Nach jedem Schritt den nächsten sinnvollen Schritt empfehlen.
- Kleine, klare Änderungswünsche direkt umsetzen, ohne vorher nachzufragen.
- Größere neue Spiele: erst Konzept, dann Design, dann Code. Fragen nummerieren, damit Anton mit Nummern
  antworten kann. Die Fragen immer auch direkt in den Chat schreiben, nicht nur ins Konzept.
- Sparsam mit Nutzung: keine automatischen Screenshot-Serien. Höchstens wenige Prüf-Screenshots,
  am besten zu einem Bild zusammengefasst.

## Gedächtnis: der Ordner up-docs

Das Projektgedächtnis liegt im eigenen privaten Repository `Schwanton/up-docs`, auf Antons Mac unter
`/Users/anton/Documents/up-docs` (direkt neben diesem Ordner, also `../up-docs`). Es gilt für Claude und Codex.

1. Vor jeder Aufgabe `git pull` in `up-docs`, dann `up-docs/START.md` lesen. Fehlt der Ordner, das Repository
   daneben klonen. Geht auch das nicht, Anton Bescheid geben, statt ohne das Gedächtnis weiterzuarbeiten.
2. Das Thema bestimmen: ein Spiel oder die Plattform (Lobby, Endbildschirm, Rückblick, Olympia, Filme, Updates, Technik).
3. Die START-Datei des Themas lesen: `Spiele/<Spiel>/START.md` oder `Plattform/START.md`.
4. Nur die Kapitel öffnen, die für die Aufgabe nötig sind. Nie alles einlesen.
5. Aufgabe umsetzen und testen.
6. Geänderte Regeln, Version und Stand in `up-docs` nachtragen: überschreiben statt anhängen.
7. `up-docs` committen und auf `main` pushen.

- Absprachen, Pläne und Notizen gehören nach `up-docs`, **nicht in dieses Repository**.
- Die früheren Claude-Dokumente sind nur noch Archiv und werden nicht mehr gepflegt.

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
