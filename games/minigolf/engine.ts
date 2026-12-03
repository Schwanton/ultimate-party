/**
 * Minigolf-Chaos – Physik und Regeln (ohne Netzwerk, gleich auf Server, TV und Handy).
 * Alle Bälle rollen gleichzeitig, berühren sich aber nicht. Gleicher Schlag = gleicher Weg (kein Zufall),
 * deshalb kann das Handy die Zielhilfe mit genau dieser Physik vorausrechnen.
 */

export type Pt = [number, number];
export interface Rect { x: number; y: number; w: number; h: number }
export interface Circle { x: number; y: number; r: number }
/** Band quer zur Laufrichtung: dir 'x+' = es geht in +x-Richtung (bergab beim Hang, bergauf bei der Schanze) */
export interface Band extends Rect { dir: 'x+' | 'x-' | 'y+' | 'y-' }
export interface Mill { x: number; y: number; len: number; speed: number; phase: number }
/** Teleporter: wer in a hineinrollt, kommt bei b heraus (nur in eine Richtung). out = Austrittsrichtung (Bogenmaß), sonst bleibt die Richtung */
export interface Portal { a: Pt; b: Pt; out?: number }
/** Schiebetor: Wandstück, das zwischen Ruhelage und Ruhelage + (dx, dy) hin und her gleitet */
export interface Gate { x1: number; y1: number; x2: number; y2: number; dx: number; dy: number; period: number; phase: number }
export interface Step { x1: number; y1: number; x2: number; y2: number; /** Seite, auf die man hinunterfällt: Normale (nx, ny) */ nx: number; ny: number }
export interface Hole {
  name: { de: string; en: string };
  par: number;
  w: number;
  h: number;
  /** Umriss der Bahn (Banden) */
  poly: Pt[];
  tee: Pt;
  cup: Pt;
  walls?: [number, number, number, number][];
  rubber?: [number, number, number, number][];
  sand?: (Rect | Circle)[];
  ice?: Rect[];
  water?: (Rect | Circle)[];
  hills?: (Circle & { h: number })[];
  hangs?: Band[];
  ramps?: Band[];
  steps?: Step[];
  mills?: Mill[];
  bumpers?: Circle[];
  turbos?: Band[];
  /** Förderbänder: schieben den Ball gleichmäßig in Pfeilrichtung */
  belts?: Band[];
  portals?: Portal[];
  gates?: Gate[];
}

export const BALL_R = 10;
export const CUP_R = 14;
export const MAX_SPEED = 1150;
export const DT = 1 / 120;
const G = 950; // Stärke der Hangabtriebskraft
const HILL_H = 30; // Höhe eines Hügels (h = 1) in Bahn-Pixeln
const FR = { base: [0.55, 70], sand: [4.5, 320], ice: [0.08, 8] } as const;
const REST = 0.72;
const RUBBER = 1.05;
const JUMP_SPEED = 330;
const STOP_SPEED = 5;
/** schneller als das (px/s) über der Lochmitte → der Ball springt drüber */
export const CUP_IN = 215;
export const POWER_MIN = 0.18;
const CUP_PULL = 2200;
export const ROLL_MAX = 10;
export const PORTAL_R = 22;
export const BELT_V = 210;

const isCircle = (s: Rect | Circle): s is Circle => (s as Circle).r !== undefined;
export function inShape(s: Rect | Circle, x: number, y: number) {
  return isCircle(s) ? Math.hypot(x - s.x, y - s.y) <= s.r : x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h;
}
const ss = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Fortschritt 0..1 durch ein Band in seiner Richtung, oder -1 außerhalb */
export function bandT(b: Band, x: number, y: number) {
  if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) return -1;
  switch (b.dir) {
    case 'x+': return (x - b.x) / b.w;
    case 'x-': return (b.x + b.w - x) / b.w;
    case 'y+': return (y - b.y) / b.h;
    default: return (b.y + b.h - y) / b.h;
  }
}
export function bandDir(b: Band): Pt {
  return b.dir === 'x+' ? [1, 0] : b.dir === 'x-' ? [-1, 0] : b.dir === 'y+' ? [0, 1] : [0, -1];
}
const bandLen = (b: Band) => (b.dir[0] === 'x' ? b.w : b.h);

/** Schiebetor zur Zeit t: Strecke und Geschwindigkeit */
export function gateAt(gt: Gate, t: number): { seg: [number, number, number, number]; v: Pt } {
  const w = (2 * Math.PI) / gt.period, a = w * t + gt.phase;
  const s = (1 - Math.cos(a)) / 2, ds = (w * Math.sin(a)) / 2;
  return { seg: [gt.x1 + gt.dx * s, gt.y1 + gt.dy * s, gt.x2 + gt.dx * s, gt.y2 + gt.dy * s], v: [gt.dx * ds, gt.dy * ds] };
}

/** Mühlenflügel als Strecken zur Zeit t (Sekunden der Loch-Uhr) */
export function millBlades(m: Mill, t: number): [number, number, number, number][] {
  const a = m.phase + m.speed * t;
  const out: [number, number, number, number][] = [];
  for (let k = 0; k < 2; k++) {
    const c = Math.cos(a + (k * Math.PI) / 2), s = Math.sin(a + (k * Math.PI) / 2);
    out.push([m.x - c * m.len, m.y - s * m.len, m.x + c * m.len, m.y + s * m.len]);
  }
  return out;
}

/** Takt der beweglichen Teile: danach steht alles wieder gleich (0 = nichts bewegt sich).
 *  Mühlen mit Kreuzflügeln wiederholen sich nach einer Vierteldrehung. Mehrere Teile auf einem Loch → gleicher Takt nötig. */
export function holeCycle(h: Hole) {
  const ps = [...(h.mills ?? []).map((m) => Math.PI / 2 / Math.abs(m.speed)), ...(h.gates ?? []).map((g) => g.period)];
  return ps.length ? Math.max(...ps) : 0;
}

export function holeWalls(h: Hole): [number, number, number, number][] {
  const w: [number, number, number, number][] = [];
  for (let i = 0; i < h.poly.length; i++) {
    const a = h.poly[i], b = h.poly[(i + 1) % h.poly.length];
    w.push([a[0], a[1], b[0], b[1]]);
  }
  return w.concat(h.walls ?? []);
}

export interface BallState {
  x: number; y: number; vx: number; vy: number;
  /** in der Luft (Sprung): verbleibende Flugzeit */
  air: number;
  rot: number;
  done: boolean; // liegt still
  inCup: boolean;
  /** Startpunkt des Schlags (für Wasser) */
  sx: number; sy: number;
  splash: number; // Anzahl Wasser in diesem Schlag
  walls: number; // Bandenkontakte
  /** gerade aus diesem Teleporter gekommen (bis der Ball den Ausgang verlassen hat) */
  tp: number;
  /** gerade über dem Loch (für das Lippen-Geräusch) */
  lip: boolean;
}

export function newBall(x: number, y: number, angle: number, power: number): BallState {
  // Stärke 1 % … 100 % am Handy. Unterhalb von 18 % der alten Skala rollte der Ball kaum seine eigene Breite –
  // deshalb beginnt die Skala dort (1 % ≈ 30 px, 100 % unverändert).
  const p = power <= 0 ? 0 : POWER_MIN + (1 - POWER_MIN) * Math.min(1, power);
  const sp = MAX_SPEED * p * p * 0.85 + MAX_SPEED * p * 0.15;
  return { x, y, vx: Math.cos(angle) * sp, vy: Math.sin(angle) * sp, air: 0, rot: 0, done: sp < 1, inCup: false, sx: x, sy: y, splash: 0, walls: 0, tp: -1, lip: false };
}

function collideSeg(b: BallState, s: [number, number, number, number], rest: number, vel: Pt = [0, 0]) {
  const [x1, y1, x2, y2] = s;
  const dx = x2 - x1, dy = y2 - y1;
  const L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / L2));
  const px = x1 + dx * t, py = y1 + dy * t;
  const ex = b.x - px, ey = b.y - py;
  const d = Math.hypot(ex, ey);
  if (d >= BALL_R || d === 0) return false;
  const nx = ex / d, ny = ey / d;
  b.x = px + nx * BALL_R;
  b.y = py + ny * BALL_R;
  const rvx = b.vx - vel[0], rvy = b.vy - vel[1];
  const vn = rvx * nx + rvy * ny;
  if (vn < 0) {
    b.vx -= (1 + rest) * vn * nx;
    b.vy -= (1 + rest) * vn * ny;
    return true;
  }
  return false;
}

/** Förderband unter dem Ball: Bandgeschwindigkeit, sonst null */
function beltVel(h: Hole, x: number, y: number): Pt | null {
  for (const bl of h.belts ?? []) if (bandT(bl, x, y) >= 0) { const [dx, dy] = bandDir(bl); return [dx * BELT_V, dy * BELT_V]; }
  return null;
}

/** Ein Teilschritt. t = Loch-Uhr in Sekunden (für Mühlen und Tore). Gibt Ereignisse zurück ('wall' | 'splash' | 'cup' | 'jump' | 'bump' | 'tele') */
export function stepBall(h: Hole, walls: [number, number, number, number][], b: BallState, t: number, ev?: string[]) {
  if (b.done || b.inCup) return;
  const sp0 = Math.hypot(b.vx, b.vy);
  if (b.air > 0) {
    b.air -= DT;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.rot += (sp0 * DT) / BALL_R;
    if (b.air <= 0) { b.air = 0; b.vx *= 0.8; b.vy *= 0.8; }
    for (const s of walls) collideSeg(b, s, REST); // Banden halten auch in der Luft
    return;
  }
  // Kräfte durch Höhen
  let ax = 0, ay = 0;
  for (const hl of h.hills ?? []) {
    const dx = b.x - hl.x, dy = b.y - hl.y, d = Math.hypot(dx, dy);
    if (d >= hl.r || d === 0) continue;
    const q = 1 - (d / hl.r) ** 2; // H = h q²  → dH/dd = -4h q d / r²
    const g = (4 * hl.h * q * d) / (hl.r * hl.r);
    ax += (G * g * HILL_H * dx) / d;
    ay += (G * g * HILL_H * dy) / d;
  }
  for (const hg of h.hangs ?? []) {
    const u = bandT(hg, b.x, b.y);
    if (u < 0) continue;
    const slope = 6 * u * (1 - u) * 0.55; // sanfter Anfang und Ende, Mitte am steilsten
    const [dx, dy] = bandDir(hg);
    ax += dx * G * slope;
    ay += dy * G * slope;
  }
  for (const rp of h.ramps ?? []) {
    const u = bandT(rp, b.x, b.y);
    if (u < 0) continue;
    const slope = 0.9 * u * u; // wird zur Kante hin steiler
    const [dx, dy] = bandDir(rp);
    ax -= dx * G * slope;
    ay -= dy * G * slope;
  }
  for (const tb of h.turbos ?? []) {
    if (bandT(tb, b.x, b.y) < 0) continue;
    const [dx, dy] = bandDir(tb);
    ax += dx * 1400;
    ay += dy * 1400;
  }
  b.vx += ax * DT;
  b.vy += ay * DT;
  // Reibung (auf dem Förderband gegenüber dem Band: dort nimmt das Band den Ball mit)
  let fr: readonly [number, number] = FR.base;
  if ((h.sand ?? []).some((s) => inShape(s, b.x, b.y))) fr = FR.sand;
  else if ((h.ice ?? []).some((s) => inShape(s, b.x, b.y))) fr = FR.ice;
  const bv = beltVel(h, b.x, b.y);
  const ux = bv ? bv[0] : 0, uy = bv ? bv[1] : 0;
  let rvx = b.vx - ux, rvy = b.vy - uy;
  const rs = Math.hypot(rvx, rvy);
  if (rs > 0) {
    const ns = Math.max(0, rs * Math.exp(-fr[0] * (bv ? 3 : 1) * DT) - fr[1] * (bv ? 3 : 1) * DT);
    rvx *= ns / rs; rvy *= ns / rs;
  }
  b.vx = rvx + ux; b.vy = rvy + uy;
  let sp = Math.hypot(b.vx, b.vy);
  const ox = b.x, oy = b.y;
  b.x += b.vx * DT;
  b.y += b.vy * DT;
  b.rot += (sp * DT) / BALL_R;
  // Schanze: über die Kante?
  for (const rp of h.ramps ?? []) {
    const before = bandT(rp, ox, oy), after = bandT(rp, b.x, b.y);
    if (before >= 0.9 && after < 0) {
      const [dx, dy] = bandDir(rp);
      const fwd = b.vx * dx + b.vy * dy;
      const crossed = dx ? (dx > 0 ? b.x > rp.x + rp.w : b.x < rp.x) : dy > 0 ? b.y > rp.y + rp.h : b.y < rp.y;
      if (crossed && fwd > JUMP_SPEED * 0.5) { b.air = Math.min(0.7, 0.12 + fwd / 1500); ev?.push('jump'); }
    }
  }
  // Stufen: von unten kommt man nicht hinauf
  for (const st of h.steps ?? []) {
    const side = (b.x - st.x1) * st.nx + (b.y - st.y1) * st.ny;
    if (side < BALL_R && side > -BALL_R * 2 && (b.vx * st.nx + b.vy * st.ny) < 0) {
      if (collideSeg(b, [st.x1, st.y1, st.x2, st.y2], REST)) ev?.push('wall');
    }
  }
  for (const s of walls) if (collideSeg(b, s, REST)) { b.walls++; ev?.push('wall'); }
  for (const s of h.rubber ?? []) if (collideSeg(b, s, RUBBER)) { b.walls++; ev?.push('wall'); }
  for (const gt of h.gates ?? []) {
    const { seg, v } = gateAt(gt, t);
    if (collideSeg(b, seg, REST, v)) { b.walls++; ev?.push('wall'); }
  }
  for (const m of h.mills ?? []) {
    for (const s of millBlades(m, t)) {
      // Geschwindigkeit des Flügels an der Stelle des Balls
      const rx = b.x - m.x, ry = b.y - m.y;
      if (collideSeg(b, s, 0.6, [-m.speed * ry, m.speed * rx])) ev?.push('wall');
    }
  }
  for (const bp of h.bumpers ?? []) {
    const dx = b.x - bp.x, dy = b.y - bp.y, d = Math.hypot(dx, dy);
    if (d < bp.r + BALL_R && d > 0) {
      const nx = dx / d, ny = dy / d;
      b.x = bp.x + nx * (bp.r + BALL_R);
      b.y = bp.y + ny * (bp.r + BALL_R);
      const out = Math.max(380, Math.hypot(b.vx, b.vy) * 1.1);
      b.vx = nx * out;
      b.vy = ny * out;
      ev?.push('bump');
    }
  }
  // Teleporter
  (h.portals ?? []).forEach((pt, i) => {
    if (b.tp === i) { if (Math.hypot(b.x - pt.b[0], b.y - pt.b[1]) > PORTAL_R + BALL_R) b.tp = -1; return; }
    if (Math.hypot(b.x - pt.a[0], b.y - pt.a[1]) > PORTAL_R - 4) return;
    const s = Math.max(160, Math.hypot(b.vx, b.vy) * 0.9);
    const ang = pt.out ?? Math.atan2(b.vy, b.vx);
    b.x = pt.b[0]; b.y = pt.b[1];
    b.vx = Math.cos(ang) * s; b.vy = Math.sin(ang) * s;
    b.tp = i;
    ev?.push('tele');
  });
  // Wasser
  if ((h.water ?? []).some((s) => inShape(s, b.x, b.y))) {
    b.splash++;
    b.x = b.sx; b.y = b.sy; b.vx = 0; b.vy = 0; b.done = true;
    ev?.push('splash');
    return;
  }
  // Loch
  const cd = Math.hypot(b.x - h.cup[0], b.y - h.cup[1]);
  sp = Math.hypot(b.vx, b.vy);
  if (cd < CUP_R && cd > 0) {
    // Über dem Loch: Der Ball sackt ein und wird zur Mitte gezogen. Langsam genug → drin; zu schnell → springt
    // über das Loch hinweg und rollt mit geänderter Richtung weiter (wie beim echten Minigolf).
    if (cd < CUP_R - 5 && sp < CUP_IN) { b.inCup = true; b.x = h.cup[0]; b.y = h.cup[1]; b.vx = b.vy = 0; ev?.push('cup'); return; }
    const pull = CUP_PULL * (1 - cd / CUP_R) + 600;
    b.vx += ((h.cup[0] - b.x) / cd) * pull * DT;
    b.vy += ((h.cup[1] - b.y) / cd) * pull * DT;
    b.vx *= 1 - 1.2 * DT; b.vy *= 1 - 1.2 * DT;
    if (!b.lip) { b.lip = true; ev?.push('lip'); }
  } else if (cd < CUP_R + 4 && cd > 0) { // Lochrand gestreift: leichte Ablenkung
    b.vx += ((h.cup[0] - b.x) / cd) * 500 * DT;
    b.vy += ((h.cup[1] - b.y) / cd) * 500 * DT;
  } else b.lip = false;
  if (!bv && sp < STOP_SPEED && Math.hypot(ax, ay) < 60) { b.vx = b.vy = 0; b.done = true; }
}

/** Ganzen Schlag rechnen (für Bots und Zielhilfe). Gibt Weg-Punkte zurück. */
export function simulate(h: Hole, x: number, y: number, angle: number, power: number, t0: number, opts: { maxT?: number; trace?: boolean; stopAfterWall?: number } = {}) {
  const walls = holeWalls(h);
  const b = newBall(x, y, angle, power);
  const pts: Pt[] = [[x, y]];
  let t = 0, wallHits = 0, afterWall = -1, bounceIdx = -1;
  const maxT = opts.maxT ?? ROLL_MAX;
  while (!b.done && !b.inCup && t < maxT) {
    const ev: string[] = [];
    stepBall(h, walls, b, t0 + t, ev);
    t += DT;
    if (opts.trace && Math.round(t / DT) % 3 === 0) pts.push([b.x, b.y]);
    if (ev.includes('wall') || ev.includes('bump') || ev.includes('tele')) { wallHits++; if (afterWall < 0) { afterWall = t; bounceIdx = pts.length; } }
    if (opts.stopAfterWall != null && afterWall >= 0 && t - afterWall > opts.stopAfterWall) break;
    if (ev.includes('splash')) break;
  }
  pts.push([b.x, b.y]);
  return { ball: b, pts, wallHits, bounced: afterWall >= 0, bounceIdx };
}


function inPoly(poly: Pt[], x: number, y: number) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segDist(s: [number, number, number, number], x: number, y: number) {
  const [x1, y1, x2, y2] = s, dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L2));
  return Math.hypot(x - x1 - dx * t, y - y1 - dy * t);
}
const NAV = new WeakMap<Hole, { c: number; cols: number; d: Float32Array }>();
/** Weglänge zum Loch um Wände herum (für Bots) */
export function pathDist(h: Hole, x: number, y: number) {
  let n = NAV.get(h);
  if (!n) {
    const c = 10, cols = Math.ceil(h.w / c), rows = Math.ceil(h.h / c);
    const walls = holeWalls(h).concat((h.steps ?? []).map((s) => [s.x1, s.y1, s.x2, s.y2] as [number, number, number, number]));
    const free = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const px = i * c + c / 2, py = j * c + c / 2;
      free[j * cols + i] = inPoly(h.poly, px, py) && !(h.water ?? []).some((s) => inShape(s, px, py)) && walls.every((w) => segDist(w, px, py) > 6) ? 1 : 0;
    }
    const d = new Float32Array(cols * rows).fill(1e9);
    const start = Math.floor(h.cup[1] / c) * cols + Math.floor(h.cup[0] / c);
    d[start] = 0;
    const q = [start];
    for (let k = 0; k < q.length; k++) {
      const cur = q[k], ci = cur % cols, cj = (cur / cols) | 0;
      for (const [di, dj, w] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]]) {
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const nx = nj * cols + ni;
        if (!free[nx] || d[nx] <= d[cur] + w * c) continue;
        d[nx] = d[cur] + w * c;
        q.push(nx);
      }
    }
    n = { c, cols, d };
    NAV.set(h, n);
  }
  const i = Math.floor(x / n.c), j = Math.floor(y / n.c);
  const v = n.d[j * n.cols + i];
  return v === undefined || v >= 1e9 ? Math.hypot(x - h.cup[0], y - h.cup[1]) * 3 : v;
}

/** Bester Schlag für einen Bot (Suche über Richtungen und Stärken), mit kleinem Fehler */
export function botShot(h: Hole, x: number, y: number, t0: number, skill = 0.85) {
  let best = { a: 0, p: 0.5, cost: Infinity };
  const dirs = 40, pows = [0.2, 0.3, 0.4, 0.5, 0.62, 0.75, 0.9];
  const direct = Math.atan2(h.cup[1] - y, h.cup[0] - x);
  for (let i = 0; i < dirs; i++) {
    const a = direct + (i / dirs) * Math.PI * 2;
    for (const p of pows) {
      const r = simulate(h, x, y, a, p, t0, { maxT: 7 });
      const cost = r.ball.inCup ? 0 : r.ball.splash ? 9999 : pathDist(h, r.ball.x, r.ball.y);
      if (cost < best.cost) best = { a, p, cost };
    }
  }
  const err = (1 - skill) * 0.5;
  return { angle: best.a + (Math.random() - 0.5) * err, power: Math.max(0.05, Math.min(1, best.p * (1 + (Math.random() - 0.5) * err * 2))) };
}

/** Bildschirm-Versatz durch Hänge (tiefere Ebene liegt etwas weiter unten) */
export function hangOffset(h: Hole, x: number, y: number) {
  let off = 0;
  for (const hg of h.hangs ?? []) {
    const D = bandLen(hg) * 0.2;
    if (hg.dir === 'x+') off += D * ss((x - hg.x) / hg.w);
    else if (hg.dir === 'x-') off += D * ss((hg.x + hg.w - x) / hg.w);
    else if (hg.dir === 'y+') off += D * ss((y - hg.y) / hg.h);
    else off -= D * ss((hg.y + hg.h - y) / hg.h);
  }
  return off;
}
