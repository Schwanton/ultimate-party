/**
 * Rückblick: der gemeinsame Stand über alle Spiele einer Party.
 * Eine Party beginnt mit dem ersten beendeten Spiel und endet mit „Party beenden“ oder nach langer Pause.
 */

import type { Stroke } from './draw';
import { CARD_SEC } from './finale';
import type { Avatar } from './types';

/**
 * Andenken, die ein Spiel für die Galerie abgibt (GameServer.souvenirs): gemalte Bilder und die besten Antworten.
 * by und hearts sind Spieler-IDs.
 */
export type Souvenir =
  | { kind: 'pic'; by: string; text: string; strokes: Stroke[]; hearts?: string[]; /** z. B. lustigster falscher Titel */ sub?: { text: string; by: string } }
  | { kind: 'quote'; by: string; text: string; prompt?: string; hearts?: string[]; /** so viele sind darauf reingefallen */ fooled?: number };

export interface PartyPerson {
  id: string;
  name: string;
  avatar: Avatar;
  color: string;
  /** Platz im Gesamtstand (Gleichstand = gleicher Platz) */
  place: number;
  wins: number;
  second: number;
  third: number;
  played: number;
  /** so oft Olympia gewonnen */
  olympia: number;
  /** gerade im Raum? */
  here: boolean;
}

export interface PartyGame {
  gameId: string;
  /** Spielende (Serverzeit) */
  at: number;
  /** gemeinsam gegen das Spiel: niemand gewinnt allein */
  coop: boolean;
  /** Person → Platz */
  places: Record<string, number>;
}

/** Bild oder Antwort in der Galerie. Bilder liegen unter /party-bild/<raum>/<id>.svg */
export interface PartyItem {
  id: string;
  gameId: string;
  at: number;
  kind: 'pic' | 'quote';
  /** Person */
  by: string;
  text: string;
  prompt?: string;
  sub?: { text: string; by: string };
  fooled?: number;
  /** wer ein Herz gegeben hat */
  hearts: string[];
}

/** Statistik-Karte aus einem Spiel (Texte in der i18n des Spiels) */
export interface PartyCard {
  gameId: string;
  id: string;
  person: string;
  vars?: Record<string, string | number>;
}

export type PartyTitleId = 'serie' | 'allrounder' | 'zweiter' | 'comeback' | 'hofmaler' | 'sammler' | 'gegner';

/** Titel, die erst über mehrere Spiele entstehen (Texte: party.card.<id>.*) */
export interface PartyTitle {
  id: PartyTitleId;
  person: string;
  n: number;
  /** zweite Person (Lieblingsgegner) */
  other?: string;
  /** Spiele vor und nach dem Comeback */
  games?: [string, string];
}

export const PARTY_VIEWS = ['stand', 'gallery', 'moments'] as const;
export type PartyView = (typeof PARTY_VIEWS)[number];

export interface PartyTv {
  /** Spieler, der den Rückblick vom Handy aus zeigt (null = am Fernseher bedient) */
  by: string | null;
  view: PartyView;
  /** groß gezeigter Eintrag der Galerie */
  item: string | null;
  /** Galerie nur von dieser Person oder diesem Spiel */
  filter: string | null;
}

export interface PartyState {
  /** nach dem Gesamtstand sortiert */
  people: PartyPerson[];
  games: PartyGame[];
  /** beliebteste zuerst */
  items: PartyItem[];
  cards: PartyCard[];
  titles: PartyTitle[];
  /** mit „Party beenden“ abgeschlossen: Endstand, das nächste Spiel beginnt eine neue Party */
  ended: boolean;
  /** Spieler-ID → Person */
  persons: Record<string, string>;
  /** Fernseher zeigt den Rückblick */
  tv: PartyTv | null;
  /** Show am Ende: Beginn (Serverzeit) */
  showAt: number | null;
}

/** Wer führt? Leer, solange niemand gewonnen hat. */
export const partyLeaders = (party: PartyState) => party.people.filter((p) => p.place === 1 && p.wins > 0);

export const partyWinners = (g: PartyGame) => (g.coop ? [] : Object.keys(g.places).filter((id) => g.places[id] === 1));

/** Bild der Party: das Bild mit den meisten Herzen (ohne Herzen gibt es keins) */
export const partyBestPic = (party: PartyState) => party.items.find((i) => i.kind === 'pic' && i.hearts.length > 0);

/* ---------------- Show am Ende der Party ---------------- */

const PARADE_MAX = 10;
const PARADE_SEC = 1;
const TITLES_MAX = 6;

export interface PartyShowPlan {
  /** Beginn der Abschnitte in Sekunden (null = entfällt) */
  parade: number | null;
  pics: PartyItem[];
  best: number | null;
  titlesAt: number | null;
  titles: PartyTitle[];
  podium: number | null;
  /** der Sieger steht fest */
  winner: number | null;
  total: number;
}

/** Ablauf der Show: Zahlen, Bilder, Bild der Party, Titel, Treppchen */
export function partyShowPlan(party: PartyState): PartyShowPlan {
  let t = 6;
  const part = (on: boolean, sec: number) => {
    if (!on) return null;
    const at = t;
    t += sec;
    return at;
  };
  // das beliebteste Bild kommt zuletzt
  const pics = party.items.filter((i) => i.kind === 'pic').slice(0, PARADE_MAX).reverse();
  const parade = part(pics.length > 1, pics.length * PARADE_SEC + 2);
  const best = part(!!partyBestPic(party), 6);
  const titles = party.titles.slice(0, TITLES_MAX);
  const titlesAt = part(titles.length > 0, titles.length * CARD_SEC);
  const podium = part(partyLeaders(party).length > 0, 14);
  return { parade, pics, best, titlesAt, titles, podium, winner: podium === null ? null : podium + 5, total: t };
}

/** Zeitpunkt, zu dem ein Bild in der Bilderparade erscheint (Sekunden nach deren Beginn) */
export const paradeSec = (i: number) => i * PARADE_SEC;
