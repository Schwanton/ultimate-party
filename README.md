# UP! – Ultimate Party

**Free party games for your living room. The TV shows the game, everyone plays on their own phone. No app, no account, no ads.**

**Kostenlose Partyspiele fürs Wohnzimmer. Der Fernseher zeigt das Spiel, alle spielen mit dem eigenen Handy. Keine App, kein Konto, keine Werbung.**

![The 24 games in UP! – Die 24 Spiele in UP!](docs/bilder/spiele.webp)

[**English**](#english) · [**Deutsch**](#deutsch)

---

## English

### What is UP!?

- **25 games** for 1 to 100 players: drawing, bluffing, guessing, action, strategy and co-op.
- **Phones are the controllers.** Players scan a QR code and play in their phone's browser. Nothing to install on the phones.
- **Runs on your own computer** (Mac or Windows). Show it on the TV via HDMI or screen sharing.
- **German and English.** Switch the language in the lobby.
- **Free and open source** (MIT licence).

### Download and start (no programming needed)

You need one computer (Mac or Windows) and phones on the **same Wi‑Fi** as the computer.

1. **Install Node.js (once).** UP! runs on Node.js, a free program. Download the **LTS** version from [nodejs.org](https://nodejs.org/en/download) and install it like any other program.
2. **Download UP!:** [**Download ZIP**](https://github.com/Schwanton/ultimate-party/archive/refs/heads/main.zip), then unzip it (double-click the ZIP file).
3. **Start UP!**
   - **Mac:** double-click **`UP starten.command`**.
     The first time, macOS says it can't verify the file. Click **Done**, open **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to “UP starten.command”. Then double-click it again. (On macOS 14 or older: right-click the file → **Open** → **Open**.)
   - **Windows:** double-click **`UP starten.bat`**.
     If Windows says “Windows protected your PC”, click **More info → Run anyway**. When the firewall asks, allow access for **private networks**.
4. The first start downloads a few building blocks (needs internet, about 1 minute). Then the **TV screen** opens in your browser by itself.

### Play

- Put the TV screen on your TV (HDMI cable or screen sharing).
- Everyone scans the **QR code** with their phone, or types the address shown on the TV and the 4-letter **room code**.
- The first player is the **VIP** (crown) and picks the game on their phone.
- Phones must be on the same Wi‑Fi as the computer. Guest networks often block this.
- **A phone can't join?** Newer Android versions block Chrome from the home network: on the phone go to Settings → Apps → Chrome → Permissions and allow “Nearby devices”, or simply use Firefox. The **?** next to the QR code explains it too.
- The **gear icon** on the TV (or the `Esc` key) opens the settings: language, more time for answers, content packs, removing players and more.
- Lost connection? Just reload the page on the phone; you're right back in the game.

**Updates:** When there's a new version, a green notice appears in the TV lobby. Click **“Update now”**. Your settings and own questions are kept.

### The games

| Game | Players | What it's about |
| --- | --- | --- |
| **Mic Drop** | 3–100 | Write the funniest answer to odd prompts, everyone else votes. |
| **Bluff** | 3–12 + audience | Invent believable lies about strange true facts, and spot the truth. |
| **Vernissage** | 3–10 + audience | Draw secret prompts on your phone, invent fake titles and find the real one. |
| **Sketch & Guess** | 2–100 | One player draws live on their phone, everyone else races to guess. Teams possible. |
| **Who Said It?** | 3–10 | Everyone answers a personal question anonymously. Then guess who wrote what. |
| **Mainstream** | 3–100 | Pick your answer, and predict what the majority picks. |
| **Estimation Master** | 2–100 | How many bathtubs of beer flow at Oktoberfest? Closest guess wins. |
| **Guess the Clicks!** | 2–100 | A random YouTube video: how many views does it have? *Needs a free YouTube key (see below).* |
| **Cash Out or Crash Out!** | 1–100 | The price climbs until it crashes. Cash out in time! |
| **Undercover** | 3–10 | Everyone gets a task except one. The impostor has to play along without getting caught. |
| **The Mole** | 5–30 | Secret traitors sabotage your missions. Vote out the right people. |
| **Werewolf** | 6–16 | Werewolves hunt at night, the village votes by day. With narrator voice (German only). |
| **Hot Potato** | 3–20 | A ticking potato jumps from phone to phone. Solve a mini task to pass it on. |
| **Tick Tack Boom** | 2–8 | Defuse bombs together: whoever sees the bomb doesn't have the manual. So talk! |
| **Swarm Sense** | 1–100 | Steer figures through a foggy maze together. Everyone has only a few of the buttons. |
| **Sumo** | 2–100 | Push each other off a shrinking platform. Your phone is the joystick. |
| **Bonk!** | 2–12 | Top-down arena brawl with wild weapons on neon islands. |
| **Tank Trouble** | 1–8 | Top-down tanks with bouncing bullets. 10 co-op missions or free-for-all. |
| **Minigolf Chaos** | 1–16 | Everyone putts at the same time, past windmills and over jumps. |
| **Marble Mayhem** | 2–12 | A giant marble race with real physics. Build traps and flip flaps live. |
| **Chaotic Tower Defense** | 2–16 | Everyone builds their own tower maze. Fall too far behind and you're out. |
| **Star Pact** | 1–12 | Space strategy in fast-forward: conquer stars, forge pacts, betray them. |
| **Crown Duel** | 2 | Tactical card duel for two, based on *Regicide: Crown Duels* (Badgers from Mars). |
| **Woolscraper** | 2–8 + audience | Five sheep race to the barn and pile up into a wobbly tower of wool. Bet on the right one in time. |
| **Figurendle** | 1–12 + audience | Guess the secret character; every guess shows how close you are. |

**Olympia mode:** play several games in a row as disciplines, with medals, teams and an award ceremony.

### Guess the Clicks!: free YouTube key (optional)

This one game uses YouTube's official interface and needs a free key:
on [console.cloud.google.com](https://console.cloud.google.com) create a project, enable **YouTube Data API v3**, create an **API key** under **Credentials**, and paste it into the TV settings (gear icon) under “Guess the Clicks!”. The key stays on your computer.

### Privacy

All game data stays on your computer and your Wi‑Fi. No accounts, no tracking. UP! only goes online to check GitHub for updates, and for the few games that need it (YouTube for Guess the Clicks!, character pictures for Figurendle; can be switched off).

### Feedback and bugs

Found a bug or have an idea? [Open an issue](https://github.com/Schwanton/ultimate-party/issues/new/choose). English or German is fine.

---

## Deutsch

### Was ist UP!?

- **25 Spiele** für 1 bis 100 Spieler: Malen, Bluffen, Raten, Action, Strategie und gemeinsam gegen das Spiel.
- **Das Handy ist der Controller.** QR-Code scannen, im Browser des Handys spielen. Auf den Handys muss nichts installiert werden.
- **Läuft auf deinem eigenen Rechner** (Mac oder Windows). Aufs TV per HDMI-Kabel oder Bildschirm teilen.
- **Deutsch und Englisch**, in der Lobby umschaltbar.
- **Kostenlos und offener Quellcode** (MIT-Lizenz).

### Herunterladen und starten (ohne Programmierkenntnisse)

Du brauchst einen Rechner (Mac oder Windows) und Handys im **selben WLAN** wie der Rechner.

1. **Node.js installieren (einmalig).** UP! läuft mit Node.js, einem kostenlosen Programm. Lade die **LTS-Version** von [nodejs.org](https://nodejs.org/de/download) herunter und installiere sie wie jedes andere Programm. Ist schon eine ältere Version drauf, einfach drüberinstallieren.
2. **UP! herunterladen:** [**ZIP herunterladen**](https://github.com/Schwanton/ultimate-party/archive/refs/heads/main.zip) und entpacken (Doppelklick auf die ZIP-Datei).
3. **Starten**
   - **Mac:** Doppelklick auf **`UP starten.command`**.
     Beim ersten Mal meldet macOS, dass die Datei nicht überprüft werden kann. Auf **Fertig** klicken, dann **Systemeinstellungen → Datenschutz & Sicherheit** öffnen, nach unten scrollen und bei „UP starten.command“ auf **Trotzdem öffnen** klicken. Danach noch einmal doppelklicken. (Bis macOS 14: Rechtsklick auf die Datei → **Öffnen** → **Öffnen**.)
   - **Windows:** Doppelklick auf **`UP starten.bat`**.
     Kommt „Der Computer wurde durch Windows geschützt“, auf **Weitere Informationen → Trotzdem ausführen** klicken. Bei der Firewall-Frage den Zugriff für **private Netzwerke** erlauben.
4. Beim ersten Start werden einmalig ein paar Bausteine geladen (Internet nötig, ca. 1 Minute). Danach öffnet sich der **TV-Bildschirm** von selbst im Browser.

### Mitspielen

- Den TV-Bildschirm auf den Fernseher bringen (HDMI-Kabel oder Bildschirm teilen).
- Alle scannen den **QR-Code** mit dem Handy oder tippen die angezeigte Adresse und den 4-stelligen **Raumcode** ein.
- Der erste Spieler ist **VIP** (Krone) und wählt auf dem Handy das Spiel aus.
- Die Handys müssen im selben WLAN sein wie der Rechner. Gäste-WLANs blockieren das oft.
- **Ein Handy kommt nicht rein?** Neuere Android-Versionen sperren Chrome das Heim-WLAN: auf dem Handy unter Einstellungen → Apps → Chrome → Berechtigungen „Geräte in der Nähe“ erlauben, oder einfach Firefox nehmen. Das **?** neben dem QR-Code erklärt es ebenfalls.
- Das **Zahnrad** auf dem TV (oder die Taste `Esc`) öffnet die Einstellungen: Sprache, mehr Zeit für Antworten, Inhalte an- und ausschalten, Spieler entfernen und mehr.
- Unter **„Spiel-Einstellungen“** (TV-Lobby oder beim VIP auf dem Handy) stellt ihr Rundenanzahl, Zeiten und Spielarten ein.
- Verbindung verloren? Einfach die Seite auf dem Handy neu laden, schon ist man wieder im Spiel.
- Mit den **drei Punkten** unten rechts auf dem TV lässt sich ein Spiel pausieren oder beenden.

**Updates:** Gibt es eine neue Version, erscheint in der TV-Lobby ein grüner Hinweis. Ein Klick auf **„Jetzt aktualisieren“** lädt sie herunter und startet UP! neu. Einstellungen, API-Schlüssel und eigene Fragen bleiben erhalten. (Das funktioniert, wenn UP! über „UP starten“ gestartet wurde.)

### Die Spiele

| Spiel | Spieler | Worum es geht |
| --- | --- | --- |
| **Mic Drop** | 3–100 | Schreibt die witzigste Antwort auf schräge Fragen, die anderen stimmen ab. Bis 12 Spieler als Duelle, darüber als Turnier. |
| **Flunkerfakt** | 3–12 + Publikum | Erfindet glaubwürdige Lügen zu kuriosen, wahren Fakten und findet die Wahrheit. |
| **Vernissage** | 3–10 + Publikum | Zeichnet geheime Begriffe aufs Handy, erfindet falsche Titel und findet den echten. |
| **Montagsmaler** | 2–100 | Einer malt live aufs Handy, alle anderen raten um die Wette. Auch in zwei Teams. |
| **Wer war's?** | 3–10 | Alle beantworten anonym eine persönliche Frage, dann wird geraten, wer was geschrieben hat. |
| **Mainstream** | 3–100 | Wähle deine Antwort und tippe, was die Mehrheit wählt. |
| **Schätzmeister** | 2–100 | Wie viele Badewannen Bier fließen auf der Wiesn? Wer am nächsten dran ist, gewinnt. |
| **Guess the Clicks!** | 2–100 | Ein zufälliges YouTube-Video: Wie viele Aufrufe hat es? *Braucht einen kostenlosen YouTube-Schlüssel (siehe unten).* |
| **Cash Out or Crash Out!** | 1–100 | Der Kurs steigt, bis er abstürzt. Steig rechtzeitig aus! |
| **Hochstapler** | 3–10 | Alle bekommen eine Aufgabe, nur einer nicht. Findet den Hochstapler. |
| **Maulwurf** | 5–30 | Heimliche Verräter sabotieren Missionen. Werft die Richtigen raus. |
| **Werwolf** | 6–16 | Nachts jagen die Werwölfe, tagsüber stimmt das Dorf ab. Mit Erzählerstimme. |
| **Heiße Kartoffel** | 3–20 | Eine tickende Kartoffel wandert von Handy zu Handy. Weitergeben darf nur, wer eine Mini-Aufgabe löst. |
| **Tick Tack Boom** | 2–8 | Bomben gemeinsam entschärfen: Wer die Bombe sieht, hat die Anleitung nicht. Also redet! |
| **Schwarmsinn** | 1–100 | Steuert gemeinsam Figuren durch ein Labyrinth im Nebel. Jeder hat nur ein paar der Knöpfe. |
| **Sumo** | 2–100 | Schubst euch von der schrumpfenden Plattform. Das Handy ist der Joystick. |
| **Bonk!** | 2–12 | Arena-Kampf von oben mit verrückten Waffen auf Neon-Inseln. |
| **Tank Trouble** | 1–8 | Panzer von oben mit abprallenden Kugeln. 10 Missionen gemeinsam oder jeder gegen jeden. |
| **Minigolf-Chaos** | 1–16 | Alle schießen gleichzeitig, durch Windmühlen und über Schanzen. |
| **Murmel-Mayhem** | 2–12 | Riesiges Murmelrennen mit echter Physik. Baut Fallen und legt Klappen live um. |
| **Chaotic Tower Defense** | 2–16 | Jeder baut sein eigenes Labyrinth aus Türmen. Wer zu weit zurückfällt, ist raus. |
| **Sternenpakt** | 1–12 | Weltraum-Strategie im Zeitraffer: Sterne erobern, Pakte schmieden, verraten. |
| **Kronenduell** | 2 | Taktisches Kartenduell zu zweit nach den Regeln von *Regicide: Crown Duels* (Badgers from Mars). |
| **Wollkenkratzer** | 2–8 + Publikum | Fünf Schafe laufen zum Stall und stapeln sich zum wackeligen Wollturm. Wette rechtzeitig auf das richtige. |
| **Figurendle** | 1–12 + Publikum | Errate die geheime Figur; jeder Tipp zeigt, wie nah du dran bist. |

**Olympia-Modus:** mehrere Spiele hintereinander als Disziplinen, mit Medaillen, Teams und Siegerehrung.

### Guess the Clicks!: kostenloser YouTube-Schlüssel (optional)

Nur dieses Spiel nutzt die offizielle YouTube-Schnittstelle und braucht dafür einen kostenlosen Schlüssel:

1. Auf [console.cloud.google.com](https://console.cloud.google.com) mit einem Google-Konto ein Projekt anlegen.
2. Unter **APIs & Dienste → Bibliothek** die **YouTube Data API v3** suchen und aktivieren.
3. Unter **Anmeldedaten → Anmeldedaten erstellen → API-Schlüssel** einen Schlüssel erzeugen.
4. Im UP!-TV auf das **Zahnrad** tippen und den Schlüssel bei „Guess the Clicks!“ einfügen (nur direkt am UP!-Rechner möglich).

Der Schlüssel wird nur auf deinem Rechner gespeichert (`.up-data/secrets.json`) und nie an Handys geschickt. Das kostenlose Kontingent reicht für etwa 12 Spiele pro Tag.

### Datenschutz

Alle Spieldaten bleiben auf deinem Rechner und in deinem WLAN. Kein Konto, keine Werbung, kein Tracking. Ins Internet geht UP! nur, um bei GitHub nach Updates zu schauen, und für die wenigen Spiele, die es brauchen (YouTube bei Guess the Clicks!, Figurenbilder bei Figurendle; abschaltbar).

### Fehler melden und Ideen

Etwas funktioniert nicht oder du hast eine Idee? [Hier melden](https://github.com/Schwanton/ultimate-party/issues/new/choose), gern auf Deutsch.

### Weitere Spiele

Unter Zahnrad → **Spiele verwalten** → **„Aus GitHub installieren“** lassen sich zusätzliche Spiele aus eigenen GitHub-Repositories installieren und aktualisieren. Wie man selbst eins baut, steht in [Spiele entwickeln](docs/SPIELE-ENTWICKELN.md).

---

## For developers / Für Entwickler

```bash
npm ci             # install packages / Pakete installieren
npm run dev        # developer mode / Entwicklermodus: http://localhost:3000/dev
npm start          # normal start / normal starten
npm test           # play every game with bots (1 to 100 players) / alle Spiele mit Bots durchspielen
npm test -- sumo   # test one game / nur ein Spiel testen
npm run typecheck  # type check / Typprüfung
npm run new-game my-game      # new game from the template / neues Spiel aus der Vorlage
npm run check-packs           # check content packs / Content-Packs prüfen
```

Requires Node.js 20 or newer. On Linux, start with `npm ci && npm start`.

Der **Entwicklermodus** zeigt TV und mehrere simulierte Handys in einem Fenster. Über „+ Bots“ in der TV-Lobby kommen beliebig viele Testspieler dazu. Änderungen an Ansichten erscheinen sofort, Änderungen an der Spiellogik starten den Server neu.

```
server/     Server: rooms, connections, updates / Räume, Verbindungen, Updates
src/        Browser app: TV lobby, phone lobby, settings, UI kit (src/ui)
sdk/        Interface for games / Schnittstelle für Spiele
games/      One folder per game / ein Ordner pro Spiel (manifest.json, server.ts, client.tsx, i18n/, content/)
spiele/     Games installed from their own repositories (not part of UP!)
scripts/    Tests and tools / Tests und Werkzeuge
docs/       Guides / Anleitungen
```

Tech: TypeScript, React, Node.js with WebSockets (`ws`), esbuild. No database.

**Guides (German):**

- [Spiele entwickeln](docs/SPIELE-ENTWICKELN.md): build your own game with the game SDK, step by step, and share it as its own GitHub repository.
- [Inhalte & Content-Packs](docs/INHALTE.md): write your own questions or create them with AI.

## Licence / Lizenz

Code: [MIT](LICENSE). Included content (questions, prompts, words): [CC BY 4.0](games/LIZENZ-INHALTE.md). Sounds, AI images and third-party rules: see [games/LIZENZ-INHALTE.md](games/LIZENZ-INHALTE.md).

UP! is an independent project and is not affiliated with Jackbox Games or any other publisher. Game names mentioned belong to their respective owners.
UP! ist ein unabhängiges Projekt und steht in keiner Verbindung zu Jackbox Games oder anderen Verlagen.
