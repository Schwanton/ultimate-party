/**
 * Rückblick: der gemeinsame Stand über alle Spiele einer Party.
 * Eine Party beginnt mit dem ersten beendeten Spiel und endet mit „Party beenden“ oder nach langer Pause.
 */

import type { Avatar } from './types';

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
  /** Personen auf Platz 1 */
  winners: string[];
}

export interface PartyState {
  /** nach dem Gesamtstand sortiert */
  people: PartyPerson[];
  games: PartyGame[];
  /** mit „Party beenden“ abgeschlossen: Endstand, das nächste Spiel beginnt eine neue Party */
  ended: boolean;
  /** Spieler-ID → Person */
  persons: Record<string, string>;
  /** Fernseher zeigt den Rückblick; by = Spieler, der ihn vom Handy aus zeigt (null = am Fernseher geöffnet) */
  tv: { by: string | null } | null;
}

/** Wer führt? Leer, solange niemand gewonnen hat. */
export const partyLeaders = (party: PartyState) => party.people.filter((p) => p.place === 1 && p.wins > 0);
