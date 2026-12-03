/**
 * Minigolf-Chaos – Ablauf: Ball-Designer → je Loch: Vorschau → Spiel → Scorekarte.
 * Modus „frei“ (Standard): jeder schießt, sobald sein Ball liegt. Modus „runden“: alle zielen, dann rollen alle gleichzeitig.
 * Wertung klassisch: wenigste Schläge gewinnen. Physik in engine.ts, Bahnen in courses.ts.
 */
import type { GameContext, GameServerModule } from '@up/sdk';
import { SETS } from './courses';
import { BALL_R, CUP_R, DT, ROLL_MAX, botShot, holeCycle, holeWalls, newBall, stepBall, type BallState, type Hole } from './engine';

export const COLORS = ['#E8364F', '#3B7BE8', '#FFC93C', '#F28C28', '#9B5DE5', '#19B5A5', '#FF7AB8', '#8BE37A', '#F4F1E8', '#00B4D8', '#B5179E', '#6B3E26', '#FFD6A5', '#7A8B99', '#2B2D9E', '#C9F04A'];
export const NP = 8, NF = 8, NS = 6, NJ = 6, NC2 = 8;
export interface Design { c: number; p: number; c2: number; f: number; s: number; j: number }

const T = { intro: 7, designer: 60, preview: 7, card: 9, holeInfo: 2.5, go: 1.5 };
const TICK = 1 / 30;
/** höchstens so viele Physik-Schritte pro Ball und Tick (falls der Server einmal hinterherhinkt) */
const MAX_STEPS = 40;

export default {
  create(ctx: GameContext) {
    const ids = ctx.players.map((p) => p.id);
    const opt = ctx.options;
    const nHoles = Number(opt.loecher) || 9;
    const setIds = nHoles === 18 ? ['freizeitpark', 'bonbon'] : [String(opt.set || 'freizeitpark')];
    const course: { set: string; idx: number; hole: Hole }[] = [];
    for (const sid of setIds) {
      const set = SETS.find((s) => s.id === sid) ?? SETS[0];
      set.holes.slice(0, nHoles === 3 ? 3 : 9).forEach((hole, idx) => course.push({ set: set.id, idx, hole }));
    }
    const countdown = Number(opt.countdown) || 15;
    const maxTurns = Number(opt.zuege) || 8;
    const free = String(opt.modus ?? 'frei') !== 'runden';

    const designs = new Map<string, Design>();
    const designDone = new Set<string>();
    let phase: 'intro' | 'designer' | 'preview' | 'aim' | 'go' | 'roll' | 'play' | 'card' | 'final' = 'intro';
    let k = -1; // aktuelles Loch
    let turn = 0;
    const pos = new Map<string, [number, number]>();
    const strokes = new Map<string, number>(); // an diesem Loch
    const card = new Map<string, number[]>(ids.map((id) => [id, []]));
    const inCup: string[] = [];
    const shots = new Map<string, { angle: number; power: number }>();
    const ready = new Set<string>();
    /** Loch-Uhr (Sekunden seit Lochbeginn), zu der jemand „Bereit“ gedrückt hat: so standen Mühlen und Tore beim Zielen */
    const readyAt = new Map<string, number>();
    let clock0 = Date.now();
    const tau = () => (Date.now() - clock0) / 1000;
    let countdownUntil = 0;
    let countdownToken = 0;
    let rollToken = 0;
    // freier Modus: Bälle, die gerade rollen, und Spieler ohne Schläge mehr
    const rolling = new Map<string, BallState & { t: number; t0: number }>();
    const finished = new Set<string>();
    let loopOn = false;
    const stats = new Map(ids.map((id) => [id, { walls: 0, splash: 0, ones: [] as number[], closest: Infinity }]));

    // Startdesign: freie Farbe nah an der Lobby-Farbe
    ids.forEach((id, i) => {
      const taken = new Set([...designs.values()].map((d) => d.c));
      let c = i % COLORS.length;
      while (taken.has(c) && taken.size < COLORS.length) c = (c + 1) % COLORS.length;
      designs.set(id, { c, p: i % NP, c2: 0, f: (i + 1) % NF, s: 0, j: 0 });
    });

    const hole = () => course[k].hole;
    const active = () => ids.filter((id) => !inCup.includes(id));
    const connected = (id: string) => ctx.player(id)?.connected !== false || ctx.player(id)?.isBot;
    const totals = () => Object.fromEntries(ids.map((id) => [id, card.get(id)!.reduce((a, b) => a + b, 0)]));
    const pars = () => course.map((c) => c.hole.par);

    function designView() {
      const ds = Object.fromEntries(designs);
      ctx.setHostView({ screen: 'designer', designs: ds, done: [...designDone], until: designUntil, ids });
      ctx.setAllPlayerViews((p) => ({ screen: 'designer', design: designs.get(p.id), taken: [...designs.entries()].filter(([o]) => o !== p.id).map(([, d]) => d.c), done: designDone.has(p.id), until: designUntil }));
    }
    let designUntil = 0;

    function startDesigner() {
      phase = 'designer';
      designUntil = Date.now() + T.designer * 1000;
      designView();
      ctx.after(T.designer, () => phase === 'designer' && nextHole());
    }

    function hostHole(extra: object = {}) {
      const c = course[k];
      ctx.setHostView({
        screen: 'hole', set: c.set, holeIdx: c.idx, holeNo: k + 1, total: course.length, par: c.hole.par, phase, turn, maxTurns,
        ids, designs: Object.fromEntries(designs), pos: Object.fromEntries(pos), strokes: Object.fromEntries(strokes),
        ready: [...ready], inCup: [...inCup], countdownUntil, clock0, free, rolling: [...rolling.keys()], finished: [...finished], ...extra,
      });
    }
    function playerHole(id: string) {
      const c = course[k];
      const base = { set: c.set, holeIdx: c.idx, holeNo: k + 1, total: course.length, par: c.hole.par, turn, maxTurns, strokes: strokes.get(id) ?? 0, design: designs.get(id), countdownUntil, clock0, free };
      if (inCup.includes(id)) return { screen: 'inCup', ...base, place: inCup.indexOf(id) + 1 };
      if (finished.has(id)) return { screen: 'out', ...base };
      if (phase === 'play') {
        if (rolling.has(id)) return { screen: 'roll', ...base, pos: pos.get(id) };
        return { screen: 'aim', ...base, pos: pos.get(id), ready: false, shot: null, others: ids.filter((o) => o !== id && !inCup.includes(o)).map((o) => pos.get(o)) };
      }
      if (phase === 'aim') return { screen: 'aim', ...base, pos: pos.get(id), ready: ready.has(id), shot: shots.get(id) ?? null, others: ids.filter((o) => o !== id && !inCup.includes(o)).map((o) => pos.get(o)) };
      return { screen: phase === 'roll' ? 'roll' : phase === 'go' ? 'go' : 'preview', ...base, pos: pos.get(id) };
    }
    const playersHole = () => ctx.setAllPlayerViews((p) => playerHole(p.id));

    function nextHole() {
      k++;
      if (k >= course.length) return final();
      phase = 'preview';
      turn = 0;
      inCup.length = 0;
      ready.clear();
      shots.clear();
      rolling.clear();
      finished.clear();
      countdownUntil = 0;
      clock0 = Date.now();
      for (const id of ids) { pos.set(id, [...hole().tee] as [number, number]); strokes.set(id, 0); }
      hostHole({ previewUntil: Date.now() + T.preview * 1000 });
      playersHole();
      ctx.after(T.preview, free ? play : aim);
    }

    /* ---------- freier Modus ---------- */
    function play() {
      phase = 'play';
      countdownUntil = 0;
      countdownToken++;
      hostHole();
      playersHole();
      for (const id of ids) botLater(id);
      // Aufpasser: wer die Verbindung verliert, hält das Loch nicht auf
      const my = k;
      const watch = () => { if (phase === 'play' && k === my) { checkFree(); ctx.after(3, watch); } };
      ctx.after(3, watch);
    }

    function botLater(id: string) {
      if (!ctx.player(id)?.isBot) return;
      const my = k;
      ctx.after(1 + Math.random() * 2.5, () => {
        if (phase !== 'play' || k !== my || rolling.has(id) || inCup.includes(id) || finished.has(id)) return;
        const [x, y] = pos.get(id)!;
        const at = tau();
        const s = botShot(hole(), x, y, at, 0.8);
        shoot(id, s.angle, s.power, at);
      });
    }

    function shoot(id: string, angle: number, power: number, at: number) {
      if (phase !== 'play' || rolling.has(id) || inCup.includes(id) || finished.has(id)) return;
      if (!Number.isFinite(angle) || !Number.isFinite(power) || power < 0.005) return;
      strokes.set(id, (strokes.get(id) ?? 0) + 1);
      // Startzeit = so standen Mühlen und Tore, als der Spieler geschossen hat (die Physik holt die kurze Verzögerung auf)
      const now = tau();
      const t = Number.isFinite(at) && at <= now && at > now - 1.5 ? at : now;
      const [x, y] = pos.get(id)!;
      rolling.set(id, Object.assign(newBall(x, y, angle, Math.min(1, power)), { t, t0: t }));
      hostHole();
      ctx.setPlayerView(id, playerHole(id));
      if (!loopOn) freeLoop();
    }

    function freeLoop() {
      loopOn = true;
      const walls = holeWalls(hole());
      const my = ++rollToken;
      let simT = tau();
      const tick = () => {
        if (my !== rollToken) { loopOn = false; return; }
        const ev: Record<string, string[]> = {};
        simT = Math.max(simT + TICK, tau());
        const ended: string[] = [];
        for (const [id, b] of rolling) {
          for (let i = 0; i < MAX_STEPS && b.t + DT <= simT && !b.done && !b.inCup && b.t - b.t0 < ROLL_MAX; i++) {
            const e: string[] = [];
            stepBall(hole(), walls, b, b.t, e);
            b.t += DT;
            if (e.length) (ev[id] ??= []).push(...e);
            if (e.includes('cup')) { inCup.push(id); if ((strokes.get(id) ?? 0) === 1) stats.get(id)!.ones.push(k); }
          }
          pos.set(id, [b.x, b.y]);
          if (b.done || b.inCup || b.t - b.t0 >= ROLL_MAX) ended.push(id);
        }
        ctx.stream({
          k, turn: 0,
          b: ids.map((id) => {
            const b = rolling.get(id);
            const [x, y] = pos.get(id)!;
            return [Math.round(x), Math.round(y), b && b.air > 0 ? 1 : 0, b ? Math.round(b.rot * 10) : 0, inCup.includes(id) ? 1 : 0, b && !ended.includes(id) ? 1 : 0];
          }),
          ev,
        });
        for (const id of ended) ballStopped(id, rolling.get(id)!);
        if (phase === 'play' && rolling.size) ctx.after(TICK, tick);
        else loopOn = false;
      };
      ctx.after(TICK, tick);
    }

    function ballStopped(id: string, b: BallState) {
      rolling.delete(id);
      const st = stats.get(id)!;
      st.walls += b.walls;
      st.splash += b.splash;
      if (b.splash) strokes.set(id, (strokes.get(id) ?? 0) + b.splash);
      if (!b.inCup) {
        const d = Math.hypot(b.x - hole().cup[0], b.y - hole().cup[1]);
        if (d > CUP_R && d < st.closest) st.closest = d;
        if ((strokes.get(id) ?? 0) >= maxTurns) finished.add(id);
      }
      hostHole();
      ctx.setPlayerView(id, playerHole(id));
      botLater(id);
      checkFree();
    }

    /** Loch vorbei, wenn alle eingelocht oder ohne Schläge sind; beim letzten Spieler läuft ein Countdown */
    function checkFree() {
      if (phase !== 'play') return;
      const left = ids.filter((id) => !inCup.includes(id) && !finished.has(id) && connected(id));
      if (left.length === 0) { if (rolling.size === 0) endHole(); return; }
      if (!countdownUntil && ids.length >= 2 && left.length === 1) {
        countdownUntil = Date.now() + countdown * 1000;
        const my = ++countdownToken;
        ctx.after(countdown, () => {
          if (my !== countdownToken || phase !== 'play') return;
          for (const id of ids) if (!inCup.includes(id)) finished.add(id);
          if (rolling.size === 0) endHole();
          else { hostHole(); playersHole(); }
        });
        hostHole();
        playersHole();
      }
    }

    function aim() {
      phase = 'aim';
      ready.clear();
      readyAt.clear();
      shots.clear();
      countdownUntil = 0;
      countdownToken++;
      hostHole();
      playersHole();
    }

    function checkReady() {
      if (phase !== 'aim') return;
      const act = active().filter(connected);
      const nReady = act.filter((id) => ready.has(id)).length;
      if (act.length === 0 || nReady >= act.length) return go();
      if (!countdownUntil && act.length >= 2 && nReady >= act.length - 1) {
        countdownUntil = Date.now() + countdown * 1000;
        const my = ++countdownToken;
        ctx.after(countdown, () => my === countdownToken && phase === 'aim' && go());
        playersHole();
      }
      hostHole();
    }

    /** Alle bereit (oder Countdown um): kurz „Achtung!“ am TV, Handys zeigen auf den Fernseher */
    function go() {
      phase = 'go';
      countdownToken++;
      const now = tau();
      for (const id of active()) if (shots.has(id) && !readyAt.has(id)) readyAt.set(id, now);
      hostHole({ goUntil: Date.now() + T.go * 1000 });
      playersHole();
      ctx.after(T.go, roll);
    }

    function roll() {
      phase = 'roll';
      countdownToken++;
      const turnNo = turn;
      const C = holeCycle(hole());
      const tR = tau();
      const balls = new Map<string, BallState & { t: number; t0: number }>();
      for (const id of active()) {
        const s = shots.get(id);
        const [x, y] = pos.get(id)!;
        if (!s || s.power < 0.02) continue;
        strokes.set(id, (strokes.get(id) ?? 0) + 1);
        // Mit beweglichen Teilen startet jeder Ball, wenn sie wieder so stehen wie beim Bereit-Drücken
        const r = readyAt.get(id) ?? tR;
        const start = C > 0 ? tR + ((((r - tR) % C) + C) % C) : tR;
        balls.set(id, Object.assign(newBall(x, y, s.angle, s.power), { t: start, t0: start }));
      }
      hostHole();
      playersHole();
      const walls = holeWalls(hole());
      const my = ++rollToken;
      // Physik-Uhr: rückt je Takt vor und holt die echte Loch-Uhr ein, falls der Server hinterherhinkt
      // (so bleiben Mühlen am TV und Bälle im Gleichschritt; im Testmodus läuft sie mit den verkürzten Takten schneller)
      let simT = tR;
      const tick = () => {
        if (my !== rollToken) return;
        const ev: Record<string, string[]> = {};
        simT = Math.max(simT + TICK, tau());
        const target = simT;
        for (const [id, b] of balls) {
          for (let i = 0; i < MAX_STEPS && b.t + DT <= target && !b.done && !b.inCup && b.t - b.t0 < ROLL_MAX; i++) {
            const e: string[] = [];
            stepBall(hole(), walls, b, b.t, e);
            b.t += DT;
            if (e.length) (ev[id] ??= []).push(...e);
            if (e.includes('cup')) { inCup.push(id); if ((strokes.get(id) ?? 0) === 1) stats.get(id)!.ones.push(k); }
          }
          pos.set(id, [b.x, b.y]);
        }
        ctx.stream({
          k, turn: turnNo,
          b: ids.map((id) => {
            const b = balls.get(id);
            const [x, y] = pos.get(id)!;
            return [Math.round(x), Math.round(y), b && b.air > 0 ? 1 : 0, b ? Math.round(b.rot * 10) : 0, inCup.includes(id) ? 1 : 0, b && !b.done && !b.inCup ? 1 : 0];
          }),
          ev,
        });
        const moving = [...balls.values()].some((b) => !b.done && !b.inCup && b.t - b.t0 < ROLL_MAX);
        if (moving) ctx.after(TICK, tick);
        else finishRoll(balls);
      };
      ctx.after(TICK, tick);
    }

    function finishRoll(balls: Map<string, BallState>) {
      rollToken++;
      for (const [id, b] of balls) {
        const st = stats.get(id)!;
        st.walls += b.walls;
        st.splash += b.splash;
        if (b.splash) strokes.set(id, (strokes.get(id) ?? 0) + b.splash);
        if (!b.inCup) {
          const d = Math.hypot(b.x - hole().cup[0], b.y - hole().cup[1]);
          if (d > CUP_R && d < st.closest) st.closest = d;
        }
      }
      turn++;
      if (active().length === 0 || turn >= maxTurns) return endHole();
      ctx.after(1.2, aim);
    }

    function endHole() {
      rollToken++;
      countdownToken++;
      rolling.clear();
      for (const id of ids) card.get(id)!.push(inCup.includes(id) ? strokes.get(id)! : 10);
      phase = 'card';
      const last = k + 1 >= course.length;
      showCard(last);
      if (!last) ctx.after(T.card, nextHole);
      else final();
    }

    function badges() {
      const b: { key: string; id: string; n?: number }[] = [];
      const one = ids.find((id) => stats.get(id)!.ones.length);
      if (one) b.push({ key: 'ace', id: one, n: stats.get(one)!.ones[0] + 1 });
      const by = (f: (s: { walls: number; splash: number; closest: number }) => number, min = 1) => {
        const best = [...ids].sort((a, c) => f(stats.get(c)!) - f(stats.get(a)!))[0];
        return best && f(stats.get(best)!) >= min ? best : null;
      };
      const w = by((s) => s.walls, 3); if (w) b.push({ key: 'walls', id: w, n: stats.get(w)!.walls });
      const s = by((st) => st.splash); if (s) b.push({ key: 'splash', id: s, n: stats.get(s)!.splash });
      const c = by((st) => (st.closest < Infinity ? -st.closest : -1e9), -1e8); if (c) b.push({ key: 'close', id: c });
      return b.slice(0, 4);
    }

    function showCard(final: boolean) {
      const tot = totals();
      const parSum = pars().slice(0, k + 1).reduce((a, b) => a + b, 0);
      const order = [...ids].sort((a, b) => tot[a] - tot[b]);
      ctx.setHostView({
        screen: 'card', final, set: course[k].set, played: k + 1, holes: course.map((c) => ({ par: c.hole.par, set: c.set })),
        rows: order.map((id) => ({ id, card: card.get(id), total: tot[id], toPar: tot[id] - parSum })), designs: Object.fromEntries(designs),
        badges: final ? badges() : [],
      });
      ctx.setAllPlayerViews((p) => ({ screen: 'card', final, total: tot[p.id], toPar: tot[p.id] - parSum, place: order.filter((o) => tot[o] < tot[p.id]).length + 1, of: ids.length, last: card.get(p.id)!.at(-1), par: course[k].hole.par, design: designs.get(p.id) }));
    }

    function final() {
      phase = 'final';
      const tot = totals();
      const parAll = pars().reduce((a, b) => a + b, 0);
      ctx.finish(ids.map((id) => ({ playerId: id, score: Math.max(0, (parAll * 2 - tot[id]) * 100) })).sort((a, b) => b.score - a.score));
    }

    return {
      start() {
        phase = 'intro';
        ctx.setHostView({ screen: 'intro', free });
        ctx.setAllPlayerViews(() => ({ screen: 'intro' }));
        ctx.after(T.intro, startDesigner);
      },
      onAction(id, a) {
        if (!a || typeof a !== 'object') return;
        if (a.type === 'design' && phase === 'designer') {
          const d = designs.get(id)!;
          const clamp = (v: unknown, n: number, cur: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < n ? (v as number) : cur);
          const c = clamp(a.c, COLORS.length, d.c);
          const takenBy = [...designs.entries()].find(([o, od]) => o !== id && od.c === c);
          designs.set(id, { c: takenBy ? d.c : c, p: clamp(a.p, NP, d.p), c2: clamp(a.c2, NC2, d.c2), f: clamp(a.f, NF, d.f), s: clamp(a.s, NS, d.s), j: clamp(a.j, NJ, d.j) });
          if (a.done === true) designDone.add(id);
          if (a.done === false) designDone.delete(id);
          if (designDone.size >= ids.filter(connected).length) { phase = 'preview'; return nextHole(); }
          designView();
          return;
        }
        if (a.type === 'shoot' && phase === 'play') { shoot(id, Number(a.angle), Number(a.power), Number(a.at)); return; }
        if ((a.type === 'aim' || a.type === 'ready') && phase === 'aim' && !inCup.includes(id)) {
          const angle = Number(a.angle), power = Number(a.power);
          if (Number.isFinite(angle) && Number.isFinite(power)) shots.set(id, { angle, power: Math.max(0, Math.min(1, power)) });
          if (a.type === 'ready') {
            if (a.on === false) { ready.delete(id); readyAt.delete(id); }
            else if (shots.has(id)) {
              ready.add(id);
              // Zeitpunkt vom Handy (so sah der Spieler Mühlen und Tore), solange er plausibel ist
              const at = Number(a.at), now = tau();
              readyAt.set(id, Number.isFinite(at) && Math.abs(at - now) < 2 ? at : now);
            }
            checkReady();
          }
        }
      },
      onPlayerRejoin(id) {
        if (phase === 'designer') designView();
        else if (k >= 0 && phase !== 'card' && phase !== 'final') ctx.setPlayerView(id, playerHole(id));
      },
      bot(id, view) {
        if (view?.screen === 'designer' && !view.done) {
          const used = new Set(view.taken as number[]);
          let c = Math.floor(Math.random() * COLORS.length);
          while (used.has(c)) c = (c + 1) % COLORS.length;
          return { type: 'design', c, p: Math.floor(Math.random() * NP), c2: Math.floor(Math.random() * NC2), f: Math.floor(Math.random() * NF), s: Math.floor(Math.random() * NS), j: Math.floor(Math.random() * NJ), done: true };
        }
        if (view?.screen === 'aim' && !view.ready && phase === 'aim') {
          const [x, y] = pos.get(id)!;
          const at = tau();
          const s = botShot(hole(), x, y, at, 0.8);
          return { type: 'ready', angle: s.angle, power: s.power, on: true, at };
        }
        return null;
      },
      dispose() { rollToken++; countdownToken++; },
    };
  },
} satisfies GameServerModule;

void BALL_R;
