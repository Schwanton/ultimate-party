import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ControllerViewProps, GameClientModule, HostViewProps, Translate } from '@up/sdk';
import { FinaleCards, Avatar, Confetti, HostHeader, PhoneWait, sfx, useServerNow, vibrate } from '@up/ui';
import texts from './erzaehler.json';
import { FILM_SOUNDS, drawFilm } from './filmbild';
import { STEP, fallAt, floor2, heatAt, multAt } from './curve';
import { allBusted, arrivalAt, flowFraction, tallyAt, totalAt, type TallyData, type TallyRound } from './tally';

const PINK = '#FF4F7B';
const PINK_D = '#B8274E';

const fmt = (m: number, lang: string) => `${floor2(m).toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`;
const multColor = (m: number) => (m < 1 ? '#FF8A8E' : m < 1.5 ? '#FFFFFF' : m < 3 ? '#FFD447' : m < 8 ? '#FF9F43' : '#FF4F7B');
const FALL = '#FF3B4E';
/** Zahlenformat (wird beim Rendern aus der Raumsprache gesetzt) */
let LOCALE = 'de-DE';
/** Farbe zwischen a und b mischen (f = 0…1) */
function mix(a: string, b: string, f: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * f)).join(',')})`;
}

/** Risiko-Farbe: 0 = grün … 1 = rot */
const HEAT_STOPS = ['#3DDC84', '#FFD447', '#FF9F43', '#FF3B4E'];
/** Dieselben Stufen ganz dunkel: Hintergrund des Spielbildschirms */
const HEAT_DARK = ['#0B2B27', '#2C2410', '#351C10', '#3B0F1C'];
function heatDark(h: number) {
  const f = Math.max(0, Math.min(1, h)) * (HEAT_DARK.length - 1);
  const i = Math.min(HEAT_DARK.length - 2, Math.floor(f));
  return mix(HEAT_DARK[i], HEAT_DARK[i + 1], f - i);
}
function heatColor(h: number) {
  const f = Math.max(0, Math.min(1, h)) * (HEAT_STOPS.length - 1);
  const i = Math.min(HEAT_STOPS.length - 2, Math.floor(f));
  const p = (x: string) => [1, 3, 5].map((k) => parseInt(x.slice(k, k + 2), 16));
  const [a, b] = [p(HEAT_STOPS[i]), p(HEAT_STOPS[i + 1])];
  return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * (f - i)).toString(16).padStart(2, '0')).join('');
}

/** Leiste grün → rot mit Zeiger */
function RiskGauge({ heat, width, label, size = 15 }: { heat: number; width: number; label: string; size?: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ fontSize: size, fontWeight: 800, color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,.6)' }}>{label}</span>
      <div style={{ position: 'relative', width, height: 14, borderRadius: 7, background: `linear-gradient(90deg, ${HEAT_STOPS.join(', ')})`, boxShadow: '0 0 0 2px rgba(0,0,0,.35)' }}>
        <div style={{ position: 'absolute', top: -7, left: `${(Math.max(0, Math.min(1, heat)) * 100).toFixed(1)}%`, width: 6, height: 28, marginLeft: -3, borderRadius: 3, background: '#fff', boxShadow: `0 0 0 2px #110D24, 0 0 12px ${heatColor(heat)}`, transition: 'left .25s linear' }} />
      </div>
    </div>
  );
}

/* ================= TV ================= */

function Host(props: HostViewProps) {
  const { view, t } = props;
  LOCALE = props.room.lang === 'de' ? 'de-DE' : 'en-US';
  switch (view.screen) {
    case 'intro':
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, textAlign: 'center' }}>
          <span className="up-tag anim-pop" style={{ background: PINK, color: '#fff', boxShadow: `0 8px 0 ${PINK_D}`, fontSize: 90, padding: '12px 46px', borderRadius: 26, transform: 'rotate(-3deg)' }}>{t('title')}</span>
          <p className="anim-up" style={{ fontSize: 28, maxWidth: 900, lineHeight: 1.35, animationDelay: '.4s' }}>{t('intro.text')}</p>
          <p className="muted anim-up" style={{ fontSize: 22, animationDelay: '.8s' }}>{t('intro.points')}</p>
          {view.risk && (
            <div className="anim-up" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, animationDelay: '1.2s' }}>
              <RiskGauge heat={0.5} width={320} label={t('risk.label')} />
              <p style={{ fontSize: 22, fontWeight: 700, maxWidth: 900 }}>{t('intro.risk')}</p>
            </div>
          )}
        </div>
      );
    case 'ready':
      return <HostReady {...props} />;
    case 'run':
    case 'crash':
      return <HostGraph {...props} />;
    case 'tally':
      return <HostTally {...props} />;
  }
  return null;
}

/* ---------- Spielbildschirm: Kurve über den ganzen Fernseher, rechts die Übersicht ---------- */

const NIGHT = '#15102E';
const SAFE_DARK = HEAT_DARK[0];

/** Vollflächige Bühne (über den üblichen Rand hinaus) mit ruhiger Farbe und sanftem Licht von unten */
function FullStage({ bg, glow, glowX, glowA, shake, children }: { bg: string; glow: string; glowX: number; glowA: number; shake?: boolean; children: ReactNode }) {
  const a = Math.round(glowA * 255).toString(16).padStart(2, '0');
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: bg }}>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: `radial-gradient(circle 900px at ${glowX.toFixed(0)}px 720px, ${glow}${a}, ${glow}00)` }} />
      <div style={{ position: 'absolute', inset: 0, animation: shake ? 'upShake .6s ease-out' : undefined }}>{children}</div>
    </div>
  );
}

/** Große Zeile oben links */
function BigLine({ text, size, sub, subSize = 27, falling }: { text: string; size: number; sub?: string; subSize?: number; falling?: boolean }) {
  return (
    <div style={{ position: 'absolute', left: 48, top: 30, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', whiteSpace: 'nowrap' }}>
      <div className="display" style={{ display: 'flex', alignItems: 'center', gap: 18, fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
        <span>{text}</span>
        {falling && <svg width="60" height="50" viewBox="0 0 64 54" aria-hidden="true"><path d="M6 6H58L32 48Z" fill="#fff" stroke="#fff" strokeWidth="5" strokeLinejoin="round" /></svg>}
      </div>
      {sub && <span style={{ marginTop: 8, fontSize: subSize, lineHeight: 1.25, fontWeight: 700 }}>{sub}</span>}
    </div>
  );
}

/** Eine Zeile in der Spielerliste */
interface Row { id: string; text: string; color?: string; big?: boolean; gone?: boolean }

/** Übersicht rechts: Runde, Risiko, Anzahl und (im sichtbaren Modus) die Spieler */
function SidePanel({ view, t, player, heat, count, label, rows, grid, best, dots, note }: {
  view: any; t: Translate; player: HostViewProps['player']; heat?: number | null; count: number; label: string;
  /** wenige Spieler: Namen in dieser Reihenfolge */
  rows?: Row[];
  /** viele Spieler: nur Bilder */
  grid?: { ids: string[]; gone?: boolean };
  best?: { id: string; text: string }[];
  dots?: { on: number; total: number };
  note?: string;
}) {
  const rowH = rows ? Math.min(52, Math.floor(450 / Math.max(1, rows.length))) : 0;
  const gridMax = best?.length ? 25 : 40;
  // feste Reihenfolge im Aufbau, nur die Position ändert sich – so gleiten die Zeilen beim Umsortieren
  const stable = rows ? [...rows].sort((a, b) => (a.id < b.id ? -1 : 1)) : [];
  return (
    <aside style={{ position: 'absolute', right: 32, top: 32, width: 284, maxHeight: 632, overflow: 'hidden', padding: '20px 22px 18px', borderRadius: 24, background: 'rgba(14,10,32,.72)', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 20, lineHeight: '26px', fontWeight: 700, whiteSpace: 'nowrap' }}>
        <span>{t('round', { n: view.round, total: view.total })}</span>
        {view.mult > 1 && <span style={{ color: 'var(--yellow)' }}>{t('panel.double')}</span>}
      </div>
      {heat != null && <RiskGauge heat={heat} width={164} size={20} label={t('risk.label')} />}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, whiteSpace: 'nowrap' }}>
        <span className="display" style={{ fontWeight: 800, fontSize: 46, lineHeight: '44px', fontVariantNumeric: 'tabular-nums' }}>{count}</span>
        <span style={{ fontSize: 22, lineHeight: '28px', fontWeight: 700 }}>{label}</span>
      </div>
      {rows && (
        <div style={{ position: 'relative', flex: 'none', height: rowH * rows.length }}>
          {stable.map((r) => {
            const p = player(r.id);
            if (!p) return null;
            return (
              <div key={r.id} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: rowH, transform: `translateY(${rows.indexOf(r) * rowH}px)`, transition: 'transform .5s cubic-bezier(.3,1,.4,1)', display: 'flex', alignItems: 'center', gap: 12, opacity: r.gone ? 0.72 : 1 }}>
                <span style={{ display: 'inline-flex', filter: r.gone ? 'grayscale(1)' : undefined }}><Avatar player={p} size={Math.min(42, rowH - 6)} flat /></span>
                <b style={{ flex: 1, minWidth: 0, fontSize: 21, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b>
                {r.text && <b style={{ flex: 'none', fontSize: r.big ? 23 : 20, fontWeight: 800, color: r.color, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{r.text}</b>}
              </div>
            );
          })}
        </div>
      )}
      {grid && grid.ids.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', filter: grid.gone ? 'grayscale(1)' : undefined, opacity: grid.gone ? 0.72 : 1 }}>
          {grid.ids.slice(0, gridMax).map((id) => { const p = player(id); return p ? <Avatar key={id} player={p} size={41} flat /> : null; })}
          {grid.ids.length > gridMax && <b style={{ fontSize: 20 }}>+{grid.ids.length - gridMax}</b>}
        </div>
      )}
      {best && best.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <b style={{ fontSize: 20, lineHeight: '26px' }}>{t('panel.best')}</b>
          {best.map((x) => {
            const p = player(x.id);
            return p ? (
              <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 21 }}>
                <Avatar player={p} size={40} flat />
                <b style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b>
                <b style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{x.text}</b>
              </div>
            ) : null;
          })}
        </div>
      )}
      {dots && dots.total <= 30 && (
        <div aria-hidden="true" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {Array.from({ length: dots.total }, (_, i) => <span key={i} style={{ width: 32, height: 32, borderRadius: '50%', background: i < dots.on ? '#fff' : 'transparent', border: `3px solid ${i < dots.on ? '#fff' : '#8F88B8'}` }} />)}
        </div>
      )}
      {note && <span style={{ fontSize: 20, lineHeight: '27px' }}>{note}</span>}
    </aside>
  );
}

/** Ab so vielen Spielern: Bilder statt Namen in der Liste, Punkte statt Bilder auf der Kurve */
const LIST_MAX = 12;
const MARK_MAX = 10;

function HostReady({ view, t, player }: HostViewProps) {
  const now = useServerNow(100);
  const s = Math.max(0, Math.ceil((view.startAt - now) / 1000));
  const ids = view.players as string[];
  const waiting = view.waiting as string[];
  const open = view.mode === 'open';
  const first = !view.canBet;
  const ready = ids.length - (view.waitingCount ?? 0);
  useEffect(() => {
    if (s > 0) sfx.play('beep', { always: true });
  }, [s]);
  const free = ((view.free ?? 100) * view.mult).toLocaleString(LOCALE);
  return (
    <FullStage bg={NIGHT} glow="#9B7BFF" glowX={480} glowA={0.16}>
      <BigLine text={t(first ? 'ready.first' : 'ready.pick')} size={88} sub={t('ready.free', { n: free })} />
      <span key={s} className="display anim-pop" style={{ position: 'absolute', left: 48, width: 860, top: 238, textAlign: 'center', fontWeight: 800, fontSize: 380, lineHeight: 0.95 }}>{s || '…'}</span>
      <SidePanel view={view} t={t} player={player}
        count={first ? ids.length : ready} label={first ? t('panel.players') : t('panel.ready', { total: ids.length })}
        rows={open && ids.length <= LIST_MAX ? ids.map((id) => (first ? { id, text: '' } : waiting.includes(id) ? { id, text: t('panel.picking'), color: 'var(--yellow)' } : { id, text: t('panel.set'), color: '#D6D1EC' })) : undefined}
        grid={open && ids.length > LIST_MAX ? { ids: first ? ids : waiting } : undefined}
        dots={!open && !first ? { on: ready, total: ids.length } : undefined}
        note={first ? t('ready.firstText') : !open ? t('ready.phoneHint') : undefined} />
    </FullStage>
  );
}

/* Maße der Kurve: Nulllinie, Höhe, linker Start und rechter Anschlag der Spitze */
const GROUND = 700, PLOT = 640, LEFT = 124, RIGHT = 880, SPEED = 95;
type Box = { x: number; y: number; w: number; h: number };
/** Mögliche Plätze für ein Ausstiegs-Bild relativ zum Punkt auf der Kurve, die besten zuerst (lieber darunter) */
const MARK_W = 76, MARK_H = 71;
const MARK_SPOTS: [number, number][] = (() => {
  const out: [number, number][] = [];
  for (const dy of [24, 50, 84, 124, 170, 220, 280, 340, -95, -120, -155, -200, -250, -300]) for (const dx of [0, -44, 44, -88, 88, -132, 132, -176, 176]) out.push([dx, dy]);
  const cost = ([dx, dy]: [number, number]) => Math.abs(dx) * 1.3 + (dy > 0 ? dy - 24 : -75 - dy);
  return out.sort((a, b) => cost(a) - cost(b));
})();

function HostGraph({ view, t, player, room }: HostViewProps) {
  const lang = room.lang;
  const crashed = view.screen === 'crash';
  const allOut = crashed && !!view.allOut;
  const boom = crashed && !allOut;
  const now = useServerNow(40);
  const seed: number = view.seed;
  const ids = view.players as string[];
  const cashed = view.cashed as { id: string; m: number; t: number }[];
  const lastT = view.lastT ?? Math.max(0, ...cashed.map((c) => c.t));
  // tNow: bis wohin die Linie durchgezogen ist, tEnd: bis wohin man etwas sieht
  const tNow = !crashed ? Math.max(0, (now - view.startAt) / 1000) : allOut ? lastT : view.crashTime;
  const tEnd = crashed ? view.crashTime : tNow;
  const m = multAt(seed, tNow);
  const fall = crashed ? 0 : fallAt(seed, tNow);

  // Klänge: Spannung, die immer weiter steigt – Herzschlag wird schneller, nach und nach kommen
  // Hi-Hat, Bass und eine hohe Melodie dazu. Fällt der Kurs: tiefes, schiefes Dröhnen.
  const lastBeat = useRef(0);
  const beat = useRef(0);
  useEffect(() => {
    if (crashed) return;
    const sec = tNow;
    const tension = Math.min(1, sec / 20); // 0 … 1 nach 20 s
    const gap = Math.max(115, 540 - sec * 20) * (fall > 0.2 ? 0.75 : 1);
    if (now - lastBeat.current < gap) return;
    lastBeat.current = now;
    const n = beat.current++;
    sfx.custom((s) => {
      // Herzschlag (doppelt: bumm-bumm)
      s.tone(70 + tension * 30, 0.12, { type: 'sine', vol: 0.22 + tension * 0.1, to: 40 });
      if (n % 2 === 0) s.tone(62 + tension * 25, 0.1, { type: 'sine', vol: 0.14 + tension * 0.08, to: 38, at: 0.11 });
      // ab 3 s: Hi-Hat
      if (sec > 3) s.noise(0.035, { filter: 7500, type: 'highpass', vol: 0.03 + tension * 0.05 });
      // ab 6 s: Bass, der langsam höher steigt
      if (sec > 6 && n % 2 === 0) s.tone(55 * Math.pow(2, Math.min(1, (sec - 6) / 20)), 0.22, { type: 'sawtooth', vol: 0.05 + tension * 0.05 });
      // ab 11 s: hohe Melodie im Wechsel, immer höher
      if (sec > 11) {
        const steps = [0, 3, 7, 12, 7, 3];
        const f = 440 * Math.pow(2, (steps[n % steps.length] + Math.min(12, (sec - 11) * 0.6)) / 12);
        s.tone(f, 0.08, { type: 'square', vol: 0.03 + tension * 0.03 });
      }
      // Kurs fällt: dissonantes Dröhnen, umso lauter, je heftiger
      if (fall > 0.2) {
        s.tone(110 - fall * 40, 0.25, { type: 'sawtooth', vol: 0.05 + fall * 0.1, to: 55 });
        s.tone(116 - fall * 40, 0.25, { type: 'sawtooth', vol: 0.04 + fall * 0.08, to: 58 });
      }
    });
  }, [now, crashed, tNow, fall]);
  const lastCount = useRef(cashed.length);
  useEffect(() => {
    if (cashed.length > lastCount.current) outSound();
    lastCount.current = cashed.length;
  }, [cashed.length]);
  useEffect(() => {
    if (!crashed) return;
    if (view.allOut) sfx.play('reveal', { always: true });
    else sfx.custom((s) => {
      s.noise(0.9, { filter: 500, type: 'lowpass', vol: 0.5 });
      s.tone(220, 0.9, { type: 'sawtooth', vol: 0.25, to: 25 });
    });
  }, [crashed, view.allOut]);

  // Kamera: Die Spitze startet ganz links und läuft nach rechts, danach zoomt das Bild heraus.
  const speed = Math.min(SPEED, (RIGHT - LEFT) / Math.max(0.01, tEnd));
  const X = (sec: number) => LEFT + sec * speed;
  let peak = { t: 0, m: 1 };
  let yMax = 2;
  for (let s = 0; ; s += STEP) {
    const sec = Math.min(s, tEnd);
    const v = multAt(seed, sec);
    if (v > peak.m) peak = { t: sec, m: v };
    // Oben links steht die große Zahl: Liegt ein Hoch dort, wird mehr Platz nach oben gelassen
    yMax = Math.max(yMax, v * (1.25 + (sec <= tNow ? 0.16 * Math.max(0, Math.min(1, (800 - X(sec)) / 180)) : 0)));
    if (s >= tEnd) break;
  }
  const Y = (v: number) => GROUND - (v / yMax) * PLOT;
  const points = (from: number, to: number) => {
    const out: [number, number][] = [[X(from), Y(multAt(seed, from))]];
    for (let s = (Math.floor(from / STEP) + 1) * STEP; s < to; s += STEP) out.push([X(s), Y(multAt(seed, s))]);
    out.push([X(to), Y(multAt(seed, to))]);
    return out;
  };
  const line = (pts: [number, number][]) => 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
  const solid = line(points(0, tNow));
  const tipX = X(tNow), tipY = Y(m);

  // Farbe zeigt nur das Risiko; ohne Risiko-Farbe bleibt alles ruhig violett mit gelber Linie
  const heat = view.risk ? heatAt(seed, tNow) : null;
  const lineC = boom ? '#FFFFFF' : allOut ? HEAT_STOPS[0] : heat != null ? heatColor(heat) : '#FFD447';
  const bg = boom ? '#8E1730' : allOut ? SAFE_DARK : heat != null ? heatDark(heat) : NIGHT;
  const glow = boom ? '#FF4F62' : allOut ? HEAT_STOPS[0] : heat != null ? heatColor(heat) : '#9B7BFF';

  // Höchststand der Runde: immer da, auch wenn alle raus sind (dann bis zum Absturz gerechnet)
  const showPeak = peak.m > 1.005;
  const peakY = Y(peak.m);
  const top = boom ? 254 : 226; // Unterkante der großen Schrift oben links
  // Volle Breite; nur auf Höhe der zweiten Zeile oben links beginnt sie erst rechts neben der Schrift.
  // Spitzen unter dieser Schrift liegen durch die Kamera immer tiefer, die Linie erreicht sie also stets.
  const peakFrom = allOut ? LEFT : boom ? (peakY < 242 ? 400 : LEFT) : peakY < 222 ? 600 : LEFT;
  const peakLift = Math.max(13, 28 - Math.max(0, tipY - peakY)); // Schrift über dem Punkt an der Spitze
  const steps = [0.5, 1, 2, 3, 5, 10, 20, 50, 100];
  const ticks = steps.filter((v) => {
    const y = Y(v);
    if (y < top || GROUND - y < 38 || (v < yMax / 9 && v !== 1)) return false;
    // nicht zu eng und nicht hinter dem Raumcode unten links
    if (v === 0.5 && (Y(0.5) - Y(1) < 42 || y > 575)) return false;
    return !showPeak || Math.abs(y - peakY) > 14;
  });

  // Ausgestiegene: Bild und Wert neben ihrem Punkt, ohne Linie, Zahl oder andere zu verdecken
  const spots = useRef<{ seed: number; at: Map<string, [number, number]> }>({ seed, at: new Map() });
  if (spots.current.seed !== seed) spots.current = { seed, at: new Map() };
  const marks: { id: string; m: number; px: number; py: number; x: number; y: number }[] = [];
  if (ids.length <= MARK_MAX) {
    const boxes: Box[] = [
      { x: 30, y: 16, w: 620, h: 204 }, { x: 954, y: 0, w: 326, h: 720 }, { x: 0, y: 596, w: 84, h: 124 }, { x: tipX - 26, y: tipY - 26, w: 52, h: 52 },
      ...ticks.map((v) => ({ x: 60, y: Y(v) - 12, w: 56, h: 24 })),
    ];
    if (showPeak) boxes.push({ x: 700, y: peakY - peakLift - 21, w: 240, h: peakLift + 27 });
    const lineY = (x: number) => Y(multAt(seed, Math.max(0, Math.min(tEnd, (x - LEFT) / speed))));
    const maxX = X(tEnd);
    for (const c of [...cashed].sort((a, b) => a.t - b.t)) {
      const px = X(c.t), py = Y(c.m);
      const fits = ([dx, dy]: [number, number]) => {
        const x = px - MARK_W / 2 + dx, y = py + dy;
        if (x < 8 || y < 14 || y + MARK_H > 706) return false;
        if (boxes.some((q) => x < q.x + q.w + 4 && x + MARK_W + 4 > q.x && y < q.y + q.h + 4 && y + MARK_H + 4 > q.y)) return false;
        for (let k = Math.max(LEFT, x); k <= Math.min(maxX, x + MARK_W); k += 8) {
          const ly = lineY(k);
          if (dy > 0 ? ly > y - 12 : ly < y + MARK_H + 10) return false;
        }
        return true;
      };
      const kept = spots.current.at.get(c.id);
      const spot = kept && fits(kept) ? kept : MARK_SPOTS.find(fits) ?? kept ?? [0, 24];
      spots.current.at.set(c.id, spot);
      const x = px - MARK_W / 2 + spot[0], y = Math.min(py + spot[1], 706 - MARK_H);
      boxes.push({ x, y, w: MARK_W, h: MARK_H });
      marks.push({ id: c.id, m: c.m, px, py, x, y });
    }
  }

  // Übersicht rechts
  const open = view.mode === 'open';
  const secret = view.mode === 'secret';
  const outs = [...cashed].sort((a, b) => b.m - a.m);
  const inIds = ids.filter((id) => !cashed.some((c) => c.id === id));
  const few = ids.length <= LIST_MAX;
  // „Jemand ist ausgestiegen!“ im halbgeheimen Modus
  const [ping, setPing] = useState(0);
  const lastOut = useRef<number>(view.outCount ?? 0);
  useEffect(() => {
    const n = view.outCount ?? 0;
    if (view.mode === 'half' && !crashed && n > lastOut.current) {
      setPing((x) => x + 1);
      outSound();
    }
    lastOut.current = n;
  }, [view.outCount, view.mode, crashed]);

  const inCount = open ? inIds.length : crashed ? view.bustedCount : view.inCount;
  return (
    <>
      {allOut && <Confetti silent />}
      <FullStage bg={bg} glow={glow} glowX={tipX} glowA={boom ? 0.5 : 0.24} shake={boom}>
        <svg width={1280} height={720} style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
          <defs>
            <linearGradient id="cr-area" gradientUnits="userSpaceOnUse" x1="0" y1={Y(peak.m)} x2="0" y2="720"><stop offset="0" stopColor={lineC} stopOpacity=".42" /><stop offset="1" stopColor={lineC} stopOpacity="0" /></linearGradient>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={1280} y1={Y(v)} y2={Y(v)} stroke="#fff" strokeOpacity=".12" strokeWidth={1.5} />
              <text x={LEFT - 12} y={Y(v) + 7} textAnchor="end" fontSize={20} fontWeight={700} fill="#D6D1EC" fontFamily="DM Sans, sans-serif">{String(v).replace('.', lang === 'de' ? ',' : '.')}×</text>
            </g>
          ))}
          <path d={`${solid}L${tipX.toFixed(1)} 720L${LEFT} 720Z`} fill="url(#cr-area)" />
          {showPeak && (
            <>
              <line x1={peakFrom} x2={936} y1={peakY} y2={peakY} stroke="#fff" strokeOpacity=".7" strokeWidth={2} strokeDasharray="3 9" strokeLinecap="round" />
              <text x={936} y={peakY - peakLift} textAnchor="end" fontSize={20} fontWeight={700} fill="#fff" fontFamily="DM Sans, sans-serif">{t('graph.peak', { m: fmt(peak.m, lang) })}</text>
            </>
          )}
          {marks.map((k) => <line key={k.id} x1={k.px} y1={k.py} x2={k.x + MARK_W / 2} y2={k.y > k.py ? k.y : k.y + MARK_H} stroke="#fff" strokeOpacity=".5" strokeWidth={2} />)}
          {allOut && <path d={`${line(points(tNow, tEnd))}L${X(tEnd).toFixed(1)} 720`} fill="none" stroke="#B8B2D9" strokeWidth={5} strokeDasharray="4 13" strokeLinecap="round" strokeLinejoin="round" />}
          <path d={solid} fill="none" stroke={lineC} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
          {/* Absturz: senkrecht aus dem Bild */}
          {boom && <line x1={tipX} x2={tipX} y1={tipY} y2={740} stroke={lineC} strokeWidth={9} strokeLinecap="round" strokeDasharray={600} style={{ animation: 'crDrop .35s ease-in both' }} />}
          {cashed.map((c) => <circle key={c.id} cx={X(c.t)} cy={Y(c.m)} r={6.5} fill="#fff" stroke="#110D24" strokeWidth={3} />)}
          {!crashed && <circle cx={tipX} cy={tipY} r={16} fill="#fff" stroke={lineC} strokeWidth={6} />}
        </svg>
        {marks.map((k) => {
          const p = player(k.id);
          return p ? (
            <div key={k.id} style={{ position: 'absolute', left: k.x, top: k.y, width: MARK_W }}>
              <div className="anim-pop" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <Avatar player={p} size={44} flat />
                <b style={{ marginTop: 1, fontSize: 20, lineHeight: '25px', fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', textShadow: '0 0 6px #110D24, 0 0 6px #110D24' }}>{fmt(k.m, lang)}</b>
              </div>
            </div>
          ) : null;
        })}
        {boom ? <BigLine text={t('crash.title')} size={148} sub={t('crash.by', { m: fmt(view.crashAt, lang) })} subSize={46} />
          : allOut ? <BigLine text={t('crash.outTitle')} size={104} sub={t('crash.outText', { m: fmt(view.crashAt, lang) })} />
            : <BigLine text={fmt(m, lang)} size={148} falling={fall > 0.2} sub={t('run.points', { n: Math.floor((view.free ?? 100) * m * view.mult).toLocaleString(LOCALE) })} />}
        {ping > 0 && !crashed && (
          <div key={ping} role="status" style={{ position: 'absolute', left: 48, width: 860, top: 632, display: 'flex', justifyContent: 'center', animation: 'upFade 1s ease-in 2.2s reverse forwards' }}>
            <b style={{ padding: '8px 20px', borderRadius: 14, background: '#fff', color: '#110D24', fontSize: 24, fontWeight: 800, animation: 'upPop .4s ease-out both' }}>{t('anon.someone')}</b>
          </div>
        )}
        <SidePanel view={view} t={t} player={player} heat={crashed ? null : heat}
          count={secret || allOut ? ids.length : inCount} label={t(secret ? 'panel.players' : allOut ? 'panel.saved' : boom ? 'panel.busted' : 'panel.in')}
          rows={open && few ? [
            ...inIds.map((id) => ({ id, text: boom ? t('panel.gone') : '', color: '#FF9AA5', gone: boom })),
            ...outs.map((c) => ({ id: c.id, text: fmt(c.m, lang), big: true })),
          ] : undefined}
          grid={open && !few ? { ids: allOut ? ids : inIds, gone: boom } : undefined}
          best={open && !few ? outs.slice(0, 3).map((c) => ({ id: c.id, text: fmt(c.m, lang) })) : undefined}
          dots={view.mode === 'half' ? { on: allOut ? ids.length : inCount, total: ids.length } : undefined}
          note={view.mode === 'half' && boom ? t('anon.who') : undefined} />
      </FullStage>
    </>
  );
}

const outSound = () => sfx.custom((s) => [1319, 1760].forEach((f, i) => s.tone(f, 0.12, { type: 'triangle', vol: 0.12, at: i * 0.06 })));

/* ---------------- Auszählung am Ende ---------------- */

/** Farbzonen nach Kurs (wie die Farben während der Runde): Grenzen × Gratis-Topf × Rundenmultiplikator */
const ZONES: { to: number; c: string }[] = [
  { to: 1, c: '#7E6FE8' },
  { to: 1.5, c: '#FFFFFF' },
  { to: 3, c: '#FFD447' },
  { to: 8, c: '#FF9F43' },
  { to: Infinity, c: PINK },
];

/**
 * Skalenstriche in Stufen (… 10, 50, 100, 500, 1.000 …). Grobe Stufen zuerst; feine blenden aus,
 * sobald sie zu eng werden – so rücken die Striche sichtbar zusammen, wenn die Werte wachsen.
 */
function scaleTicks(top: number, px: number) {
  const steps: number[] = [];
  for (let e = 7; e >= 0; e--) steps.push(5 * 10 ** e, 10 ** e);
  const out: { v: number; op: number; labelOp: number }[] = [];
  const seen = new Set<number>();
  for (const s of steps) {
    const gap = (s / top) * px;
    if (gap < 14) break;
    const op = Math.min(1, (gap - 14) / 26);
    const labelOp = Math.max(0, Math.min(1, (gap - 46) / 22));
    for (let v = s; v <= top + 1e-6; v += s) {
      if (seen.has(v)) continue;
      seen.add(v);
      out.push({ v, op, labelOp });
    }
  }
  return out;
}

function HostTally({ view, t, player, room }: HostViewProps) {
  const data = view.tally as TallyData;
  const now = useServerNow(40);
  const sec = Math.max(0, (now - view.startAt) / 1000);
  const at = tallyAt(data, sec);
  const ids = view.players as string[];
  const totals = Object.fromEntries(ids.map((id) => [id, totalAt(data, id, at)]));
  const order = [...ids].sort((a, b) => totals[b] - totals[a] || ids.indexOf(a) - ids.indexOf(b));
  const winner = order[0];
  const r = at.stage === 'fill' || at.stage === 'extra' || at.stage === 'hold' ? data.rounds[at.round] : null;
  const dead = r ? allBusted(r) : false;
  const flow = (id: string) => (r && at.stage === 'hold' ? flowFraction(r, id, at.holdSec) : 0);

  // Sounds
  const last = useRef({ round: -1, stage: '', tick: 0, arrived: 0 });
  useEffect(() => {
    const L = last.current;
    if (r && at.round !== L.round) {
      L.round = at.round;
      if (dead) sfx.play('wrong');
      else sfx.play('whoosh');
    }
    // Plopp, wenn ein Betrag links ankommt
    if (r && at.stage === 'hold') {
      const arrived = ids.filter((id) => flow(id) >= 1).length;
      if (arrived > L.arrived) sfx.custom((s) => s.tone(700 + arrived * 60, 0.06, { type: 'triangle', vol: 0.08 }));
      L.arrived = arrived;
    } else L.arrived = 0;
    // Hochzählen: Tick wird beim Füllen höher, beim Bonus noch höher
    if ((at.stage === 'fill' || at.stage === 'extra') && at.progress < 1 && now - L.tick > 110) {
      L.tick = now;
      const f = at.stage === 'fill' ? 300 + at.progress * 600 : 900 + at.progress * 500;
      sfx.custom((s) => s.tone(f, 0.05, { type: 'square', vol: 0.04 }));
    }
    if (at.stage !== L.stage) {
      if (at.stage === 'extra' && r && ids.some((id) => (r.extra[id] ?? 0) !== 0)) sfx.custom((s) => [523, 659, 784, 1047].forEach((f, i) => s.tone(f, 0.12, { type: 'triangle', vol: 0.1, at: i * 0.07 })));
      if (at.stage === 'done') sfx.play('fanfare');
      L.stage = at.stage;
    }
  }, [at.stage, at.round, now]);

  return (
    <>
      {at.stage === 'done' && <Confetti />}
      <HostHeader title={t('title')} color={PINK} info={t('tally.title')} />
      <div style={{ flex: 1, display: 'flex', gap: 28, minHeight: 0 }}>
        <TallyBars data={data} at={at} ids={ids} order={order} totals={totals} winner={winner} player={player} flow={flow} />

        {/* rechts: aktuelle Runde */}
        <section style={{ width: 460, display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 }}>
          {at.stage === 'intro' && (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12, textAlign: 'center' }}>
              <h1 className="anim-pop" style={{ fontSize: 46 }}>{t('tally.title')}</h1>
              <p className="muted" style={{ fontSize: 20 }}>{t('tally.intro')}</p>
            </div>
          )}
          {r && (
            <>
              <h2 style={{ fontSize: 28 }}>{t('round', { n: at.round + 1, total: data.rounds.length })}</h2>
              <span className="muted" style={{ fontSize: 17, fontWeight: 700 }}>
                {t('tally.crashAt', { m: fmt(r.crashAt, room.lang) })}{r.mult > 1 ? ` · ${t('double')}` : ''}
                {at.stage !== 'fill' && ids.some((id) => (r.extra[id] ?? 0) !== 0) && <b style={{ color: 'var(--yellow)', marginLeft: 8 }}>{t('tally.plusBets')}</b>}
              </span>
              <RoundColumn r={r} at={at} ids={ids} dead={dead} player={player} t={t} lang={room.lang} flow={flow} />
            </>
          )}
          {at.stage === 'done' && player(winner) && (
            <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 10, animation: 'upPop .5s ease-out both', textAlign: 'center' }}>
              <Avatar player={player(winner)!} size={room.finished ? 104 : 140} />
              <h1 style={{ fontSize: 42, color: 'var(--yellow)' }}>{t('tally.winner', { name: player(winner)!.name })}</h1>
              <span className="display" style={{ fontSize: 34, fontWeight: 800 }}>{totals[winner].toLocaleString(LOCALE)}</span>
              {room.finished && <div style={{ width: '100%', marginTop: 14 }}><FinaleCards player={player} t={t} x="41%" /></div>}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

/**
 * Links: Balken pro Spieler. Gemessen am aktuell Führenden (der steht bei ca. 85 %), damit die Balken
 * von Anfang an gut gefüllt sind. Hilfslinien mit Zahlen rücken zusammen, wenn alle wachsen.
 * Der frisch dazugekommene Betrag leuchtet kurz am Balkenende.
 */
function TallyBars({ data, at, ids, order, totals, winner, player, flow }: {
  data: TallyData; at: ReturnType<typeof tallyAt>; ids: string[]; order: string[]; totals: Record<string, number>; winner: string;
  player: HostViewProps['player']; flow: (id: string) => number;
}) {
  const shownRows = order.slice(0, 12);
  const rowH = Math.min(62, Math.floor(520 / Math.max(1, shownRows.length)) - 6);
  const av = Math.min(48, rowH - 6);
  const lead = Math.max(0, ...ids.map((id) => totals[id]));
  const scale = Math.max(150, lead / 0.85);
  const trackLeft = 26 + 10 + av + 10;
  const trackRight = 96 + 10;
  const TRACK_PX = 540;
  const ticks = scaleTicks(scale, TRACK_PX);
  const r = at.stage === 'hold' ? data.rounds[at.round] : null;
  // Stand vor dieser Runde (für das leuchtende Stück)
  const before = (id: string) => data.rounds.slice(0, Math.max(0, at.round)).reduce((a, x) => a + (x.base[id] ?? 0) + (x.extra[id] ?? 0), 0);
  const listH = shownRows.length * (rowH + 6);
  return (
    <section style={{ flex: 1, position: 'relative', minWidth: 0 }}>
      {shownRows.map((id, i) => {
        const p = player(id);
        if (!p) return null;
        const v = totals[id];
        const w = (x: number) => `${Math.max(0, Math.min(100, (x / scale) * 100))}%`;
        // frischer Betrag: leuchtet, solange er ankommt, und verblasst kurz danach
        let fresh: { from: number; to: number; glow: number; neg: boolean } | null = null;
        if (r) {
          const add = (r.base[id] ?? 0) + (r.extra[id] ?? 0);
          const f = flow(id);
          const b0 = before(id);
          if (add !== 0 && f > 0) {
            const glow = f < 1 ? 1 : Math.max(0, 1 - (at.holdSec - arrivalAt(r, id)) / 0.7);
            fresh = add > 0 ? { from: b0, to: v, glow, neg: false } : { from: v, to: b0, glow, neg: true };
          }
        }
        return (
          <div key={id} style={{ position: 'absolute', left: 0, right: 0, top: i * (rowH + 6), height: rowH, display: 'flex', alignItems: 'center', gap: 10, transition: 'top .6s cubic-bezier(.3,1.3,.5,1)' }}>
            <span className="display" style={{ width: 26, textAlign: 'right', fontWeight: 800, color: 'var(--faint)' }}>{i + 1}</span>
            <Avatar player={p} size={av} />
            <div style={{ flex: 1, height: rowH - 10, borderRadius: 12, background: 'var(--surface)', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: w(v), background: at.stage === 'done' && id === winner ? 'var(--yellow)' : p.color, borderRadius: 12 }} />
              {fresh && fresh.glow > 0 && (
                <div style={{
                  position: 'absolute', top: 0, bottom: 0, left: w(fresh.from), width: `calc(${w(fresh.to)} - ${w(fresh.from)})`, borderRadius: 12,
                  background: fresh.neg ? '#FF3B4E' : '#FFD447', opacity: fresh.neg ? 0.75 * fresh.glow : fresh.glow,
                  boxShadow: fresh.neg ? undefined : `0 0 ${18 * fresh.glow}px ${6 * fresh.glow}px rgba(255,212,71,.75)`,
                }} />
              )}
              <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontWeight: 800, fontSize: rowH > 50 ? 19 : 17, color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,.9), 0 0 8px rgba(0,0,0,.5)', whiteSpace: 'nowrap' }}>{p.name}</span>
            </div>
            <span className="display" style={{ width: 96, textAlign: 'right', fontWeight: 800, fontSize: 22, fontVariantNumeric: 'tabular-nums', color: fresh && !fresh.neg && fresh.glow > 0.3 ? '#FFE680' : undefined, transition: 'color .3s' }}>{v.toLocaleString(LOCALE)}</span>
            {r && (() => {
              const add = (r.base[id] ?? 0) + (r.extra[id] ?? 0);
              const f = flow(id);
              if (!add || f <= 0) return null;
              return (
                <span className="display" style={{
                  position: 'absolute', right: -6, top: '50%', fontWeight: 800, fontSize: 18, padding: '2px 8px', borderRadius: 10, pointerEvents: 'none', zIndex: 3,
                  background: add > 0 ? 'var(--green)' : '#FF3B4E', color: add > 0 ? '#110D24' : '#fff',
                  transform: `translate(${(1 - f) * 260}px, ${-50 - f * 70}%) scale(${1.2 - f * 0.3})`, opacity: f < 1 ? 1 : 0, transition: 'opacity .4s',
                }}>{add > 0 ? '+' : '−'}{Math.abs(add).toLocaleString(LOCALE)}</span>
              );
            })()}
          </div>
        );
      })}
      {/* Hilfslinien mit Zahlen über alle Balken */}
      <div aria-hidden="true" style={{ position: 'absolute', left: trackLeft, right: trackRight, top: -4, height: listH + 26, pointerEvents: 'none' }}>
        {ticks.map(({ v, op, labelOp }) => (
          <div key={v} style={{ position: 'absolute', left: `${(v / scale) * 100}%`, top: 0, bottom: 22, width: 2, marginLeft: -1, background: `rgba(255,255,255,${(0.13 * op).toFixed(3)})` }}>
            {labelOp > 0 && <span style={{ position: 'absolute', top: '100%', left: 0, transform: 'translateX(-50%)', paddingTop: 4, fontSize: 13, fontWeight: 700, color: '#8F88B8', opacity: labelOp, whiteSpace: 'nowrap' }}>{v.toLocaleString(LOCALE)}</span>}
          </div>
        ))}
      </div>
      {order.length > 12 && <span className="faint" style={{ position: 'absolute', top: listH + 26, left: 36 }}>+{order.length - 12}</span>}
    </section>
  );
}

/**
 * Rechts: Säule der aktuellen Runde auf einer linearen Skala mit festen Farbzonen (nach Kurs).
 * 1. Füllen bis zum besten 100er-Gewinn – die Skala wächst so mit, dass die Spitze bei ca. 65 % bleibt.
 * 2. Einsätze: Die Skala bleibt stehen, Säule und Marker steigen in den freien Platz darüber
 *    (erst ab 92 % wächst sie wieder). So sieht man, dass es mehr wird.
 */
function RoundColumn({ r, at, ids, dead, player, t, lang, flow }: {
  r: TallyRound; at: ReturnType<typeof tallyAt>; ids: string[]; dead: boolean; player: HostViewProps['player']; t: Translate; lang: string; flow: (id: string) => number;
}) {
  const W = 460, H = 452, bottom = H - 16, topY = 18, colX = 72, colW = 46;
  const px = bottom - topY;
  const unit = (r.free ?? 100) * r.mult;
  const minTop = unit * 1.5;
  const b = (id: string) => r.base[id] ?? 0;
  const e = (id: string) => r.extra[id] ?? 0;
  const baseMax = Math.max(0, ...ids.map(b));
  const finalMax = Math.max(0, ...ids.map((id) => b(id) + e(id)));
  const topBase = Math.max(minTop, baseMax / 0.65);
  const topFinal = Math.max(topBase, finalMax / 0.92);
  const ef = at.stage === 'extra' ? easeOut(Math.min(1, at.progress * 1.25)) : at.stage === 'hold' ? 1 : 0;
  const valOf = (id: string) => Math.max(0, b(id) + e(id) * ef);
  const colVal = dead ? 0 : at.stage === 'fill' ? baseMax * easeOut(at.progress) : Math.max(0, ...ids.map(valOf));
  const top = dead ? minTop : at.stage === 'fill' ? Math.max(minTop, colVal / 0.65) : Math.max(topBase, colVal / 0.92);
  const y = (v: number, tp = top) => bottom - (Math.max(0, v) / tp) * px;
  const ticks = scaleTicks(top, px);
  const headY = y(colVal);

  // Marker in Spalten verteilen, damit sich nichts überlappt (geprüft vorher und nachher)
  const crowd = ids.length > 10;
  const gap = crowd ? 34 : 50, cols = crowd ? 8 : 3, colStep = crowd ? 38 : 110, mX = colX + colW + 20;
  const placement = useMemo(() => {
    const map = new Map<string, number>();
    const used: { yb: number; yf: number }[][] = Array.from({ length: cols }, () => []);
    const list = ids.filter((id) => b(id) > 0 || e(id) !== 0).sort((x, z) => b(x) + e(x) - (b(z) + e(z)));
    list.forEach((id, k) => {
      const yb = y(b(id), topBase), yf = y(b(id) + e(id), topFinal);
      const dist = (c: { yb: number; yf: number }[]) => Math.min(Infinity, ...c.map((o) => Math.min(Math.abs(o.yb - yb), Math.abs(o.yf - yf))));
      let col = used.findIndex((c) => dist(c) >= gap);
      // kein Platz: die Spalte, in der am meisten Abstand bleibt
      if (col < 0) col = used.reduce((best, c, i) => (dist(c) > dist(used[best]) ? i : best), k % cols);
      used[col].push({ yb, yf });
      map.set(id, col);
    });
    return map;
  }, [r]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoneRects = (opacity: number) => ZONES.map((z, i) => {
    const from = i ? ZONES[i - 1].to * unit : 0;
    const to = Math.min(z.to * unit, top * 1.2);
    if (from >= top) return null;
    return <rect key={i} x={colX} width={colW} y={y(to)} height={Math.max(0, y(from) - y(to))} fill={z.c} opacity={opacity} />;
  });
  const bustedIds = ids.filter((id) => !(b(id) > 0) && !(e(id) < 0 && ef > 0));

  return (
    <div style={{ position: 'relative', width: W, height: H, flexShrink: 0, animation: dead ? 'upShake .5s ease-out' : undefined }}>
      <svg width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible' }} aria-hidden="true">
        <defs>
          <clipPath id="cr-col"><rect x={colX} y={topY} width={colW} height={px} rx={colW / 2} /></clipPath>
          <clipPath id="cr-fill"><rect x={colX - 2} y={headY} width={colW + 4} height={Math.max(0, bottom - headY)} /></clipPath>
        </defs>
        {ticks.map(({ v, op, labelOp }) => {
          const ty = y(v);
          const fade = Math.max(0, Math.min(1, (ty - topY) / 40));
          return (
            <g key={v} opacity={fade}>
              <line x1={colX - 6} x2={W} y1={ty} y2={ty} stroke="#262048" strokeWidth={1} opacity={op} />
              {labelOp > 0 && <text x={colX - 12} y={ty + 5} textAnchor="end" fontSize={14} fontWeight={700} fill="#8F88B8" opacity={labelOp} fontFamily="DM Sans, sans-serif">{v.toLocaleString(LOCALE)}</text>}
            </g>
          );
        })}
        <g clipPath="url(#cr-col)">
          <rect x={colX} y={topY} width={colW} height={px} fill={dead ? '#2A2640' : '#1C1738'} />
          {!dead && zoneRects(0.16)}
          {!dead && <g clipPath="url(#cr-fill)">{zoneRects(1)}</g>}
          {!dead && colVal > 0 && <rect x={colX} y={headY - 2} width={colW} height={4} fill="#fff" opacity={0.9} />}
        </g>
        {dead && (
          <text x={colX + colW / 2} y={(topY + bottom) / 2} textAnchor="middle" fontSize={40} fontWeight={900} fill="#6E66A0" letterSpacing="3" transform={`rotate(-90 ${colX + colW / 2} ${(topY + bottom) / 2})`} dominantBaseline="middle" fontFamily="Bricolage Grotesque, sans-serif">{t('tally.allBusted')}</text>
        )}
        {/* Wo der 100er-Topf aufgehört hat */}
        {!dead && ef > 0 && Math.abs(colVal - baseMax) > 1 && (
          <line x1={colX - 4} x2={colX + colW + 4} y1={y(baseMax)} y2={y(baseMax)} stroke="#15102E" strokeWidth={3} strokeDasharray="6 4" />
        )}
        {/* Spuren der Einsätze: grün nach oben, rot nach unten */}
        {ef > 0 && ids.map((id) => {
          const col = placement.get(id);
          if (col == null || e(id) === 0) return null;
          const cx = mX + col * colStep + 17;
          return <line key={id} x1={cx} x2={cx} y1={y(b(id))} y2={y(valOf(id))} stroke={e(id) > 0 ? '#3DDC84' : '#FF3B4E'} strokeWidth={3} strokeDasharray="5 4" opacity={1 - flow(id) * 0.85} />;
        })}
        {!dead && colVal > 0 && (
          <text x={colX + colW / 2} y={headY - 14} textAnchor="middle" fontSize={24} fontWeight={800} fill="#fff" stroke="#110D24" strokeWidth={7} paintOrder="stroke" fontFamily="Bricolage Grotesque, sans-serif">{Math.round(colVal).toLocaleString(LOCALE)}</text>
        )}
      </svg>

      {/* Marker der Spieler */}
      {ids.map((id) => {
        const p = player(id);
        const col = placement.get(id);
        if (!p || col == null) return null;
        if (at.stage === 'fill' && (b(id) <= 0 || b(id) > colVal + 0.5)) return null;
        if (b(id) <= 0 && ef === 0) return null;
        const v = valOf(id);
        const ex = e(id);
        return (
          <div key={id} style={{
            position: 'absolute', left: mX + col * colStep, top: y(v) - 17, display: 'flex', alignItems: 'flex-start', gap: 6, zIndex: 2,
            animation: 'upPop .35s ease-out both', opacity: (b(id) + ex <= 0 && ef === 1 ? 0.6 : 1) * (1 - flow(id) * 0.85), transform: `translateX(${-flow(id) * 40}px)`,
          }}>
            <Avatar player={p} size={34} />
            {!crowd && (
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.05, gap: 2 }}>
                <b className="display" style={{ fontSize: 16, background: '#110D24', padding: '2px 7px', borderRadius: 8, fontVariantNumeric: 'tabular-nums' }}>{Math.round(b(id) + ex * ef).toLocaleString(LOCALE)}</b>
                {ex !== 0 && ef > 0 && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, animation: 'upPop .35s ease-out both', background: '#110D24', borderRadius: 8, paddingRight: 5 }}>
                    <b style={{ fontSize: 13, padding: '1px 6px', borderRadius: 8, background: ex > 0 ? 'var(--green)' : '#FF3B4E', color: ex > 0 ? '#110D24' : '#fff' }}>{ex > 0 ? '+' : '−'}{Math.abs(ex).toLocaleString(LOCALE)}</b>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', whiteSpace: 'nowrap' }}>
                      {r.pct?.[id] ?? 0} %
                    </span>
                  </span>
                )}
              </span>
            )}
          </div>
        );
      })}
      {at.progress >= 1 && bustedIds.length > 0 && !dead && (
        <div style={{ position: 'absolute', left: mX, top: H + 2, display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap', animation: 'upFade .4s both' }}>
          {bustedIds.slice(0, 10).map((id) => {
            const p = player(id);
            return p ? <span key={id} style={{ filter: 'grayscale(1)', opacity: 0.6 }}><Avatar player={p} size={26} /></span> : null;
          })}
          <span style={{ fontSize: 14, fontWeight: 800, color: '#FF3B4E' }}>{t('tally.busted')}</span>
        </div>
      )}
    </div>
  );
}

const easeOut = (x: number) => 1 - Math.pow(1 - x, 2.2);

/* ================= Handy ================= */

/** Kurs fällt stark: Handy brummt kurz */
function FallBuzz({ fall }: { fall: number }) {
  const last = useRef(0);
  useEffect(() => {
    if (fall < 0.55 || Date.now() - last.current < 700) return;
    last.current = Date.now();
    vibrate(Math.round(30 + fall * 60));
  }, [fall]);
  return null;
}

/** Einsatz wählen: drei schmale Knöpfe oben, „+0 %“ breit darunter */
function BetPicker({ view, t, send, now }: { view: any; t: Translate; send: (a: any) => void; now: number }) {
  const s = Math.max(0, Math.ceil((view.startAt - now) / 1000));
  type Opt = { pct: number; amount: number; locked?: boolean };
  const opts = view.options as Opt[];
  const free = (view.free ?? 100) as number;
  const btn = (o: Opt, wide = false) => {
    const sel = view.bet === o.pct;
    const disabled = (o.pct > 0 && o.amount <= 0) || !!o.locked;
    // +100 % begrenzt: wie oft noch (letzte Runde: immer)
    const sub = o.pct === 100 && view.allInLeft != null ? (o.locked ? t('bet.allInGone') : t('bet.allInLeft', { n: view.allInLeft })) : null;
    return (
      <button key={o.pct} type="button" disabled={disabled} aria-pressed={sel} onClick={() => send({ type: 'bet', pct: o.pct })}
        style={{
          gridColumn: wide ? '1 / 4' : undefined, minHeight: wide ? 76 : 96, border: 0, borderRadius: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2,
          background: sel ? (o.pct ? '#FFD447' : '#fff') : 'var(--surface-2)', color: sel ? '#110D24' : '#fff', opacity: disabled ? 0.4 : 1,
          boxShadow: sel ? `0 0 0 3px #fff, 0 6px 0 ${o.pct ? '#C79E1A' : '#8F88B8'}` : '0 5px 0 #0A0716', transition: 'transform .1s', transform: sel ? 'translateY(-2px)' : undefined,
        }}>
        <span className="display" style={{ fontSize: wide ? 30 : o.pct >= 100 ? 23 : 27, fontWeight: 800, whiteSpace: 'nowrap' }}>+{o.pct}&nbsp;%</span>
        <span style={{ fontSize: 14, fontWeight: 700, opacity: 0.85 }}>{o.pct ? (o.locked ? '' : `${o.amount.toLocaleString(LOCALE)}`) : t('bet.free', { n: free.toLocaleString(LOCALE) })}</span>
        {sub && <span style={{ fontSize: 12, fontWeight: 800, color: sel ? '#110D24' : o.locked ? 'var(--muted)' : 'var(--yellow)' }}>{sub}</span>}
      </button>
    );
  };
  const chosen = opts.find((o) => o.pct === view.bet) ?? opts[0];
  const remind = !view.picked;
  useEffect(() => {
    if (remind) vibrate([60, 80, 60]);
  }, [view.round]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {remind && <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 50, boxShadow: 'inset 0 0 0 7px #FFD447, inset 0 0 50px 14px rgba(255,212,71,.55)', animation: 'upVignette 1s ease-in-out infinite' }} />}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <span className="muted" style={{ fontSize: 14, fontWeight: 700 }}>{t('bet.money')}</span>
          <div className="display" style={{ fontSize: 30, fontWeight: 800 }}>{view.money.toLocaleString(LOCALE)}</div>
        </div>
        <span key={s} className="display anim-pop" style={{ fontSize: 56, fontWeight: 800, color: s <= 2 ? '#FF3B4E' : '#fff' }}>{s || '…'}</span>
      </div>
      {view.mult > 1 && <span className="up-tag" style={{ alignSelf: 'flex-start', background: 'var(--yellow)', color: '#110D24' }}>{t('double')}</span>}
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h2 style={{ fontSize: 24, color: remind ? 'var(--yellow)' : undefined }}>{remind ? t('bet.pickNow') : t('bet.title')}</h2>
        <p className="muted" style={{ fontSize: 15 }}>{t(view.money > 0 ? 'bet.text' : 'bet.noMoney', { n: free.toLocaleString(LOCALE) })}</p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
        {opts.filter((o) => o.pct > 0).map((o) => btn(o))}
        {btn(opts[0], true)}
      </div>
      <p style={{ textAlign: 'center', fontWeight: 700 }}>{t('bet.pot', { pot: (free + chosen.amount).toLocaleString(LOCALE) })}</p>
    </div>
  );
}

function Controller({ view, t, send, me, room }: ControllerViewProps) {
  LOCALE = room.lang === 'de' ? 'de-DE' : 'en-US';
  const now = useServerNow(50);
  const lang = room.lang;
  switch (view.screen) {
    case 'intro':
      return <PhoneWait title={t('title')} text={t('lookAtTv')} emoji={<Avatar player={me} size={96} />} />;
    case 'ready':
      return <BetPicker view={view} t={t} send={send} now={now} />;
    case 'run': {
      if (view.cashed != null) {
        return <PhoneWait title={t('phone.cashed', { m: fmt(view.cashed, lang) })} text={t('phone.cashedPot', { n: Math.round(view.pot * view.cashed * view.mult).toLocaleString(LOCALE) })} emoji={<Avatar player={me} size={96} />} />;
      }
      const sec = (now - view.startAt) / 1000;
      const m = multAt(view.seed, sec);
      const fall = fallAt(view.seed, sec);
      const heat = view.risk ? heatAt(view.seed, sec) : null;
      const heatC = heat != null ? heatColor(heat) : null;
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
          <FallBuzz fall={fall} />
          {heatC && <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0, transition: 'background .3s linear, box-shadow .3s linear', background: `${heatC}2E`, boxShadow: `inset 0 0 60px 12px ${heatC}99` }} />}
          <span className="display" style={{ position: 'relative', fontSize: 56 + fall * 10, fontWeight: 800, color: fall > 0.2 ? FALL : multColor(m), fontVariantNumeric: 'tabular-nums' }}>{fmt(m, lang)}{fall > 0.2 ? ' ▼' : ''}</span>
          {heat != null && <div style={{ position: 'relative' }}><RiskGauge heat={heat} width={180} label={t('risk.label')} /></div>}
          <button type="button" onPointerDown={(e) => { e.preventDefault(); vibrate(30); send({ type: 'cash' }); }}
            style={{ position: 'relative', width: 280, height: 280, borderRadius: '50%', border: 0, background: PINK, color: '#fff', boxShadow: `0 10px 0 ${PINK_D}, 0 0 40px ${PINK}88`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, touchAction: 'manipulation' }}>
            <span className="display" style={{ fontSize: 34, fontWeight: 800 }}>{t('phone.cash')}</span>
            <span className="display" style={{ fontSize: 28, fontWeight: 800, color: '#FFD447' }}>+{Math.floor(view.pot * m * view.mult).toLocaleString(LOCALE)}</span>
          </button>
          <p className="muted" style={{ position: 'relative', textAlign: 'center' }}>{view.stake > 0 ? t('phone.pot', { pot: view.pot, stake: view.stake }) : t('phone.hint')}</p>
        </div>
      );
    }
    case 'crashed':
      return (
        <div className="anim-fade" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center' }}>
          {view.m != null && <Confetti pieces={12} />}
          <Avatar player={me} size={100} />
          <h1 style={{ fontSize: 30 }}>{view.m != null ? t('phone.safe', { m: fmt(view.m, lang) }) : t('phone.busted', { m: fmt(view.crashAt, lang) })}</h1>
          <span className="display" style={{ fontSize: 56, fontWeight: 800, color: view.gain >= 0 ? 'var(--yellow)' : '#FF3B4E' }}>{view.gain >= 0 ? '+' : ''}{view.gain.toLocaleString(LOCALE)}</span>
          {view.stake > 0 && <p style={{ fontWeight: 700 }}>{view.m != null ? t('phone.potWon', { pot: view.pot }) : t('phone.stakeLost', { stake: view.stake })}</p>}
          <p className="muted">{t('phone.total', { n: view.total.toLocaleString(LOCALE) })}</p>
        </div>
      );
    case 'tallyWait':
      return <PhoneWait title={t('tally.title')} text={t('lookAtTv')} emoji={<Avatar player={me} size={110} />} />;
    case 'finalMe':
      return <PhoneWait title={t('me.place', { place: view.place, of: view.of })} text={`${t('me.score', { n: view.score.toLocaleString(LOCALE) })} · ${t('tally.extraShort', { n: (view.extra >= 0 ? '+' : '') + view.extra.toLocaleString(LOCALE) })}`} emoji={<Avatar player={me} size={110} />} />;
    default:
      return <PhoneWait title={t('lookAtTv')} emoji={<Avatar player={me} size={96} />} />;
  }
}

export default { Host, Controller, film: { texts, draw: drawFilm, sounds: FILM_SOUNDS } } satisfies GameClientModule;
