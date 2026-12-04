/**
 * Chaotic Tower Defense – Spielregeln ohne Netzwerk (auch für Tests).
 * Einheiten: 1 = ein Feld. Gebäude außer der Mauer sind 2 × 2 Felder groß; Positionen sind immer die linke obere Ecke.
 * Der Weg der Monster läuft über die Eckpunkte des Rasters (eng an Kanten und Ecken) und wird danach straff gezogen.
 */

export type ZoneKind = 'slow' | 'fast' | 'dmg' | 'range' | 'nobuild';
export interface Zone { k: ZoneKind; x: number; y: number; w: number; h: number; s: number }
export type Pt = [number, number];
export interface Teleporter { i: Pt; o: Pt }
/** Asteroid: x, y, Breite, Höhe (2 × 4 oder 4 × 2) */
export type Rock = [number, number, number, number];
/** Credit-Feld (2 × 2): der erste Gegner einer Welle, der darüberläuft, bringt das Grundeinkommen × m */
export interface Coin { x: number; y: number; m: number }
/** Credit-Feld (1 × 1) zählt schon, wenn ein Gegner so nah herankommt */
export const COIN_REACH = 0.3;
export interface Price { p: number; f: number }

export const TYPES = ['L', 'P', 'K', 'R', 'A', 'Q', 'D', 'M', 'N', 'F'] as const;
/** Reihenfolge der Turmtypen in den Schuss-Daten für die Darstellung */
export const SHOT_TYPES = ['T', ...TYPES];
/** Zielverhalten eines Turms */
export const TARGETS = ['first', 'last', 'strong', 'weak', 'near'] as const;
export type Target = (typeof TARGETS)[number];
export type TowerType = 'T' | (typeof TYPES)[number];

export interface MapDef {
  w: number;
  h: number;
  start: Pt;
  core: Pt;
  cps: Pt[];
  rocks: Rock[];
  coins: Coin[];
  tps: Teleporter[];
  zones: Zone[];
  maxLimit: number;
  money: number;
  moneyF: number;
  /** Wellenfolge (4–6 Wellen), wiederholt sich mit mehr Leben */
  rotation: Slot[];
  /** Preise mit Zufallsfaktor: wall, tower, depot, blast, income, dmgUp, tDmg, tSpd, up_<Typ> */
  price: Record<string, Price>;
}

/** multi: trifft bis zu so viele Ziele gleichzeitig · flame: Flammen-Rechteck (Breite, Dauer in s), dmg = Schaden pro Sekunde darin */
export const TOWER: Record<TowerType, { dmg: number; range: number; cd: number; splash?: number; chain?: number; poison?: number; air?: 'only'; multi?: number; flame?: { wid: number; dur: number } }> = {
  T: { dmg: 3, range: 5, cd: 1.0 },
  L: { dmg: 4, range: 6, cd: 0.3 },
  P: { dmg: 10, range: 5.5, cd: 1.3, splash: 1.6 },
  K: { dmg: 10, range: 5.5, cd: 1.1, chain: 4 },
  R: { dmg: 45, range: 11, cd: 2.6 },
  A: { dmg: 30, range: 8, cd: 0.7, air: 'only' },
  Q: { dmg: 2, range: 5.5, cd: 0.9, poison: 8 },
  D: { dmg: 8, range: 6, cd: 0.8, multi: 2 },
  M: { dmg: 6, range: 5, cd: 1.0, multi: 6 },
  N: { dmg: 70, range: 2, cd: 0.8 },
  F: { dmg: 16, range: 4.5, cd: 1.6, flame: { wid: 1.6, dur: 1.2 } },
};

/** Preise mit fester Spanne statt Faktor (Grundpreis-Tabelle gilt für die übrigen) */
export const PRICE_SPAN: Record<string, [number, number]> = {
  wall: [5, 50], tower: [4, 12], depot: [10, 160],
  /** Schaden + und Angriffstempo: ein Preis für alle Türme eines Spiels (erster Kauf) */
  tDmg: [3, 10], tSpd: [3, 10],
};

const BASE_PRICE: Record<string, number> = {
  wall: 2, tower: 15, depot: 120, blast: 30, income: 50, dmgUp: 150,
  L: 20, P: 40, K: 50, R: 70, A: 40, Q: 45, D: 35, M: 55, N: 40, F: 60,
};

export interface MonsterType { hp: number; speed: number; count: number; armor?: number; air?: boolean; heal?: boolean; split?: boolean; jump?: boolean; shield?: number; boss?: boolean }
export const MONSTERS: Record<string, MonsterType> = {
  laeufer: { hp: 21, speed: 2.2, count: 12 },
  flitzer: { hp: 13, speed: 3.6, count: 12 },
  panzer: { hp: 49, speed: 1.5, count: 8, armor: 3 },
  schwarm: { hp: 7, speed: 2.4, count: 24 },
  flieger: { hp: 18, speed: 2.4, count: 10, air: true },
  heiler: { hp: 24, speed: 2.0, count: 10, heal: true },
  spalter: { hp: 28, speed: 2.0, count: 10, split: true },
  springer: { hp: 22, speed: 2.1, count: 10, jump: true },
  schild: { hp: 21, speed: 2.0, count: 10, shield: 20 },
  boss: { hp: 315, speed: 1.3, count: 3, armor: 4, boss: true },
  splitter: { hp: 8, speed: 2.6, count: 0 },
};
export const MONSTER_KEYS = Object.keys(MONSTERS);
/** Typen, aus denen die Wellenfolge einer Karte gewürfelt wird (Splitter entstehen nur aus Spaltern) */
export const POOL = ['laeufer', 'flitzer', 'panzer', 'schwarm', 'flieger', 'heiler', 'spalter', 'springer', 'schild', 'boss'];
export interface Slot { types: { t: string; n: number }[]; order: string[] }

/* ================= Zufall ================= */

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
const logFactor = (r: () => number, lo: number, hi: number) => Math.exp(Math.log(lo) + r() * (Math.log(hi) - Math.log(lo)));

/* ================= Karte erzeugen ================= */

const overlaps = (a: Pt, b: Pt, gap = 1) => Math.abs(a[0] - b[0]) < 2 + gap && Math.abs(a[1] - b[1]) < 2 + gap;

export function generateMap(seed: number): MapDef {
  const r = rng(seed);
  const ri = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const w = ri(10, 24) * 2, h = ri(8, 18) * 2;
  const placed: Pt[] = [];
  const spot = (tries = 200): Pt | null => {
    for (let k = 0; k < tries; k++) {
      const p: Pt = [ri(1, w - 3), ri(1, h - 3)];
      if (!placed.some((q) => overlaps(p, q, 2))) { placed.push(p); return p; }
    }
    return null;
  };
  // Start und Kern an gegenüberliegenden Seiten
  const horizontal = w >= h ? r() < 0.8 : r() < 0.2;
  let start: Pt, core: Pt;
  if (horizontal) { start = [0, ri(0, h - 2)]; core = [w - 2, ri(0, h - 2)]; }
  else { start = [ri(0, w - 2), 0]; core = [ri(0, w - 2), h - 2]; }
  if (r() < 0.5) [start, core] = [core, start];
  placed.push(start, core);
  const cps: Pt[] = [];
  const nCp = ri(0, 4);
  for (let k = 0; k < nCp; k++) { const p = spot(); if (p) cps.push(p); }
  const tps: Teleporter[] = [];
  const nTp = ri(0, 3);
  for (let k = 0; k < nTp; k++) { const i = spot(), o = spot(); if (i && o) tps.push({ i, o }); }
  const coins: Coin[] = [];
  const nCoin = ri(0, 2);
  for (let k = 0; k < nCoin; k++) { const p = spot(); if (p) coins.push({ x: p[0], y: p[1], m: Math.round((0.1 + r() * 1.4) * 10) / 10 }); }
  const rocks: Rock[] = [];
  const area = w * h;
  const nRock = ri(Math.round(area / 90), Math.round(area / 45));
  const hits = (a: Rock, x: number, y: number, ww: number, hh: number, gap: number) => x < a[0] + a[2] + gap && x + ww + gap > a[0] && y < a[1] + a[3] + gap && y + hh + gap > a[1];
  for (let k = 0; k < nRock * 4 && rocks.length < nRock; k++) {
    const vert = r() < 0.5, rw = vert ? 2 : 4, rh = vert ? 4 : 2;
    const x = ri(0, w - rw), y = ri(0, h - rh);
    if (placed.some((q) => hits([q[0], q[1], 2, 2], x, y, rw, rh, 1))) continue;
    if (rocks.some((q) => hits(q, x, y, rw, rh, 0))) continue;
    rocks.push([x, y, rw, rh]);
  }
  const zones: Zone[] = [];
  const kinds: ZoneKind[] = ['slow', 'fast', 'dmg', 'range', 'nobuild'];
  for (const k of kinds) {
    // Bodenfelder eher selten: meist keins oder eins je Art
    const q = r();
    const n = k === 'nobuild' ? (q < 0.6 ? 0 : 1) : q < 0.4 ? 0 : q < 0.75 ? 1 : q < 0.93 ? 2 : 3;
    for (let j = 0; j < n; j++) {
      const zw = ri(3, Math.max(4, Math.floor(w / 3))), zh = ri(3, Math.max(4, Math.floor(h / 3)));
      const s = k === 'slow' ? 0.4 + r() * 0.4 : k === 'fast' ? 1.2 + r() * 0.6 : k === 'dmg' ? 1.2 + r() * 0.8 : k === 'range' ? 1.2 + r() * 0.6 : 1;
      zones.push({ k, x: ri(0, w - zw), y: ri(0, h - zh), w: zw, h: zh, s: Math.round(s * 100) / 100 });
    }
  }
  const price: Record<string, Price> = {};
  const add = (key: string, base: number) => {
    const f = logFactor(r, 0.25, 4);
    price[key] = { p: Math.max(1, Math.round(base * f)), f: Math.round(f * 100) / 100 };
  };
  /** feste Preisspanne (Minimum–Maximum); Farbe nach der Mitte der Spanne */
  const span = (key: string, lo: number, hi: number) => {
    const p = Math.max(1, Math.round(logFactor(r, lo, hi)));
    price[key] = { p, f: Math.round((p / Math.sqrt(lo * hi)) * 100) / 100 };
  };
  for (const [key, [lo, hi]] of Object.entries(PRICE_SPAN)) span(key, lo, hi);
  for (const key of ['blast', 'income', 'dmgUp']) add(key, BASE_PRICE[key]);
  for (const t of TYPES) add('up_' + t, BASE_PRICE[t]);
  const rotation: Slot[] = [];
  const nSlots = ri(4, 6);
  for (let k = 0; k < nSlots; k++) {
    const pool = [...POOL];
    let nt = r() < 0.7 ? 1 : 2;
    const picked: string[] = [];
    for (let j = 0; j < nt; j++) picked.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    // Flieger kommen nur unter sich
    if (picked.includes('flieger')) { picked.splice(0, picked.length, 'flieger'); nt = 1; }
    const wts = picked.map(() => 0.4 + r());
    const sum = wts.reduce((a, b) => a + b, 0);
    const types = picked.map((t, j) => {
      if (t === 'boss') return { t, n: nt === 1 ? ri(2, 4) : ri(1, 3) };
      return { t, n: Math.max(2, Math.round((MONSTERS[t].count * wts[j]) / sum)) };
    });
    const order: string[] = [];
    for (const { t, n } of types) for (let j = 0; j < n; j++) order.push(t);
    for (let j = order.length - 1; j > 0; j--) { const q = Math.floor(r() * (j + 1)); [order[j], order[q]] = [order[q], order[j]]; }
    rotation.push({ types, order });
  }
  const moneyF = logFactor(r, 0.5, 2);
  const map: MapDef = { w, h, start, core, cps, rocks, coins, tps, zones, maxLimit: ri(16, 64), money: Math.round(90 * moneyF), moneyF: Math.round(moneyF * 100) / 100, price, rotation };
  // Asteroiden dürfen den Weg nicht ganz versperren
  const all = map.rocks;
  map.rocks = [];
  for (const rk of all) {
    map.rocks.push(rk);
    if (!new Board(map).route) map.rocks.pop();
  }
  return map;
}

/* ================= Wegberechnung ================= */

export interface Leg { pts: Pt[]; leg: number; jump?: boolean }

export function makeRouter(W: number, H: number, blocked: Uint8Array) {
  const bl = (c: number, r: number) => c < 0 || r < 0 || c >= W || r >= H || blocked[r * W + c] === 1;
  const hitPt = (x: number, y: number) => {
    const fx = x - Math.floor(x), fy = y - Math.floor(y), e = 1e-6;
    const onX = fx < e || fx > 1 - e, onY = fy < e || fy > 1 - e;
    if (onX && onY) {
      const X = Math.round(x), Y = Math.round(y);
      const a = bl(X - 1, Y - 1), b = bl(X, Y - 1), c = bl(X - 1, Y), d = bl(X, Y);
      return (a && d) || (b && c) || (a && b) || (c && d) || (a && c) || (b && d);
    }
    if (onX) { const X = Math.round(x), R = Math.floor(y); return bl(X - 1, R) && bl(X, R); }
    if (onY) { const Y = Math.round(y), C = Math.floor(x); return bl(C, Y - 1) && bl(C, Y); }
    return bl(Math.floor(x), Math.floor(y));
  };
  const los = (p: Pt, q: Pt) => {
    const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) * 8) + 1;
    for (let i = 1; i < n; i++) if (hitPt(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n)) return false;
    return true;
  };
  const VW = W + 1, VH = H + 1;
  const vOk = (x: number, y: number) => {
    if (x < 0 || y < 0 || x > W || y > H) return false;
    const a = bl(x - 1, y - 1), b = bl(x, y - 1), c = bl(x - 1, y), d = bl(x, y);
    if (a && b && c && d) return false;
    return !((a && d && !b && !c) || (b && c && !a && !d));
  };
  const DIRS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  const edgeOk = (x: number, y: number, dx: number, dy: number) => {
    if (dx && dy) return !bl(x + (dx < 0 ? -1 : 0), y + (dy < 0 ? -1 : 0));
    if (dx) { const c = x + (dx < 0 ? -1 : 0); return !(bl(c, y - 1) && bl(c, y)); }
    const r = y + (dy < 0 ? -1 : 0); return !(bl(x - 1, r) && bl(x, r));
  };
  /** kürzester Weg zwischen zwei Rasterpunkten, eng an Ecken; null = versperrt */
  function path(from: Pt, to: Pt): Pt[] | null {
    const N = VW * VH;
    const g = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const s = from[1] * VW + from[0], goal = to[1] * VW + to[0];
    const hx = (k: number) => { const dx = Math.abs(k % VW - to[0]), dy = Math.abs(Math.floor(k / VW) - to[1]); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };
    // kleiner Binär-Heap
    const heap: number[] = [], f: number[] = [];
    const push = (k: number, v: number) => {
      heap.push(k); f.push(v);
      let i = heap.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (f[p] <= f[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [f[p], f[i]] = [f[i], f[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0];
      const lk = heap.pop()!, lv = f.pop()!;
      if (heap.length) {
        heap[0] = lk; f[0] = lv;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1; let m = i;
          if (l < heap.length && f[l] < f[m]) m = l;
          if (r < heap.length && f[r] < f[m]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; [f[m], f[i]] = [f[i], f[m]]; i = m;
        }
      }
      return top;
    };
    g[s] = 0; push(s, hx(s));
    while (heap.length) {
      const cur = pop();
      if (closed[cur]) continue;
      if (cur === goal) break;
      closed[cur] = 1;
      const x = cur % VW, y = Math.floor(cur / VW);
      for (const [dx, dy, c] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx > W || ny > H) continue;
        const n = ny * VW + nx;
        if (closed[n] || (n !== goal && !vOk(nx, ny)) || !edgeOk(x, y, dx, dy)) continue;
        const ng = g[cur] + c;
        if (ng < g[n]) { g[n] = ng; prev[n] = cur; push(n, ng + hx(n)); }
      }
    }
    if (g[goal] === Infinity) return null;
    const raw: Pt[] = [];
    for (let k = goal; k !== -1; k = prev[k]) raw.push([k % VW, Math.floor(k / VW)]);
    raw.reverse();
    // straff ziehen
    const out: Pt[] = [raw[0]];
    let i = 0;
    while (i < raw.length - 1) {
      let j = i + 1;
      while (j + 1 < raw.length && los(raw[i], raw[j + 1])) j++;
      out.push(raw[j]);
      i = j;
    }
    return out;
  }
  return { path, los };
}

/** Teleporter: das erste Eingangsfeld, über das ein Abschnitt läuft (nur unbenutzte). */
function firstTeleport(pts: Pt[], tps: Teleporter[], used: Set<number>): { at: number; p: Pt; t: number } | null {
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 10);
    for (let i = 1; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
      for (let t = 0; t < tps.length; t++) {
        if (used.has(t)) continue;
        const [ix, iy] = tps[t].i;
        if (x > ix + 0.02 && x < ix + 1.98 && y > iy + 0.02 && y < iy + 1.98) return { at: k, p: [x, y], t };
      }
    }
  }
  return null;
}

/** ganzer Weg Start → Checkpoints → Kern mit Teleportern; null = versperrt */
export function fullRoute(map: MapDef, leg: (a: Pt, b: Pt) => Pt[] | null): Leg[] | null {
  const stops: Pt[] = [map.start, ...map.cps, map.core].map(([x, y]) => [x + 1, y + 1]);
  const legs: Leg[] = [];
  const used = new Set<number>();
  for (let k = 0; k < stops.length - 1; k++) {
    let line = leg(stops[k], stops[k + 1]);
    if (!line) return null;
    for (let guard = 0; guard < 4; guard++) {
      const hit = firstTeleport(line, map.tps, used);
      if (!hit) break;
      used.add(hit.t);
      legs.push({ pts: [...line.slice(0, hit.at), hit.p], leg: k });
      const o: Pt = [map.tps[hit.t].o[0] + 1, map.tps[hit.t].o[1] + 1];
      legs.push({ pts: [hit.p, o], leg: k, jump: true });
      line = leg(o, stops[k + 1]);
      if (!line) return null;
    }
    legs.push({ pts: line, leg: k });
  }
  return legs;
}

export const legsLength = (legs: Leg[]) => legs.reduce((s, l) => s + (l.jump ? 0 : l.pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - l.pts[i - 1][0], p[1] - l.pts[i - 1][1]) : 0), 0)), 0);

/** Weg als Folge von Punkten mit Gesamtlänge bis dorthin (Sprünge haben Länge 0) */
export interface Track { x: Float64Array; y: Float64Array; s: Float64Array; len: number; /** Weglänge bei jedem Checkpoint */ stops: number[] }
export function toTrack(legs: Leg[]): Track {
  const xs: number[] = [], ys: number[] = [], ss: number[] = [];
  let s = 0;
  const ends: number[] = [];
  for (const l of legs) {
    l.pts.forEach((p, i) => {
      if (xs.length && i === 0) return;
      if (xs.length && !l.jump) s += Math.hypot(p[0] - xs[xs.length - 1], p[1] - ys[ys.length - 1]);
      xs.push(p[0]); ys.push(p[1]); ss.push(s);
    });
    ends[l.leg] = s;
  }
  return { x: Float64Array.from(xs), y: Float64Array.from(ys), s: Float64Array.from(ss), len: s, stops: ends.slice(0, -1) };
}
export function trackAt(t: Track, s: number): Pt {
  if (s <= 0) return [t.x[0], t.y[0]];
  let lo = 0, hi = t.s.length - 1;
  if (s >= t.s[hi]) return [t.x[hi], t.y[hi]];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t.s[m] <= s) lo = m; else hi = m; }
  const d = t.s[hi] - t.s[lo];
  const k = d > 0 ? (s - t.s[lo]) / d : 1;
  return [t.x[lo] + (t.x[hi] - t.x[lo]) * k, t.y[lo] + (t.y[hi] - t.y[lo]) * k];
}

/** Flieger: gerade Linien von Halt zu Halt, Teleporter ebenso */
export function flyRoute(map: MapDef): Leg[] {
  return fullRoute(map, (a, b) => [a, b])!;
}

/* ================= Spielfeld eines Spielers ================= */

export type Kind = 'wall' | 'tower' | 'depot';
export type Pending = ({ k: 'build'; kind: Kind; x: number; y: number } | { k: 'sell'; id: number } | { k: 'blast'; x: number; y: number }) & { cost: number };
export interface Building { id: number; kind: Kind; x: number; y: number; type: TowerType; spent: number; builtAt: number; cd: number; dmgN: number; spdN: number; hits: number; dmgDone: number; target: Target; /** Blickrichtung des Geschützkopfs in Grad */ aim?: number }

/** eigene Verbesserungen je Turm: Schaden unbegrenzt (+25 % je Stufe), Tempo höchstens 5× (−12 % Abklingzeit je Stufe) */
export const DMG_STEP = 0.25;
export const SPD_STEP = 0.88;
export const SPD_MAX = 10;
/** Tempo + wird pro Kauf um diesen Faktor teurer */
export const SPD_COST_STEP = 1.3;
/** alle Monster haben so viel mehr Leben (damit in den ersten Wellen kaum Kills fallen und es ums Labyrinth geht) */
export const HP_FACTOR = 3;
/** Einkommen-Upgrade: so viel mehr pro Welle je Kauf */
export const INCOME_STEP = 10;
/** ab der 2. Minute einer Welle verdoppelt sich das Tempo der Monster jede Minute */
export const BOOST_FROM = 120;
export const WAVE_MAX = 600;
export const boostAt = (t: number) => (t < BOOST_FROM ? 1 : Math.pow(2, Math.floor((t - BOOST_FROM) / 60) + 1));
export interface Monster { id: number; type: string; s: number; hp: number; max: number; shield: number; slowUntil: number; slow: number; poisonUntil: number; poison: number; armorDown: number; jumpAt: number; split: boolean; x: number; y: number; poisonBy: number }

export const sizeOf = (k: Kind) => (k === 'wall' ? 1 : 2);

export class Board {
  map: MapDef;
  occ: Int32Array;
  blocked: Uint8Array;
  buildings = new Map<number, Building>();
  rocks: Rock[];
  nextId = 1;
  /** vorgemerkte Änderungen (während der eigenen Welle), werden am Ende übernommen */
  pending: Pending[] = [];
  wave = 0;
  waveKills = 0;
  coinsUsed = new Set<number>();
  coinGain = 0;
  route: Leg[] | null = null;
  ground: Track | null = null;
  air: Track | null = null;
  monsters: Monster[] = [];
  spawnQueue: string[] = [];
  spawnIn = 0;
  waveTime = 0;
  waveDone = true;
  lastRun = 0;
  kills = 0;
  money: number;
  limitMax = 10;
  depots = 0;
  blasts = 0;
  incomeLv = 0;
  dmgLv = 0;
  shots: [number, number, number, number, number][] = [];
  /** aktive Flammen-Rechtecke: Ursprung, Richtung, Länge, Breite, Ende, Schaden/s */
  /** für die Darstellung: Schüsse [vonX, vonY, nachX, nachY (×10), Turmtyp-Index] und Tode [x, y (×10)] seit dem letzten Abholen */
  shotLog: number[] = [];
  deathLog: number[] = [];
  flames: { bid: number; x: number; y: number; ux: number; uy: number; len: number; wid: number; until: number; dps: number; hit: Set<number> }[] = [];

  constructor(map: MapDef) {
    this.map = map;
    this.occ = new Int32Array(map.w * map.h);
    this.blocked = new Uint8Array(map.w * map.h);
    this.rocks = map.rocks.map((p) => [...p] as Rock);
    this.money = map.money;
    this.reset();
  }

  reset() {
    this.rocks = this.map.rocks.map((p) => [...p] as Rock);
    this.rebuild();
  }

  rebuild() {
    const { w } = this.map;
    this.occ.fill(0);
    this.blocked.fill(0);
    for (const [x, y, rw, rh] of this.rocks) for (let dy = 0; dy < rh; dy++) for (let dx = 0; dx < rw; dx++) { this.blocked[(y + dy) * w + x + dx] = 1; this.occ[(y + dy) * w + x + dx] = -1; }
    for (const b of this.buildings.values()) {
      const n = sizeOf(b.kind);
      for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) { this.blocked[(b.y + dy) * w + b.x + dx] = 1; this.occ[(b.y + dy) * w + b.x + dx] = b.id; }
    }
    this.computeRoute();
  }

  computeRoute() {
    const router = makeRouter(this.map.w, this.map.h, this.blocked);
    this.route = fullRoute(this.map, router.path);
    this.ground = this.route ? toTrack(this.route) : null;
    this.air = toTrack(flyRoute(this.map));
  }

  get used() { let n = 0; for (const b of this.buildings.values()) if (b.kind !== 'depot') n++; return n; }

  priceOf(key: string) {
    const pr = this.map.price[key];
    if (key === 'depot') return pr.p * (this.depots + 1);
    if (key === 'blast') return pr.p * (this.blasts + 1);
    if (key === 'income') return Math.round(pr.p * (1 + 0.5 * this.incomeLv));
    if (key === 'dmgUp') return pr.p * (this.dmgLv + 1);
    return pr.p;
  }

  /** Feld frei zum Bauen? (ohne Wegprüfung) */
  canPlace(kind: Kind, x: number, y: number): string | null {
    const { w, h } = this.map;
    const n = sizeOf(kind);
    if (x < 0 || y < 0 || x + n > w || y + n > h) return 'edge';
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) if (this.occ[(y + dy) * w + x + dx] !== 0) return 'occupied';
    const special: Pt[] = [this.map.start, this.map.core, ...this.map.tps.map((t) => t.o)];
    for (const p of special) if (x < p[0] + 2 && x + n > p[0] && y < p[1] + 2 && y + n > p[1]) return 'special';
    // Checkpoints: mindestens eins der 4 Felder muss frei bleiben
    for (const [cx, cy] of this.map.cps) {
      let free = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const X = cx + dx, Y = cy + dy;
        const mine = X >= x && X < x + n && Y >= y && Y < y + n;
        if (!mine && this.occ[Y * w + X] === 0) free++;
      }
      if (free === 0) return 'checkpoint';
    }
    for (const z of this.map.zones) if (z.k === 'nobuild' && x < z.x + z.w && x + n > z.x && y < z.y + z.h && y + n > z.y) return 'nobuild';
    return null;
  }

  build(kind: Kind, x: number, y: number, now = 0): string | null {
    const why = this.canPlace(kind, x, y);
    if (why) return why;
    const key = kind === 'wall' ? 'wall' : kind === 'tower' ? 'tower' : 'depot';
    const cost = this.priceOf(key);
    if (this.money < cost) return 'money';
    if (kind === 'depot' && this.limitMax >= this.map.maxLimit) return 'maxlimit';
    if (kind !== 'depot' && this.used >= this.limitMax) return 'limit';
    const b: Building = { id: this.nextId++, kind, x, y, type: 'T', spent: cost, builtAt: now, cd: 0, dmgN: 0, spdN: 0, hits: 0, dmgDone: 0, target: 'first' };
    this.buildings.set(b.id, b);
    this.rebuild();
    if (!this.route) { this.buildings.delete(b.id); this.rebuild(); return 'blocks'; }
    this.money -= cost;
    if (kind === 'depot') { this.depots++; this.limitMax = Math.min(this.map.maxLimit, this.limitMax + 10); }
    return null;
  }

  /** Weglänge, wenn hier gebaut würde (−1 = nicht möglich); ändert nichts */
  tryLength(kind: Kind, x: number, y: number): number {
    if (this.canPlace(kind, x, y)) return -1;
    const id = -999;
    this.buildings.set(id, { id, kind, x, y, type: 'T', spent: 0, builtAt: 0, cd: 0, dmgN: 0, spdN: 0, hits: 0, dmgDone: 0, target: 'first' });
    this.rebuild();
    const len = this.ground ? this.ground.len : -1;
    this.buildings.delete(id);
    this.rebuild();
    return len;
  }

  /** Grundturm zu einem besonderen Turm machen */
  upgrade(id: number, to?: TowerType): string | null {
    const b = this.buildings.get(id);
    if (!b || b.kind !== 'tower') return 'none';
    if (b.type !== 'T') return 'max';
    if (!to || to === 'T' || !TYPES.includes(to as any)) return 'type';
    const cost = this.priceOf('up_' + to);
    if (this.money < cost) return 'money';
    this.money -= cost;
    b.spent += cost;
    b.type = to;
    return null;
  }

  setTarget(id: number, t: string): string | null {
    const b = this.buildings.get(id);
    if (!b || b.kind !== 'tower' || !TARGETS.includes(t as Target)) return 'none';
    b.target = t as Target;
    return null;
  }

  /** aktuelle Reichweite eines Turms */
  rangeOf(b: Building) { return TOWER[b.type].range * this.zoneAt('range', b.x + 1, b.y + 1); }

  /** Preis der eigenen Turm-Verbesserung (null = nicht möglich) */
  towerUpPrice(b: Building, what: 'dmg' | 'spd'): { p: number; f: number } | null {
    if (b.kind !== 'tower') return null;
    if (what === 'dmg') { const pr = this.map.price.tDmg; return { p: pr.p * (b.dmgN + 1), f: pr.f }; }
    if (b.spdN >= SPD_MAX) return null;
    const pr = this.map.price.tSpd;
    return { p: Math.max(1, Math.round(pr.p * Math.pow(SPD_COST_STEP, b.spdN))), f: pr.f };
  }

  towerUp(id: number, what: 'dmg' | 'spd'): string | null {
    const b = this.buildings.get(id);
    if (!b) return 'none';
    const pr = this.towerUpPrice(b, what);
    if (!pr) return 'max';
    if (this.money < pr.p) return 'money';
    this.money -= pr.p;
    b.spent += pr.p;
    if (what === 'dmg') b.dmgN++; else b.spdN++;
    return null;
  }

  refund(b: Building, now: number) { return now - b.builtAt <= 10 ? b.spent : Math.floor(b.spent / 2); }

  sell(id: number, now: number): string | null {
    const b = this.buildings.get(id);
    if (!b) return 'none';
    if (b.kind === 'depot' && this.used > this.limitMax - 10) return 'inuse';
    this.money += this.refund(b, now);
    this.buildings.delete(id);
    if (b.kind === 'depot') { this.depots--; this.limitMax -= 10; }
    this.rebuild();
    return null;
  }

  blast(x: number, y: number): string | null {
    const k = this.rocks.findIndex((p) => p[0] === x && p[1] === y);
    if (k < 0) return 'none';
    const cost = this.priceOf('blast');
    if (this.money < cost) return 'money';
    this.money -= cost;
    this.blasts++;
    this.rocks.splice(k, 1);
    this.rebuild();
    return null;
  }

  buy(key: 'income' | 'dmgUp'): string | null {
    const cost = this.priceOf(key);
    if (this.money < cost) return 'money';
    this.money -= cost;
    if (key === 'income') this.incomeLv++; else this.dmgLv++;
    return null;
  }

  /** Grundeinkommen steigt von selbst mit jeder Welle; Einkommen-Upgrades kommen oben drauf */
  baseIncome() { return 15 + 3 * Math.max(0, this.wave - 1); }
  income() { return this.baseIncome() + INCOME_STEP * this.incomeLv; }

  /* ---------- Vormerken ---------- */

  clone(): Board {
    const c = new Board({ ...this.map, rocks: this.rocks.map((r) => [...r] as Rock) });
    for (const [id, b] of this.buildings) c.buildings.set(id, { ...b });
    c.nextId = this.nextId;
    c.depots = this.depots;
    c.blasts = this.blasts;
    c.limitMax = this.limitMax;
    c.rebuild();
    return c;
  }

  /** Spielfeld mit allen vorgemerkten Änderungen (Geld spielt keine Rolle) */
  planned(): Board {
    const c = this.clone();
    c.money = 1e12;
    for (const op of this.pending) {
      if (op.k === 'build') c.build(op.kind, op.x, op.y);
      else if (op.k === 'sell') c.sell(op.id, 1e12);
      else c.blast(op.x, op.y);
    }
    return c;
  }

  /** Bauen / Verkaufen / Sprengen vormerken; Kosten werden sofort zurückgelegt */
  queue(op: { k: 'build'; kind: Kind; x: number; y: number } | { k: 'sell'; id: number } | { k: 'blast'; x: number; y: number }): string | null {
    const pl = this.planned();
    if (op.k === 'build') {
      const key = op.kind === 'wall' ? 'wall' : op.kind === 'tower' ? 'tower' : 'depot';
      const cost = op.kind === 'depot' ? this.map.price.depot.p * (pl.depots + 1) : this.priceOf(key);
      if (this.money < cost) return 'money';
      const err = pl.build(op.kind, op.x, op.y);
      if (err) return err;
      this.money -= cost;
      this.pending.push({ ...op, cost });
    } else if (op.k === 'sell') {
      if (!this.buildings.has(op.id) || this.pending.some((p) => p.k === 'sell' && p.id === op.id)) return 'none';
      const err = pl.sell(op.id, 1e12);
      if (err) return err;
      this.pending.push({ ...op, cost: 0 });
    } else {
      const cost = this.map.price.blast.p * (pl.blasts + 1);
      if (this.money < cost) return 'money';
      if (!pl.rocks.some((r) => r[0] === op.x && r[1] === op.y)) return 'none';
      this.money -= cost;
      this.pending.push({ ...op, cost });
    }
    return null;
  }

  /** eine Vormerkung zurücknehmen */
  unqueue(i: number): string | null {
    const op = this.pending[i];
    if (!op) return 'none';
    const rest = this.pending.filter((_, k) => k !== i);
    this.pending = [];
    this.money += op.cost;
    // übrige neu prüfen (z. B. hing eine Mauer an diesem Verkauf)
    for (const o of rest) {
      this.money += o.cost;
      const { cost: _c, ...plain } = o;
      if (this.queue(plain as any)) { /* fällt weg, Geld ist schon zurück */ }
    }
    return null;
  }

  /** am Ende der Welle alles Vorgemerkte wirklich ausführen */
  applyPending(now: number) {
    const ops = this.pending;
    this.pending = [];
    for (const op of ops) {
      this.money += op.cost;
      if (op.k === 'build') this.build(op.kind, op.x, op.y, now);
      else if (op.k === 'sell') this.sell(op.id, now);
      else this.blast(op.x, op.y);
    }
  }

  /* ---------- Welle ---------- */

  startWave(wave: number) {
    const w = waveInfo(this.map, wave);
    this.wave = wave;
    this.waveKills = 0;
    this.coinsUsed = new Set();
    for (const b of this.buildings.values()) { b.hits = 0; b.dmgDone = 0; }
    this.coinGain = 0;
    this.spawnQueue = [...w.order];
    this.spawnIn = 0;
    this.waveTime = 0;
    this.waveDone = false;
    this.flames = [];
    this.shotLog = [];
    this.deathLog = [];
    this.monsters = [];
    this.hpMul = w.hpMul;
  }
  hpMul = 1;
  private mid = 1;
  private dealt = 0;
  /** Schaden seit dem letzten Auslesen und wo er passiert ist (für die Beobachtersicht) */
  dmgAcc = 0;
  hotSX = 0;
  hotSY = 0;

  private spawn(type: string, s = 0) {
    const t = MONSTERS[type];
    const max = Math.round(t.hp * this.hpMul);
    const m: Monster = { id: this.mid++, type, s, hp: max, max, shield: t.shield ?? 0, slowUntil: 0, slow: 1, poisonUntil: 0, poison: 0, armorDown: 0, jumpAt: 4, split: false, x: 0, y: 0, poisonBy: 0 };
    this.place(m);
    this.monsters.push(m);
  }
  private place(m: Monster) {
    const tr = MONSTERS[m.type].air ? this.air! : this.ground!;
    [m.x, m.y] = trackAt(tr, m.s);
  }

  zoneAt(k: ZoneKind, x: number, y: number) {
    let f = 1;
    // im Bauverbot wirken keine anderen Bodenfelder
    if (k !== 'nobuild' && this.map.zones.some((z) => z.k === 'nobuild' && x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h)) return 1;
    for (const z of this.map.zones) if (z.k === k && x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) f = k === 'slow' ? Math.min(f, z.s) : Math.max(f, z.s);
    return f;
  }

  /** ein Zeitschritt; liefert Anzahl Kills in diesem Schritt */
  step(dt: number): number {
    if (this.waveDone || !this.ground) return 0;
    this.waveTime += dt;
    this.shots = [];
    let kills = 0;
    // erscheinen
    this.spawnIn -= dt;
    while (this.spawnQueue.length && this.spawnIn <= 0) { this.spawn(this.spawnQueue.shift()!); this.spawnIn += 0.6; }
    // bewegen
    const t = this.waveTime;
    for (const m of this.monsters) {
      const mt = MONSTERS[m.type];
      let v = mt.speed * boostAt(t) * (t < m.slowUntil ? m.slow : 1) * this.zoneAt('slow', m.x, m.y) * this.zoneAt('fast', m.x, m.y);
      const before = m.s;
      m.s += v * dt;
      if (mt.jump && t >= m.jumpAt) { m.s += 2.5; m.jumpAt = t + 4; }
      // Checkpoint betreten: Credit-Felder werden wieder frei
      const stops = (mt.air ? this.air! : this.ground).stops;
      if (this.coinsUsed.size && stops.some((cs) => before < cs && m.s >= cs)) this.coinsUsed.clear();
      if (t < m.poisonUntil) { kills += this.hurt(m, m.poison * dt, 1); const pb = this.buildings.get(m.poisonBy); if (pb) pb.dmgDone += this.dealt; }
      this.place(m);
    }
    for (const m of this.monsters) if (MONSTERS[m.type].heal) for (const o of this.monsters) if (o !== m && Math.hypot(o.x - m.x, o.y - m.y) < 2) o.hp = Math.min(o.max, o.hp + 3 * dt);
    // Türme
    const dmgBonus = this.dmgLv;
    for (const b of this.buildings.values()) {
      if (b.kind !== 'tower') continue;
      b.cd -= dt;
      if (b.cd > 0) continue;
      const spec = TOWER[b.type];
      const cx = b.x + 1, cy = b.y + 1;
      const range = spec.range * this.zoneAt('range', cx, cy);
      const cand: [Monster, number, number][] = [];
      for (const m of this.monsters) {
        const air = !!MONSTERS[m.type].air;
        if (spec.air === 'only' && !air) continue;
        const d2 = (m.x - cx) ** 2 + (m.y - cy) ** 2;
        if (d2 > range * range) continue;
        // Zielverhalten: größter Wert gewinnt
        const v = b.target === 'last' ? -m.s : b.target === 'strong' ? m.hp + m.shield : b.target === 'weak' ? -(m.hp + m.shield) : b.target === 'near' ? -d2 : m.s;
        cand.push([m, v, d2]);
      }
      if (!cand.length) continue;
      const n = spec.multi ?? 1;
      if (n > 1) cand.sort((a, c) => c[1] - a[1]);
      else { let bi = 0; for (let i = 1; i < cand.length; i++) if (cand[i][1] > cand[bi][1]) bi = i; cand[0] = cand[bi]; }
      const target = cand[0][0];
      b.aim = Math.round((Math.atan2(target.y - cy, target.x - cx) * 180) / Math.PI);
      const ti = SHOT_TYPES.indexOf(b.type);
      const shot = (fx: number, fy: number, m: Monster) => { if (this.shotLog.length < 400) this.shotLog.push(Math.round(fx * 10), Math.round(fy * 10), Math.round(m.x * 10), Math.round(m.y * 10), ti); };
      b.cd = spec.cd * Math.pow(SPD_STEP, b.spdN);
      const dmg = (spec.dmg * (1 + DMG_STEP * b.dmgN) + dmgBonus) * this.zoneAt('dmg', cx, cy);
      const hit = (m: Monster, d: number) => { kills += this.hurt(m, d, 0); b.hits++; b.dmgDone += this.dealt; };
      if (spec.flame) {
        const dx = target.x - cx, dy = target.y - cy, dl = Math.hypot(dx, dy) || 1;
        this.flames.push({ bid: b.id, x: cx, y: cy, ux: dx / dl, uy: dy / dl, len: range, wid: spec.flame.wid, until: t + spec.flame.dur, dps: dmg, hit: new Set() });
      } else if (spec.splash) {
        shot(cx, cy, target);
        for (const m of this.monsters) if (Math.hypot(m.x - target.x, m.y - target.y) <= spec.splash) {
          hit(m, dmg);
        }
      } else if (spec.chain) {
        let cur: Monster | null = target, d = dmg, prev: Monster | null = null;
        const done = new Set<Monster>();
        for (let k = 0; k < spec.chain && cur; k++) {
          done.add(cur); shot(k === 0 ? cx : prev!.x, k === 0 ? cy : prev!.y, cur); hit(cur, d); d *= 0.8; prev = cur;
          let next: Monster | null = null, near = 3;
          for (const m of this.monsters) { if (done.has(m)) continue; const dd = Math.hypot(m.x - cur.x, m.y - cur.y); if (dd < near) { near = dd; next = m; } }
          cur = next;
        }
      } else {
        for (let i = 0; i < Math.min(n, cand.length); i++) { shot(cx, cy, cand[i][0]); hit(cand[i][0], dmg); }
        if (spec.poison) { target.poisonBy = b.id; target.poison = spec.poison * (1 + DMG_STEP * b.dmgN); target.poisonUntil = t + 3; target.armorDown = 2; }
      }
    }
    // Flammen: alle Gegner im Rechteck nehmen Schaden, solange sie drin sind
    if (this.flames.length) {
      this.flames = this.flames.filter((f) => f.until > t && this.buildings.has(f.bid));
      for (const f of this.flames) {
        const fb = this.buildings.get(f.bid)!;
        for (const m of this.monsters) {
          const px = m.x - f.x, py = m.y - f.y;
          const a = px * f.ux + py * f.uy;
          if (a < 0 || a > f.len || Math.abs(-px * f.uy + py * f.ux) > f.wid / 2) continue;
          if (!f.hit.has(m.id)) { f.hit.add(m.id); fb.hits++; }
          kills += this.hurt(m, f.dps * dt, 2);
          fb.dmgDone += this.dealt;
        }
      }
    }
    // angekommen
    // Credit-Felder: der erste Gegner, der darüberläuft, bringt Grundeinkommen × Faktor
    this.map.coins.forEach((c, i) => {
      if (this.coinsUsed.has(i) || this.occ[c.y * this.map.w + c.x] !== 0) return;
      const e = COIN_REACH;
      if (this.monsters.some((m) => m.x > c.x - e && m.x < c.x + 1 + e && m.y > c.y - e && m.y < c.y + 1 + e)) {
        this.coinsUsed.add(i);
        const g = Math.round(this.baseIncome() * c.m);
        this.money += g;
        this.coinGain += g;
      }
    });
    const len = this.ground.len, alen = this.air!.len;
    this.monsters = this.monsters.filter((m) => m.s < (MONSTERS[m.type].air ? alen : len));
    if ((!this.spawnQueue.length && !this.monsters.length) || this.waveTime >= WAVE_MAX) {
      this.waveDone = true;
      this.lastRun = Math.round(this.waveTime * 10) / 10;
      this.monsters = [];
      this.flames = [];
    }
    this.kills += kills;
    this.waveKills += kills;
    return kills;
  }

  /** Schaden; liefert Kill-Wert (0, 1 oder 10 beim Boss). Getötete Monster stehen sofort wieder auf. */
  /** how: 0 Schuss (Rüstung zählt), 1 Gift (ignoriert Rüstung und Schild), 2 Flammen (ignoriert Rüstung, Schild fängt ab) */
  private hurt(m: Monster, d: number, how: 0 | 1 | 2): number {
    const mt = MONSTERS[m.type];
    if (how === 0) d = Math.max(1, d - Math.max(0, (mt.armor ?? 0) - m.armorDown));
    if (m.shield > 0 && how !== 1) { const a = Math.min(m.shield, d); m.shield -= a; d -= a; }
    this.dealt = Math.max(0, Math.min(d, m.hp));
    this.dmgAcc += this.dealt;
    this.hotSX += m.x * this.dealt;
    this.hotSY += m.y * this.dealt;
    m.hp -= d;
    if (m.hp > 0) return 0;
    if (this.deathLog.length < 120) this.deathLog.push(Math.round(m.x * 10), Math.round(m.y * 10));
    // Wiedergeburt am selben Ort
    m.hp = m.max; m.shield = mt.shield ?? 0; m.poisonUntil = 0; m.slowUntil = 0; m.armorDown = 0;
    if (mt.split && !m.split) { m.split = true; this.spawnAt('splitter', m.s); }
    const val = mt.boss ? 10 : 1;
    this.money += val;
    return val;
  }
  private spawnAt(type: string, s: number) { this.spawn(type, s); }
}

/** Welle n (ab 1): Platz in der Folge, Runde, Typen und Lebens-Faktor.
 *  Leben steigen gleichmäßig (ohne Zinseszins) und starten etwas höher – am Anfang schwer, später holen die Türme auf. */
export function waveInfo(map: MapDef, wave: number) {
  const n = Math.max(1, wave);
  const len = map.rotation.length;
  const slot = (n - 1) % len;
  const s = map.rotation[slot];
  const hpMul = HP_FACTOR * (1.3 + 0.16 * (n - 1));
  return { slot, round: Math.floor((n - 1) / len) + 1, types: s.types, order: s.order, count: s.order.length, hpMul: Math.round(hpMul * 100) / 100 };
}

/* ================= Hilfen für die Handy-Vorschau ================= */

/** Weg für eine Liste belegter Rechtecke (Gebäude, Asteroiden, Entwürfe) */
export function routeFor(map: Pick<MapDef, 'w' | 'h' | 'start' | 'core' | 'cps' | 'tps'>, rects: Rock[]): Leg[] | null {
  const bl = new Uint8Array(map.w * map.h);
  for (const [x, y, w, h] of rects) for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    const cx = x + dx, cy = y + dy;
    if (cx >= 0 && cy >= 0 && cx < map.w && cy < map.h) bl[cy * map.w + cx] = 1;
  }
  return fullRoute(map as MapDef, makeRouter(map.w, map.h, bl).path);
}

/** Warum man hier nicht bauen kann (ohne Weg, Geld und Baulimit); null = Platz frei */
export function placeProblem(map: Pick<MapDef, 'w' | 'h' | 'start' | 'core' | 'cps' | 'tps' | 'coins' | 'zones'>, rects: Rock[], kind: Kind, x: number, y: number): string | null {
  const n = sizeOf(kind);
  if (x < 0 || y < 0 || x + n > map.w || y + n > map.h) return 'edge';
  const hit = (ax: number, ay: number, aw: number, ah: number) => x < ax + aw && x + n > ax && y < ay + ah && y + n > ay;
  if (rects.some(([ax, ay, aw, ah]) => hit(ax, ay, aw, ah))) return 'occupied';
  const special: Pt[] = [map.start, map.core, ...map.tps.map((t) => t.o)];
  if (special.some((p) => hit(p[0], p[1], 2, 2))) return 'special';
  for (const [cx, cy] of map.cps) {
    let free = 0;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const X = cx + dx, Y = cy + dy;
      const taken = (X >= x && X < x + n && Y >= y && Y < y + n) || rects.some(([ax, ay, aw, ah]) => X >= ax && X < ax + aw && Y >= ay && Y < ay + ah);
      if (!taken) free++;
    }
    if (free === 0) return 'checkpoint';
  }
  if (map.zones.some((z) => z.k === 'nobuild' && hit(z.x, z.y, z.w, z.h))) return 'nobuild';
  return null;
}
