/**
 * Endbildschirm: Ablauf der Enthüllung und Statistik-Karten.
 * Server und TV rechnen mit demselben Plan, damit Handys und Knöpfe im richtigen Moment dazukommen.
 */

import type { RankingEntry } from './types';

/** Statistik-Karte eines Spielers. Texte stehen in der i18n des Spiels: card.<id>.title / .big / .text */
export interface FinaleCard {
  id: string;
  playerId: string;
  vars?: Record<string, string | number>;
}

/**
 * podium = Rangliste wird von hinten enthüllt, dann das Treppchen
 * team   = zwei Teams, kurzer Trommelwirbel
 * cards  = Sieger steht schon fest (eigene Auszählung im Spiel), es kommen nur noch die Karten
 */
export type FinaleKind = 'podium' | 'team' | 'cards';

export interface FinaleOptions {
  kind?: FinaleKind;
  cards?: FinaleCard[];
  /** true = Handys zeigen das Ergebnis sofort (z. B. weil es im Spiel schon zu sehen war) */
  known?: boolean;
  /** true = diesmal gemeinsam gegen das Spiel (z. B. Kampagne): zählt im Rückblick für niemanden als Sieg. Immer gemeinsam: "coop" im Manifest */
  coop?: boolean;
}

export interface FinaleInfo {
  kind: FinaleKind;
  cards: FinaleCard[];
  ranking: RankingEntry[];
  /** kurze Fassung ohne große Karten (Olympia) */
  fast: boolean;
  known: boolean;
  /** Beginn (Spiel-Uhr, ms) */
  startAt: number;
  /** ab wann der Sieger zu sehen ist bzw. alles steht (ms nach Beginn) */
  winnerMs: number;
  totalMs: number;
  /** VIP oder TV hat die Enthüllung übersprungen */
  skipped: boolean;
}

/** Platz = 1 + Anzahl der Spieler mit mehr Punkten (Gleichstand = gleicher Platz) */
export const placeOf = (ranking: RankingEntry[], score: number) => ranking.filter((r) => r.score > score).length + 1;

export interface PodiumGroup {
  place: number;
  score: number;
  ids: string[];
}

/** Wer steht auf dem Treppchen, wer in der Liste? Gleichstände teilen sich eine Stufe. */
export function podiumGroups(ranking: RankingEntry[]): { groups: PodiumGroup[]; rest: RankingEntry[] } {
  const sorted = [...ranking].sort((a, b) => b.score - a.score);
  const groups: PodiumGroup[] = [];
  let used = 0;
  while (used < sorted.length && groups.length < 3) {
    const score = sorted[used].score;
    const ids = sorted.filter((r) => r.score === score).map((r) => r.playerId);
    // nur die Plätze 1–3, und nie mehr als 4 Personen (außer sie teilen sich alle Platz 1)
    if (groups.length && (used >= 3 || used + ids.length > 4)) break;
    groups.push({ place: used + 1, score, ids });
    used += ids.length;
  }
  return { groups, rest: sorted.slice(used) };
}

/** Sekunden, die eine große Karte zu sehen ist (rein, lesen, raus) */
export const CARD_SEC = 4.1;

export interface FinalePlan {
  /** Spieler → Sekunde, in der er erscheint */
  shows: Record<string, number>;
  /** je Karte: ab wann groß (null = nie groß) und ab wann klein an ihrem Platz */
  cards: { big: number | null; slot: number }[];
  winnerAt: number;
  wallAt: number;
  total: number;
}

export function finalePlan(ranking: RankingEntry[], cards: FinaleCard[], kind: FinaleKind, fast: boolean): FinalePlan {
  const plan: FinalePlan = { shows: {}, cards: cards.map(() => ({ big: null, slot: 0 })), winnerAt: 0, wallAt: 0, total: 0 };
  let t = 0.5;
  const playCard = (i: number, wait: number) => {
    t += wait;
    plan.cards[i] = { big: t, slot: t + CARD_SEC - 0.2 };
    t += CARD_SEC;
  };
  /** alle Karten dieser Leute, der Reihe nach */
  const cardsOf = (ids: string[]) => (fast ? [] : ids.flatMap((id) => cards.flatMap((c, i) => (c.playerId === id ? [i] : []))));
  const show = (id: string, step: number) => {
    plan.shows[id] = t;
    const own = cardsOf([id]);
    own.forEach((i, k) => playCard(i, k ? 0 : 0.5));
    if (!own.length) t += step;
  };

  if (kind === 'podium') {
    const { groups, rest } = podiumGroups(ranking);
    const quick = Math.min(fast ? 0.12 : 0.6, (fast ? 0.7 : 3) / Math.max(1, rest.length));
    for (const r of [...rest].reverse()) show(r.playerId, quick);
    const steps = [...groups].reverse();
    for (const g of steps.slice(0, -1)) {
      g.ids.forEach((id) => (plan.shows[id] = t));
      const withCard = cardsOf(g.ids);
      withCard.forEach((i, k) => playCard(i, k ? 0 : 0.8));
      if (!withCard.length) t += fast ? 0.5 : 1.2;
    }
    t += fast ? 0.6 : 1.7; // Trommelwirbel
    plan.winnerAt = t;
    const first = groups[0]?.ids ?? [];
    first.forEach((id) => (plan.shows[id] = t));
    const winnerCards = cardsOf(first);
    winnerCards.forEach((i, k) => playCard(i, k ? 0 : 1.8));
  } else {
    if (kind === 'team') t += fast ? 0.6 : 1.7;
    plan.winnerAt = kind === 'team' ? t : 0;
    if (!fast) cards.forEach((_, i) => playCard(i, i ? 0 : kind === 'team' ? 1.8 : 0.3));
  }
  // Karten, die nie groß waren (schnelle Fassung): kurz nach dem Sieger an ihren Platz
  if (fast) plan.cards = cards.map((_, i) => ({ big: null, slot: plan.winnerAt + 0.5 + i * 0.15 }));
  plan.wallAt = Math.max(t, plan.winnerAt + (fast ? 0.5 : 1.6));
  plan.total = plan.wallAt + 0.9;
  return plan;
}

/** Kandidaten für eine Karte: je höher `value`, desto besser passt sie */
export interface CardCandidate {
  playerId: string;
  value: number;
  vars?: FinaleCard['vars'];
  /** abweichende Textfassung, z. B. für Jahreszahlen statt Prozent */
  id?: string;
}

/**
 * Zählt mit, wer was wie oft gemacht hat (add) oder wie gut es im besten Fall war (best).
 * `card()` macht daraus die Kandidaten für pickCards. Ohne Eintrag entfällt die Karte.
 */
export class CardStats {
  private counts = new Map<string, Map<string, number>>();
  private tops = new Map<string, Map<string, CardCandidate>>();

  add(kind: string, playerId: string, n = 1) {
    const m = this.counts.get(kind) ?? new Map<string, number>();
    this.counts.set(kind, m.set(playerId, (m.get(playerId) ?? 0) + n));
  }

  get(kind: string, playerId: string) {
    return this.counts.get(kind)?.get(playerId) ?? 0;
  }

  /** merkt sich je Person nur den höchsten Wert (für „am kleinsten“: negativer Wert) */
  best(kind: string, playerId: string, value: number, vars?: CardCandidate['vars'], id?: string) {
    const m = this.tops.get(kind) ?? new Map<string, CardCandidate>();
    this.tops.set(kind, m);
    if (value > (m.get(playerId)?.value ?? -Infinity)) m.set(playerId, { playerId, value, vars, id });
  }

  card(kind: string, vars: (n: number, playerId: string) => CardCandidate['vars'] = (n) => ({ n }), id = kind) {
    const top = this.tops.get(kind);
    if (top) return { id, list: [...top.values()] };
    const list = [...(this.counts.get(kind) ?? [])].filter(([, n]) => n > 0).map(([playerId, n]) => ({ playerId, value: n, vars: vars(n, playerId) }));
    return { id, list };
  }
}

/** Paare zählen, z. B. „A ist auf B reingefallen“: für die Karte zählt das häufigste Paar je Person */
export class PairStats {
  private m = new Map<string, Map<string, number>>();

  add(a: string, b: string) {
    const row = this.m.get(a) ?? new Map<string, number>();
    this.m.set(a, row.set(b, (row.get(b) ?? 0) + 1));
  }

  card(id: string, name: (playerId: string) => string) {
    const list = [...this.m].map(([playerId, row]) => {
      const [other, n] = [...row].sort((x, y) => y[1] - x[1])[0];
      return { playerId, value: n, vars: { n, name: name(other) } };
    });
    return { id, list };
  }
}

/**
 * Karten verteilen: Es gewinnt immer der höchste Wert, eine Person kann also mehrere Karten bekommen.
 * Nur bei gleichem Wert zählt, wer weniger Karten hat, danach, wer nicht auf dem Treppchen steht.
 */
export function pickCards(kinds: { id: string; list: CardCandidate[] }[], ranking: RankingEntry[], max = 4): FinaleCard[] {
  const place = new Map(ranking.map((r) => [r.playerId, placeOf(ranking, r.score)]));
  const out: FinaleCard[] = [];
  for (const k of kinds) {
    if (out.length >= max) break;
    const has = (id: string) => out.filter((c) => c.playerId === id).length;
    const hit = [...k.list]
      .sort((a, b) => b.value - a.value || has(a.playerId) - has(b.playerId) || Number((place.get(b.playerId) ?? 9) > 3) - Number((place.get(a.playerId) ?? 9) > 3))[0];
    if (!hit) continue;
    out.push({ id: hit.id ?? k.id, playerId: hit.playerId, vars: hit.vars });
  }
  return out;
}

/** Zahl in Schreibweise der Sprache, z. B. 3,21 */
export const localNumber = (n: number, lang: string, digits = 0) =>
  n.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
