/** Wollkenkratzer: Spielregeln ohne Netzwerk (auch für Tests). */

export const SHEEP = 5;
export const FIELDS = 16;
export const TIP_VALUES = [5, 3, 2];
export const BET_VALUES = [8, 5, 3, 2, 1];
export const START_MONEY = 3;

export type TileKind = 'klee' | 'matsch';
export interface Tile { owner: string; field: number; kind: TileKind }
export interface Tip { sheep: number; value: number }
export interface Card { owner: string; sheep: number }
export interface Person { id: string; money: number; tips: Tip[]; bells: number; hand: number[] }

export interface State {
  /** Feld → Stapel von unten nach oben; Felder über FIELDS liegen im Stall */
  stacks: Record<number, number[]>;
  tiles: Tile[];
  /** Augenzahl je Schaf in dieser Etappe, null = noch dran */
  rolled: (number | null)[];
  /** wie viele Etappentipps je Schaf schon weg sind */
  taken: number[];
  people: Person[];
  win: Card[];
  lose: Card[];
  /** Reihenfolge, in der die Schafe zu Beginn auf die Strecke kommen */
  order: number[];
}

type Rnd = () => number;

export function createState(ids: string[], rnd: Rnd = Math.random): State {
  const stacks: State['stacks'] = {};
  const order = [...Array(SHEEP).keys()];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (const s of order) (stacks[1 + Math.floor(rnd() * 3)] ??= []).push(s);
  return {
    stacks, tiles: [], rolled: Array(SHEEP).fill(null), taken: Array(SHEEP).fill(0),
    people: ids.map((id) => ({ id, money: START_MONEY, tips: [], bells: 0, hand: [...Array(SHEEP).keys()] })),
    win: [], lose: [], order,
  };
}

export const person = (s: State, id: string) => s.people.find((p) => p.id === id)!;

export function fieldOf(s: State, sheep: number): number {
  for (const [f, st] of Object.entries(s.stacks)) if (st.includes(sheep)) return Number(f);
  throw new Error(`Schaf ${sheep} fehlt`);
}

/** Schafe vom Führenden bis zum Letzten */
export function ranking(s: State): number[] {
  return Object.keys(s.stacks).map(Number).sort((a, b) => b - a).flatMap((f) => [...s.stacks[f]].reverse());
}

/** Welche Schafe dürfen noch laufen? */
export const waiting = (s: State) => s.rolled.flatMap((r, i) => (r === null ? [i] : []));

/** Das Schaf und alle, die auf ihm stehen (von unten nach oben) */
export function groupOf(s: State, sheep: number): number[] {
  const st = s.stacks[fieldOf(s, sheep)];
  return st.slice(st.indexOf(sheep));
}

/** Schaf läuft samt allen, die auf ihm stehen. Liefert das Feld-Plättchen, auf das es trifft (noch nicht ausgeführt). */
export function walk(s: State, sheep: number, steps: number): Tile | null {
  const from = fieldOf(s, sheep);
  const group = lift(s, from, sheep);
  const to = from + steps;
  (s.stacks[to] ??= []).push(...group);
  s.rolled[sheep] = steps;
  return s.tiles.find((t) => t.field === to) ?? null;
}

/** Klee: ein Feld weiter und oben drauf. Matsch: ein Feld zurück und unten drunter. Besitzer bekommt 1. */
export function applyTile(s: State, tile: Tile) {
  const group = s.stacks[tile.field];
  delete s.stacks[tile.field];
  person(s, tile.owner).money += 1;
  const to = tile.field + (tile.kind === 'klee' ? 1 : -1);
  const there = s.stacks[to] ?? [];
  s.stacks[to] = tile.kind === 'klee' ? [...there, ...group] : [...group, ...there];
}

function lift(s: State, field: number, sheep: number): number[] {
  const st = s.stacks[field];
  const group = st.splice(st.indexOf(sheep));
  if (!st.length) delete s.stacks[field];
  return group;
}

export const finished = (s: State) => Object.keys(s.stacks).some((f) => Number(f) > FIELDS);

/** Freie Felder für das eigene Plättchen: nicht Feld 1, kein Schaf, kein Plättchen, kein Plättchen daneben */
export function tileFields(s: State, owner: string): number[] {
  const others = s.tiles.filter((t) => t.owner !== owner);
  const out: number[] = [];
  for (let f = 2; f <= FIELDS; f++) {
    if (!s.stacks[f] && !others.some((t) => Math.abs(t.field - f) <= 1)) out.push(f);
  }
  return out;
}

export function placeTile(s: State, owner: string, field: number, kind: TileKind): boolean {
  if ((kind !== 'klee' && kind !== 'matsch') || !tileFields(s, owner).includes(field)) return false;
  s.tiles = [...s.tiles.filter((t) => t.owner !== owner), { owner, field, kind }];
  return true;
}

export function takeTip(s: State, id: string, sheep: number): Tip | null {
  const value = TIP_VALUES[s.taken[sheep]];
  if (!value) return null;
  s.taken[sheep]++;
  const tip = { sheep, value };
  person(s, id).tips.push(tip);
  return tip;
}

/** Rennwette: jede der fünf Karten nur einmal, entweder auf Sieger oder auf Letzten */
export function placeBet(s: State, id: string, sheep: number, on: 'win' | 'lose'): boolean {
  const p = person(s, id);
  if ((on !== 'win' && on !== 'lose') || !p.hand.includes(sheep)) return false;
  p.hand = p.hand.filter((x) => x !== sheep);
  s[on].push({ owner: id, sheep });
  return true;
}

export interface LegRow { id: string; tips: (Tip & { gain: number })[]; bells: number; before: number; after: number }

/** Etappe abrechnen und Etappentipps, Glockentaler und Plättchen zurücklegen */
export function scoreLeg(s: State): { first: number; second: number; rows: LegRow[] } {
  const [first, second] = ranking(s);
  const rows = s.people.map((p) => {
    const tips = p.tips.map((t) => ({ ...t, gain: t.sheep === first ? t.value : t.sheep === second ? 1 : -1 }));
    const before = p.money;
    p.money = Math.max(0, before + p.bells + tips.reduce((a, t) => a + t.gain, 0));
    const row = { id: p.id, tips, bells: p.bells, before, after: p.money };
    p.tips = [];
    p.bells = 0;
    return row;
  });
  s.rolled = Array(SHEEP).fill(null);
  s.taken = Array(SHEEP).fill(0);
  s.tiles = [];
  return { first, second, rows };
}

export interface BetRow extends Card { gain: number }

/** Rennwetten in der Reihenfolge der Abgabe auswerten: 8, 5, 3, 2, dann je 1; falsch kostet 1 */
export function scoreBets(s: State, on: 'win' | 'lose'): { sheep: number; rows: BetRow[] } {
  const sheep = on === 'win' ? ranking(s)[0] : ranking(s).at(-1)!;
  let right = 0;
  const rows = s[on].map((c) => {
    const gain = c.sheep === sheep ? BET_VALUES[Math.min(right++, BET_VALUES.length - 1)] : -1;
    const p = person(s, c.owner);
    p.money = Math.max(0, p.money + gain);
    return { ...c, gain };
  });
  return { sheep, rows };
}
