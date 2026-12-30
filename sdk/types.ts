/**
 * UP! Game-SDK – gemeinsame Typen für Plattform und Spiele.
 *
 * Ein Spiel besteht aus (mitgeliefert in games/<id>/, installiert in spiele/<id>/):
 *   games/<id>/manifest.json   – Beschreibung (GameManifest)
 *   games/<id>/server.ts       – Spiellogik (default export: GameServerModule)
 *   games/<id>/client.tsx      – Ansichten für TV und Handy (default export: GameClientModule)
 *   games/<id>/i18n/<lang>.json
 *   games/<id>/content/<lang>/<pack>.json
 *
 * Ausführliche Anleitung: docs/SPIELE-ENTWICKELN.md
 */

import type { FinaleInfo, FinaleOptions } from './finale';
import type { FilmMode, FilmPlan, FilmState, FilmText } from './film';
import type { PartyState, Souvenir } from './party';

export const SDK_VERSION = 1;

/** Nachfrist (Sekunden) für Eingabephasen: so lange nach Ablauf werden Entwürfe noch angenommen. */
export const INPUT_GRACE = 1.5;

export type Lang = 'de' | 'en';
export const LANGS: Lang[] = ['de', 'en'];

/** Tier-Avatare – alle gefährdet oder vom Aussterben bedroht. */
export const ANIMALS = [
  'panda', 'tiger', 'roterpanda', 'axolotl', 'schneeleopard', 'nashorn', 'orangutan', 'schildkroete',
] as const;
export type Animal = (typeof ANIMALS)[number];

export type Avatar =
  | { kind: 'animal'; animal: Animal }
  | { kind: 'photo'; version: number };

export interface PlayerInfo {
  id: string;
  name: string;
  avatar: Avatar;
  /** Spielerfarbe (Hex), vom Server vergeben */
  color: string;
  role: 'player' | 'audience';
  connected: boolean;
  isBot: boolean;
}

export interface GameManifest {
  id: string;
  name: Record<string, string>;
  description: Record<string, string>;
  minPlayers: number;
  maxPlayers: number;
  /** Darf überzähliges Publikum mitmachen? */
  audience: boolean;
  /** Spieldauer in Minuten, auch als Spanne wie "30-60" */
  minutes: number | string;
  /** Akzentfarbe des Spiels */
  color: string;
  /** SDK-Version, für die das Spiel gebaut ist */
  sdkVersion: number;
  /** Pflichtfelder (Strings) jedes Content-Eintrags, z. B. ["prompt"] */
  contentFields?: string[];
  /** false = keine automatischen Plattform-Sounds (Timer-Ticken, Übergänge, Jubel); das Spiel spielt selbst Sounds ab */
  autoSounds?: boolean;
  /** Kategorien für das Spielmenü: words, draw, guess, deceive, social, team, action, strategy, quick (andere landen unter „Weitere“) */
  tags?: string[];
  /** Inhalte werden nicht als Kartenstapel gezogen (in den Einstellungen nicht als Stapel anzeigen) */
  noDeck?: boolean;
  /** Nur im Entwicklermodus anzeigen (z. B. Vorlagen) */
  hidden?: boolean;
  version?: string;
  author?: string;
  /** Geheime Einstellungen, die der Host einträgt (z. B. API-Schlüssel) */
  secrets?: GameSecret[];
  /** Spiel-Einstellungen, die in der Lobby gewählt werden (Rundenanzahl usw.) */
  options?: GameOption[];
  /** Spieler dürfen am Handy eigene Fragen für dieses Spiel schreiben (eigene Fragenpakete, siehe docs/INHALTE.md) */
  write?: GameWrite;
  /**
   * Olympia-Modus: false = Spiel taugt nicht als Disziplin (z. B. kooperativ, alle gewinnen gemeinsam).
   * options = kürzere Einstellungen für Olympia (z. B. { "rounds": 3 }). Ohne Angabe kürzt UP! „rounds“ selbst.
   */
  olympia?: false | { options?: GameOptionValues };
  /** Alle spielen gemeinsam gegen das Spiel: Im Rückblick steht dann „gemeinsam“, niemand bekommt einen Sieg */
  coop?: boolean;
  /**
   * Titelbild für Lobby und Spielauswahl, relativ zum Spielordner (z. B. "bilder/titelbild.webp").
   * Ohne Angabe nimmt UP! automatisch bilder/titelbild.webp, .png oder .jpg, falls vorhanden.
   * Jedes Format geht (am besten 16:9, z. B. ein Screenshot vom TV); das Bild wird passend zugeschnitten.
   */
  cover?: string;
  /** Adresse des Titelbilds – setzt der Server, nicht im Manifest eintragen */
  coverUrl?: string;
  /**
   * GitHub-Repository des Spiels ("besitzer/repo"). Daraus installiert UP! das Spiel und sucht nach Updates.
   * Siehe docs/SPIELE-ENTWICKELN.md, Abschnitt „Eigenes Repository“.
   */
  repo?: string;
  /** Mitgeliefert (games/) oder installiert (spiele/) – setzt der Server, nicht im Manifest eintragen */
  source?: 'builtin' | 'installed';
}

/** Eine Spiel-Einstellung. Werte sind Zahlen oder Texte; `choices` macht daraus eine Auswahl. */
export interface GameOption {
  id: string;
  label: Record<string, string>;
  help?: Record<string, string>;
  default: number | string;
  /** Auswahl-Liste (sonst Zahl mit min/max/step) */
  choices?: { value: number | string; label: Record<string, string> }[];
  min?: number;
  max?: number;
  step?: number;
  /** Nur anzeigen, wenn eine andere Einstellung diesen Wert hat (z. B. Rundenzahl nur bei „Feste Anzahl“) */
  showIf?: { id: string; value: number | string };
}

/** Ist die Einstellung bei diesen Werten sichtbar? */
export function optionVisible(d: GameOption, values: GameOptionValues): boolean {
  return !d.showIf || values[d.showIf.id] === d.showIf.value;
}

export type GameOptionValues = Record<string, number | string>;

/** Liefert gültige Werte: Standardwerte + erlaubte Änderungen */
export function resolveOptions(defs: GameOption[] | undefined, values: Record<string, unknown> | undefined): GameOptionValues {
  const out: GameOptionValues = {};
  for (const d of defs ?? []) {
    const v = values?.[d.id];
    if (d.choices) {
      out[d.id] = d.choices.some((c) => c.value === v) ? (v as number | string) : d.default;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      const step = d.step ?? 1;
      const clamped = Math.min(d.max ?? Infinity, Math.max(d.min ?? -Infinity, v));
      out[d.id] = Math.round(clamped / step) * step;
    } else out[d.id] = d.default;
  }
  return out;
}

/** Was man am Handy für ein eigenes Fragenpaket eingibt */
export interface GameWrite {
  /** Feld des Eintrags, in dem der Text landet (z. B. "prompt") */
  field: string;
  /** Längster erlaubter Text */
  max: number;
  /** Überschrift und Beispiel über dem Textfeld */
  label: Record<string, string>;
  example: Record<string, string>;
  /** true = „{name}“ im Text wird im Spiel durch jemanden aus der Runde ersetzt */
  name?: boolean;
  /** 2 bis 4 Antworten im Feld "answers" */
  answers?: { max: number };
  /** Pflicht-Auswahl, z. B. die Aufgaben-Art */
  category?: { field: string; choices: { value: string; label: Record<string, string>; example?: Record<string, string> }[] };
}

export interface GameSecret {
  id: string;
  label: Record<string, string>;
  help?: Record<string, string>;
  /** Link zu einer Anleitung */
  url?: string;
}

export interface ContentItem {
  id?: string;
  tags?: string[];
  /** Eintrag aus einem zusätzlichen Fragenpaket (selbst geschrieben oder heruntergeladen) – setzt der Server */
  paket?: boolean;
  [field: string]: unknown;
}

export interface ContentPack {
  id: string;
  name: string;
  game: string;
  lang: Lang;
  author?: string;
  version?: string;
  description?: string;
  items: ContentItem[];
}

/** Kartenstapel – siehe GameContext.deck() */
export interface Deck<T> {
  /** Nächste Karte ziehen (undefined, wenn es gar keine Karten gibt) */
  draw(): T | undefined;
  /** Mehrere Karten ziehen */
  drawMany(n: number): T[];
  /** Karte zurücklegen, z. B. wenn sie zur Auswahl stand, aber nicht genommen wurde */
  putBack(card: T): void;
  /** Karten insgesamt / noch nicht gezogen */
  readonly size: number;
  readonly left: number;
}

export interface RankingEntry {
  playerId: string;
  score: number;
}

export interface TimerHandle {
  /** Zeitpunkt (ms seit 1970, Serverzeit), wann der Timer abläuft – gehört in die Views */
  deadline: number;
  /** Gesamtdauer in ms (für Fortschrittsbalken) */
  duration: number;
  cancel(): void;
}

/** Das bekommt jedes Spiel vom Server. */
export interface GameContext {
  readonly lang: Lang;
  /** Gewählte Spiel-Einstellungen (siehe manifest.options), immer mit gültigen Werten */
  readonly options: GameOptionValues;
  /** Mitspieler (Rolle "player") beim Start des Spiels */
  readonly players: PlayerInfo[];
  /** Aktuelles Publikum (kann sich während des Spiels ändern) */
  audience(): PlayerInfo[];
  /** Aktuelle Daten eines Spielers (Name, Avatar, Verbindung) */
  player(id: string): PlayerInfo | undefined;
  /** Aktuelle*r VIP (entscheidet z. B., wie es weitergeht) – kann sich ändern, wenn jemand geht */
  vip(): string | null;
  /**
   * Schnelle Live-Daten an den TV (z. B. Positionen 20× pro Sekunde in Echtzeit-Spielen).
   * Geht am normalen Zustand vorbei; im Client mit useStream() aus '@up/ui' lesen.
   * `phones: true` schickt die Daten zusätzlich an alle Handys des Spiels (z. B. Live-Zeichnung).
   */
  stream(data: object, opts?: { phones?: boolean }): void;
  /** Alle aktivierten Content-Einträge dieses Spiels in der Raumsprache, gemischt */
  content<T extends ContentItem = ContentItem>(): T[];
  /**
   * Kartenstapel: Content-Einträge wie Karten ziehen. Eine gezogene Karte kommt erst wieder,
   * wenn alle Karten des Stapels durch sind – auch über mehrere Spiele und Neustarts hinweg.
   * Für alles, was Spieler nicht doppelt sehen sollen (Begriffe, Fragen …).
   */
  deck<T extends ContentItem = ContentItem>(opts?: {
    filter?: (item: T) => boolean;
    /** Haben die angehakten Fragenpakete nichts Passendes, nicht mit normalen Fragen auffüllen */
    noFill?: boolean;
  }): Deck<T>;

  /**
   * Spielspeicher: kleine JSON-Daten, die über Neustarts erhalten bleiben (z. B. ein gespeicherter Spielstand).
   * Gilt pro Spiel für diesen Rechner. In Tests wird nichts auf die Festplatte geschrieben.
   */
  readonly store: {
    get<T = unknown>(key: string): T | undefined;
    /** undefined/null löscht den Eintrag. false heißt: Der Eintrag gilt nur, bis UP! neu startet (z. B. Festplatte voll) */
    set(key: string, value: unknown): boolean | void;
  };

  /** Ansicht für den großen Bildschirm setzen */
  setHostView(view: object): void;
  /** Ansicht für ein einzelnes Handy setzen */
  setPlayerView(playerId: string, view: object): void;
  /** Ansicht für alle Spieler-Handys setzen (Funktion pro Spieler) */
  setAllPlayerViews(fn: (player: PlayerInfo) => object): void;
  /** Ansicht für alle Publikums-Handys setzen */
  setAudienceView(view: object | ((audience: PlayerInfo) => object)): void;

  /**
   * Countdown starten. Sekunden werden im Testmodus automatisch verkürzt.
   * `grace`: Nachfrist in Sekunden – angezeigt wird die normale Zeit, onEnd kommt erst danach.
   * Für Eingabephasen INPUT_GRACE nutzen, damit die letzten Entwürfe (useDraft) noch ankommen.
   */
  timer(seconds: number, onEnd: () => void, opts?: { grace?: number }): TimerHandle;
  /** Countdown bis zu einem festen Zeitpunkt (ms, Serverzeit) – z. B. um einen Timer zu verlängern */
  timerAt(deadline: number, onEnd: () => void, opts?: { grace?: number }): TimerHandle;
  /** Kurze Pause (z. B. für Animationen), dann fn ausführen */
  after(seconds: number, fn: () => void): void;
  /** Alle laufenden Timer abbrechen */
  clearTimers(): void;

  /**
   * Spiel ist fertig: Rangliste melden (auch für den Olympia-Modus).
   * Mit `finale` läuft der Endbildschirm als Enthüllung: <Podium> (bzw. <FinaleCards>) am TV zeigt Plätze und
   * Statistik-Karten nacheinander, die Handys verraten bis zum Sieger nichts. Siehe docs/SPIELE-ENTWICKELN.md.
   */
  finish(ranking: RankingEntry[], finale?: FinaleOptions): void;

  /**
   * Erklär-Film zeigen (Plan aus planFilm). Danach oder beim Überspringen läuft onEnd.
   * false = laut Einstellung läuft kein Film; dann zeigt das Spiel seine kurze Textseite.
   */
  film(plan: FilmPlan, data: object, onEnd: () => void): boolean;

  /**
   * Spieldaten: einen Wert festhalten, mit dem sich das Spiel später verbessern lässt (z. B. einmal pro Runde).
   * Wird nur gespeichert, wenn das Sammeln eingeschaltet ist, und bleibt auf dem UP!-Rechner.
   * Spieler-IDs (auch als Schlüssel) werden automatisch ersetzt. Nie Namen oder Texte von Mitspielern übergeben.
   */
  track(kind: string, data: object): void;

  /** Geheime Einstellung lesen (siehe manifest.secrets) – nur auf dem Server */
  secret(id: string): string | undefined;
  /** Geheime Einstellung speichern (z. B. wenn Spieler den Schlüssel im Spiel eingeben) */
  setSecret(id: string, value: string): void;

  log(...args: unknown[]): void;
}

/** Was die Plattform von einem Spiel erwartet. */
export interface GameServer {
  start(): void;
  /** Eingabe eines Spielers oder Publikums-Mitglieds */
  onAction(playerId: string, action: any): void;
  /** Spieler ist wieder verbunden (Ansicht wird automatisch erneut gesendet) */
  onPlayerRejoin?(playerId: string): void;
  /** Neues Publikum ist dazugekommen */
  onAudienceJoin?(playerId: string): void;
  /** Eine geheime Einstellung dieses Spiels wurde geändert (z. B. API-Schlüssel eingetragen) */
  onSecretChanged?(id: string): void;
  /**
   * Für Testspieler (Bots): Welche Aktion würde ein Bot bei dieser Ansicht ausführen?
   * null = nichts tun.
   */
  bot?(playerId: string, view: any): any | null;
  /**
   * Andenken für die Galerie im Rückblick: gemalte Bilder und die besten Antworten.
   * Wird abgeholt, wenn das beendete Spiel verlassen wird, also mit allen Herzen vom Endbildschirm.
   */
  souvenirs?(): Souvenir[];
  /** Letzte Werte für die Spieldaten, wenn das Spiel verlassen wird (siehe ctx.track) */
  trackEnd?(): object;
  dispose?(): void;
}

export interface GameServerModule {
  create(ctx: GameContext): GameServer;
}

/* ---------- Client-Seite ---------- */

export interface RoomSnapshot {
  code: string;
  lang: Lang;
  players: PlayerInfo[];
  vipId: string | null;
  phase: 'lobby' | 'game';
  gameId: string | null;
  selectedGameId: string | null;
  finished: boolean;
  /** Enthüllung am Spielende (null = keine) */
  finale?: FinaleInfo | null;
  /** laufender Erklär-Film (null = keiner) */
  film?: FilmState | null;
  settings: RoomSettings;
  /** Lautstärken, die der Fernseher zuletzt gemeldet hat (null = noch keiner da) */
  sound?: SoundLevels | null;
  joinUrl: string;
  dev: boolean;
  /** laufende oder gerade beendete Abstimmung über das nächste Spiel */
  vote: GameVote | null;
  /** zuletzt per Zufall gezogenes Spiel (für die Walzen-Animation auf dem TV) */
  roll: { reel: string[]; at: number } | null;
  /** Startmoment vor dem Spiel: welches Spiel, seit wann und bis wann (Serverzeit) */
  intro?: { gameId: string; at: number; until: number } | null;
  /** „Hab Lust drauf“: Spiel-ID → IDs der Spieler, die ein Herz gesetzt haben */
  hearts?: Record<string, string[]>;
  /** Olympia-Modus (null = aus) */
  olympia: OlympiaState | null;
  /** Rückblick auf die Party (nur in der Lobby, null = noch kein Spiel beendet) */
  party?: PartyState | null;
  /** Spiel pausiert (null = läuft): seit wann (Serverzeit), bisherige Pausen (ms), wer ('tv' oder Spieler-ID) */
  pause?: { at: number; shift: number; by: string | null } | null;
  /** Summe der Pausen im laufenden Spiel (ms): Spiel-Uhr = Serverzeit − clockShift */
  clockShift?: number;
  /** in der Lobby: das zuletzt gespielte Spiel (dazu gehört eine Meldung „Hier hakt was“) */
  lastGameId?: string | null;
  /** Frage nach dem Spiel (nur bei eingeschalteten Spieldaten); ask = wer noch antworten kann */
  feedback?: { gameId: string; kind: 'rating' | 'reason'; ask: string[] } | null;
}

/** Warum ein Spiel abgebrochen wurde (Spieldaten) */
export const ABORT_REASONS = ['time', 'long', 'boring', 'tech'] as const;

/* ---------- Meldungen „Hier hakt was“ ---------- */

export const REPORT_KINDS = ['stuck', 'unclear', 'unfair', 'looks', 'idea'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export interface Report {
  id: string;
  at: number;
  kind: ReportKind;
  text: string;
  name: string;
  vip: boolean;
  /** UP!-Version */
  version: string;
  lang: Lang;
  /** Personen im Raum */
  players: number;
  /** null = betrifft UP! allgemein */
  game: ReportGame | null;
  device: string;
  /** Größe des Handy-Bildschirms, z. B. 390x844 */
  screen?: string;
  /** Verbindung war vor so vielen Sekunden weg */
  lostAgo?: number;
  /** Fehler, die UP! kurz davor bemerkt hat */
  errors: string[];
}

export interface ReportGame {
  id: string;
  version?: string;
  options: Record<string, unknown>;
  timeFactor: number;
  players: number;
  /** Name der Ansicht am Fernseher und Runde, soweit das Spiel sie nennt */
  view?: string;
  round?: number;
  /** Minuten seit dem Start */
  minutes: number;
  /** null = lief noch */
  endedAgo: number | null;
}

/* ---------- Olympia-Modus ---------- */

/** Wie die Disziplinen bestimmt werden */
export type OlympiaPick = 'vip' | 'random' | 'secret' | 'open';
/** Wertung: nur Medaillen, Punkte 10/8/6/5/4/3/2/1 oder Gold 3 / Silber 2 / Bronze 1 */
export type OlympiaScoring = 'medals' | 'points' | 'medalpoints';
/** Teameinteilung: Zufall + wechseln, nur Zufall, VIP teilt ein, freie Wahl */
export type OlympiaTeamMode = 'switch' | 'random' | 'vip' | 'free';

export interface OlympiaSettings {
  pick: OlympiaPick;
  scoring: OlympiaScoring;
  /** 0 = jeder für sich, sonst Anzahl Teams (2–4) */
  teams: number;
  teamMode: OlympiaTeamMode;
  /** Spiele mit kürzeren Einstellungen spielen */
  short: boolean;
  /** Anzahl Disziplinen (3–8) */
  count: number;
  /** Disziplinen (bei „VIP stellt zusammen“ und „Zufall“) */
  list: string[];
  /** von Hand geänderte Spiel-Einstellungen für Olympia (gameId → Werte) */
  options: Record<string, GameOptionValues>;
}

export interface OlympiaTeam {
  id: string;
  /** Schlüssel für Name und Farbe: fire, wave, forest, flash */
  key: string;
  color: string;
  members: string[];
}

/** Ergebnis einer Disziplin für einen Teilnehmer (Spieler oder Team) */
export interface OlympiaPlace {
  id: string;
  place: number;
  /** 1 = Gold, 2 = Silber, 3 = Bronze, 0 = keine */
  medal: number;
  points: number;
}

export interface OlympiaDiscipline {
  gameId: string;
  status: 'next' | 'now' | 'done' | 'skipped';
  results: OlympiaPlace[];
  /** Platz jedes Spielers im Spiel (auch im Teammodus) */
  playerPlaces: Record<string, number>;
}

export interface OlympiaStanding {
  id: string;
  rank: number;
  gold: number;
  silver: number;
  bronze: number;
  points: number;
}

export interface OlympiaState {
  phase: 'setup' | 'teams' | 'pick' | 'opening' | 'playing' | 'medals' | 'ceremony';
  /** Ende der aktuellen Phase (0 = wartet auf VIP/TV) */
  deadline: number;
  duration: number;
  scoring: OlympiaScoring;
  disciplines: OlympiaDiscipline[];
  /** Index der aktuellen bzw. zuletzt gespielten Disziplin */
  current: number;
  teams: OlympiaTeam[] | null;
  teamMode: OlympiaTeamMode;
  /** „Jeder wählt“: Spieler-ID → Spiel-ID */
  picks: Record<string, string>;
  pickMode: OlympiaPick;
  /** Spiele, die gewählt werden können */
  pickPool: string[];
  /** Spieler oder Teams, die mitmachen (Reihenfolge für Anzeigen) */
  entrants: string[];
  standings: OlympiaStanding[];
}

/** Wie das nächste Spiel gewählt wird: VIP wählt (Standard), Abstimmung oder Zufall */
export type PickMode = 'vip' | 'vote' | 'random';

export interface GameVote {
  candidates: string[];
  /** Spieler-ID → gewählte Spiel-IDs (1 oder bis zu 3 Stimmen pro Person) */
  votes: Record<string, string[]>;
  /** Stimmen pro Person */
  maxVotes: number;
  deadline: number;
  duration: number;
  /** Sieger, sobald ausgewertet */
  result: string | null;
}

export interface RoomSettings {
  allowPhotos: boolean;
  /** Testmodus: Bots können in der Lobby hinzugefügt werden (auch ohne Entwicklermodus) */
  bots?: boolean;
  /** deaktivierte Content-Packs: "<game>/<lang>/<pack>" */
  disabledPacks: string[];
  /** Zeitfaktor für Timer (1 = normal, 1.5 = mehr Zeit) */
  timeFactor: number;
  /** Spiel-Einstellungen pro Spiel (gameId → Werte) */
  gameOptions: Record<string, GameOptionValues>;
  /** wie das nächste Spiel gewählt wird */
  pickMode?: PickMode;
  /** Abstimmung: alle Spiele statt 4 Vorschläge */
  voteAll?: boolean;
  /** Abstimmung: Stimmen pro Person (1 oder 3) */
  votesPerPlayer?: number;
  /** Erklär-Filme: immer (Standard) oder nur beim ersten Mal pro Party */
  films?: FilmMode;
  /** Fragen-Stufe für alle Spiele, die eine haben (Einstellung mit der id „stufe“) */
  stufe?: 'familie' | 'normal' | 'frech';
  /** ausgeblendete Spiele: fehlen in Auswahl, Abstimmung, Zufall und Olympia */
  hiddenGames?: string[];
  /** Einstellungen des Olympia-Modus */
  olympia?: OlympiaSettings;
}

/** Lautstärken des Fernsehers (0–1) */
export interface SoundLevels {
  fx: number;
  music: number;
  /** Erzählerstimme */
  voice: number;
}

export interface HostViewProps<V = any> {
  view: V;
  room: RoomSnapshot;
  t: Translate;
  /** Spielerinfos per id nachschlagen */
  player: (id: string) => PlayerInfo | undefined;
  /** Geheime Einstellung des Spiels direkt vom TV aus speichern (z. B. API-Schlüssel) */
  setSecret: (id: string, value: string) => Promise<boolean>;
}

export interface ControllerViewProps<V = any> {
  view: V;
  room: RoomSnapshot;
  me: PlayerInfo;
  t: Translate;
  send: (action: any) => void;
  player: (id: string) => PlayerInfo | undefined;
}

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

export interface GameClientModule {
  Host: (props: HostViewProps) => any;
  Controller: (props: ControllerViewProps) => any;
  /** Erklär-Film (siehe ctx.film) */
  film?: GameFilm;
}

export interface GameFilm {
  texts: Record<string, FilmText>;
  /** Bild (SVG-Inhalt, 1280×720) zu Szene und Szenen-Uhr. `clock` läuft durch, `outro` = Sekunden seit dem Ende der letzten Szene */
  draw: (f: { scene: number; at: number; clock: number; outro: number; data: any; lang: Lang }) => string;
  /** Feste Vorlagen (SVG-Inhalt von <defs>), z. B. Bilddateien als <image id="…">. draw verweist mit <use href="#…"> darauf, so laden sie nur einmal. */
  defs?: string;
  /** Geräusche: Szene und Szenen-Uhr, dazu ein fertiger Klang (Name) oder ein eigener wie bei sfx.custom */
  sounds?: { scene: number; at: number; play: string | ((api: any) => void) }[];
}
