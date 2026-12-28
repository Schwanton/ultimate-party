/**
 * Spieldaten: Wie ist ein Spiel gelaufen? Damit lassen sich Spiele anhand echter Runden verbessern.
 * Ein Schalter am UP!-Rechner (Einstellungen, System), standardmäßig aus. Eine Datei pro Spiel in
 * .up-data/spieldaten/, nichts davon verlässt den Rechner von selbst. Wer am UP!-Rechner sitzt, kann sie
 * per QR-Code als Datei aufs Handy holen.
 *
 * Nie gespeichert: Namen, Fotos und Texte von Mitspielern. Mitspieler heißen p1, p2 …, für jede Party
 * neu ausgelost. Spiele mit Bots zählen nicht.
 *
 * Zum Testen: UP_DATEN_TEST=<Ordner> sammelt auch mit Bots und schreibt nur in diesen Ordner.
 */

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { RankingEntry } from '../sdk/types';
import { placeOf } from '../sdk/finale';
import { shuffle } from '../sdk/util';
import { DATA_DIR, TIME_SCALE } from './config';

const TEST_DIR = process.env.UP_DATEN_TEST;
const DIR = TEST_DIR ? path.resolve(TEST_DIR) : path.join(DATA_DIR, 'spieldaten');
const SWITCH = path.join(DATA_DIR, 'spieldaten.json');
/** Automatische Tests schreiben nichts */
const OFF = TIME_SCALE !== 1 && !TEST_DIR;
const MAX_EVENTS = 3000;
const MAX_PHASES = 500;
const TEXT_MAX = 80;

/* ---------------- Schalter, Anzahl, Löschen ---------------- */

let on: boolean | null = null;
let count: number | null = null;
/** zählt beim Löschen hoch: Ein Spiel von davor schreibt danach nichts mehr */
let generation = 0;

export function collecting(): boolean {
  if (OFF) return false;
  if (TEST_DIR) return true;
  if (on === null) {
    try {
      on = JSON.parse(fs.readFileSync(SWITCH, 'utf8')).an === true;
    } catch {
      on = false;
    }
  }
  return on;
}

export function setCollecting(value: boolean) {
  if (OFF || TEST_DIR) return;
  on = value;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SWITCH, JSON.stringify({ an: value }));
  } catch (e) {
    console.error('[UP!] Schalter für Spieldaten nicht gespeichert:', e);
  }
}

const files = () => {
  try {
    return fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
};

export const dataStatus = () => ({ on: collecting(), count: (count ??= OFF ? 0 : files().length) });

export function removeData() {
  if (OFF) return;
  generation++;
  share = null;
  for (const f of files()) fs.rmSync(path.join(DIR, f), { force: true });
  count = null;
}

/* ---------------- Daten aufs Handy holen ---------------- */

/** So lange gilt ein QR-Code */
const SHARE_MS = 10 * 60_000;
let share: { token: string; until: number } | null = null;

/** Neuer Einmal-Schlüssel für den Link im QR-Code. Ohne ihn kommt niemand im WLAN an die Daten. */
export function shareData(): { token: string; minutes: number } | null {
  if (!dataStatus().count) return null;
  share = { token: randomUUID(), until: Date.now() + SHARE_MS };
  return { token: share.token, minutes: SHARE_MS / 60_000 };
}

/** Alle Spiele in einer Datei, wenn der Schlüssel stimmt und noch gilt. Textdatei, weil sich die auf jedem Handy anhängen lässt. */
export function sharedFile(token: string): { name: string; text: string } | null {
  if (!share || share.token !== token || Date.now() > share.until) return null;
  const spiele = files().sort().flatMap((f) => {
    try {
      return [JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'))];
    } catch {
      return []; // beschädigte Datei auslassen
    }
  });
  return {
    name: `UP-Spieldaten-${new Date().toISOString().slice(0, 10)}.txt`,
    text: JSON.stringify({ was: 'UP! Spieldaten', am: Date.now(), rechner: process.platform, spiele }),
  };
}

/* ---------------- Mitspieler ohne Namen ---------------- */

/** Nummern der Mitspieler für eine Party. Lebt nur im Speicher, die Zuordnung wird nie geschrieben. */
export class Anonymous {
  readonly id = randomUUID().slice(0, 8);
  private numbers = new Map<string, number>();
  private byPlayer = new Map<string, number>();

  /** `key` erkennt dieselbe Person wieder, auch wenn sie neu beigetreten ist */
  add(list: { id: string; key: string }[]) {
    for (const { id, key } of shuffle(list)) {
      if (this.byPlayer.has(id)) continue;
      const n = this.numbers.get(key) ?? this.numbers.size + 1;
      this.numbers.set(key, n);
      this.byPlayer.set(id, n);
    }
  }

  name(playerId: string): string | undefined {
    const n = this.byPlayer.get(playerId);
    return n === undefined ? undefined : `p${n}`;
  }
}

/* ---------------- Aufzeichnung eines Spiels ---------------- */

export type Outcome = 'finished' | 'aborted' | 'crashed' | 'restarted' | 'left';

interface Phase {
  view: string;
  round?: number;
  /** Beginn und Dauer in Sekunden */
  t: number;
  s: number;
  /** angezeigte Zeit in Sekunden und ob sie ablief */
  limit?: number;
  expired?: boolean;
}

export interface RecordingInfo {
  game: string;
  version?: string;
  up: string;
  lang: string;
  options: object;
  timeFactor: number;
  olympia: boolean;
  players: number;
  audience: number;
}

const round = (n: number, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits;

export class Recording {
  private readonly file = `${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '')}-${randomUUID().slice(0, 4)}`;
  private readonly at = Date.now();
  private readonly gen = generation;
  private phases: Phase[] = [];
  private deadline: { first: number; last: number } | null = null;
  private events: object[] = [];
  private end: { outcome: Outcome; seconds: number; paused: number; view?: string; round?: number } | null = null;
  private ranking: { p?: string; score: number; place: number }[] | null = null;
  private votes = new Map<string, 'up' | 'down'>();
  private reason: string | null = null;
  private drops: { p?: string; t: number; back?: number }[] = [];
  private errors: string[] = [];
  private stutter = { n: 0, worstMs: 0 };
  private hasBots = false;
  private written = false;

  /** `clock` = Millisekunden seit dem Start, ohne Pausen */
  constructor(private info: RecordingInfo, private people: Anonymous, private clock: () => number, private paused: () => number) {}

  bots() {
    if (!TEST_DIR) this.hasBots = true;
  }

  private now() {
    return round(this.clock() / 1000);
  }

  /** Neue Ansicht am Fernseher: Bildschirm oder Runde gewechselt = neue Phase */
  view(view: { screen?: unknown; round?: unknown; n?: unknown; deadline?: unknown } | null, gameNow: number) {
    if (this.end) return;
    const name = typeof view?.screen === 'string' ? view.screen : '?';
    const no = typeof view?.round === 'number' ? view.round : typeof view?.n === 'number' ? view.n : undefined;
    const last = this.phases.at(-1);
    const limit = typeof view?.deadline === 'number' ? view.deadline : null;
    if (last && last.view === name && last.round === no) {
      if (limit !== null) this.deadline = { first: this.deadline?.first ?? limit, last: limit };
      return;
    }
    this.closePhase(gameNow);
    if (this.phases.length >= MAX_PHASES) return;
    this.phases.push({ view: name, round: no, t: this.now(), s: 0, limit: limit === null ? undefined : round((limit - gameNow) / 1000) });
    this.deadline = limit === null ? null : { first: limit, last: limit };
  }

  private closePhase(gameNow: number) {
    const last = this.phases.at(-1);
    if (!last || last.s) return;
    last.s = round(this.now() - last.t);
    // Haben alle vorher abgegeben, wird die Zeit verkürzt: Dann gilt sie nicht als abgelaufen
    if (this.deadline) last.expired = gameNow >= Math.max(this.deadline.first, this.deadline.last) - 200;
    this.deadline = null;
  }

  /** Wert aus einem Spiel. Spieler-IDs werden überall durch p1, p2 … ersetzt. */
  track(kind: string, data: object) {
    if (this.events.length >= MAX_EVENTS) return;
    this.events.push({ t: this.now(), k: kind, ...(this.clean(data) as object) });
  }

  private clean(v: unknown): unknown {
    if (typeof v === 'string') return this.people.name(v) ?? v.slice(0, TEXT_MAX);
    if (typeof v === 'number') return Number.isFinite(v) ? round(v, 3) : null;
    if (Array.isArray(v)) return v.map((x) => this.clean(x));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [this.people.name(k) ?? k, this.clean(x)]));
    return v;
  }

  dropped(playerId: string) {
    if (!this.end) this.drops.push({ p: this.people.name(playerId), t: this.now() });
  }

  returned(playerId: string) {
    const p = this.people.name(playerId);
    const d = [...this.drops].reverse().find((x) => x.p === p && x.back === undefined);
    if (d && !this.end) d.back = this.now();
  }

  error(e: unknown) {
    // Nur die Meldung selbst: Dateipfade enthalten den Namen des Benutzerkontos
    if (this.errors.length < 10) this.errors.push(String((e as Error)?.message ?? e).slice(0, 200));
  }

  /** Der Fernseher meldet, wie oft das Bild hing */
  stuttered(n: unknown, worst: unknown) {
    if (typeof n !== 'number' || typeof worst !== 'number' || !(n > 0) || !(worst > 0)) return;
    this.stutter.n += Math.min(1000, Math.round(n));
    this.stutter.worstMs = Math.max(this.stutter.worstMs, Math.min(60_000, Math.round(worst)));
  }

  finish(ranking: RankingEntry[], gameNow: number) {
    this.ranking = ranking.map((r) => ({ p: this.people.name(r.playerId), score: r.score, place: placeOf(ranking, r.score) }));
    this.close('finished', gameNow);
  }

  /** Spielende. Bei einem beendeten Spiel bleibt es dabei, auch wenn es danach verlassen wird. */
  close(outcome: Outcome, gameNow: number) {
    if (!this.end) {
      this.closePhase(gameNow);
      const last = this.phases.at(-1);
      this.end = { outcome, seconds: this.now(), paused: round(this.paused() / 1000), view: last?.view, round: last?.round };
    }
    this.save();
  }

  get seconds() {
    return this.end?.seconds ?? this.now();
  }

  vote(playerId: string, value: 'up' | 'down') {
    this.votes.set(playerId, value);
    this.save();
  }

  setReason(value: string) {
    this.reason = value;
    this.save();
  }

  private save() {
    if (!this.end || this.hasBots || !collecting() || this.gen !== generation) return;
    const votes = [...this.votes.values()];
    const data = {
      format: 1, at: this.at, party: this.people.id, ...this.info, ...this.end, reason: this.reason,
      votes: { up: votes.filter((v) => v === 'up').length, down: votes.filter((v) => v === 'down').length },
      ranking: this.ranking, phases: this.phases, drops: this.drops, errors: this.errors, stutter: this.stutter, events: this.events,
    };
    try {
      fs.mkdirSync(DIR, { recursive: true });
      const file = path.join(DIR, `${this.file}-${this.info.game}.json`);
      fs.writeFileSync(`${file}.neu`, JSON.stringify(data));
      fs.renameSync(`${file}.neu`, file);
      if (!this.written && count !== null) count++;
      this.written = true;
    } catch (e) {
      console.error('[UP!] Spieldaten nicht gespeichert:', e);
    }
  }
}
