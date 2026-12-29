/** Ein Spielraum: Spieler, Host-Bildschirme, Lobby und das laufende Spiel. */

import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  ABORT_REASONS, ANIMALS, type Avatar, type GameContext, type GameServer, type Lang, type PlayerInfo,
  resolveOptions, type GameManifest, type GameVote, type OlympiaSettings, type OlympiaState, type RankingEntry, type RoomSettings,
  type RoomSnapshot, type SoundLevels, type TimerHandle, type ReportGame,
} from '../sdk/types';
import { shuffle } from '../sdk/util';
import {
  OLYMPIA_MAX, OLYMPIA_MIN, cleanOlympiaSettings, makeTeams, olympiaAllowed, olympiaOptions, resolvePicks,
  scoreDiscipline, smallestTeam, standingsOf,
} from '../sdk/olympia';
import { finalePlan, type FinaleInfo, type FinaleOptions } from '../sdk/finale';
import type { FilmState } from '../sdk/film';
import { PARTY_VIEWS, type PartyTv, type PartyView } from '../sdk/party';
import { allGames, getGame, type LoadedGame } from './registry';
import { BOOT_ID, DEV, QUIET, TIME_SCALE } from './config';
import { getSecret, secretStatus, setSecret } from './secrets';
import { storeGet, storeSet } from './store';
import { deckStatus, drawnSet, markDrawn, refill, resetDeck, unmarkDrawn } from './decks';
import { updateStatus } from './update';
import { spieleStatus } from './spiele';
import { lastSettings, rememberRoom, rememberedRoom, type Evening } from './roomstore';
import { createOwn, extraPacks, fragenStatus, ownExists, ownItems, removeOwnItem, wroteIn, writeOwn, type Author, type ExtraPack } from './pakete';
import type { PackChoice } from '../sdk/pakete';
import { PARTY_GAP_MS, Party, type PartyMember } from './party';
import { addReport, noteError, reportCount } from './meldungen';
import { Anonymous, Recording, collecting, dataStatus, type Outcome } from './spieldaten';
import { joinBaseUrl } from './network';

export const PALETTE = [
  '#E8336F', '#36D6F5', '#FFD447', '#9B7BFF', '#4BE3A1', '#FF9F43',
  '#FF7EB6', '#5B8CFF', '#C6F432', '#FF5A4E', '#2EC4B6', '#C29BFF',
];
const MAX_MEMBERS = 150;
const LOBBY_DROP_MS = 45_000;
/** So lange ohne Verbindung, dann bekommt jemand anderes die Krone als Vertretung */
const VIP_AWAY_MS = 10_000;
/** So lange bleibt die Krone für jemanden reserviert, der weg ist (danach gilt es als neue Party) */
const VIP_KEEP_MS = 6 * 3600_000;
const BOT_NAMES = ['Ada', 'Bruno', 'Cleo', 'Dario', 'Elif', 'Finn', 'Greta', 'Hugo', 'Ida', 'Juri', 'Kim', 'Lio', 'Mila', 'Nils', 'Oda', 'Pia'];

/** Fragenpaket mit Inhalt, wie es das Spiel zieht */
type Source = Pick<ExtraPack, 'info' | 'pack'> & { kind: PackChoice['kind'] };

interface PlayerState {
  info: PlayerInfo;
  token: string;
  sockets: Set<WebSocket>;
  view: object | null;
  viewVersion: number;
  photo?: { buf: Buffer; type: string };
  lastSeen: number;
  order: number;
  lastSent?: string;
  /** Spiele, auf die der Spieler Lust hat („Herzen“), gespeichert unter seinem Namen */
  hearts: string[];
  /** Fragenpaket, in das gerade geschrieben wird */
  writing?: string;
  /** letzte Meldung „Hier hakt was“ */
  reportedAt?: number;
  /** Kennung des Handys (für den Rückblick: erkennt Leute nach dem Wiederkommen) */
  device?: string;
}

/** Herzen bleiben pro Spielername auf dem UP!-Rechner gespeichert (auch nach Wochen, bei neuer IP oder neuem Handy) */
const heartKey = (name: string) => `hearts:${name.toLowerCase().replace(/\s*\(bot\)$/, '').trim()}`;
const MAX_HEARTS = 60;

interface RunningGame {
  id: string;
  loaded: LoadedGame;
  server: GameServer | null;
  hostView: object | null;
  timers: Set<GameTimer>;
  finished: boolean;
  ranking: RankingEntry[] | null;
  /** Enthüllung am Spielende */
  finale: FinaleInfo | null;
  /** laufender Erklär-Film */
  film: (FilmState & { timer: GameTimer; onEnd: () => void; run: () => void }) | null;
  memberIds: Set<string>;
  /** wo das Spiel im Rückblick steht, sobald es gezählt ist */
  counted?: { party: Party; index: number };
  /** Pause: Zeitpunkt (echte Zeit), seit wann pausiert ist; null = läuft */
  pausedAt: number | null;
  /** wer pausiert hat: 'tv' oder die Spieler-ID */
  pausedBy: string | null;
  /** Summe aller bisherigen Pausen (ms) – die Spiel-Uhr läuft um so viel nach */
  shift: number;
  startedAt: number;
  /** Spieldaten (null = Sammeln ist aus) */
  daten: Recording | null;
  crashed?: boolean;
  /** Karten, die in diesem Spiel schon gezogen wurden */
  taken: Set<string>;
  /** wie oft jedes Fragenpaket in diesem Spiel dran war (alle mitgelieferten zählen zusammen) */
  packUse: Map<string, number>;
}

/** Ein geplanter Aufruf eines Spiels (ctx.after, ctx.timer …) – lässt sich anhalten */
interface GameTimer {
  handle: ReturnType<typeof setTimeout> | null;
  /** fällig um (echte Zeit) */
  due: number;
  /** Restzeit während der Pause */
  left: number;
  fire: () => void;
}

/** Echte Uhr (Date.now wird während Spiel-Aufrufen durch die Spiel-Uhr ersetzt, siehe Room.safe) */
const realNow = Date.now.bind(Date);
let clockPatched = false;

export interface ServerMessage {
  [key: string]: unknown;
}

/** Nach einem kürzeren Spiel (Fehlstart) fragt UP! nicht, warum es abgebrochen wurde */
const ASK_REASON_MS = 20_000;
/** So lange bleibt die Frage nach dem Spiel in der Lobby stehen */
const FEEDBACK_MS = 10 * 60_000;

/** Dauer des Startmoments vor jedem Spiel (ms) */
const INTRO_MS = 3000;

const newEvening = (): Evening => ({ id: randomUUID().slice(0, 8), at: Date.now(), on: [] });

const defaultSettings = (): RoomSettings => ({ allowPhotos: true, disabledPacks: [], timeFactor: 1, gameOptions: {} });

export class Room {
  readonly code: string;
  readonly hostToken: string;
  lang: Lang;
  settings: RoomSettings = defaultSettings();
  /** Lautstärken des Fernsehers (meldet er selbst) */
  sound: SoundLevels | null = null;
  players = new Map<string, PlayerState>();
  hosts = new Set<WebSocket>();
  vipId: string | null = null;
  /**
   * Wem die Krone gehört: zuerst beigetreten oder zuletzt bewusst dazu gemacht. Ist diese Person weg, hat
   * jemand anderes die Krone nur als Vertretung (vipId). `gone` = seit wann sie weg ist (null = da).
   */
  private vipOwner: { id: string | null; name: string; device?: string; gone: number | null } | null = null;
  /** Entfernte Spieler: Ihr Handy tritt nicht von selbst wieder bei */
  readonly kickedTokens = new Set<string>();
  phase: 'lobby' | 'game' = 'lobby';
  selectedGameId: string | null = null;
  game: RunningGame | null = null;
  notice: string | null = null;
  results: { gameId: string; ranking: RankingEntry[] }[] = [];
  /** Laufende oder gerade beendete Party (Rückblick) */
  party: Party | null = null;
  /** Fernseher zeigt den Rückblick */
  private partyTv: PartyTv | null = null;
  /** Show am Ende der Party: Beginn */
  private partyShowAt: number | null = null;
  /** Nummern der Mitspieler in den Spieldaten, für jede Party neu */
  private anonymous: { people: Anonymous; lastAt: number } | null = null;
  /** Frage an die Handys nach dem Spiel (nur bei eingeschalteten Spieldaten): Bewertung oder Grund für den Abbruch */
  private feedback: { gameId: string; kind: 'rating' | 'reason'; ask: Set<string>; until: number; daten: Recording } | null = null;
  /** Abstimmung über das nächste Spiel (nur in der Lobby) */
  vote: GameVote | null = null;
  roll: { reel: string[]; at: number } | null = null;
  /** Startmoment: das Titelbild füllt kurz den TV, dann beginnt das Spiel */
  intro: { gameId: string; at: number; until: number } | null = null;
  private introTimer: ReturnType<typeof setTimeout> | null = null;
  /** Olympia-Modus (null = aus) */
  olympia: OlympiaState | null = null;
  private olympiaTimer: ReturnType<typeof setTimeout> | null = null;
  private voteTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPlayedId: string | null = null;
  /** Spiele, deren Erklär-Film in dieser Party schon lief */
  private filmsSeen = new Set<string>();
  usedContent = new Set<string>();
  lastActivity = Date.now();
  /** nach einem Neustart wiederhergestellt (alte Handys dürfen automatisch neu beitreten) */
  restored = false;
  private order = 0;
  /** Der heutige Abend: Eigene Fragenpakete sind nur für ihn angehakt */
  evening: Evening = newEvening();
  private eveningSaved = 0;
  private flushQueued = false;
  private lastHostSent = new WeakMap<WebSocket, string>();

  /** immer die aktuelle Adresse im WLAN (nicht die vom Start) */
  get joinUrl(): string {
    return joinBaseUrl();
  }

  constructor(code: string, lang: Lang, hostToken: string = randomUUID()) {
    this.code = code;
    this.lang = lang;
    this.hostToken = hostToken;
    // erstes Spiel nach angezeigtem Namen vorauswählen (wie in der Spieleliste), nicht nach Ordnername
    this.selectedGameId = this.firstGame();
  }

  /* ---------------- Mitglieder ---------------- */

  private uniqueName(name: string, exceptId?: string): string {
    const taken = new Set([...this.players.values()].filter((p) => p.info.id !== exceptId).map((p) => p.info.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let i = 2; ; i++) if (!taken.has(`${name} ${i}`.toLowerCase())) return `${name} ${i}`;
  }

  private sanitizeAvatar(avatar: unknown): Avatar {
    const a = avatar as Avatar;
    if (a?.kind === 'animal' && (ANIMALS as readonly string[]).includes(a.animal)) return a;
    return { kind: 'animal', animal: ANIMALS[Math.floor(Math.random() * ANIMALS.length)] };
  }

  join(name: string, avatar: unknown, ws: WebSocket | null, isBot = false, device?: unknown): { player?: PlayerState; error?: string } {
    if (this.players.size >= MAX_MEMBERS) return { error: 'room_full' };
    const clean = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 16);
    if (!clean) return { error: 'name_missing' };
    const id = randomUUID().slice(0, 8);
    const inGame = this.phase === 'game' && this.game;
    const info: PlayerInfo = {
      id,
      name: this.uniqueName(clean),
      avatar: this.sanitizeAvatar(avatar),
      color: PALETTE[this.order % PALETTE.length],
      role: inGame ? 'audience' : 'player',
      connected: !!ws || isBot,
      isBot,
    };
    const saved = isBot ? [] : storeGet<string[]>('_lobby', heartKey(info.name)) ?? [];
    const state: PlayerState = { info, token: randomUUID(), sockets: new Set(), view: null, viewVersion: 0, lastSeen: Date.now(), order: this.order++, hearts: Array.isArray(saved) ? saved.filter((x) => typeof x === 'string') : [] };
    if (isBot && DEV) {
      // Testhilfe: Bots haben auf ein, zwei Spiele Lust
      const ids = allGames().map((g) => g.manifest.id);
      state.hearts = shuffle(ids).slice(0, 1 + Math.floor(Math.random() * 2));
    }
    if (typeof device === 'string' && /^[\w-]{8,64}$/.test(device)) state.device = device;
    if (ws) state.sockets.add(ws);
    this.players.set(id, state);
    if (!isBot) this.reclaimVip(state);
    if (!isBot) this.party?.link(state, this.isConnected);
    this.updateVip();
    this.olympiaAddPlayer(id);
    if (inGame && this.game?.loaded.manifest.audience && this.game.server?.onAudienceJoin) {
      this.game.memberIds.add(id);
      if (this.game.daten) this.recordMembers(this.game.daten, [state]);
      this.safe(() => this.game?.server?.onAudienceJoin?.(id));
    }
    this.touch();
    return { player: state };
  }

  resume(token: string, ws: WebSocket): PlayerState | null {
    const p = [...this.players.values()].find((x) => x.token === token);
    if (!p) return null;
    p.sockets.add(ws);
    if (!p.info.connected) this.game?.daten?.returned(p.info.id);
    p.info.connected = true;
    p.lastSeen = Date.now();
    p.lastSent = undefined;
    if (this.game?.memberIds.has(p.info.id)) this.safe(() => this.game?.server?.onPlayerRejoin?.(p.info.id));
    this.updateVip();
    this.touch();
    return p;
  }

  detach(ws: WebSocket) {
    if (this.hosts.delete(ws)) return this.touch();
    for (const p of this.players.values()) {
      if (p.sockets.delete(ws)) {
        if (p.sockets.size === 0 && !p.info.isBot) {
          p.info.connected = false;
          p.writing = undefined;
          p.lastSeen = Date.now();
          if (this.game?.memberIds.has(p.info.id)) this.game.daten?.dropped(p.info.id);
        }
        this.touch();
      }
    }
  }

  setProfile(id: string, patch: { name?: unknown; avatar?: unknown }) {
    const p = this.players.get(id);
    if (!p) return;
    if (typeof patch.name === 'string' && patch.name.trim()) {
      p.info.name = this.uniqueName(patch.name.replace(/\s+/g, ' ').trim().slice(0, 16), id);
      this.saveHearts(p);
    }
    if (patch.avatar) {
      const a = patch.avatar as Avatar;
      if (a.kind === 'photo') {
        if (this.settings.allowPhotos && p.photo) p.info.avatar = { kind: 'photo', version: Date.now() };
      } else {
        p.info.avatar = this.sanitizeAvatar(a);
      }
    }
    this.touch();
  }

  /* ---------- Herzen: „Hab Lust drauf“ ---------- */

  private saveHearts(p: PlayerState) {
    if (!p.info.isBot) storeSet('_lobby', heartKey(p.info.name), p.hearts.length ? p.hearts : null);
  }

  setHeart(id: string, gameId: string, on: boolean) {
    const p = this.players.get(id);
    if (!p || !getGame(gameId)) return;
    const has = p.hearts.includes(gameId);
    if (on === has) return;
    p.hearts = on ? [...p.hearts, gameId].slice(-MAX_HEARTS) : p.hearts.filter((x) => x !== gameId);
    this.saveHearts(p);
    this.touch();
  }

  clearHearts(id: string) {
    const p = this.players.get(id);
    if (!p || !p.hearts.length) return;
    p.hearts = [];
    this.saveHearts(p);
    this.touch();
  }

  /** Das Handy bringt seine gemerkten Herzen mit: zusammenführen */
  syncHearts(id: string, list: unknown) {
    const p = this.players.get(id);
    if (!p || !Array.isArray(list)) return;
    const add = list.filter((x): x is string => typeof x === 'string' && !p.hearts.includes(x) && !!getGame(x));
    if (!add.length) return;
    p.hearts = [...p.hearts, ...add].slice(-MAX_HEARTS);
    this.saveHearts(p);
    this.touch();
  }

  /** Herzen aller Spieler im Raum: Spiel → Spieler-IDs */
  private heartsByGame() {
    const out: Record<string, string[]> = {};
    for (const p of this.players.values()) for (const g of p.hearts) (out[g] ??= []).push(p.info.id);
    return out;
  }

  setPhoto(id: string, dataUrl: unknown): string | null {
    const p = this.players.get(id);
    if (!p) return 'unknown_player';
    if (!this.settings.allowPhotos) return 'photos_disabled';
    const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(dataUrl ?? ''));
    if (!m) return 'invalid_image';
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 400_000) return 'image_too_large';
    p.photo = { buf, type: m[1] };
    p.info.avatar = { kind: 'photo', version: Date.now() };
    this.touch();
    return null;
  }

  photo(id: string) {
    return this.players.get(id)?.photo ?? this.party?.photo(id);
  }

  kick(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    for (const ws of p.sockets) {
      try { ws.send(JSON.stringify({ t: 'kicked' })); ws.close(); } catch { /* egal */ }
    }
    this.kickedTokens.add(p.token);
    this.players.delete(id);
    if (this.vipOwner?.id === id) this.vipOwner = null;
    this.updateVip();
    this.touch();
  }

  addBots(count: number) {
    for (let i = 0; i < count; i++) {
      const name = BOT_NAMES[(this.order + i) % BOT_NAMES.length];
      this.join(`${name} (Bot)`, null, null, true);
    }
  }

  /** TV oder VIP gibt die Krone bewusst weiter: Ab jetzt gehört sie dieser Person. */
  setVip(id: string) {
    const p = this.players.get(id);
    if (!p || p.info.isBot || !p.info.connected) return;
    this.vipId = id;
    this.ownVip(p);
    this.touch();
  }

  removeBots() {
    for (const p of [...this.players.values()]) if (p.info.isBot) this.players.delete(p.info.id);
    this.updateVip();
    this.touch();
  }

  private ownVip(p: PlayerState) {
    this.vipOwner = { id: p.info.id, name: p.info.name, device: p.device, gone: null };
    this.remember();
  }

  /** Nach einem Neustart: Die Krone wartet auf dieselbe Person */
  restoreVip(o: { name: string; device?: string; at: number }) {
    if (Date.now() - o.at <= VIP_KEEP_MS) this.vipOwner = { id: null, name: o.name, device: o.device, gone: o.at };
  }

  /** Wer nach dem Entfernen aus der Lobby oder einem Neustart neu beitritt, bekommt seine Krone zurück */
  private reclaimVip(p: PlayerState) {
    const o = this.vipOwner;
    if (!o || (o.id && this.players.get(o.id)?.info.connected)) return;
    if (o.gone !== null && Date.now() - o.gone > VIP_KEEP_MS) return;
    // Handy wiedererkennen; ohne Kennung (privater Modus) zählt der Name
    if (o.device ? o.device === p.device : o.name.toLowerCase() === p.info.name.toLowerCase()) this.ownVip(p);
  }

  private updateVip() {
    let o = this.vipOwner;
    const owner = o?.id ? this.players.get(o.id) : undefined;
    if (o && owner?.info.connected) {
      o.gone = null;
      this.vipId = owner.info.id;
      return;
    }
    if (o) {
      o.gone ??= owner?.lastSeen ?? Date.now();
      if (Date.now() - o.gone > VIP_KEEP_MS) this.vipOwner = o = null;
    }
    this.pickVip();
    const vip = this.vipId ? this.players.get(this.vipId) : undefined;
    if (!o && vip) this.ownVip(vip);
  }

  /** Vertretung bestimmen: Wer die Krone gerade hat, behält sie, sonst die Person, die am längsten dabei ist */
  private pickVip() {
    if (this.vipId && this.players.get(this.vipId)?.info.connected) return;
    const candidates = [...this.players.values()].filter((p) => !p.info.isBot && p.info.connected).sort((a, b) => a.order - b.order);
    this.vipId = candidates[0]?.info.id ?? null;
  }

  /** Regelmäßig aufgerufen: Spieler, die die Lobby verlassen haben, entfernen. */
  tick() {
    if (this.feedback && this.phase === 'lobby' && Date.now() > this.feedback.until) {
      this.feedback = null;
      this.touch();
    }
    if (this.party?.expired && this.phase === 'lobby') {
      this.party = null;
      this.partyTv = null;
      this.filmsSeen.clear();
      this.touch();
    }
    // VIP länger weg (auch mitten im Spiel): Vertretung bestimmen, damit niemand festhängt
    const vip = this.vipId ? this.players.get(this.vipId) : undefined;
    if (vip && !vip.info.connected && Date.now() - vip.lastSeen > VIP_AWAY_MS) {
      const before = this.vipId;
      this.updateVip();
      if (this.vipId !== before) this.touch();
    }
    if (this.phase !== 'lobby') return;
    // Während Olympia niemanden entfernen – sonst fehlen Namen im Medaillenspiegel
    if (this.olympia && this.olympia.phase !== 'setup') return;
    const now = Date.now();
    let changed = false;
    for (const p of [...this.players.values()]) {
      if (!p.info.connected && !p.info.isBot && now - p.lastSeen > LOBBY_DROP_MS) {
        this.players.delete(p.info.id);
        changed = true;
      }
    }
    if (changed) {
      this.updateVip();
      this.touch();
    }
  }

  isEmpty() {
    return this.hosts.size === 0 && ![...this.players.values()].some((p) => p.sockets.size > 0);
  }

  /* ---------------- Einstellungen ---------------- */

  /** Gemerkte Einstellungen übernehmen (neuer Raum oder nach einem Neustart) */
  useSettings(saved: object | undefined) {
    if (!saved) return;
    this.settings = { ...this.settings, ...saved };
    this.applyStufe();
    if (this.selectedGameId && this.settings.hiddenGames?.includes(this.selectedGameId)) this.selectedGameId = this.firstGame();
  }

  /** Raum merken, damit er nach einem Neustart (z. B. Update) mit gleichem Code weiterläuft */
  remember() {
    const o = this.vipOwner ?? undefined;
    rememberRoom(this.code, { token: this.hostToken, lang: this.lang, settings: this.settings, evening: this.evening, vipOwner: o && { name: o.name, device: o.device, at: o.gone ?? Date.now() } });
  }

  updateSettings(patch: Partial<RoomSettings> & { lang?: Lang }) {
    if (patch.lang === 'de' || patch.lang === 'en') this.lang = patch.lang;
    if (typeof patch.allowPhotos === 'boolean') {
      this.settings.allowPhotos = patch.allowPhotos;
      if (!patch.allowPhotos) {
        for (const p of this.players.values()) {
          if (p.info.avatar.kind === 'photo') p.info.avatar = this.sanitizeAvatar(null);
          p.photo = undefined;
        }
        this.party?.dropPhotos();
      }
    }
    if (typeof patch.bots === 'boolean') this.settings.bots = patch.bots;
    if (Array.isArray(patch.disabledPacks)) this.settings.disabledPacks = patch.disabledPacks.filter((k) => typeof k === 'string');
    if (patch.films === 'always' || patch.films === 'first') this.settings.films = patch.films;
    if (typeof patch.timeFactor === 'number' && patch.timeFactor >= 0.5 && patch.timeFactor <= 3) this.settings.timeFactor = patch.timeFactor;
    if (patch.stufe === 'familie' || patch.stufe === 'normal' || patch.stufe === 'frech') {
      this.settings.stufe = patch.stufe;
      this.applyStufe(true);
    }
    this.remember();
    this.touch();
  }

  /** Fragen-Stufe in alle Spiele eintragen, die eine haben (force = auch dort, wo schon etwas anderes gewählt ist) */
  applyStufe(force = false) {
    const stufe = this.settings.stufe;
    if (!stufe) return;
    const next = { ...this.settings.gameOptions };
    for (const { manifest: m } of allGames()) {
      if (!m.options?.some((o) => o.id === 'stufe') || (!force && next[m.id]?.stufe !== undefined)) continue;
      next[m.id] = resolveOptions(m.options, { ...next[m.id], stufe });
    }
    this.settings.gameOptions = next;
  }

  /** Spiele, die gerade zur Wahl stehen (ohne die in den Einstellungen ausgeblendeten) */
  private offered(): GameManifest[] {
    const hidden = this.settings.hiddenGames ?? [];
    const all = allGames().map((g) => g.manifest).filter((m) => !m.hidden || DEV);
    const shown = all.filter((m) => !hidden.includes(m.id));
    return shown.length ? shown : all;
  }

  /** Spiel aus- oder wieder einblenden. Das letzte sichtbare Spiel bleibt immer da. */
  setGameHidden(gameId: string, hide: boolean) {
    if (this.phase !== 'lobby' || this.intro || !getGame(gameId)) return;
    const hidden = (this.settings.hiddenGames ?? []).filter((id) => id !== gameId);
    if (hide) {
      if (!this.offered().some((m) => !m.hidden && m.id !== gameId)) return;
      hidden.push(gameId);
    }
    this.settings.hiddenGames = hidden;
    if (hide) {
      if (this.settings.olympia?.list?.includes(gameId)) this.settings.olympia = { ...this.settings.olympia, list: this.settings.olympia.list.filter((id) => id !== gameId) };
      const wasSelected = this.selectedGameId === gameId;
      if (wasSelected) this.selectedGameId = this.firstGame();
      if (this.vote && !this.vote.result) {
        // Laufende Abstimmung nur neu starten, wenn das Spiel zur Wahl stand
        if (this.vote.candidates.includes(gameId)) this.startVote();
      } else if (wasSelected) {
        this.clearVote();
        this.roll = null;
        if (this.settings.pickMode === 'random') this.rollGame();
        else if (this.settings.pickMode === 'vote') this.startVote();
      }
    }
    this.remember();
    this.touch();
  }

  /** Erstes Spiel nach angezeigtem Namen (wie in der Spieleliste) */
  private firstGame(): string | null {
    const name = (m: GameManifest) => m.name[this.lang] ?? m.name.en ?? m.id;
    return this.offered().filter((m) => !m.hidden).sort((a, b) => name(a).localeCompare(name(b), this.lang))[0]?.id ?? null;
  }

  /** Alle Einstellungen auf Standard. Sprache, Schlüssel, Kartenstapel und Partys bleiben. */
  resetSettings() {
    if (this.phase !== 'lobby' || this.intro || (this.olympia && this.olympia.phase !== 'setup')) return;
    this.settings = defaultSettings();
    this.clearVote();
    this.roll = null;
    this.remember();
    this.touch();
  }

  /** Der Fernseher meldet seine Lautstärken, der VIP ändert sie vom Handy aus */
  setSound(value: unknown, fromVip: boolean) {
    const v = value as Partial<SoundLevels> | null;
    const level = (x: unknown, old: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : old);
    const old = this.sound;
    if (!v || (fromVip && !old)) return;
    this.sound = { fx: level(v.fx, old?.fx ?? 0.8), music: level(v.music, old?.music ?? 0.35), voice: level(v.voice, old?.voice ?? 0.8) };
    if (fromVip) for (const ws of this.hosts) send(ws, JSON.stringify({ t: 'sound', sound: this.sound }));
    this.touch();
  }

  setGameOption(gameId: string, id: string, value: unknown) {
    const g = getGame(gameId);
    const def = g?.manifest.options?.find((o) => o.id === id);
    if (!g || !def || this.phase !== 'lobby') return;
    const next = resolveOptions(g.manifest.options, { ...this.settings.gameOptions[gameId], [id]: value });
    this.settings.gameOptions = { ...this.settings.gameOptions, [gameId]: next };
    this.remember();
    this.touch();
  }

  /* ---------------- Spielablauf ---------------- */

  selectGame(id: string) {
    if (this.phase !== 'lobby' || !getGame(id)) return;
    // Wer selbst ein Spiel aussucht, schaltet zurück auf „VIP wählt“
    if (this.settings.pickMode && this.settings.pickMode !== 'vip') {
      this.settings.pickMode = 'vip';
      this.remember();
    }
    this.clearVote();
    this.roll = null;
    this.selectedGameId = id;
    this.touch();
  }

  /* ---------------- Nächstes Spiel: VIP, Abstimmung oder Zufall ---------------- */

  /** Spiele, die zur aktuellen Spielerzahl passen (sonst alle), ohne das zuletzt gespielte */
  private pickPool() {
    const n = this.eligible().length;
    const all = this.offered();
    const fitting = all.filter((m) => n >= m.minPlayers && n <= m.maxPlayers);
    const pool = (fitting.length ? fitting : all).filter((m) => m.id !== this.lastPlayedId);
    return (pool.length ? pool : all).map((m) => m.id);
  }

  setPickMode(mode: string) {
    if (mode !== 'vip' && mode !== 'vote' && mode !== 'random') return;
    this.settings.pickMode = mode;
    this.remember();
    if (this.phase !== 'lobby') return this.touch();
    if (mode === 'vote') this.startVote();
    else if (mode === 'random') this.rollGame();
    else this.clearVote();
    this.touch();
  }

  private clearVote() {
    if (this.voteTimer) clearTimeout(this.voteTimer);
    this.voteTimer = null;
    this.vote = null;
  }

  /** Abstimmungs-Einstellungen ändern (startet eine laufende Abstimmung neu) */
  setVoteOptions(patch: { voteAll?: unknown; votesPerPlayer?: unknown }) {
    if (typeof patch.voteAll === 'boolean') this.settings.voteAll = patch.voteAll;
    if (patch.votesPerPlayer === 1 || patch.votesPerPlayer === 3) this.settings.votesPerPlayer = patch.votesPerPlayer;
    this.remember();
    if (this.phase === 'lobby' && this.settings.pickMode === 'vote') this.startVote();
    this.touch();
  }

  startVote() {
    if (this.phase !== 'lobby') return;
    this.clearVote();
    this.roll = null;
    const pool = this.settings.voteAll
      ? this.offered().sort((a, b) => (a.name[this.lang] ?? a.name.en).localeCompare(b.name[this.lang] ?? b.name.en, this.lang)).map((m) => m.id)
      : shuffle(this.pickPool()).slice(0, 4);
    const maxVotes = Math.min(this.settings.votesPerPlayer === 3 ? 3 : 1, pool.length);
    const duration = this.settings.voteAll ? 60_000 : 45_000;
    this.vote = { candidates: pool, votes: {}, maxVotes, deadline: Date.now() + duration, duration, result: null };
    this.voteTimer = setTimeout(() => this.finishVote(), duration);
    // Bots stimmen zufällig ab (zum Testen)
    for (const p of this.players.values()) {
      if (!p.info.isBot) continue;
      for (const id of shuffle(pool).slice(0, maxVotes)) {
        setTimeout(() => this.castVote(p.info.id, id), 800 + Math.random() * 2500);
      }
    }
    this.touch();
  }

  /** Stimme an- oder abwählen. Sind alle Stimmen vergeben, ersetzt eine neue die älteste. */
  castVote(playerId: string, gameId: string) {
    const v = this.vote;
    if (!v || v.result || this.phase !== 'lobby' || !v.candidates.includes(gameId) || !this.players.has(playerId)) return;
    let mine = v.votes[playerId] ?? [];
    if (mine.includes(gameId)) mine = mine.filter((g) => g !== gameId);
    else {
      mine = [...mine, gameId];
      if (mine.length > v.maxVotes) mine = mine.slice(mine.length - v.maxVotes);
    }
    v.votes[playerId] = mine;
    // Alle (verbundenen) haben alle Stimmen vergeben → kurz danach auswerten
    const voters = [...this.players.values()].filter((p) => p.info.connected || p.info.isBot);
    if (voters.every((p) => (v.votes[p.info.id]?.length ?? 0) >= v.maxVotes)) {
      if (this.voteTimer) clearTimeout(this.voteTimer);
      v.deadline = Date.now() + 2500;
      this.voteTimer = setTimeout(() => this.finishVote(), 2500);
    }
    this.touch();
  }

  finishVote() {
    const v = this.vote;
    if (!v || v.result) return;
    if (this.voteTimer) clearTimeout(this.voteTimer);
    this.voteTimer = null;
    const counts = new Map<string, number>();
    for (const ids of Object.values(v.votes)) for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    const best = Math.max(0, ...counts.values());
    const top = v.candidates.filter((id) => (counts.get(id) ?? 0) === best);
    v.result = top[Math.floor(Math.random() * top.length)];
    v.deadline = Date.now();
    this.selectedGameId = v.result;
    this.touch();
  }

  rollGame() {
    if (this.phase !== 'lobby') return;
    this.clearVote();
    const pool = this.pickPool().filter((id) => id !== this.selectedGameId);
    const options = pool.length ? pool : this.pickPool();
    const picked = options[Math.floor(Math.random() * options.length)];
    const all = this.offered().map((m) => m.id);
    const reel = Array.from({ length: 11 }, () => all[Math.floor(Math.random() * all.length)]);
    reel.push(picked);
    this.selectedGameId = picked;
    this.roll = { reel, at: Date.now() };
    this.touch();
  }

  /** Spieler, die aktuell mitspielen können (verbunden oder Bot) */
  private eligible() {
    return [...this.players.values()].filter((p) => p.info.connected || p.info.isBot).sort((a, b) => a.order - b.order);
  }

  /** Start aus der Lobby: erst 3 Sekunden Startmoment mit Titelbild, dann das Spiel */
  requestStart(): string | null {
    if (this.intro) return null;
    const id = this.selectedGameId;
    const loaded = id ? getGame(id) : undefined;
    if (!loaded || !id) return 'no_game';
    if (this.eligible().length < loaded.manifest.minPlayers) return 'not_enough_players';
    const now = Date.now();
    this.partyTv = null;
    this.intro = { gameId: id, at: now, until: now + INTRO_MS };
    this.clearVote();
    this.roll = null;
    this.introTimer = setTimeout(() => {
      this.introTimer = null;
      this.intro = null;
      const error = this.startGame();
      if (error) this.notice = error;
      this.touch();
    }, INTRO_MS);
    this.touch();
    return null;
  }

  startGame(): string | null {
    const id = this.selectedGameId;
    const loaded = id ? getGame(id) : undefined;
    if (!loaded) return 'no_game';
    const m = loaded.manifest;
    const eligible = this.eligible();
    if (eligible.length < m.minPlayers) return 'not_enough_players';
    this.stopGame('restarted');
    this.feedback = null;
    this.partyTv = null;
    const humansFirst = eligible; // Beitrittsreihenfolge entscheidet über die Plätze
    const players = humansFirst.slice(0, m.maxPlayers);
    const rest = humansFirst.slice(m.maxPlayers);
    for (const p of this.players.values()) {
      p.view = null;
      p.viewVersion++;
      p.info.role = 'audience';
    }
    players.forEach((p) => (p.info.role = 'player'));
    const g: RunningGame = {
      id: m.id, loaded, server: null, hostView: null, timers: new Set(), finished: false, ranking: null, finale: null, film: null, pausedAt: null, pausedBy: null, shift: 0, startedAt: realNow(), daten: null, taken: new Set(), packUse: new Map(),
      memberIds: new Set([...players, ...(m.audience ? rest : [])].map((p) => p.info.id)),
    };
    this.game = g;
    this.phase = 'game';
    this.notice = null;
    this.clearVote();
    this.roll = null;
    this.lastPlayedId = m.id;
    g.daten = this.startRecording(g);
    const ctx = this.createContext(g, players.map((p) => ({ ...p.info })));
    const ok = this.safe(() => {
      g.server = loaded.module.create(ctx);
      g.server.start();
    });
    if (!ok) return 'game_crashed';
    this.touch();
    return null;
  }

  restartGame() {
    return this.startGame();
  }

  stopGame(outcome: Outcome = 'aborted') {
    const g = this.game;
    if (!g) return;
    if (g.daten) {
      try {
        const extra = g.server?.trackEnd?.();
        if (extra) g.daten.track('ende', extra);
      } catch (e) {
        console.error(`[UP!] Spieldaten aus "${g.id}" unvollständig:`, e);
      }
      g.daten.close(g.crashed ? 'crashed' : outcome, this.gameNow(g));
    }
    g.timers.forEach((t) => t.handle && clearTimeout(t.handle));
    g.timers.clear();
    try {
      const list = g.counted && g.server?.souvenirs?.();
      if (list) g.counted!.party.addSouvenirs(g.counted!.index, list);
    } catch (e) {
      console.error(`[UP!] Andenken aus "${g.id}" nicht gespeichert:`, e);
    }
    try { g.server?.dispose?.(); } catch { /* egal */ }
    this.lastGame = { info: this.describeGame(g), at: realNow() };
    this.game = null;
  }

  /* ---------------- Spieldaten (siehe server/spieldaten.ts) ---------------- */

  /** Spiel-Uhr: echte Zeit ohne Pausen */
  private gameNow(g: RunningGame) {
    return (g.pausedAt ?? realNow()) - g.shift;
  }

  private startRecording(g: RunningGame): Recording | null {
    if (!collecting() || g.loaded.manifest.hidden) return null;
    const now = realNow();
    if (!this.anonymous || now - this.anonymous.lastAt > PARTY_GAP_MS) this.anonymous = { people: new Anonymous(), lastAt: now };
    this.anonymous.lastAt = now;
    const m = g.loaded.manifest;
    const members = [...g.memberIds].flatMap((id) => this.players.get(id) ?? []);
    const daten = new Recording({
      game: m.id, version: m.version, up: updateStatus().current, lang: this.lang, options: this.optionsFor(m), timeFactor: this.settings.timeFactor,
      olympia: this.olympia?.phase === 'playing', players: members.filter((p) => p.info.role === 'player').length, audience: members.filter((p) => p.info.role === 'audience').length,
    }, this.anonymous.people, () => this.gameNow(g) - g.startedAt, () => g.shift + (g.pausedAt === null ? 0 : realNow() - g.pausedAt));
    this.recordMembers(daten, members);
    return daten;
  }

  private recordMembers(daten: Recording, members: PlayerState[]) {
    if (members.some((p) => p.info.isBot)) daten.bots();
    this.anonymous?.people.add(members.map((p) => ({ id: p.info.id, key: p.device ?? p.info.name.toLowerCase() })));
  }

  private askFeedback(g: RunningGame, kind: 'rating' | 'reason') {
    if (!g.daten || !collecting() || this.olympia) return;
    const ids = kind === 'rating' ? [...g.memberIds].filter((id) => this.players.get(id)?.info.isBot === false) : this.vipId ? [this.vipId] : [];
    this.feedback = { gameId: g.id, kind, ask: new Set(ids), until: realNow() + FEEDBACK_MS, daten: g.daten };
  }

  /** Antwort vom Handy: 👍/👎 oder Grund für den Abbruch, null = nicht jetzt */
  giveFeedback(playerId: string, value: unknown) {
    const f = this.feedback;
    if (!f?.ask.delete(playerId)) return;
    if (f.kind === 'rating' && (value === 'up' || value === 'down')) f.daten.vote(playerId, value);
    if (f.kind === 'reason' && (ABORT_REASONS as readonly unknown[]).includes(value)) f.daten.setReason(String(value));
    this.touch();
  }

  /** Alle Spieldaten wurden gelöscht oder das Sammeln ausgeschaltet: nichts mehr fragen, laufendes Spiel nicht mehr aufzeichnen */
  dropRecording() {
    this.feedback = null;
    if (this.game) this.game.daten = null;
    this.touch();
  }

  /** zuletzt gespieltes Spiel, für Meldungen aus der Lobby */
  private lastGame: { info: ReportGame; at: number } | null = null;

  /** Eckdaten eines Spiels für eine Meldung – nur Name der Ansicht und Runde, nie Spielinhalte */
  private describeGame(g: RunningGame): ReportGame {
    const m = g.loaded.manifest;
    const view = g.hostView as { screen?: unknown; round?: unknown } | null;
    return {
      id: m.id,
      version: m.version,
      options: this.optionsFor(m),
      timeFactor: this.settings.timeFactor,
      players: g.memberIds.size,
      view: g.film ? 'film' : typeof view?.screen === 'string' ? view.screen : undefined,
      round: typeof view?.round === 'number' ? view.round : undefined,
      minutes: Math.round((realNow() - g.startedAt) / 60_000),
      endedAgo: null,
    };
  }

  /** Meldung „Hier hakt was“ von einem Handy */
  report(playerId: string, msg: any, device: string): string | null {
    const p = this.players.get(playerId);
    if (!p) return 'invalid';
    if (realNow() - (p.reportedAt ?? 0) < 3000) return 'too_fast';
    const last = this.lastGame;
    // Das Spiel, um das es beim Öffnen am Handy ging – auch wenn es inzwischen vorbei ist
    const game = msg.general ? null
      : this.game && this.game.id === msg.gameId ? this.describeGame(this.game)
        : last && last.info.id === msg.gameId ? { ...last.info, endedAgo: Math.round((realNow() - last.at) / 60_000) } : null;
    const error = addReport(msg, {
      name: p.info.name, vip: this.vipId === playerId, version: updateStatus().current, lang: this.lang,
      players: [...this.players.values()].filter((x) => x.info.connected || x.info.isBot).length, game, device,
    });
    if (error) return error;
    p.reportedAt = realNow();
    // Die Zahl der Meldungen steht in den Einstellungen jedes Fernsehers
    for (const r of rooms.values()) r.touch();
    return null;
  }

  /** Spiel beenden und alle zurück in die Lobby-Phase (ohne nächstes Spiel zu bestimmen) */
  private leaveGame() {
    this.stopGame();
    this.phase = 'lobby';
    for (const p of this.players.values()) {
      p.view = null;
      p.viewVersion++;
      p.info.role = 'player';
    }
    this.updateVip();
  }

  backToLobby() {
    // Bei Olympia: Disziplin abgebrochen → ohne Medaillen weiter zur Auswertung
    if (this.olympia?.phase === 'playing') return this.olympiaSkip();
    const g = this.game;
    this.leaveGame();
    if (g && !g.finished && !g.crashed && this.gameNow(g) - g.startedAt >= ASK_REASON_MS) this.askFeedback(g, 'reason');
    // Je nach Einstellung gleich das nächste Spiel bestimmen
    if (this.settings.pickMode === 'vote') this.startVote();
    else if (this.settings.pickMode === 'random') this.rollGame();
    this.touch();
  }

  /* ---------------- Olympia-Modus ---------------- */

  /** Einstellungen eines Spiels: bei Olympia gekürzt bzw. von Hand angepasst */
  optionsFor(m: GameManifest) {
    if (this.olympia?.phase === 'playing') return olympiaOptions(m, this.olympiaSettings(), this.settings.gameOptions[m.id]);
    return resolveOptions(m.options, this.settings.gameOptions[m.id]);
  }

  olympiaSettings(): OlympiaSettings {
    return cleanOlympiaSettings(this.settings.olympia);
  }

  private saveOlympiaSettings(next: OlympiaSettings) {
    this.settings.olympia = next;
    this.remember();
  }

  /** Spiele, die als Disziplin taugen und zur Spielerzahl passen */
  olympiaPool(): string[] {
    const n = this.eligible().length;
    return this.offered()
      .filter((m) => !m.hidden && olympiaAllowed(m) && n >= m.minPlayers && n <= m.maxPlayers)
      .map((m) => m.id);
  }

  /** Liste auf die gewünschte Anzahl bringen (fehlende per Zufall auffüllen) */
  private fillOlympiaList(cur: OlympiaSettings, count: number): string[] {
    const pool = this.olympiaPool();
    const list = cur.list.filter((id) => getGame(id) && olympiaAllowed(getGame(id)!.manifest) && !this.settings.hiddenGames?.includes(id)).slice(0, count);
    for (const id of shuffle(pool.filter((g) => !list.includes(g)))) {
      if (list.length >= count) break;
      list.push(id);
    }
    return list;
  }

  private emptyOlympia(): OlympiaState {
    const cur = this.olympiaSettings();
    return {
      phase: 'setup', deadline: 0, duration: 0, scoring: cur.scoring, disciplines: [], current: 0, teams: null, teamMode: cur.teamMode,
      picks: {}, pickMode: cur.pick, pickPool: [], entrants: [], standings: [],
    };
  }

  /** Olympia-Übersicht in der Lobby öffnen */
  openOlympia() {
    if (this.phase !== 'lobby' || this.olympia) return;
    this.partyTv = null;
    this.clearVote();
    this.roll = null;
    const cur = this.olympiaSettings();
    if ((cur.pick === 'vip' || cur.pick === 'random') && cur.list.length < OLYMPIA_MIN) {
      this.saveOlympiaSettings({ ...cur, list: this.fillOlympiaList(cur, cur.count) });
    }
    this.olympia = this.emptyOlympia();
    this.touch();
  }

  /** Olympia verlassen (Übersicht schließen oder nach der Siegerehrung) */
  closeOlympia() {
    if (!this.olympia) return;
    if (this.olympia.phase !== 'setup' && this.olympia.phase !== 'ceremony') return;
    this.clearOlympiaTimer();
    this.olympia = null;
    if (this.phase === 'game') this.leaveGame();
    if (this.settings.pickMode === 'vote') this.startVote();
    else if (this.settings.pickMode === 'random') this.rollGame();
    this.touch();
  }

  /** Einstellungen in der Übersicht ändern */
  setOlympia(patch: Record<string, unknown>) {
    if (this.olympia?.phase !== 'setup') return;
    const cur = this.olympiaSettings();
    const next = cleanOlympiaSettings({ ...cur, ...patch, list: cur.list, options: cur.options });
    if (next.pick === 'vip' || next.pick === 'random') {
      // Anzahl geändert oder Liste zu kurz: auffüllen bzw. kürzen
      if (patch.count !== undefined || next.list.length < OLYMPIA_MIN) next.list = this.fillOlympiaList(next, next.count);
      if (patch.count === undefined) next.count = Math.max(OLYMPIA_MIN, Math.min(OLYMPIA_MAX, next.list.length));
    }
    this.saveOlympiaSettings(next);
    this.olympia = { ...this.olympia, scoring: next.scoring, teamMode: next.teamMode, pickMode: next.pick };
    this.touch();
  }

  /** Disziplin hinzufügen (VIP stellt zusammen) */
  olympiaAdd(gameId: string) {
    if (this.olympia?.phase !== 'setup') return;
    const cur = this.olympiaSettings();
    const m = getGame(gameId)?.manifest;
    if (!m || !olympiaAllowed(m) || cur.list.includes(gameId) || cur.list.length >= OLYMPIA_MAX) return;
    const list = [...cur.list, gameId];
    this.saveOlympiaSettings({ ...cur, list, count: Math.max(OLYMPIA_MIN, list.length), pick: cur.pick === 'random' ? 'vip' : cur.pick });
    this.olympia = { ...this.olympia, pickMode: this.olympiaSettings().pick };
    this.touch();
  }

  olympiaRemove(gameId: string) {
    if (this.olympia?.phase !== 'setup') return;
    const cur = this.olympiaSettings();
    const list = cur.list.filter((g) => g !== gameId);
    this.saveOlympiaSettings({ ...cur, list, count: Math.max(OLYMPIA_MIN, list.length) });
    this.touch();
  }

  /** Disziplin nach oben/unten schieben */
  olympiaMove(gameId: string, dir: number) {
    if (this.olympia?.phase !== 'setup') return;
    const cur = this.olympiaSettings();
    const i = cur.list.indexOf(gameId);
    const j = i + (dir < 0 ? -1 : 1);
    if (i < 0 || j < 0 || j >= cur.list.length) return;
    const list = [...cur.list];
    [list[i], list[j]] = [list[j], list[i]];
    this.saveOlympiaSettings({ ...cur, list });
    this.touch();
  }

  /** Zufall: neue Disziplinen ziehen */
  olympiaReroll() {
    if (this.olympia?.phase !== 'setup') return;
    const cur = this.olympiaSettings();
    this.saveOlympiaSettings({ ...cur, list: this.fillOlympiaList({ ...cur, list: [] }, cur.count) });
    this.touch();
  }

  /** Spiel-Einstellung nur für Olympia ändern */
  olympiaOption(gameId: string, id: string, value: unknown) {
    if (this.olympia?.phase !== 'setup') return;
    const m = getGame(gameId)?.manifest;
    if (!m?.options?.some((o) => o.id === id) || (typeof value !== 'number' && typeof value !== 'string')) return;
    const cur = this.olympiaSettings();
    this.saveOlympiaSettings({ ...cur, options: { ...cur.options, [gameId]: { ...cur.options[gameId], [id]: value } } });
    this.touch();
  }

  /** Spiel-Einstellungen für Olympia zurücksetzen */
  olympiaOptionReset(gameId: string) {
    if (this.olympia?.phase !== 'setup') return;
    const cur = this.olympiaSettings();
    const options = { ...cur.options };
    delete options[gameId];
    this.saveOlympiaSettings({ ...cur, options });
    this.touch();
  }

  private clearOlympiaTimer() {
    if (this.olympiaTimer) clearTimeout(this.olympiaTimer);
    this.olympiaTimer = null;
  }

  /** Phase setzen; seconds = 0 heißt: wartet auf VIP/TV */
  private olympiaPhase(phase: OlympiaState['phase'], seconds: number, onEnd?: () => void) {
    const o = this.olympia;
    if (!o) return;
    this.clearOlympiaTimer();
    const ms = seconds * 1000 * TIME_SCALE;
    o.phase = phase;
    o.duration = seconds ? ms : 0;
    o.deadline = seconds ? Date.now() + ms : 0;
    if (seconds && onEnd) this.olympiaTimer = setTimeout(() => { this.olympiaTimer = null; onEnd(); }, ms);
    this.touch();
  }

  /** Olympia starten: Teams → Spielewahl → Eröffnung → Disziplinen */
  startOlympia(): string | null {
    const o = this.olympia;
    if (!o || o.phase !== 'setup' || this.phase !== 'lobby') return 'no_game';
    const cur = this.olympiaSettings();
    const ids = this.eligible().map((p) => p.info.id);
    if (ids.length < 2 || (cur.teams && ids.length < cur.teams)) return 'not_enough_players';
    if ((cur.pick === 'vip' || cur.pick === 'random') && cur.list.length < 1) return 'no_game';
    if ((cur.pick === 'secret' || cur.pick === 'open') && !this.olympiaPool().length) return 'no_game';
    this.clearVote();
    this.roll = null;
    Object.assign(o, {
      scoring: cur.scoring, teamMode: cur.teamMode, pickMode: cur.pick, disciplines: [], current: 0, picks: {}, pickPool: [],
      teams: null, entrants: ids, standings: [],
    });
    if (cur.teams) {
      o.teams = makeTeams(cur.teamMode === 'free' ? [] : ids, cur.teams, shuffle);
      o.entrants = o.teams.map((t) => t.id);
      const seconds = { switch: 15, random: 6, free: 25, vip: 0 }[cur.teamMode];
      this.olympiaPhase('teams', seconds, () => this.finishTeams());
    } else {
      this.olympiaAfterTeams();
    }
    this.updateStandings();
    return null;
  }

  /** Teamwahl: Spieler wechselt (Zufall + wechseln, freie Wahl) */
  olympiaJoinTeam(playerId: string, teamId: string) {
    const o = this.olympia;
    if (o?.phase !== 'teams' || !o.teams || (o.teamMode !== 'switch' && o.teamMode !== 'free')) return;
    const target = o.teams.find((t) => t.id === teamId);
    const source = o.teams.find((t) => t.members.includes(playerId));
    if (!target || target === source || !this.players.has(playerId)) return;
    // Zufall + wechseln: nur in ein Team, das nicht größer ist als das eigene
    if (o.teamMode === 'switch' && source && target.members.length > source.members.length) return;
    if (source) source.members = source.members.filter((m) => m !== playerId);
    target.members.push(playerId);
    this.touch();
  }

  /** VIP teilt ein: Spieler in ein Team schieben */
  olympiaAssign(playerId: string, teamId: string) {
    const o = this.olympia;
    if (o?.phase !== 'teams' || !o.teams || o.teamMode !== 'vip') return;
    const target = o.teams.find((t) => t.id === teamId);
    if (!target || !this.players.has(playerId)) return;
    for (const t of o.teams) t.members = t.members.filter((m) => m !== playerId);
    target.members.push(playerId);
    this.touch();
  }

  /** Teamwahl beenden (Zeit um oder VIP „Fertig“) */
  finishTeams() {
    const o = this.olympia;
    if (o?.phase !== 'teams' || !o.teams) return;
    const all = this.eligible().map((p) => p.info.id);
    for (const id of shuffle(all.filter((id) => !o.teams!.some((t) => t.members.includes(id))))) smallestTeam(o.teams).members.push(id);
    o.teams = o.teams.filter((t) => t.members.length > 0);
    o.entrants = o.teams.map((t) => t.id);
    this.updateStandings();
    this.olympiaAfterTeams();
  }

  private olympiaAfterTeams() {
    const o = this.olympia!;
    const cur = this.olympiaSettings();
    if (cur.pick === 'secret' || cur.pick === 'open') {
      o.picks = {};
      o.pickPool = this.olympiaPool();
      this.olympiaPhase('pick', 45, () => this.finishPicks());
      for (const p of this.players.values()) {
        if (!p.info.isBot) continue;
        setTimeout(() => this.olympiaPickGame(p.info.id, o.pickPool[Math.floor(Math.random() * o.pickPool.length)]), (800 + Math.random() * 2500) * TIME_SCALE);
      }
    } else {
      const fitting = this.olympiaPool();
      const list = cur.pick === 'random' && !cur.list.length ? this.fillOlympiaList(cur, cur.count) : cur.list;
      this.beginDisciplines(list.filter((id) => fitting.includes(id)).length ? list.filter((id) => fitting.includes(id)) : list);
    }
  }

  /** „Jeder wählt“: Spieler tippt ein Spiel an (erneut tippen = ändern) */
  olympiaPickGame(playerId: string, gameId: string) {
    const o = this.olympia;
    if (o?.phase !== 'pick' || !o.pickPool.includes(gameId) || !this.players.has(playerId)) return;
    o.picks[playerId] = gameId;
    const voters = this.eligible();
    if (voters.every((p) => o.picks[p.info.id])) this.olympiaPhase('pick', 2.5, () => this.finishPicks());
    else this.touch();
  }

  finishPicks() {
    const o = this.olympia;
    if (o?.phase !== 'pick') return;
    const cur = this.olympiaSettings();
    this.beginDisciplines(resolvePicks(Object.values(o.picks), cur.count, o.pickPool));
  }

  private beginDisciplines(list: string[]) {
    const o = this.olympia!;
    o.disciplines = list.map((gameId) => ({ gameId, status: 'next', results: [], playerPlaces: {} }));
    o.current = 0;
    if (!o.disciplines.length) return this.olympiaCeremony();
    this.olympiaPhase('opening', 8, () => this.startDiscipline(0));
  }

  private startDiscipline(i: number): void {
    const o = this.olympia;
    if (!o) return;
    const d = o.disciplines[i];
    if (!d) return this.olympiaCeremony();
    o.current = i;
    d.status = 'now';
    this.clearOlympiaTimer();
    o.phase = 'playing';
    o.deadline = 0;
    o.duration = 0;
    this.selectedGameId = d.gameId;
    const error = this.startGame();
    if (error) {
      // Spiel passt gerade nicht (z. B. zu wenige Spieler): überspringen
      d.status = 'skipped';
      this.leaveGame();
      if (i + 1 < o.disciplines.length) return this.startDiscipline(i + 1);
      return this.olympiaCeremony();
    }
    this.touch();
  }

  /** Ein Spiel hat seine Rangliste gemeldet */
  olympiaGameFinished(gameId: string, ranking: RankingEntry[]) {
    const o = this.olympia;
    const d = o?.disciplines[o.current];
    if (!o || o.phase !== 'playing' || !d || d.gameId !== gameId || d.status !== 'now') return;
    const { results, playerPlaces } = scoreDiscipline(ranking, o.entrants, o.teams, o.scoring);
    d.results = results;
    d.playerPlaces = playerPlaces;
    d.status = 'done';
    this.updateStandings();
    // Kurz das Endergebnis des Spiels zeigen, dann Medaillen
    // (nach einer Enthüllung bleibt der Endstand noch lange genug zum Lesen stehen)
    this.clearOlympiaTimer();
    const ms = Math.max(6000, (this.game?.finale?.totalMs ?? 0) + 4500) * TIME_SCALE;
    o.deadline = Date.now() + ms;
    o.duration = ms;
    this.olympiaTimer = setTimeout(() => { this.olympiaTimer = null; this.olympiaMedals(); }, ms);
  }

  /** Disziplin abgebrochen (Spiel beendet oder abgestürzt): ohne Medaillen weiter */
  olympiaSkip() {
    const o = this.olympia;
    if (!o || o.phase !== 'playing') return;
    const d = o.disciplines[o.current];
    if (d && d.status === 'now') d.status = 'skipped';
    this.olympiaMedals();
  }

  private olympiaMedals() {
    const o = this.olympia;
    if (!o) return;
    if (this.phase === 'game') this.leaveGame();
    this.olympiaPhase('medals', 10, () => this.olympiaNext());
  }

  /** Weiter zur nächsten Disziplin bzw. zur Siegerehrung */
  olympiaNext() {
    const o = this.olympia;
    if (!o) return;
    if (o.phase === 'opening') return this.startDiscipline(0);
    if (o.phase === 'teams') return this.finishTeams();
    if (o.phase === 'pick') return this.finishPicks();
    if (o.phase !== 'medals') return;
    const next = o.disciplines.findIndex((d, i) => i > o.current && d.status === 'next');
    if (next >= 0) this.startDiscipline(next);
    else this.olympiaCeremony();
  }

  /** Olympia vorzeitig beenden → Siegerehrung mit dem bisherigen Stand */
  endOlympia() {
    const o = this.olympia;
    if (!o || o.phase === 'setup' || o.phase === 'ceremony') return;
    if (o.phase === 'playing') {
      const d = o.disciplines[o.current];
      if (d?.status === 'now') d.status = 'skipped';
      this.leaveGame();
    }
    if (!o.disciplines.some((d) => d.status === 'done')) {
      // Noch nichts gespielt: zurück zur Übersicht
      this.clearOlympiaTimer();
      this.olympia = this.emptyOlympia();
      return this.touch();
    }
    this.olympiaCeremony();
  }

  private olympiaCeremony() {
    if (this.phase === 'game') this.leaveGame();
    this.updateStandings();
    this.partyOlympia();
    this.olympiaPhase('ceremony', 0);
  }

  /** Spieler kommt während Olympia dazu */
  private olympiaAddPlayer(id: string) {
    const o = this.olympia;
    if (!o || o.phase === 'setup' || o.phase === 'ceremony') return;
    if (o.teams) {
      if (o.phase === 'teams' && o.teamMode === 'free') return; // wählt selbst
      if (!o.teams.some((t) => t.members.includes(id))) smallestTeam(o.teams).members.push(id);
    } else if (!o.entrants.includes(id)) {
      o.entrants.push(id);
    }
    this.updateStandings();
  }

  private updateStandings() {
    const o = this.olympia;
    if (!o) return;
    o.standings = standingsOf(o.disciplines, o.entrants, o.scoring);
  }

  /* ---------------- Rückblick auf die Party ---------------- */

  private isConnected = (id: string) => !!this.players.get(id)?.info.connected;

  private humans(): PartyMember[] {
    return [...this.players.values()].filter((p) => !p.info.isBot);
  }

  /** Beendetes Spiel zählen. Bots zählen nicht mit, Partien allein auch nicht. */
  private partyGame(g: RunningGame, ranking: RankingEntry[], finale?: FinaleOptions) {
    const humans = this.humans().filter((p) => ranking.some((r) => r.playerId === p.info.id));
    if (humans.length < 2 || g.loaded.manifest.hidden) return;
    if (!this.party || this.party.ended || this.party.expired) this.party = Party.create(this.code);
    const own = ranking.filter((r) => humans.some((p) => p.info.id === r.playerId));
    const index = this.party.addGame(g.id, own, finale?.cards ?? [], !!(g.loaded.manifest.coop || finale?.coop), humans, this.isConnected);
    g.counted = { party: this.party, index };
  }

  private partyOlympia() {
    const o = this.olympia;
    if (!o || !this.party || this.party.ended || !o.disciplines.some((d) => d.status === 'done')) return;
    const first = o.standings.filter((s) => s.rank === 1).map((s) => s.id);
    this.party.addOlympia(o.teams ? o.teams.filter((t) => first.includes(t.id)).flatMap((t) => t.members) : first);
  }

  /** Rückblick am Fernseher öffnen (by = VIP am Handy, null = am Fernseher) oder schließen */
  showParty(msg: { open?: unknown; view?: unknown; item?: unknown; filter?: unknown }, by: string | null) {
    if (this.phase !== 'lobby' || this.intro || (msg.open && (!this.party || this.olympia))) return;
    this.partyShowAt = null;
    this.partyTv = msg.open ? {
      by,
      view: PARTY_VIEWS.includes(msg.view as PartyView) ? msg.view as PartyView : 'stand',
      item: typeof msg.item === 'string' && this.party!.has(msg.item) ? msg.item : null,
      filter: typeof msg.filter === 'string' ? msg.filter.slice(0, 60) : null,
    } : null;
    this.touch();
  }

  partyHeart(playerId: string, item: string, on: boolean) {
    if (!this.party || this.phase !== 'lobby') return;
    this.party.heart(item, playerId, on);
    this.touch();
  }

  /** VIP oder Fernseher entfernt ein Bild oder eine Antwort */
  partyRemove(item: string) {
    if (!this.party || this.phase !== 'lobby') return;
    this.party.removeItem(item);
    if (this.partyTv?.item === item) this.partyTv.item = null;
    this.touch();
  }

  /** Show überspringen: gleich zum Endstand */
  skipPartyShow() {
    if (this.partyShowAt === null) return;
    this.partyShowAt = null;
    this.touch();
  }

  /** „Party beenden“: Der Fernseher zeigt die Show und danach den Endstand, das nächste Spiel beginnt eine neue Party */
  endParty() {
    if (!this.party || this.party.ended || this.phase !== 'lobby' || this.intro || this.olympia) return;
    this.party.end();
    this.anonymous = null;
    this.filmsSeen.clear();
    this.partyTv = { by: null, view: 'stand', item: null, filter: null };
    this.partyShowAt = Date.now();
    this.touch();
  }

  deleteParty() {
    if (!this.party || this.phase !== 'lobby') return;
    this.party.remove();
    this.anonymous = null;
    this.filmsSeen.clear();
    this.party = null;
    this.partyTv = null;
    this.touch();
  }

  /** Geheime Einstellung wurde vom Host geändert → laufendes Spiel informieren */
  secretChanged(gameId: string, id: string) {
    const g = this.game;
    if (g?.id === gameId && g.server?.onSecretChanged) this.safe(() => g.server?.onSecretChanged?.(id));
    this.touch();
  }

  action(playerId: string, action: unknown) {
    const g = this.game;
    if (!g || !g.server || !g.memberIds.has(playerId) || g.pausedAt !== null) return;
    this.safe(() => g.server?.onAction(playerId, action));
  }

  /** Enthüllung am Spielende überspringen (VIP oder TV): alles steht sofort da */
  skipFinale() {
    const f = this.game?.finale;
    if (!f || f.skipped) return;
    this.game!.finale = { ...f, skipped: true };
    this.touch();
  }

  /** Erklär-Film überspringen oder von vorn zeigen (VIP oder TV) */
  controlFilm(restart: boolean) {
    const g = this.game;
    if (!g?.film || g.pausedAt !== null) return;
    if (restart) this.safe(g.film.run);
    else this.endFilm(g);
    this.touch();
  }

  private endFilm(g: RunningGame) {
    const film = g.film;
    if (!film) return;
    if (film.timer.handle) clearTimeout(film.timer.handle);
    g.timers.delete(film.timer);
    g.film = null;
    this.safe(film.onEnd);
  }

  /** Spiel anhalten oder fortsetzen (VIP oder TV). Geplante Abläufe des Spiels warten, die Spiel-Uhr steht. */
  setPaused(paused: boolean, by: string) {
    const g = this.game;
    if (!g || g.finished) return;
    const now = realNow();
    if (paused && g.pausedAt === null) {
      g.pausedAt = now;
      g.pausedBy = by;
      for (const t of g.timers) {
        if (t.handle) clearTimeout(t.handle);
        t.handle = null;
        t.left = Math.max(0, t.due - now);
      }
    } else if (!paused && g.pausedAt !== null) {
      g.shift += now - g.pausedAt;
      g.pausedAt = null;
      g.pausedBy = null;
      for (const t of g.timers) {
        t.due = now + t.left;
        t.handle = setTimeout(t.fire, t.left);
      }
    } else return;
    this.touch();
  }

  private safe(fn: () => void): boolean {
    // Während eines Spiel-Aufrufs zeigt Date.now die Spiel-Uhr: Pausen zählen nicht mit
    const g = this.game;
    const patch = !!g && g.shift + (g.pausedAt !== null ? 1 : 0) > 0 && !clockPatched;
    if (patch) {
      const game = g!;
      clockPatched = true;
      Date.now = () => (game.pausedAt ?? realNow()) - game.shift;
    }
    try {
      fn();
      return true;
    } catch (e) {
      console.error(`[UP!] Fehler im Spiel "${this.game?.id}":`, e);
      noteError(`Spiel ${this.game?.id}`, e);
      if (this.game) {
        this.game.crashed = !this.game.finished;
        this.game.daten?.error(e);
      }
      this.notice = `game_error`;
      this.backToLobby();
      return false;
    } finally {
      if (patch) {
        Date.now = realNow;
        clockPatched = false;
      }
    }
  }

  private createContext(g: RunningGame, players: PlayerInfo[]): GameContext {
    const room = this;
    const alive = () => room.game === g;
    const schedule = (ms: number, fn: () => void): GameTimer => {
      const timer: GameTimer = { handle: null, due: realNow() + ms, left: ms, fire: () => {} };
      timer.fire = () => {
        timer.handle = null;
        g.timers.delete(timer);
        if (alive()) room.safe(fn);
      };
      g.timers.add(timer);
      if (g.pausedAt === null) timer.handle = setTimeout(timer.fire, ms);
      return timer;
    };
    const cancel = (timer: GameTimer) => {
      if (timer.handle) clearTimeout(timer.handle);
      g.timers.delete(timer);
    };
    const setView = (p: PlayerState, view: object) => {
      p.view = view;
      p.viewVersion++;
      if (p.info.isBot && g.server?.bot) {
        const version = p.viewVersion;
        schedule((500 + Math.random() * 2000) * TIME_SCALE, () => {
          if (p.viewVersion !== version) return;
          const act = g.server?.bot?.(p.info.id, view);
          if (act != null) room.action(p.info.id, act);
        });
      }
      room.touch();
    };
    return {
      lang: room.lang,
      options: room.optionsFor(g.loaded.manifest),
      players,
      audience: () => [...room.players.values()].filter((p) => p.info.role === 'audience' && g.memberIds.has(p.info.id)).map((p) => ({ ...p.info })),
      player: (id) => {
        const p = room.players.get(id);
        return p ? { ...p.info } : undefined;
      },
      vip: () => room.vipId,
      stream: (data, opts) => {
        if (!alive()) return;
        const msg = JSON.stringify({ t: 'stream', now: Date.now(), d: data });
        for (const ws of room.hosts) send(ws, msg);
        if (opts?.phones) {
          for (const p of room.players.values()) if (g.memberIds.has(p.info.id)) for (const ws of p.sockets) send(ws, msg);
        }
      },
      content: <T,>() => room.contentFor(g) as T[],
      deck: <T extends { id?: string },>(opts?: { filter?: (item: T) => boolean; noFill?: boolean }) => room.deckFor<T>(g, opts?.filter, opts?.noFill),
      store: {
        get: <T,>(key: string) => storeGet<T>(g.id, key),
        set: (key: string, value: unknown) => storeSet(g.id, key, value),
      },
      setHostView(view) {
        if (!alive()) return;
        g.hostView = view;
        g.daten?.view(view, room.gameNow(g));
        room.touch();
      },
      setPlayerView(id, view) {
        if (!alive()) return;
        const p = room.players.get(id);
        if (p) setView(p, view);
      },
      setAllPlayerViews(fn) {
        if (!alive()) return;
        for (const info of players) {
          const p = room.players.get(info.id);
          if (p) setView(p, fn({ ...p.info }));
        }
      },
      setAudienceView(view) {
        if (!alive()) return;
        for (const p of room.players.values()) {
          if (p.info.role === 'audience' && g.memberIds.has(p.info.id)) {
            setView(p, typeof view === 'function' ? view({ ...p.info }) : view);
          }
        }
      },
      timer(seconds, onEnd, opts): TimerHandle {
        const ms = seconds * 1000 * room.settings.timeFactor * TIME_SCALE;
        // Nachfrist: angezeigt wird die normale Zeit, beendet wird etwas später (Entwürfe kommen noch an)
        const t = schedule(ms + (opts?.grace ?? 0) * 1000 * TIME_SCALE, onEnd);
        return {
          deadline: Date.now() + ms,
          duration: ms,
          cancel: () => cancel(t),
        };
      },
      timerAt(deadline, onEnd, opts): TimerHandle {
        const ms = Math.max(0, deadline - Date.now());
        const t = schedule(ms + (opts?.grace ?? 0) * 1000 * TIME_SCALE, onEnd);
        return {
          deadline: Date.now() + ms,
          duration: ms,
          cancel: () => cancel(t),
        };
      },
      after(seconds, fn) {
        schedule(seconds * 1000 * TIME_SCALE, fn);
      },
      clearTimers() {
        g.timers.forEach((t) => t.handle && clearTimeout(t.handle));
        g.timers.clear();
      },
      finish(ranking, finale) {
        if (!alive()) return;
        g.finished = true;
        g.ranking = ranking;
        g.daten?.finish(ranking, room.gameNow(g));
        room.askFeedback(g, 'rating');
        if (finale) {
          const kind = finale.kind ?? 'podium';
          const cards = finale.cards ?? [];
          const fast = room.olympia?.phase === 'playing';
          const plan = finalePlan(ranking, cards, kind, fast);
          g.finale = {
            kind, cards, ranking, fast, known: !!finale.known, startAt: Date.now(),
            winnerMs: plan.winnerAt * 1000, totalMs: plan.total * 1000, skipped: false,
          };
        }
        room.results.push({ gameId: g.id, ranking });
        room.partyGame(g, ranking, finale);
        room.olympiaGameFinished(g.id, ranking);
        room.touch();
      },
      film(plan, data, onEnd) {
        if (!alive()) return false;
        const seen = room.filmsSeen.has(g.id) || (!!room.party && !room.party.ended && !room.party.expired && room.party.played(g.id));
        room.filmsSeen.add(g.id);
        if (room.settings.films === 'first' && seen) return false;
        const run = () => {
          if (g.film) cancel(g.film.timer);
          const timer = schedule(plan.total * 1000 * TIME_SCALE, () => room.endFilm(g));
          g.film = { startAt: Date.now(), plan, data, timer, onEnd, run };
          g.daten?.view({ screen: 'film' }, room.gameNow(g));
          room.touch();
        };
        run();
        return true;
      },
      secret: (id) => getSecret(g.id, id),
      setSecret: (id, value) => {
        if (!g.loaded.manifest.secrets?.some((x) => x.id === id)) return;
        setSecret(g.id, id, value);
        room.touch();
      },
      track: (kind, data) => {
        if (alive()) g.daten?.track(kind, data);
      },
      log: (...args) => {
        if (!QUIET) console.log(`[${g.id}]`, ...args);
      },
    };
  }

  /* ---------------- Fragenpakete ---------------- */

  /** Alle Pakete eines Spiels in Raumsprache: mitgelieferte, heruntergeladene, eigene */
  private sources(loaded: LoadedGame): Source[] {
    const normal = loaded.packs.flatMap(({ info, pack }): Source[] => (pack && info.lang === this.lang ? [{ kind: 'normal', info, pack }] : []));
    return [...normal, ...extraPacks(loaded.manifest.id, this.lang)];
  }

  private ticked(s: Source) {
    return s.kind === 'eigen' ? this.evening.on.includes(s.info.key) : !this.settings.disabledPacks.includes(s.info.key);
  }

  /**
   * Womit gespielt wird. on = angehakte Pakete; sind alle aus oder leer, gelten alle nicht selbst geschriebenen.
   * fill = normale Fragen zum Auffüllen, wenn sie nicht angehakt sind und die gewählten Pakete nicht reichen.
   */
  private activeSources(loaded: LoadedGame): { on: Source[]; fill: Source[] } {
    const all = this.sources(loaded).filter((s) => s.pack.items.length > 0);
    let on = all.filter((s) => this.ticked(s));
    if (!on.length) on = all.filter((s) => s.kind !== 'eigen');
    return { on, fill: on.some((s) => s.kind === 'normal') ? [] : all.filter((s) => s.kind === 'normal') };
  }

  /** Karten (Content-Einträge) mit eindeutigem Schlüssel */
  private cardsOf(sources: Source[]) {
    return sources.flatMap((s) => {
      const keys = cardKeys(s);
      const group = s.kind === 'normal' ? 'normal' : s.info.key;
      return s.pack.items.map((item, i) => ({ key: keys[i], group, item: { ...item, id: keys[i], ...(s.kind === 'normal' ? {} : { paket: true }) } }));
    });
  }

  /**
   * Kartenstapel (siehe server/decks.ts): gezogene Karten kommen erst wieder, wenn der Stapel leer ist.
   * Mehrere Pakete kommen etwa gleich oft dran, damit ein kleines nicht untergeht.
   */
  deckFor<T extends { id?: string }>(g: RunningGame, filter?: (item: T) => boolean, noFill = false) {
    const deckId = `${g.id}/${this.lang}`;
    type Card = ReturnType<Room['cardsOf']>[number];
    const fits = (c: Card) => {
      try {
        return !filter || filter(c.item as unknown as T);
      } catch {
        return false;
      }
    };
    const cards = () => {
      const { on, fill } = this.activeSources(g.loaded);
      return { on: this.cardsOf(on).filter(fits), fill: noFill ? [] : this.cardsOf(fill).filter(fits), limited: noFill && fill.length > 0 };
    };
    /** Frische Karten; gibt es keine mehr, wird aufgefüllt (außer mit Karten aus diesem Spiel) */
    const available = (list: Card[]) => {
      const drawn = drawnSet(deckId);
      const unused = list.filter((c) => !g.taken.has(c.key));
      const fresh = unused.filter((c) => !drawn.has(c.key));
      if (!fresh.length && unused.length) refill(deckId, list.map((c) => c.key));
      return fresh.length ? fresh : unused;
    };
    const draw = (): T | undefined => {
      const { on, fill, limited } = cards();
      let choice = available(on);
      if (!choice.length) choice = available(fill);
      if (!choice.length) {
        // wirklich alles war in diesem Spiel schon dran
        if (limited) return undefined;
        choice = [...on, ...fill];
        for (const c of choice) g.taken.delete(c.key);
        refill(deckId, choice.map((c) => c.key));
      }
      if (!choice.length) return undefined;
      const uses = (c: Card) => g.packUse.get(c.group) ?? 0;
      const least = Math.min(...new Set(choice.map(uses)));
      const groups = [...new Set(choice.filter((c) => uses(c) === least).map((c) => c.group))];
      const group = groups[Math.floor(Math.random() * groups.length)];
      const pile = choice.filter((c) => c.group === group);
      const c = pile[Math.floor(Math.random() * pile.length)];
      markDrawn(deckId, c.key);
      g.taken.add(c.key);
      g.packUse.set(group, least + 1);
      return { ...(c.item as unknown as T) };
    };
    return {
      draw,
      drawMany: (n: number) => {
        const out: T[] = [];
        for (let i = 0; i < n; i++) {
          const c = draw();
          if (!c) break;
          out.push(c);
        }
        return out;
      },
      putBack: (card: T) => {
        if (!card?.id || !g.taken.delete(card.id)) return;
        unmarkDrawn(deckId, card.id);
        const c = this.cardsOf(this.sources(g.loaded)).find((x) => x.key === card.id);
        if (c) g.packUse.set(c.group, Math.max(0, (g.packUse.get(c.group) ?? 0) - 1));
      },
      get size() {
        return cards().on.length;
      },
      get left() {
        const drawn = drawnSet(deckId);
        return cards().on.filter((c) => !drawn.has(c.key)).length;
      },
    };
  }

  /** Content-Einträge: angehakte Pakete in Raumsprache, noch nicht gespielte zuerst. */
  private contentFor(g: RunningGame) {
    const { on, fill } = this.activeSources(g.loaded);
    const part = (sources: Source[]) => {
      const items = this.cardsOf(sources).map((c) => c.item);
      return [...shuffle(items.filter((x) => !this.usedContent.has(x.id))), ...shuffle(items.filter((x) => this.usedContent.has(x.id)))];
    };
    const list = [...part(on), ...part(fill)];
    // Wer Content abruft, verbraucht ihn – grob: die ersten 30 merken
    list.slice(0, 30).forEach((e) => this.usedContent.add(e.id));
    return list;
  }

  /** Pakete aller Spiele, die mehr als die normalen Fragen haben (Namen und Anzahl, nie der Inhalt) */
  private packChoices(): PackChoice[] {
    return allGames().filter((g) => !g.manifest.hidden || DEV).flatMap((g) => {
      const all = this.sources(g);
      if (all.every((s) => s.kind === 'normal')) return [];
      const { on } = this.activeSources(g);
      return all.map((s): PackChoice => {
        const writing = [...this.players.values()].filter((p) => p.writing === s.info.key).map((p) => p.info.id);
        return {
          key: s.info.key, game: g.manifest.id, kind: s.kind, name: s.info.name, count: s.info.count,
          left: deckStatus(`${g.manifest.id}/${this.lang}`, cardKeys(s)).left,
          on: s.pack.items.length ? on.some((x) => x.info.key === s.info.key) : this.ticked(s),
          ...(writing.length ? { writing } : {}),
        };
      });
    });
  }

  /** Der Haken regelt den Zugang: Der VIP sieht alle Pakete, sonst nur heute angehakte und die, in die man schon geschrieben hat */
  private packsFor(p: PlayerState, choices: PackChoice[]) {
    if (p.info.id === this.vipId) return choices;
    return choices.filter((c) => c.kind === 'eigen' && this.mayWrite(p, c.key));
  }

  private mayWrite(p: PlayerState, key: string) {
    return p.info.id === this.vipId || this.evening.on.includes(key) || wroteIn(key, this.author(p).by);
  }

  private author(p: PlayerState): Author {
    // ohne Kennung (privater Modus) gilt es nur, solange man im Raum bleibt
    return { by: p.device ? `d:${p.device}` : `p:${this.code}:${p.token.slice(0, 8)}`, evening: this.evening.id };
  }

  /** Es tut sich etwas. Nach einer langen Pause beginnt ein neuer Abend: Eigene Pakete sind dann nicht mehr angehakt. */
  beat() {
    const now = Date.now();
    if (this.phase === 'lobby' && now - this.evening.at > PARTY_GAP_MS) {
      this.evening = newEvening();
      this.wakeNormalPacks();
      this.touch();
    }
    this.evening.at = now;
    if (now - this.eveningSaved > 5 * 60_000) {
      this.eveningSaved = now;
      this.remember();
    }
  }

  /** Ist kein gefülltes Paket mehr angehakt, gelten wieder die normalen Fragen – auch wenn später eigene dazukommen */
  wakeNormalPacks() {
    this.evening.on = this.evening.on.filter(ownExists);
    for (const g of allGames()) {
      const all = this.sources(g);
      if (all.some((s) => s.pack.items.length && this.ticked(s))) continue;
      const keys = all.map((s) => s.info.key);
      this.settings.disabledPacks = this.settings.disabledPacks.filter((k) => !keys.includes(k));
    }
  }

  /** Paket an- oder abhaken (TV oder VIP). Mindestens eins mit Fragen bleibt an. */
  tickPack(key: string, on: boolean) {
    const loaded = this.phase === 'lobby' && !this.intro ? getGame(key.split('/')[0]) : undefined;
    const all = loaded ? this.sources(loaded) : [];
    const target = all.find((s) => s.info.key === key);
    if (!loaded || !target) return;
    const chosen = new Set(this.activeSources(loaded).on.map((s) => s.info.key));
    if (on) chosen.add(key);
    else chosen.delete(key);
    if (!all.some((s) => s.pack.items.length && chosen.has(s.info.key))) return;
    if (target.kind === 'eigen') this.tickOwn(key, on);
    const base = all.filter((s) => s.kind !== 'eigen').map((s) => s.info.key);
    this.settings.disabledPacks = [...this.settings.disabledPacks.filter((k) => !base.includes(k)), ...base.filter((k) => !chosen.has(k))];
    this.remember();
    this.touch();
  }

  private tickOwn(key: string, on: boolean) {
    this.evening.on = [...this.evening.on.filter((k) => k !== key), ...(on ? [key] : [])];
  }

  /** Nachrichten der Handys rund ums Schreiben. Fremde Fragen verlassen den Rechner dabei nie. */
  ownPack(playerId: string, msg: { t: string; gameId?: unknown; key?: unknown; itemId?: unknown; name?: unknown; item?: unknown }): object {
    const p = this.players.get(playerId);
    if (!p) return { ok: false, error: 'invalid' };
    const who = this.author(p);
    if (msg.t === 'pakete:create') {
      const res = createOwn(String(msg.gameId), this.lang, msg.name, who);
      if (res.ok) this.packWritten(res.key);
      return res;
    }
    const key = typeof msg.key === 'string' ? msg.key : '';
    if (msg.t === 'pakete:at') {
      const next = key && ownExists(key) && this.mayWrite(p, key) ? key : undefined;
      if (p.writing !== next) {
        p.writing = next;
        this.touch();
      }
      return { ok: true };
    }
    if (!ownExists(key)) return { ok: false, error: 'pack_gone' };
    if (!this.mayWrite(p, key)) return { ok: false, error: 'pack_closed' };
    if (msg.t === 'pakete:mine') return { ok: true, items: ownItems(key, who) };
    const res = msg.t === 'pakete:remove'
      ? removeOwnItem(key, String(msg.itemId), who)
      : writeOwn(key, msg.item, who, msg.itemId === undefined ? undefined : String(msg.itemId));
    if (res.ok && msg.t === 'pakete:write') this.packWritten(key);
    if (res.ok && msg.t === 'pakete:remove') this.wakeNormalPacks();
    this.touch();
    return res.ok ? { ok: true, items: ownItems(key, who) } : res;
  }

  /** Wer heute in ein Paket schreibt, will es heute auch spielen */
  private packWritten(key: string) {
    if (!this.evening.on.includes(key)) {
      this.tickOwn(key, true);
      this.remember();
    }
    this.touch();
  }

  /* ---------------- Senden ---------------- */

  touch() {
    this.lastActivity = Date.now();
    if (this.flushQueued) return;
    this.flushQueued = true;
    setImmediate(() => {
      this.flushQueued = false;
      this.flush();
    });
  }

  snapshot(): RoomSnapshot {
    return {
      code: this.code,
      lang: this.lang,
      players: [...this.players.values()].sort((a, b) => a.order - b.order).map((p) => p.info),
      vipId: this.vipId,
      phase: this.phase,
      gameId: this.game?.id ?? null,
      selectedGameId: this.selectedGameId,
      finished: !!this.game?.finished,
      finale: this.game?.finale ?? null,
      film: this.game?.film ? { startAt: this.game.film.startAt, plan: this.game.film.plan, data: this.game.film.data } : null,
      settings: this.settings,
      sound: this.hosts.size ? this.sound : null,
      joinUrl: this.joinUrl,
      dev: DEV,
      vote: this.vote,
      roll: this.roll,
      intro: this.intro,
      hearts: this.heartsByGame(),
      olympia: this.olympia,
      party: this.phase === 'lobby' ? this.party?.state(this.humans(), this.partyTv, this.partyTv ? this.partyShowAt : null) ?? null : null,
      pause: this.game && this.game.pausedAt !== null ? { at: this.game.pausedAt, shift: this.game.shift, by: this.game.pausedBy } : null,
      clockShift: this.game ? this.game.shift : 0,
      lastGameId: this.phase === 'lobby' ? this.lastGame?.info.id ?? null : null,
      feedback: this.feedback?.ask.size ? { gameId: this.feedback.gameId, kind: this.feedback.kind, ask: [...this.feedback.ask] } : null,
    };
  }

  /** Kartenstapel aller Spiele in Raumsprache: wie viele Karten sind noch nicht gezogen? */
  deckOverview() {
    return allGames().filter((g) => !g.manifest.noDeck && (!g.manifest.hidden || DEV)).flatMap((g) => {
      const keys = this.activeSources(g).on.flatMap(cardKeys);
      return keys.length ? [{ game: g.manifest.id, ...deckStatus(`${g.manifest.id}/${this.lang}`, keys) }] : [];
    });
  }

  shuffleDeck(gameId: string) {
    resetDeck(`${gameId}/${this.lang}`);
    this.touch();
  }

  hostPayload() {
    return {
      games: allGames().map((g) => ({ ...g.manifest, warning: g.warning, secretsSet: secretStatus(g.manifest.id, (g.manifest.secrets ?? []).map((x) => x.id)) })),
      packs: allGames().flatMap((g) => g.packs.map((p) => p.info)),
      decks: this.deckOverview(),
      choices: this.packChoices(),
      fragen: fragenStatus(),
      notice: this.notice,
      results: this.results,
      update: updateStatus(),
      spiele: spieleStatus(),
      boot: BOOT_ID,
      reports: reportCount(),
      daten: dataStatus(),
    };
  }

  flush() {
    const room = JSON.stringify(this.snapshot());
    const now = Date.now();
    if (this.hosts.size) {
      const host = JSON.stringify({ ...this.hostPayload(), view: this.game?.hostView ?? null });
      const msg = `{"t":"state","role":"host","now":${now},"room":${room},"host":${host}}`;
      for (const ws of this.hosts) {
        if (this.lastHostSent.get(ws) === room + host) continue;
        this.lastHostSent.set(ws, room + host);
        send(ws, msg);
      }
    }
    const choices = this.phase === 'lobby' ? this.packChoices() : [];
    for (const p of this.players.values()) {
      if (!p.sockets.size) continue;
      const body = `"room":${room},"me":${JSON.stringify(p.info)},"packs":${JSON.stringify(this.packsFor(p, choices))},"view":${JSON.stringify(p.view)},"viewVersion":${p.viewVersion}`;
      if (p.lastSent === body) continue;
      p.lastSent = body;
      const msg = `{"t":"state","role":"player","now":${now},${body}}`;
      for (const ws of p.sockets) send(ws, msg);
    }
  }

  broadcast(obj: ServerMessage) {
    const msg = JSON.stringify(obj);
    for (const ws of this.hosts) send(ws, msg);
    for (const p of this.players.values()) for (const ws of p.sockets) send(ws, msg);
  }
}

const cardKeys = ({ info, pack }: Source) => pack.items.map((item, i) => `${info.key}#${item.id ?? i}`);

function send(ws: WebSocket, msg: string) {
  if (ws.readyState === 1) ws.send(msg);
}

/* ---------------- Raumverwaltung ---------------- */

const rooms = new Map<string, Room>();
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

export function createRoom(lang: Lang): Room {
  let code = '';
  do {
    code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  } while (rooms.has(code));
  const room = new Room(code, lang);
  room.useSettings(lastSettings());
  room.wakeNormalPacks();
  rooms.set(code, room);
  room.remember();
  return room;
}

/**
 * Nach einem Neustart: Der Fernseher meldet sich mit seinem alten Code und Schlüssel –
 * dann gibt es den Raum mit genau diesem Code wieder (Einstellungen inklusive).
 */
export function restoreRoom(code: unknown, token: unknown): Room | undefined {
  if (typeof code !== 'string' || typeof token !== 'string') return undefined;
  const c = code.toUpperCase().trim();
  if (!/^[BCDFGHJKLMNPQRSTVWXZ]{4}$/.test(c) || rooms.has(c) || token.length < 8 || token.length > 64) return undefined;
  const saved = rememberedRoom(c);
  if (saved && saved.token !== token) return undefined;
  const room = new Room(c, saved?.lang === 'en' ? 'en' : 'de', token);
  room.useSettings(saved?.settings);
  // Neustart am selben Abend (z. B. Update): Haken bleiben
  if (saved?.evening && Date.now() - saved.evening.at < PARTY_GAP_MS) room.evening = saved.evening;
  room.wakeNormalPacks();
  if (saved) room.party = Party.load(c);
  if (saved?.vipOwner) room.restoreVip(saved.vipOwner);
  room.restored = true;
  rooms.set(c, room);
  room.remember();
  return room;
}

export function getRoom(code: unknown): Room | undefined {
  return typeof code === 'string' ? rooms.get(code.toUpperCase().trim()) : undefined;
}

export function allRooms() {
  return rooms;
}

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    room.tick();
    if (room.isEmpty() && now - room.lastActivity > 30 * 60_000) {
      room.stopGame('left');
      rooms.delete(code);
    }
  }
}, 10_000).unref();
