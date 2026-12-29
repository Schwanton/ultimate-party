/** Verbindung zum UP!-Server (WebSocket) mit automatischem Wiederverbinden. */

import { useSyncExternalStore } from 'react';
import { ANIMALS, type Animal, type GameManifest, type Lang, type PackChoice, type PlayerInfo, type RoomSnapshot, type SoundLevels } from '@up/sdk';

export interface PackInfo {
  key: string;
  game: string;
  lang: string;
  id: string;
  name: string;
  count: number;
  error?: string;
}

/** Installierte Spiele und Katalog (siehe server/spiele.ts) */
export interface SpieleStatus {
  installed: {
    id: string;
    name?: Record<string, string>;
    color?: string;
    version: string;
    repo?: string;
    from?: 'katalog' | 'repo';
    error?: string;
    git?: boolean;
    failedVersion?: string;
    update?: { latest?: string; ref?: string; notes?: string[]; needsNewerUp?: boolean; checking?: boolean; checkedAt?: number; error?: string };
  }[];
  updates: number;
  catalog?: {
    id: string; repo: string; version: string; sdkVersion: number; name: Record<string, string>; description: Record<string, string>;
    author?: string; color?: string; minPlayers?: number; maxPlayers?: number; minutes?: number | string; cover?: string;
    compatible: boolean; installedVersion?: string;
  }[];
  catalogUrl: string;
  catalogFailed?: boolean;
  catalogCheckedAt?: number;
  busy?: { id: string; step: 'checking' | 'downloading' | 'installing' | 'restarting' };
  message?: { kind: 'ok' | 'error' | 'rolledBack'; key: string; vars?: Record<string, string>; at: number };
  restartNeeded?: boolean;
  /** Zugang zu privaten Repositories (nie der Schlüssel selbst) */
  github?: 'token' | 'gh' | 'none';
}

export interface FragenEntry {
  id: string;
  game: string;
  name: Record<string, string>;
  description?: Record<string, string>;
  version: string;
  langs: Partial<Record<Lang, number>>;
  installed?: string;
  update?: boolean;
}

export interface HostData {
  games: (GameManifest & { warning?: string; secretsSet?: Record<string, boolean> })[];
  packs: PackInfo[];
  /** Kartenstapel je Spiel (Raumsprache) */
  decks?: { game: string; total: number; left: number }[];
  /** Fragenpakete aller Spiele, die mehr als die normalen Fragen haben */
  choices?: PackChoice[];
  /** Katalog „Mehr Fragen“ */
  fragen?: { list: FragenEntry[]; busy?: string; error?: string };
  notice: string | null;
  results: { gameId: string; ranking: { playerId: string; score: number }[] }[];
  update?: { state: string; current: string; recent?: { version: string; notes: string[] }[]; latest?: string; changes?: { version: string; notes: string[] }[]; error?: string; git?: boolean; checking?: boolean; checkedAt?: number; checkFailed?: boolean };
  spiele?: SpieleStatus;
  /** Kennung des Server-Starts */
  boot?: string;
  /** Anzahl der Meldungen „Hier hakt was“ */
  reports?: number;
  /** Spieldaten: eingeschaltet? Wie viele Spiele sind gespeichert? */
  daten?: { on: boolean; count: number };
  view: any;
}

export interface NetState {
  status: 'connecting' | 'open' | 'closed';
  role?: 'host' | 'player';
  room?: RoomSnapshot;
  me?: PlayerInfo;
  /** Fragenpakete, die dieses Handy sehen darf */
  packs?: PackChoice[];
  view?: any;
  viewVersion?: number;
  host?: HostData;
  /** Serverzeit minus lokale Zeit */
  offset: number;
  kicked?: boolean;
}

type Listener = () => void;

class Net {
  state: NetState = { status: 'connecting', offset: 0 };
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private pending = new Map<number, (msg: any) => void>();
  private nextId = 1;
  private retry = 0;
  /** Der VIP hat die Lautstärke vom Handy aus geändert (nur am TV) */
  onSound: ((sound: SoundLevels) => void) | null = null;
  private started = false;
  /** wann die Verbindung zuletzt abgerissen ist (lokale Zeit) */
  lostAt: number | null = null;
  private serverVersion: string | null = null;
  private serverBoot: string | null = null;
  /** wird nach jedem (Wieder-)Verbinden aufgerufen */
  onOpen: (() => void) | null = null;
  /** Live-Daten eines Spiels (ctx.stream) – getrennt vom normalen Zustand, damit nicht alles neu rendert */
  streamData: unknown = null;
  private streamListeners = new Set<() => void>();
  subscribeStream = (l: () => void) => {
    this.streamListeners.add(l);
    return () => this.streamListeners.delete(l);
  };
  getStream = () => this.streamData;

  start() {
    if (this.started) return;
    this.started = true;
    this.connect();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (!this.ws || this.ws.readyState > 1) this.connect();
      else if (this.ws.readyState === 1) void this.probe(this.ws);
    });
  }

  /** Nach dem Entsperren sieht eine tote Verbindung oft noch offen aus: kurz anklopfen, sonst neu verbinden */
  private async probe(ws: WebSocket) {
    const res = await Promise.race([this.request('ping'), new Promise((r) => setTimeout(() => r(null), 2500))]);
    if (res || this.ws !== ws || ws.readyState !== 1) return;
    this.connect();
    ws.close();
  }

  private connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    this.set({ status: 'connecting' });
    ws.onopen = async () => {
      this.retry = 0;
      // Nach einem Update läuft auf dem Server eine neue Version → Seite neu laden, um die neue App zu bekommen
      try {
        const info = await (await fetch('/api/info', { cache: 'no-store' })).json();
        // … oder der Server wurde neu gestartet (z. B. nach Spiel-Updates) und hat die App neu gebaut
        if (this.serverBoot && info.boot && info.boot !== this.serverBoot) return location.reload();
        this.serverVersion = info.version ?? this.serverVersion;
        this.serverBoot = info.boot ?? this.serverBoot;
      } catch { /* egal */ }
      this.set({ status: 'open' });
      this.syncClock();
      this.onOpen?.();
    };
    ws.onmessage = (ev) => this.receive(JSON.parse(ev.data));
    ws.onclose = () => {
      if (this.ws !== ws) return;
      if (this.state.room) this.lostAt = Date.now();
      this.set({ status: 'closed' });
      this.pending.forEach((cb) => cb({ ok: false, error: 'disconnected' }));
      this.pending.clear();
      const delay = Math.min(5000, 400 * 2 ** this.retry++);
      // nicht doppelt verbinden, falls das Entsperren schon eine neue Verbindung aufgebaut hat
      setTimeout(() => { if (this.ws === ws) this.connect(); }, delay);
    };
  }

  private async syncClock() {
    const t0 = Date.now();
    const res = await this.request('ping');
    if (res?.now) this.set({ offset: res.now - (t0 + Date.now()) / 2 });
  }

  private receive(msg: any) {
    switch (msg.t) {
      case 'reply': {
        const cb = this.pending.get(msg.re);
        this.pending.delete(msg.re);
        cb?.(msg);
        return;
      }
      case 'state': {
        const { t, now, ...rest } = msg;
        this.set(rest);
        return;
      }
      case 'stream':
        this.streamData = msg.d;
        this.streamListeners.forEach((l) => l());
        return;
      case 'reload':
        location.reload();
        return;
      case 'sound':
        this.onSound?.(msg.sound);
        return;
      case 'kicked':
        this.set({ kicked: true });
        return;
    }
  }

  send(t: string, payload: object = {}) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t, ...payload }));
  }

  request(t: string, payload: object = {}): Promise<any> {
    return new Promise((resolve) => {
      if (this.ws?.readyState !== 1) return resolve({ ok: false, error: 'disconnected' });
      const id = this.nextId++;
      this.pending.set(id, resolve);
      // rid: Manche Nachrichten haben selbst ein Feld „id“ (z. B. secret)
      this.ws.send(JSON.stringify({ t, id, ...payload, rid: id }));
      setTimeout(() => {
        if (this.pending.delete(id)) resolve({ ok: false, error: 'timeout' });
      }, 10_000);
    });
  }

  set(patch: Partial<NetState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  reset() {
    this.set({ role: undefined, room: undefined, me: undefined, packs: undefined, view: undefined, host: undefined });
  }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  getState = () => this.state;
}

export const net = new Net();

/** TV-Ansicht läuft direkt am UP!-Rechner (localhost) – nur dort lassen sich Updates und Spiele installieren */
export const LOCAL_TV = typeof location !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

export function useNet(): NetState {
  return useSyncExternalStore(net.subscribe, net.getState);
}

/** Live-Daten vom Spiel-Server (ctx.stream), z. B. Positionen in Echtzeit-Spielen */
export function useStream<T = any>(): T | null {
  return useSyncExternalStore(net.subscribeStream, net.getStream) as T | null;
}

/** Gespeicherte Sitzung (pro Tab-„Slot“, damit der Entwicklermodus mehrere Handys simulieren kann). */
export function storageKey(kind: 'host' | 'player') {
  const slot = new URLSearchParams(location.search).get('slot');
  return slot ? `up:${kind}:${slot}` : `up:${kind}`;
}

export interface Session {
  code: string;
  token: string;
  /** fürs automatische Wieder-Beitreten nach einem Neustart */
  name?: string;
  avatar?: unknown;
}

export function loadSession(kind: 'host' | 'player'): Session | null {
  try {
    const raw = (new URLSearchParams(location.search).get('slot') ? sessionStorage : localStorage).getItem(storageKey(kind));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(kind: 'host' | 'player', data: Session | null) {
  try {
    const store = new URLSearchParams(location.search).get('slot') ? sessionStorage : localStorage;
    if (data) store.setItem(storageKey(kind), JSON.stringify(data));
    else store.removeItem(storageKey(kind));
  } catch {
    /* privater Modus */
  }
}

/** Zuletzt gewähltes Profilbild – bleibt auf dem Handy, damit man es nach einem Abbruch oder am nächsten Abend behält. */
export interface SavedLook {
  /** gewähltes Tier (mit Foto: Ersatz, falls Fotos im Raum ausgeschaltet sind) */
  animal?: Animal;
  /** eigenes Foto als verkleinerte Bilddatei (data:-URL) */
  photo?: string;
}

/** Zufällige Kennung dieses Handys: So behält man im Rückblick seine Siege, wenn man neu beitritt. */
export function deviceId(): string {
  try {
    let id = lookStore().getItem('up:device');
    if (!id) {
      // crypto.randomUUID gibt es nur über https, UP! läuft im WLAN über http
      id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      lookStore().setItem('up:device', id);
    }
    return id;
  } catch {
    return ''; // privater Modus: dann zählt der Name
  }
}

const lookStore = () => (new URLSearchParams(location.search).get('slot') ? sessionStorage : localStorage);

export function loadLook(): SavedLook {
  try {
    const raw = JSON.parse(lookStore().getItem('up:look') ?? '{}') ?? {};
    return {
      animal: ANIMALS.includes(raw.animal) ? raw.animal : undefined,
      photo: typeof raw.photo === 'string' && raw.photo.startsWith('data:image/') ? raw.photo : undefined,
    };
  } catch {
    return {};
  }
}

export function saveLook(look: SavedLook) {
  try {
    lookStore().setItem('up:look', JSON.stringify(look));
  } catch {
    /* privater Modus */
  }
}
