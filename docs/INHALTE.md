# Inhalte & Content-Packs

Fragen, Prompts und Begriffe liegen als **Content-Packs** vor: JSON-Dateien in `games/<spiel>/content/<sprache>/`. Jede Datei ist ein Pack. Die mitgelieferten Inhalte stehen je Spiel in einem Basis-Pack (`basis.json`). Legst du ein weiteres Pack dazu, erscheinen im TV unter **Einstellungen → Spiele & Fragen** beim Spiel Schalter zum An- und Ausschalten – z. B. den Basis-Pack ausschalten und nur ein eigenes „Firmenfeier“-Pack spielen. Mindestens ein Pack bleibt immer an.

UP! merkt sich innerhalb eines Raums, was schon gespielt wurde, und nimmt bevorzugt neue Einträge.

## Eigene und heruntergeladene Pakete

Neben den mitgelieferten Packs gibt es zusätzliche Fragenpakete. Sie liegen in `.up-data/pakete/` und werden von Updates nie angefasst (Code: `server/pakete.ts`, `src/screens/Fragenpakete.tsx`):

- **`eigene/<id>.json`** – am Handy geschrieben. Welche Spiele das anbieten, steht im Manifest unter `write` (siehe `GameWrite` in `sdk/types.ts`). Eigene Pakete sind nur für den heutigen Abend angehakt; der Haken regelt auch, wer hineinschreiben darf.
- **`katalog/<spiel>/<sprache>/<id>.json`** – aus dem Katalog „Mehr Fragen“. Der Knopf erscheint erst, wenn der Katalog Pakete enthält.

Einträge aus solchen Paketen bekommen beim Ziehen `paket: true`. Sind mehrere Pakete angehakt, zieht `ctx.deck()` etwa gleich oft aus jedem. Reichen die angehakten nicht, füllt UP! mit normalen Fragen auf (`noFill: true` verhindert das).

**Katalog:** `fragen.json` im Katalog-Repository (`Schwanton/up-spiele`), daneben je Sprache eine Datei `fragen/<spiel>/<id>.<sprache>.json` im Aufbau unten. Jeder Eintrag braucht eine feste `id`, ein Paket mindestens 30 Einträge.

```json
{ "pakete": [{ "id": "reisen", "game": "mic-drop", "name": { "de": "Reisen", "en": "Travel" }, "description": { "de": "…", "en": "…" }, "version": "1.0.0", "langs": { "de": 60, "en": 60 } }] }
```

Zum Testen eines anderen Katalogs: `UP_FRAGEN_URL=http://…/fragen.json`.

## Aufbau

```json
{
  "name": "Firmenfeier",
  "author": "Anna",
  "version": "1.0.0",
  "description": "Insider für unser Büro",
  "items": [
    { "prompt": "Was der Drucker wirklich denkt" },
    { "prompt": "Das neue Firmenmotto ab Montag", "tags": ["arbeit"] }
  ]
}
```

Speichern als z. B. `games/mic-drop/content/de/firmenfeier.json`, dann UP! neu starten. Prüfen mit:

```bash
npm run check-packs
```

## Felder pro Spiel

| Spiel | Pflichtfelder | Optionale Felder |
| --- | --- | --- |
| Mic Drop | `prompt` – die Frage; `{name}` wird durch jemanden aus der Runde ersetzt | `stufe` · `tags` |
| Flunkerfakt | `question` – Satz mit `___` als Lücke · `answer` – die Wahrheit | `alternatives` (Schreibweisen, die auch als Wahrheit zählen) · `decoys` (2–3 Haus-Lügen, falls zu wenig Spieler) · `source` (Quelle) · `tags` |
| Vernissage | `word` – was gezeichnet werden soll | `tags` |
| Montagsmaler | `word` – der Begriff | `level` (1 = leicht, 2 = mittel, 3 = schwer; mehr Punkte für schwere) · `alt` (weitere Schreibweisen, die als richtig zählen) |
| Mainstream | `question` – die Frage · `answers` – 2 bis 4 Antworten | `stufe` |
| Wer war's? | `question` – die persönliche Frage | `stufe` |
| Schätzmeister | `question` – die Schätzfrage · `answer` – die Zahl | `unit` (Einheit, z. B. `m`) · `source` (Quelle) · `note` (Erklärung unter der Auflösung) |
| Hochstapler | `category` – `hands` (Hand heben), `number` (Finger zeigen) oder `point` (auf jemanden zeigen) · `task` – die Aufgabe | – |
| Guess the Clicks! | `query` – ein Suchbegriff für YouTube (Thema) | – |
| Figurendle | `thema` – Kennung des Themas (z. B. `one-piece`) | siehe unten |

**`stufe`** (Mic Drop, Mainstream, Wer war's?): `"familie"` oder `"frech"`. Ohne Angabe gilt ein Eintrag als „normal“. Die Einstellung „Fragen“ wählt danach aus: Familie nimmt nur `familie`, Normal mischt alles, Frech nimmt etwa zur Hälfte `frech`.

**Flunkerfakt-Beispiel**

```json
{
  "question": "Im Ort Talkeetna in Alaska war ___ über 18 Jahre lang Ehrenbürgermeister.",
  "answer": "ein Kater",
  "alternatives": ["Kater", "Katze", "eine Katze"],
  "decoys": ["ein Schneemann", "ein Bär", "ein Kleinkind"],
  "source": "Smithsonian Magazine: Stubbs the cat"
}
```

Bei Flunkerfakt müssen die Fakten **wirklich stimmen** – bitte zu jeder Frage eine Quelle angeben und gegenprüfen.

## Figurendle: eigene Themen und Bilder

Ein Figurendle-Pack beschreibt ein Thema: einen Eintrag mit den Spalten und viele Einträge mit Figuren. Vorlage: `games/figurendle/content/de/one-piece.json`.

```json
{ "thema": "harry-potter", "id": "hp-spalten", "titel": "Harry Potter", "spalten": [
  { "key": "haus", "label": "Haus", "typ": "gleich" },
  { "key": "faecher", "label": "Lieblingsfächer", "kurz": "Fächer", "typ": "liste", "leer": "keine" },
  { "key": "alter", "label": "Alter", "typ": "zahl", "nah": 5, "einheit": "J." },
  { "key": "buch", "label": "Erstes Buch", "kurz": "Buch", "typ": "reihe", "werte": ["Stein der Weisen", "Kammer des Schreckens"] }
] }
{ "thema": "harry-potter", "id": "hp-hermine", "name": "Hermine Granger", "auch": ["Hermine"], "bekanntheit": 1,
  "werte": { "haus": "Gryffindor", "faecher": ["Arithmantik"], "alter": 18, "buch": "Stein der Weisen" } }
```

- Spaltenarten: `gleich` (gleicher Text = grün; mit `tausch: "<key>"` orange, wenn der Text in der anderen Spalte steht, `leer` = Text für „nichts“), `liste` (gleiche Liste = grün, Überschneidung = orange), `zahl` (Pfeil nach oben/unten; orange, wenn höchstens `nah` bzw. `nahProzent` Prozent daneben; `format: "gross"` zeigt „3 Mrd.“), `reihe` (Reihenfolge aus `werte`, mit Pfeil).
- `bekanntheit`: 1 = sehr bekannt, 2 = normal, 3 = nur für Profis (Einstellung „Gesuchte Figuren“). Tippen kann man immer alle Figuren.
- Beim Spalten-Eintrag möglich: `look` (Aussehen: `karte` = Seekarte, Standard, oder `wiese`), `hinweis` (Rechte-Hinweis im Intro), `beispiele` (Beispiel-Felder im Intro), `unterzeile` (Text unter dem Namen in der Handy-Liste), `bildart: "ganz"` (Bild nicht zuschneiden), `kachelfarben` (Farbe je Wert für Figuren ohne Bild). Beispiel: `pokemon.json`.
- `auch`: weitere Namen, unter denen man die Figur findet.
- **Bilder aus dem Netz:** Hat eine Figur `"bild": "https://…"`, zeigt das Spiel dieses Bild (Einstellung „Figurenbilder“, abschaltbar) und speichert beim Spielstart im Hintergrund eine Kopie auf deinem Rechner in `.up-data/bilder/figurendle/` (Protokoll: `protokoll.txt` im selben Ordner).
- **Bilder** gehören nicht ins Repository. Lege sie auf dem Rechner, auf dem UP! läuft, in den Ordner `.up-data/bilder/figurendle/` – Dateiname wie die Figur ohne Themen-Kürzel, z. B. `law.webp` für `op-law` (webp, png oder jpg). Fehlt ein Bild, zeigt das Spiel den Anfangsbuchstaben.

## Mit KI neue Inhalte erzeugen

Kopiere eine der Vorlagen in eine KI (z. B. Claude), passe Thema und Anzahl an und speichere die Antwort als `.json`-Datei im passenden Ordner.

### Mic Drop

```
Erstelle ein Content-Pack für das Partyspiel „Mic Drop“ (alle schreiben witzige Antworten, die Gruppe stimmt ab).
Thema: [z. B. Büroalltag]. Sprache: Deutsch. Anzahl: 40.
Jeder Prompt ist kurz und beschreibt eine konkrete Situation, in der sich Menschen blamieren oder zu ehrlich sind,
z. B. „Du wirst nachts im Museum erwischt. Wie lautet deine Ausrede?“. Der Witz gehört in die Antwort, nicht in die Frage.
Viele verschiedene Antworten müssen möglich sein. Keine Ja/Nein-Fragen, keine denkenden Tiere oder Gegenstände,
keine erfundenen Personen. Etwa jeder vierte Prompt handelt von jemandem aus der Runde: Schreib dafür {name},
ohne „er“ oder „sie“ und ohne Genitiv-s, z. B. „{name} wurde aus dem Zoo geworfen. Was ist passiert?“.
Familienfreundlich. Gib NUR gültiges JSON in diesem Format aus:
{ "name": "[Name]", "author": "KI", "items": [ { "prompt": "…" } ] }
```

### Flunkerfakt

```
Erstelle ein Content-Pack für das Partyspiel „Flunkerfakt“ (Spieler erfinden Lügen zu einem wahren Fakt, die anderen suchen die Wahrheit).
Thema: [z. B. Tiere]. Sprache: Deutsch. Anzahl: 20.
Jeder Eintrag ist ein kurioser, aber WAHRER Fakt als Satz mit einer Lücke „___“.
Die Antwort ist kurz (1–4 Wörter) und überraschend; kaum jemand soll sie kennen oder leicht erraten.
In die Lücke müssen viele witzige, glaubhafte Lügen passen: keine Zahlen, Länder, Farben oder Schulwissen.
Gib 3 plausible falsche Antworten als „decoys“, die wirklich falsch sind, und eine überprüfbare Quelle an.
Nimm nur Fakten, bei denen du dir sicher bist. Gib NUR gültiges JSON aus:
{ "name": "[Name]", "author": "KI", "items": [
  { "question": "… ___ …", "answer": "…", "alternatives": [], "decoys": ["…","…","…"], "source": "…" } ] }
```

KI-Fakten bitte stichprobenartig prüfen – KIs liegen manchmal daneben.

### Vernissage

```
Erstelle ein Content-Pack für das Zeichenspiel „Vernissage“ (Spieler zeichnen einen Begriff, die anderen erfinden falsche Titel).
Thema: [z. B. Urlaub]. Sprache: Deutsch. Anzahl: 50.
Jeder Begriff ist eine lustige, zeichenbare Szene aus 2–6 Wörtern, z. B. „Kaktus mit Sonnenbrille“.
Gib NUR gültiges JSON aus: { "name": "[Name]", "author": "KI", "items": [ { "word": "…" } ] }
```

## Lizenz der mitgelieferten Inhalte

Die Basis-Packs stehen unter **CC BY 4.0**: Du darfst sie verwenden und verändern, wenn du UP! als Quelle nennst.
