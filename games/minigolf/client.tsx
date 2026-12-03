import { useEffect, useMemo, useRef, useState } from 'react';
import type { ControllerViewProps, GameClientModule, HostViewProps } from '@up/sdk';
import { PhoneWait, gameNow, sfx, useServerNow, useStream, vibrate } from '@up/ui';
import { SETS } from './courses';
import { BALL_R, holeCycle, simulate, type Hole, type Pt } from './engine';
import { C2, THEMES, drawBall, drawBurst, drawMills, drawTrail, renderStatic, scr, type Burst, type DesignLike, type Theme } from './render';

const COLORS = ['#E8364F', '#3B7BE8', '#FFC93C', '#F28C28', '#9B5DE5', '#19B5A5', '#FF7AB8', '#8BE37A', '#F4F1E8', '#00B4D8', '#B5179E', '#6B3E26', '#FFD6A5', '#7A8B99', '#2B2D9E', '#C9F04A'];
const FONT = "'Baloo 2', var(--display), sans-serif";
const getHole = (set: string, idx: number): Hole => (SETS.find((s) => s.id === set) ?? SETS[0]).holes[idx];
const theme = (set: string): Theme => THEMES[set] ?? THEMES.freizeitpark;
/** Ball je Spieler: x, y, in der Luft, Drehung×10, eingelocht, rollt gerade (fehlt bei alten Bildern) */
interface Frame { k: number; turn: number; b: [number, number, number, number, number, number?][]; ev: Record<string, string[]> }

function useStatic(hole: Hole, th: Theme) {
  return useMemo(() => (typeof document === 'undefined' ? null : renderStatic(hole, th, 2)), [hole, th]);
}
function bbox(h: Hole) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of h.poly) { const [sx, sy] = scr(h, x, y); x0 = Math.min(x0, sx); y0 = Math.min(y0, sy - 50); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy); }
  return { x0: x0 - 30, y0: y0 - 30, x1: x1 + 30, y1: y1 + 30 };
}

/** Vorschau: kurz die ganze Bahn, dann vom Abschlag zum Loch fliegen und wieder herauszoomen */
const PREVIEW_MS = 7000;
function camera(h: Hole, box: { x0: number; y0: number; x1: number; y1: number }, t: number) {
  const ease = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
  const full = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, z: 1 };
  const [tx, ty] = scr(h, ...h.tee), [cx, cy] = scr(h, ...h.cup);
  const Z = Math.min(2.4, Math.max(1.5, (box.x1 - box.x0) / 420));
  const mix = (a: typeof full, b: typeof full, u: number) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });
  const tee = { x: tx, y: ty, z: Z }, cup = { x: cx, y: cy - 10, z: Z };
  if (t < 1.6) return full;
  if (t < 2.6) return mix(full, tee, ease(t - 1.6));
  if (t < 4.9) { const u = ease((t - 2.6) / 2.3); const c = mix(tee, cup, u); c.z -= Math.sin(Math.PI * u) * Z * 0.25; return c; }
  if (t < 5.9) return mix(cup, full, ease(t - 4.9));
  return full;
}

function BallIcon({ design, size }: { design?: DesignLike; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !design) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = size * dpr; cv.height = size * dpr;
    const g = cv.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    drawBall(g, size / 2, size / 2 - size * 0.04, size * 0.4, design, COLORS);
  }, [design?.c, design?.p, design?.c2, design?.f, size]);
  return <canvas ref={ref} style={{ width: size, height: size, flex: '0 0 auto' }} aria-hidden="true" />;
}

/* ================= TV ================= */

function Host(props: HostViewProps) {
  const { view, t } = props;
  switch (view.screen) {
    case 'intro': return (
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 26, textAlign: 'center', background: 'radial-gradient(ellipse at center, #2E7D3A, #1F4D2B 75%)', color: '#FFF8E7', padding: 60 }}>
        <span className="anim-pop" style={{ background: '#43A24F', color: '#FFF8E7', fontFamily: FONT, fontWeight: 800, fontSize: 92, padding: '10px 44px', borderRadius: 26, boxShadow: '0 8px 0 #2E7D3A', transform: 'rotate(-3deg)' }}>{t('title')}</span>
        <p className="anim-up" style={{ fontSize: 28, maxWidth: 940, lineHeight: 1.35 }}>{t(view.free ? 'intro.free' : 'intro.text')}</p>
        <p className="anim-up" style={{ fontSize: 22, color: '#CFE3C9' }}>{t('intro.points')}</p>
      </div>
    );
    case 'designer': return <HostDesigner {...props} />;
    case 'hole': return <HostHole {...props} />;
    case 'card': return <Scorecard {...props} />;
  }
  return null;
}

function HostDesigner({ view, t, player }: HostViewProps) {
  const now = useServerNow(500);
  const ids = view.ids as string[];
  const big = ids.length <= 8 ? 96 : 64;
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, padding: '24px 30px', background: '#1F4D2B', color: '#FFF8E7' }}>
      <span style={{ fontFamily: FONT, fontWeight: 800, fontSize: 52 }}>{t('designer.title')}</span>
      <span style={{ fontSize: 22, color: '#CFE3C9' }}>{t('designer.sub')} · {Math.max(0, Math.ceil((view.until - now) / 1000))} s</span>
      <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignContent: 'center', gap: 22, padding: '24px 30px', background: '#3C9748', border: '10px solid #7A4A22', borderRadius: 30 }}>
        {ids.map((id) => {
          const p = player(id);
          const done = (view.done as string[]).includes(id);
          return (
            <div key={id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, width: big + 40 }}>
              <BallIcon design={view.designs[id]} size={big} />
              <svg width={30} height={26} viewBox="0 0 30 26" aria-hidden="true"><path d="M0 0 H30 L19 26 H11 Z" fill="#FFF8E7" /></svg>
              <b style={{ fontSize: 18 }}>{p?.name}</b>
              <span style={{ fontSize: 14, fontWeight: 800, color: done ? '#8BE37A' : '#FFD66B' }}>{done ? t('designer.done') : t('designer.busy')}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const W = 1280, H = 720, SIDE = 270;
/** Bereich, in den die Bahn eingepasst wird (links vom Spieler-Kasten, unter der Kopfzeile) */
const AREA = { x0: 14, y0: 60, x1: W - SIDE - 24, y1: H - 14 };
const holeClock = (clock0: number | undefined) => (clock0 ? (gameNow() - clock0) / 1000 : 0);

function HostHole({ view, t, player, room }: HostViewProps) {
  const hole = getHole(view.set, view.holeIdx);
  const th = theme(view.set);
  const stat = useStatic(hole, th);
  const frame = useStream<Frame>();
  const now = useServerNow(100);
  const ref = useRef<HTMLCanvasElement>(null);
  const ids = view.ids as string[];
  const box = useMemo(() => bbox(hole), [hole]);
  const sc = Math.min((AREA.x1 - AREA.x0) / (box.x1 - box.x0), (AREA.y1 - AREA.y0) / (box.y1 - box.y0));
  const st = useRef({ prev: null as Frame | null, cur: null as Frame | null, at: 0, trails: new Map<string, Pt[]>(), bursts: [] as Burst[], key: '', pvAt: 0, pvKey: 0, goKey: '' });

  useEffect(() => {
    const s = st.current;
    const key = `${view.holeNo}-${view.turn}`;
    if (s.key !== key) { s.key = key; s.trails.clear(); s.prev = s.cur = null; }
    if (view.phase === 'preview' && s.pvKey !== view.holeNo) {
      s.pvKey = view.holeNo;
      // Kamerafahrt an der restlichen Vorschauzeit ausrichten (falls der TV mitten drin neu lädt)
      const left = view.previewUntil ? Math.max(0, view.previewUntil - gameNow()) : PREVIEW_MS;
      s.pvAt = performance.now() - Math.max(0, PREVIEW_MS - left);
    }
    if (view.phase === 'go' && s.goKey !== key) {
      s.goKey = key;
      sfx.custom((x) => { x.tone(1400, 0.12, { type: 'sine', vol: 0.2 }); x.tone(1700, 0.5, { type: 'sine', vol: 0.18, at: 0.16, to: 1500 }); });
    }
  }, [view.holeNo, view.turn, view.phase]);
  useEffect(() => {
    const s = st.current;
    if (!frame || frame.k !== view.holeNo - 1) return;
    s.prev = s.cur; s.cur = frame; s.at = performance.now();
    for (const [id, evs] of Object.entries(frame.ev)) {
      const i = ids.indexOf(id);
      for (const e of new Set(evs)) {
        if (e === 'wall') sfx.custom((x) => x.tone(900, 0.04, { type: 'square', vol: 0.06 }));
        if (e === 'bump') sfx.custom((x) => x.tone(500, 0.12, { type: 'sine', vol: 0.14, to: 1200 }));
        if (e === 'lip') sfx.custom((x) => { x.tone(260, 0.06, { type: 'triangle', vol: 0.16 }); x.tone(200, 0.08, { type: 'triangle', vol: 0.1, at: 0.07 }); });
        if (e === 'tele') { s.trails.delete(id); sfx.custom((x) => { x.tone(400, 0.25, { type: 'sine', vol: 0.12, to: 1600 }); x.tone(1600, 0.2, { type: 'triangle', vol: 0.08, at: 0.18, to: 600 }); }); }
        if (e === 'jump') sfx.custom((x) => x.tone(300, 0.3, { type: 'sine', vol: 0.12, to: 900 }));
        if (e === 'splash') sfx.custom((x) => { x.noise(0.35, { filter: 700, vol: 0.25 }); x.tone(220, 0.25, { type: 'sine', vol: 0.12, to: 80 }); });
        if (e === 'cup' && i >= 0) {
          const d = view.designs[id] as DesignLike;
          const [cx, cy] = scr(hole, ...hole.cup);
          s.bursts.push({ x: cx, y: cy, t0: performance.now(), j: d?.j ?? 0, col: COLORS[d?.c ?? 0] });
          sfx.custom((x) => { x.tone(1320, 0.12, { type: 'sine', vol: 0.18 }); x.tone(1760, 0.2, { type: 'sine', vol: 0.16, at: 0.1 }); if (d?.j === 2) x.tone(660, 0.5, { type: 'triangle', vol: 0.15, at: 0.2, to: 990 }); });
        }
      }
    }
  }, [frame]);

  useEffect(() => {
    let raf = 0;
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d')!;
    const draw = () => {
      const s = st.current;
      const n = performance.now();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = th.bg; g.fillRect(0, 0, W, H);
      const cam = view.phase === 'preview' ? camera(hole, box, (n - s.pvAt) / 1000) : { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, z: 1 };
      g.save(); g.translate((AREA.x0 + AREA.x1) / 2, (AREA.y0 + AREA.y1) / 2); g.scale(sc * cam.z, sc * cam.z); g.translate(-cam.x, -cam.y);
      if (stat) g.drawImage(stat, 0, 0, hole.w, hole.h);
      const tau = holeClock(view.clock0);
      drawMills(g, hole, th, tau, 0, undefined, tau);
      // Rundenmodus: Bilder des laufenden Zugs. Freier Modus: jedes frische Bild (Bälle rollen einzeln los)
      const rolling = !!s.cur && s.cur.k === view.holeNo - 1 && (view.free ? n - s.at < 500 : view.phase === 'roll' && s.cur.turn === view.turn);
      const lerp = s.prev && s.cur ? Math.min(1, (n - s.at) / 34) : 1;
      ids.forEach((id, i) => {
        if ((view.inCup as string[]).includes(id) && !(rolling && s.cur!.b[i][4] === 0)) return;
        let x: number, y: number, air = 0, rot = 0;
        const moving = rolling && (s.cur!.b[i][5] ?? 1) === 1;
        if (!moving) s.trails.delete(id);
        if (rolling && s.cur) {
          const c = s.cur.b[i], p = s.prev?.b[i] ?? c;
          if (c[4]) return;
          const jump = Math.hypot(c[0] - p[0], c[1] - p[1]) > 60; // Teleporter: nicht über die Bahn gleiten
          x = jump ? c[0] : p[0] + (c[0] - p[0]) * lerp; y = jump ? c[1] : p[1] + (c[1] - p[1]) * lerp; air = c[2]; rot = c[3] / 10;
        } else {
          const pp = view.pos[id]; if (!pp) return; [x, y] = pp;
        }
        const [sx, sy] = scr(hole, x, y);
        const d = view.designs[id] as DesignLike;
        if (moving) {
          const tr = s.trails.get(id) ?? [];
          const last = tr[tr.length - 1];
          if (last && Math.hypot(last[0] - sx, last[1] - sy) > 80) tr.length = 0;
          if (!last || Math.hypot(last[0] - sx, last[1] - sy) > 4) { tr.push([sx, sy]); if (tr.length > 26) tr.shift(); s.trails.set(id, tr); }
          drawTrail(g, tr, d, COLORS);
        }
        drawBall(g, sx, sy, BALL_R * 1.15, d, COLORS, rot, !!air);
        if (!view.free && (view.phase === 'aim' || view.phase === 'go') && (view.ready as string[]).includes(id)) {
          g.fillStyle = '#3FC1A8'; g.strokeStyle = '#FFFFFF'; g.lineWidth = 2;
          g.beginPath(); g.arc(sx + 12, sy - 14, 8, 0, Math.PI * 2); g.fill(); g.stroke();
          g.beginPath(); g.moveTo(sx + 8, sy - 14); g.lineTo(sx + 11, sy - 11); g.lineTo(sx + 16, sy - 17); g.stroke();
        }
      });
      s.bursts = s.bursts.filter((b) => drawBurst(g, b, n));
      g.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [stat, view, sc, box]);

  const cd = view.countdownUntil && now < view.countdownUntil ? Math.ceil((view.countdownUntil - now) / 1000) : 0;
  const preview = view.phase === 'preview';
  const showPanel = preview && (!view.previewUntil || view.previewUntil - now > PREVIEW_MS - 1700);
  const goLeft = view.phase === 'go' && view.goUntil ? Math.max(0, view.goUntil - now) : 0;
  const notReady = ids.filter((id) => !(view.ready as string[]).includes(id) && !(view.inCup as string[]).includes(id));
  const name = hole.name[room.lang as 'de' | 'en'] ?? hole.name.de;
  const lastOne = ids.find((id) => !(view.inCup as string[]).includes(id) && !((view.finished as string[]) ?? []).includes(id));
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: th.bg }}>
      <canvas ref={ref} style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }} aria-hidden="true" />
      <div style={{ position: 'absolute', left: 22, top: 12, display: 'flex', alignItems: 'baseline', gap: 14, fontFamily: FONT, color: th.ink }}>
        <span style={{ background: th.ink, color: th.bg, fontWeight: 800, fontSize: 22, padding: '2px 14px', borderRadius: 10 }}>{t('hole', { n: view.holeNo, total: view.total })}</span>
        <span style={{ fontWeight: 800, fontSize: 30 }}>{name}</span>
        <span style={{ fontWeight: 600, fontSize: 22, color: th.accent }}>{t('par', { n: hole.par })}</span>
      </div>
      {!preview && view.phase !== 'go' && (
        <div style={{ position: 'absolute', left: (AREA.x0 + AREA.x1) / 2 + 120, top: 10, transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 12, background: cd ? '#FFFFFF' : 'rgba(0,0,0,0.55)', color: cd ? '#5A2342' : '#FFF8E7', border: cd ? '4px solid #E8364F' : 'none', borderRadius: 999, padding: cd ? '4px 20px 4px 6px' : '6px 22px', fontWeight: 800, fontSize: 20, whiteSpace: 'nowrap' }}>
          {cd > 0 && <span style={{ width: 44, height: 44, borderRadius: '50%', background: '#E8364F', color: '#FFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontSize: 28 }}>{cd}</span>}
          {view.free
            ? <span>{cd && lastOne ? t('lastOne', { name: player(lastOne)?.name ?? '' }) : t('free.banner')}</span>
            : <span>{t('turn', { n: view.turn + 1 })} · {view.phase === 'roll' ? t('rolling') : cd && notReady.length === 1 ? t('allButOne', { name: player(notReady[0])?.name ?? '' }) : t('aiming')}</span>}
        </div>
      )}
      {showPanel && (
        <div className="anim-pop" style={{ position: 'absolute', left: (AREA.x0 + AREA.x1) / 2, top: '46%', transform: 'translate(-50%,-50%)', background: th.panel, color: th.ink, border: `6px solid ${th.wood}`, borderRadius: 26, padding: '20px 40px', textAlign: 'center', fontFamily: FONT }}>
          <div style={{ fontSize: 26, fontWeight: 600 }}>{t('hole', { n: view.holeNo, total: view.total })}</div>
          <div style={{ fontSize: 52, fontWeight: 800 }}>{name}</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: th.accent }}>{t('par', { n: hole.par })}</div>
        </div>
      )}
      {view.phase === 'go' && <GoBanner th={th} t={t} left={goLeft} />}
      <aside style={{ position: 'absolute', right: 14, top: 14, width: SIDE - 14, maxHeight: H - 28, background: th.panel, color: th.ink, border: `3px solid ${th.candy ? '#FF9EC4' : th.wood2}`, borderRadius: 18, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 6, boxSizing: 'border-box' }}>
        <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: 17, color: th.accent, display: 'flex', justifyContent: 'space-between' }}><span>{t('players')}</span><span>{t('strokes')}</span></div>
        {ids.map((id) => {
          const ok = (view.inCup as string[]).includes(id);
          const rd = !view.free && (view.ready as string[]).includes(id);
          const rl = view.free && ((view.rolling as string[]) ?? []).includes(id);
          const out = view.free && ((view.finished as string[]) ?? []).includes(id);
          return (
            <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: ids.length > 10 ? 14 : 17, fontWeight: 800 }}>
              <BallIcon design={view.designs[id]} size={ids.length > 10 ? 18 : 22} />
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{player(id)?.name}</span>
              <span style={{ color: ok ? '#8BE37A' : out ? '#E8364F' : rl || (view.phase === 'aim' && rd) ? '#3FC1A8' : undefined }}>{ok ? '✓ ' : out ? '✗ ' : rl ? t('status.rolling') + ' · ' : view.phase === 'aim' && rd ? t('isReady') + ' · ' : ''}{view.strokes[id] ?? 0}</span>
            </div>
          );
        })}
      </aside>
    </div>
  );
}

/** „Achtung!“-Moment, bevor alle Bälle losrollen: lenkt die Blicke vom Handy auf den Fernseher */
function GoBanner({ th, t, left }: { th: Theme; t: HostViewProps['t']; left: number }) {
  const frac = Math.min(1, left / 2400);
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', paddingRight: SIDE, pointerEvents: 'none', background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 30%, rgba(0,0,0,0.35) 100%)' }}>
      <div className="anim-pop" style={{ position: 'relative', background: th.panel, color: th.ink, border: `8px solid ${th.accent}`, borderRadius: 34, padding: '22px 56px 26px', textAlign: 'center', fontFamily: FONT, boxShadow: '0 20px 50px rgba(0,0,0,0.35)' }}>
        <div style={{ position: 'absolute', inset: -22, borderRadius: 50, border: `5px solid ${th.accent}`, opacity: 0.6, transform: `scale(${1 + (1 - frac) * 0.12})` }} />
        <div style={{ fontSize: 30, fontWeight: 700 }}>{t('go.kicker')}</div>
        <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05 }}>{t('go.title')}</div>
        <div style={{ height: 12, borderRadius: 6, background: 'rgba(0,0,0,0.15)', marginTop: 14, overflow: 'hidden' }}>
          <div style={{ width: `${frac * 100}%`, height: 12, background: th.accent, transition: 'width 0.1s linear' }} />
        </div>
      </div>
    </div>
  );
}

const CARD = {
  freizeitpark: { bg: '#1F4D2B', frame: '#7A4A22', paper: '#FFF8E7', band: '#2E7D3A', bandInk: '#FFF8E7', ink: '#23301F', soft: '#5B6B55', line: '#D8CFB8', win: '#E5F4E4', star: '#FFD66B', chip: '#F3E6C4', stamp: '#B5462E', under: '#2E7D3A', over: '#B5462E' },
  bonbon: { bg: '#FFE3EE', frame: 'repeating-linear-gradient(45deg, #E8364F 0 18px, #FFFFFF 18px 36px)', paper: '#FFFFFF', band: '#8E5BD9', bandInk: '#FFFFFF', ink: '#5A2342', soft: '#8A5A75', line: '#F3C6D8', win: '#FFE3EE', star: '#FFB547', chip: '#E2F8F3', stamp: '#E8364F', under: '#1E8C76', over: '#C2203A' },
} as const;

function Cell({ v, par, c }: { v?: number; par: number; c: (typeof CARD)[keyof typeof CARD] }) {
  if (v === undefined) return <span />;
  const base = { width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 17, boxSizing: 'border-box' as const };
  if (v === 1) return (
    <span style={{ position: 'relative', width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width={34} height={34} viewBox="-19 -19 38 38" style={{ position: 'absolute', inset: 0 }} aria-hidden="true"><path d="M0 -17 L5 -6 L17 -5 L8 3 L11 15 L0 9 L-11 15 L-8 3 L-17 -5 L-5 -6 Z" fill={c.star} stroke={c.ink} strokeWidth={2} strokeLinejoin="round" /></svg>
      <span style={{ position: 'relative', fontWeight: 800, fontSize: 15, marginTop: 3 }}>1</span>
    </span>
  );
  const d = v - par;
  const style = d <= -1 ? { borderRadius: '50%', border: `2px solid ${c.under}`, color: c.under } : d === 1 ? { border: `2px solid ${c.over}`, borderRadius: 4 } : d >= 2 ? { border: `2px solid ${c.over}`, borderRadius: 4, boxShadow: `0 0 0 2px ${c.paper}, 0 0 0 4px ${c.over}` } : {};
  return <span style={{ ...base, ...style }}>{v}</span>;
}

function Scorecard({ view, t, player }: HostViewProps) {
  const c = CARD[(view.set as keyof typeof CARD)] ?? CARD.freizeitpark;
  const holes = view.holes as { par: number; set: string }[];
  const rows = view.rows as { id: string; card: number[]; total: number; toPar: number }[];
  const n = holes.length;
  const cols = `46px 160px repeat(${n}, minmax(0, 1fr)) 70px 64px`;
  const parSum = holes.reduce((a, h) => a + h.par, 0);
  const small = n > 9;
  const rowH = rows.length > 10 ? 30 : 40;
  const fmt = (d: number) => (d === 0 ? '±0' : d > 0 ? `+${d}` : `−${-d}`);
  const champ = view.final ? rows[0] : null;
  return (
    <div style={{ position: 'absolute', inset: 0, background: c.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: c.ink, fontFamily: 'Nunito, var(--body), sans-serif' }}>
      <div style={{ width: 1060, padding: 10, borderRadius: 26, background: c.frame, boxShadow: '0 18px 40px rgba(0,0,0,0.28)', transform: 'rotate(-0.6deg)', position: 'relative' }}>
        <div style={{ background: c.paper, borderRadius: 18, overflow: 'hidden' }}>
          <div style={{ background: c.band, color: c.bandInk, padding: '8px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontFamily: FONT, fontWeight: 800, fontSize: 28 }}>{t('card.title')}</span>
            <span style={{ fontWeight: 800, fontSize: 17 }}>{view.final ? t('card.final', { total: n }) : t('card.after', { n: view.played, total: n })} · {t('par', { n: parSum })}</span>
          </div>
          <div style={{ padding: '6px 20px 0' }}>
            <div style={{ display: 'grid', gridTemplateColumns: cols, alignItems: 'center', height: 28, fontWeight: 800, fontSize: small ? 12 : 14, color: c.soft, borderBottom: `2px solid ${c.line}` }}>
              <span>{t('card.place')}</span><span>{t('card.player')}</span>
              {holes.map((_, i) => <span key={i} style={{ textAlign: 'center', color: i === view.played - 1 ? c.ink : undefined }}>{i + 1}</span>)}
              <span style={{ textAlign: 'center' }}>{t('card.total')}</span><span style={{ textAlign: 'center' }}>{t('card.toPar')}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: cols, alignItems: 'center', height: 28, fontWeight: 800, fontSize: small ? 12 : 14, color: c.soft, borderBottom: `2px solid ${c.line}` }}>
              <span /><span>Par</span>{holes.map((h, i) => <span key={i} style={{ textAlign: 'center' }}>{h.par}</span>)}<span style={{ textAlign: 'center' }}>{parSum}</span><span />
            </div>
            {rows.map((r, i) => (
              <div key={r.id} style={{ display: 'grid', gridTemplateColumns: cols, alignItems: 'center', height: rowH, borderBottom: `1px dashed ${c.line}`, background: i === 0 ? c.win : 'transparent' }}>
                <span style={{ fontFamily: FONT, fontWeight: 800, fontSize: 20, paddingLeft: 6 }}>{rows.findIndex((o) => o.total === r.total) + 1}.</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 17, overflow: 'hidden', whiteSpace: 'nowrap' }}><BallIcon design={view.designs[r.id]} size={rowH - 8} />{player(r.id)?.name}</span>
                {holes.map((h, k) => <span key={k} style={{ display: 'flex', justifyContent: 'center', transform: small ? 'scale(.82)' : undefined }}><Cell v={r.card[k]} par={h.par} c={c} /></span>)}
                <span style={{ textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: 22 }}>{r.total}</span>
                <span style={{ textAlign: 'center', fontWeight: 800, fontSize: 17, color: r.toPar < 0 ? c.under : r.toPar > 0 ? c.over : c.ink }}>{fmt(r.toPar)}</span>
              </div>
            ))}
          </div>
          <div style={{ padding: '8px 20px 12px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: c.soft, marginRight: 6 }}>{t('card.legend')}</span>
            {(view.badges as { key: string; id: string; n?: number }[]).map((b) => <span key={b.key} style={{ background: c.chip, borderRadius: 999, padding: '4px 12px', fontSize: 14, fontWeight: 800 }}>{t('badge.' + b.key, { name: player(b.id)?.name ?? '', n: b.n ?? 0 })}</span>)}
          </div>
        </div>
        {champ && (
          <div className="anim-pop" style={{ position: 'absolute', right: -50, top: -44, width: 120, height: 120, borderRadius: '50%', border: `5px solid ${c.stamp}`, color: c.stamp, background: 'rgba(255,255,255,0.7)', transform: 'rotate(-14deg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontWeight: 800, lineHeight: 1 }}>
            <BallIcon design={view.designs[champ.id]} size={30} />
            <span style={{ fontSize: 15, marginTop: 2 }}>{t('champ')}</span>
            <span style={{ fontSize: 13, marginTop: 3 }}>{player(champ.id)?.name} · {fmt(champ.toPar)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= Handy ================= */

function Controller(props: ControllerViewProps) {
  const { view, t, me } = props;
  switch (view.screen) {
    case 'designer': return <PhoneDesigner {...props} />;
    case 'aim': return <PhoneAim {...props} />;
    case 'preview': return <PhoneWait title={t('hole', { n: view.holeNo, total: view.total })} text={`${getHole(view.set, view.holeIdx).name[props.room.lang] ?? ''} · ${t('par', { n: view.par })}`} emoji={<BallIcon design={view.design} size={96} />} />;
    case 'go': return <PhoneGo {...props} />;
    case 'roll': return <PhoneWait title={t('roll.phone')} text={t('lookAtTv')} emoji={<BallIcon design={view.design} size={96} />} />;
    case 'inCup': return <PhoneWait title={view.strokes === 1 ? t('ace') : t('cup.phone')} text={`${t('cup.with', { n: view.strokes })} · ${t('cup.wait')}`} emoji={<BallIcon design={view.design} size={110} />} />;
    case 'out': return <PhoneWait title={t('out.title')} text={t('out.text')} emoji={<BallIcon design={view.design} size={96} />} />;
    case 'card': return <PhoneWait title={t('me.place', { place: view.place, of: view.of })} text={t('me.total', { n: view.total, par: view.toPar === 0 ? '±0' : view.toPar > 0 ? `+${view.toPar}` : `−${-view.toPar}` })} emoji={<BallIcon design={view.design} size={110} />} />;
    default: return <PhoneWait title={t('title')} text={t('lookAtTv')} emoji={<span style={{ fontSize: 64 }}>⛳</span>} />;
  }
  void me;
}

const PART_N: Record<string, number> = { p: 8, f: 8, s: 6, j: 6 };

/** Designer-Vorschau für Spur und Jubel: der Ball rollt eine Kurve entlang ins Loch, dann jubelt er */
function DesignPreview({ design }: { design: DesignLike }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const W2 = 330, H2 = 150, ROLL = 2.2, PAUSE = 1.7;
  const st = useRef({ t0: performance.now(), trail: [] as Pt[], burst: null as Burst | null, d: design });
  st.current.d = design;
  // neue Auswahl → Vorschau läuft sofort von vorn
  useEffect(() => { const s = st.current; s.t0 = performance.now(); s.trail = []; s.burst = null; }, [design.s, design.j]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W2 * dpr; cv.height = H2 * dpr;
    const g = cv.getContext('2d')!;
    const cup: Pt = [W2 - 46, H2 / 2 + 8];
    let raf = 0;
    const draw = () => {
      const s = st.current, n = performance.now();
      let t = (n - s.t0) / 1000;
      if (t > ROLL + PAUSE) { s.t0 = n; s.trail = []; s.burst = null; t = 0; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // kleines Stück Bahn
      g.fillStyle = '#7A4A22'; g.fillRect(0, 0, W2, H2);
      g.save(); g.beginPath(); g.rect(10, 10, W2 - 20, H2 - 20); g.clip();
      for (let x = 10; x < W2; x += 20) for (let y = 10; y < H2; y += 20) { g.fillStyle = ((x + y) / 20) % 2 ? '#3C9748' : '#4CAF57'; g.fillRect(x, y, 20, 20); }
      g.fillStyle = '#10180F'; g.beginPath(); g.arc(cup[0], cup[1], 11, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#FFFFFF'; g.lineWidth = 3; g.beginPath(); g.moveTo(cup[0], cup[1]); g.lineTo(cup[0], cup[1] - 46); g.stroke();
      g.fillStyle = '#E8364F'; g.beginPath(); g.moveTo(cup[0], cup[1] - 46); g.lineTo(cup[0] + 22, cup[1] - 39); g.lineTo(cup[0], cup[1] - 32); g.fill();
      if (t < ROLL) {
        const u = t / ROLL, e = 1 - (1 - u) * (1 - u); // bremst zum Loch hin ab
        const x = 34 + (cup[0] - 34) * e, y = cup[1] - Math.sin(e * Math.PI * 1.5) * 34 * (1 - e);
        const last = s.trail[s.trail.length - 1];
        if (!last || Math.hypot(last[0] - x, last[1] - y) > 4) { s.trail.push([x, y]); if (s.trail.length > 28) s.trail.shift(); }
        drawTrail(g, s.trail, s.d, COLORS);
        drawBall(g, x, y, 13, s.d, COLORS, e * 14);
      } else {
        if (!s.burst) { s.burst = { x: cup[0], y: cup[1], t0: n, j: s.d.j ?? 0, col: COLORS[s.d.c] }; vibrate(15); }
        if (s.trail.length > 1) { s.trail.shift(); drawTrail(g, s.trail, s.d, COLORS); }
        drawBurst(g, s.burst, n);
      }
      g.restore();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} style={{ width: W2, maxWidth: '100%', height: H2, borderRadius: 14 }} aria-hidden="true" />;
}
function PhoneDesigner({ view, t, send }: ControllerViewProps) {
  const [tab, setTab] = useState<'c' | 'p' | 'f' | 's' | 'j'>('c');
  const d = view.design as DesignLike;
  const set = (patch: Partial<DesignLike> & { done?: boolean }) => { vibrate(15); send({ type: 'design', ...d, done: view.done, ...patch }); };
  const taken = new Set(view.taken as number[]);
  const btn = (active: boolean) => ({ minHeight: 44, borderRadius: 12, border: `2px solid ${active ? '#2E7D3A' : '#D8CFB8'}`, background: active ? '#E5F4E4' : '#FFFFFF', color: '#23301F', fontWeight: 800, fontSize: 14, padding: '4px 8px' });
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 20, display: 'flex', flexDirection: 'column', gap: 10, background: '#FFF8E7', color: '#23301F', padding: 'max(54px, calc(env(safe-area-inset-top) + 44px)) 16px max(16px, env(safe-area-inset-bottom))' }}>
      <b style={{ fontFamily: FONT, fontSize: 24 }}>{t('designer.title')}</b>
      <div style={{ display: 'flex', justifyContent: 'center' }}>{tab === 's' || tab === 'j' ? <DesignPreview design={d} /> : <BallIcon design={d} size={150} />}</div>
      <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
        {(['c', 'p', 'f', 's', 'j'] as const).map((k) => <button key={k} type="button" onClick={() => setTab(k)} style={{ ...btn(tab === k), background: tab === k ? '#2E7D3A' : '#FFFFFF', color: tab === k ? '#FFF8E7' : '#23301F' }}>{t('tab.' + k)}</button>)}
      </div>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {tab === 'c' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>
            {COLORS.map((col, i) => <button key={i} type="button" aria-label={col} disabled={taken.has(i)} onClick={() => set({ c: i })} style={{ height: 52, borderRadius: 14, background: col, border: d.c === i ? '4px solid #2E7D3A' : '2px solid #D8CFB8', opacity: taken.has(i) ? 0.25 : 1 }} />)}
          </div>
        )}
        {tab !== 'c' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
            {Array.from({ length: PART_N[tab] }, (_, i) => (
              <button key={i} type="button" onClick={() => set({ [tab]: i })} style={{ ...btn((d as any)[tab] === i), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                {(tab === 'p' || tab === 'f') && <BallIcon design={{ ...d, [tab]: i }} size={38} />}
                <span>{t(`${tab}.${i}`)}</span>
              </button>
            ))}
          </div>
        )}
        {tab === 'p' && (
          <div style={{ marginTop: 12 }}>
            <b style={{ fontSize: 14 }}>{t('second')}</b>
            <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              {C2.map((col, i) => <button key={i} type="button" aria-label={col} onClick={() => set({ c2: i })} style={{ width: 40, height: 40, borderRadius: '50%', background: col, border: d.c2 === i ? '4px solid #2E7D3A' : '2px solid #D8CFB8' }} />)}
            </div>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" onClick={() => { const free = COLORS.map((_, i) => i).filter((i) => !taken.has(i)); set({ c: free[Math.floor(Math.random() * free.length)] ?? d.c, p: Math.floor(Math.random() * 8), c2: Math.floor(Math.random() * 8), f: Math.floor(Math.random() * 8), s: Math.floor(Math.random() * 6), j: Math.floor(Math.random() * 6) }); }}
          style={{ height: 58, padding: '0 18px', borderRadius: 18, border: '3px solid #2E7D3A', background: '#FFFFFF', color: '#2E7D3A', fontWeight: 800, fontSize: 16 }}>{t('random')}</button>
        <button type="button" onClick={() => set({ done: !view.done })} style={{ flex: 1, height: 58, borderRadius: 18, border: 0, background: view.done ? '#D8CFB8' : '#2E7D3A', color: view.done ? '#23301F' : '#FFF8E7', fontFamily: FONT, fontWeight: 800, fontSize: 22 }}>{view.done ? t('edit') : t('ready')}</button>
      </div>
    </div>
  );
}

function PhoneAim({ view, t, send, room }: ControllerViewProps) {
  const hole = getHole(view.set, view.holeIdx);
  const th = theme(view.set);
  const stat = useStatic(hole, th);
  const now = useServerNow(250);
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [shot, setShot] = useState<{ angle: number; power: number } | null>(view.shot ?? null);
  const [locked, setLocked] = useState(!!view.shot);
  const [zoom, setZoom] = useState(1.1);
  /** Mittelpunkt der Ansicht (Bahn-Bildschirmkoordinaten); null = auf dem Ball */
  const [center, setCenter] = useState<Pt | null>(null);
  const ui = useRef({ mode: '' as '' | 'sling' | 'dir' | 'pow' | 'pinch' | 'pan', sx: 0, sy: 0, a0: 0, p0: 0, d0: 0, z0: 1, m0: [0, 0] as Pt, c0: [0, 0] as Pt, pts: new Map<number, [number, number]>(), lastSend: 0 });
  const [bx, by] = view.pos as [number, number];
  const ready = !!view.ready;
  const size = { w: 370, h: 470 };
  const moving = holeCycle(hole) > 0;

  useEffect(() => { setShot(view.shot ?? null); setLocked(!!view.shot); setCenter(null); }, [view.holeNo, view.turn, view.strokes]);
  const sendAim = (s: { angle: number; power: number }, force = false) => {
    if (view.free) return; // frei: erst beim Schlagen
    const n = Date.now();
    if (force || n - ui.current.lastSend > 300) { ui.current.lastSend = n; send({ type: 'aim', ...s }); }
  };

  // Bildschirm ↔ Welt
  const S = zoom;
  const ballW = scr(hole, bx, by);
  const [cxs, cys] = center ?? ballW;
  const toScreen = (x: number, y: number): Pt => [size.w / 2 + (x - cxs) * S, size.h / 2 + (y - cys) * S];
  const ballS = toScreen(ballW[0], ballW[1]);

  // Zeichnen läuft dauernd: Mühlen und Tore bewegen sich live, die Zielhilfe rechnet mit ihrem aktuellen Stand
  const live = useRef({ shot, locked, S, cxs, cys, ballS, path: null as Pt[] | null, key: '' });
  live.current.shot = shot; live.current.locked = locked; live.current.S = S; live.current.cxs = cxs; live.current.cys = cys; live.current.ballS = ballS;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = size.w * dpr; cv.height = size.h * dpr;
    const g = cv.getContext('2d')!;
    let raf = 0;
    const draw = () => {
      const L = live.current;
      const tau = holeClock(view.clock0);
      // Zielhilfe: nur ein Stück des Wegs (bis kurz nach dem ersten Abpraller, höchstens die halbe Strecke)
      const key = L.shot && L.shot.power > 0.02 ? `${L.shot.angle.toFixed(4)}|${L.shot.power.toFixed(4)}|${moving ? Math.floor(tau * 10) : 0}` : '';
      if (key !== L.key) {
        L.key = key;
        L.path = null;
        if (key && L.shot) {
          const r = simulate(hole, bx, by, L.shot.angle, L.shot.power, tau, { trace: true });
          const pts = r.pts;
          let total = 0;
          for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
          let end = r.bounceIdx >= 0 ? Math.min(pts.length, r.bounceIdx + 5) : pts.length;
          let acc = 0;
          for (let i = 1; i < end; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc > total * 0.5) { end = i; break; } }
          L.path = pts.slice(0, Math.max(2, end)).map(([x, y]) => scr(hole, x, y));
        }
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = th.bg; g.fillRect(0, 0, size.w, size.h);
      g.save(); g.translate(size.w / 2 - L.cxs * L.S, size.h / 2 - L.cys * L.S); g.scale(L.S, L.S);
      if (stat) g.drawImage(stat, 0, 0, hole.w, hole.h);
      drawMills(g, hole, th, tau, 0, undefined, tau);
      for (const o of (view.others as [number, number][]) ?? []) { if (!o) continue; const [ox2, oy2] = scr(hole, o[0], o[1]); g.globalAlpha = 0.5; g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(ox2, oy2, BALL_R, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
      if (L.path) {
        const pts = L.path;
        g.save(); g.setLineDash([2, 10]); g.lineCap = 'round'; g.lineWidth = 4;
        for (let i = 1; i < pts.length; i++) {
          if (Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) > 60) continue;
          g.strokeStyle = `rgba(255,248,231,${Math.min(1, (pts.length - i) / 10)})`;
          g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke();
        }
        g.restore();
      }
      drawBall(g, ballW[0], ballW[1], BALL_R * 1.2, view.design, COLORS);
      g.restore();
      // Griffe (in Bildschirm-Pixeln)
      if (L.shot && L.locked) {
        const a = L.shot.angle, dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx;
        const [x0, y0] = L.ballS;
        const outline = (fn: () => void, col: string) => { g.save(); g.strokeStyle = '#FFFFFF'; g.fillStyle = '#FFFFFF'; g.lineWidth = 13; g.lineCap = 'round'; g.lineJoin = 'round'; fn(); g.restore(); g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 7; g.lineCap = 'round'; fn(); g.restore(); };
        const P = (u: number, v: number): Pt => [x0 + px * u - dx * v, y0 + py * u - dy * v];
        const tri = (a1: Pt, a2: Pt, a3: Pt) => { g.beginPath(); g.moveTo(...a1); g.lineTo(...a2); g.lineTo(...a3); g.closePath(); g.fill(); if (g.lineWidth > 8) g.stroke(); };
        const arc = () => { g.beginPath(); g.moveTo(...P(-60, -6)); g.quadraticCurveTo(...P(0, 30), ...P(60, -6)); g.stroke(); tri(P(-72, -13), P(-65, 3), P(-55, -15)); tri(P(72, -13), P(65, 3), P(55, -15)); };
        const pow = () => { g.beginPath(); g.moveTo(...P(0, 42)); g.lineTo(...P(0, 88)); g.stroke(); tri(P(0, 26), P(-11, 43), P(11, 43)); tri(P(0, 104), P(-11, 87), P(11, 87)); };
        outline(arc, '#19B5A5');
        outline(pow, '#F28C28');
        drawBall(g, x0, y0, BALL_R * 1.2 * L.S, view.design, COLORS);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [stat, hole, bx, by, view.design, view.clock0, view.others]);

  const local = (e: React.PointerEvent): [number, number] => { const r = wrap.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * size.w, ((e.clientY - r.top) / r.height) * size.h]; };
  const twoFinger = () => {
    const [a, b] = [...ui.current.pts.values()];
    return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Pt };
  };
  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = local(e);
    const u = ui.current;
    u.pts.set(e.pointerId, p);
    // Zwei Finger: zoomen und verschieben (geht immer, auch wenn man schon bereit ist)
    if (u.pts.size === 2) { const tf = twoFinger(); u.mode = 'pinch'; u.d0 = tf.d; u.z0 = zoom; u.m0 = tf.m; u.c0 = [cxs, cys]; return; }
    u.sx = p[0]; u.sy = p[1]; u.c0 = [cxs, cys];
    if (ready) { u.mode = 'pan'; return; }
    if (shot && locked) {
      const a = shot.angle, dx = Math.cos(a), dy = Math.sin(a);
      const rx = p[0] - ballS[0], ry = p[1] - ballS[1];
      const along = -(rx * dx + ry * dy), across = rx * -dy + ry * dx;
      u.a0 = shot.angle; u.p0 = shot.power;
      if (along > 26 && along < 115 && Math.abs(across) < 26) u.mode = 'pow';
      else if (Math.abs(across) < 90 && along > -40 && along < 40) u.mode = 'dir';
      else u.mode = 'pan'; // daneben: Karte verschieben
      return;
    }
    u.mode = 'sling';
  };
  const onMove = (e: React.PointerEvent) => {
    const u = ui.current;
    if (!u.pts.has(e.pointerId)) return;
    const p = local(e);
    u.pts.set(e.pointerId, p);
    if (u.mode === 'pinch' && u.pts.size === 2) {
      const tf = twoFinger();
      const z = Math.max(0.35, Math.min(2.4, (u.z0 * tf.d) / (u.d0 || 1)));
      setZoom(z);
      setCenter([u.c0[0] - (tf.m[0] - u.m0[0]) / z, u.c0[1] - (tf.m[1] - u.m0[1]) / z]);
      return;
    }
    const mx = p[0] - u.sx, my = p[1] - u.sy;
    if (u.mode === 'pan') {
      if (Math.hypot(mx, my) > 6) setCenter([u.c0[0] - mx / zoom, u.c0[1] - my / zoom]);
    } else if (u.mode === 'sling') {
      const len = Math.hypot(mx, my);
      if (len < 8) return;
      const s = { angle: Math.atan2(-my, -mx), power: Math.min(1, len / 170) };
      setShot(s); sendAim(s);
    } else if (u.mode === 'dir' && shot) {
      const dx = Math.cos(u.a0), dy = Math.sin(u.a0);
      const across = mx * -dy + my * dx;
      const s = { angle: u.a0 + across * 0.0025, power: shot.power };
      setShot(s); sendAim(s);
    } else if (u.mode === 'pow' && shot) {
      const dx = Math.cos(u.a0), dy = Math.sin(u.a0);
      const back = -(mx * dx + my * dy);
      const s = { angle: shot.angle, power: Math.max(0.01, Math.min(1, u.p0 + back / 400)) };
      setShot(s); sendAim(s);
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const u = ui.current;
    u.pts.delete(e.pointerId);
    if (u.mode === 'sling' && shot) { setLocked(true); vibrate(20); sendAim(shot, true); }
    else if ((u.mode === 'dir' || u.mode === 'pow') && shot) sendAim(shot, true);
    if (u.mode === 'pinch' && u.pts.size === 1) { const [q] = [...u.pts.values()]; u.mode = 'pan'; u.sx = q[0]; u.sy = q[1]; u.c0 = [cxs, cys]; return; }
    if (u.pts.size === 0) u.mode = '';
  };

  const cd = view.countdownUntil && now < view.countdownUntil ? Math.ceil((view.countdownUntil - now) / 1000) : 0;
  const pw = Math.round((shot?.power ?? 0) * 100);
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 20, display: 'flex', flexDirection: 'column', gap: 8, background: th.candy ? '#5A2342' : '#1F4D2B', color: '#FFF8E7', padding: 'max(54px, calc(env(safe-area-inset-top) + 44px)) 12px max(14px, env(safe-area-inset-bottom))', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <BallIcon design={view.design} size={34} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <b style={{ fontFamily: FONT, fontSize: 19, lineHeight: 1.1 }}>{t('hole', { n: view.holeNo, total: view.total })} · {hole.name[room.lang as 'de' | 'en'] ?? hole.name.de}</b>
          <span style={{ fontSize: 13, color: '#CFE3C9' }}>{t('par', { n: view.par })} · {t('my.stroke', { n: view.strokes + 1 })}</span>
        </div>
        {cd > 0 && <span style={{ background: '#E8364F', color: '#FFF', fontWeight: 800, fontSize: 14, padding: '4px 10px', borderRadius: 999 }}>{t('countdown', { n: cd })}</span>}
      </div>
      <div ref={wrap} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        style={{ position: 'relative', width: '100%', maxWidth: `calc((100dvh - 230px) * ${size.w / size.h})`, alignSelf: 'center', aspectRatio: `${size.w} / ${size.h}`, borderRadius: 18, overflow: 'hidden', touchAction: 'none', opacity: ready ? 0.75 : 1, boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.18)' }}>
        <canvas ref={ref} style={{ width: '100%', height: '100%', display: 'block' }} aria-label={t('aim.hint')} />
        <span style={{ position: 'absolute', left: 10, top: 10, background: 'rgba(16,24,15,0.78)', borderRadius: 10, padding: '3px 9px', fontSize: 12, fontWeight: 800 }}>{ready ? t('aim.waiting') : locked ? t('aim.fine') : t('aim.hint')}</span>
        <span style={{ position: 'absolute', left: 10, bottom: 10, background: 'rgba(16,24,15,0.78)', borderRadius: 10, padding: '3px 9px', fontSize: 12, fontWeight: 800, color: '#CFE3C9' }}>{t('aim.zoom')}</span>
        {center && (
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setCenter(null)}
            style={{ position: 'absolute', right: 10, bottom: 10, minHeight: 36, borderRadius: 12, border: '2px solid #FFF8E7', background: 'rgba(16,24,15,0.85)', color: '#FFF8E7', fontWeight: 800, fontSize: 13, padding: '4px 12px' }}>{t('aim.toBall')}</button>
        )}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 14 }}><span>{t('aim.power')} <span style={{ fontWeight: 600, color: '#CFE3C9', fontSize: 12 }}>· {t('aim.bar')}</span></span><span>{pw} %</span></div>
        <PowerBar value={shot?.power ?? 0} disabled={ready}
          onChange={(v, end) => {
            // ohne Richtung zielt die Leiste erst einmal aufs Loch
            const angle = shot?.angle ?? Math.atan2(hole.cup[1] - by, hole.cup[0] - bx);
            const s = { angle, power: v };
            setShot(s); setLocked(true); sendAim(s, end);
          }} />
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 'auto' }}>
        <button type="button" disabled={ready || !locked} onClick={() => { setLocked(false); setShot(null); }} style={{ height: 60, padding: '0 16px', borderRadius: 18, border: '3px solid #CFE3C9', background: 'transparent', color: '#FFF8E7', fontWeight: 800, fontSize: 15 }}>{t('aim.again')}</button>
        {view.free
          ? <button type="button" disabled={!shot} onClick={() => { vibrate(40); if (shot) send({ type: 'shoot', ...shot, at: holeClock(view.clock0) }); }}
              style={{ flex: 1, height: 60, borderRadius: 18, border: 0, background: '#FFD66B', color: '#1F4D2B', fontFamily: FONT, fontWeight: 800, fontSize: 24, opacity: shot ? 1 : 0.5 }}>{t('aim.shoot')}</button>
          : <button type="button" disabled={!shot} onClick={() => { vibrate(30); if (shot) send({ type: 'ready', ...shot, on: !ready, at: holeClock(view.clock0) }); }}
              style={{ flex: 1, height: 60, borderRadius: 18, border: 0, background: ready ? '#D8CFB8' : '#FFD66B', color: '#1F4D2B', fontFamily: FONT, fontWeight: 800, fontSize: 24 }}>{ready ? t('aim.unready') : t('aim.ready')}</button>}
      </div>
    </div>
  );
}

/** Stärke-Leiste: antippen oder ziehen stellt die Stärke ein (1–100 %) */
function PowerBar({ value, disabled, onChange }: { value: number; disabled: boolean; onChange: (v: number, end: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const at = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return Math.max(0.01, Math.min(1, (e.clientX - r.left) / r.width)); };
  const pct = Math.round(value * 100);
  return (
    <div ref={ref} role="slider" aria-valuemin={1} aria-valuemax={100} aria-valuenow={pct}
      onPointerDown={(e) => { if (disabled) return; (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = true; onChange(at(e), false); }}
      onPointerMove={(e) => { if (drag.current) onChange(at(e), false); }}
      onPointerUp={(e) => { if (!drag.current) return; drag.current = false; onChange(at(e), true); vibrate(10); }}
      onPointerCancel={() => { drag.current = false; }}
      style={{ position: 'relative', height: 34, display: 'flex', alignItems: 'center', touchAction: 'none', opacity: disabled ? 0.5 : 1 }}>
      <div style={{ width: '100%', height: 16, borderRadius: 8, background: '#10180F', overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: 16, background: 'linear-gradient(90deg, #8BE37A, #FFD66B 70%, #F28C28)' }} />
      </div>
      <div style={{ position: 'absolute', left: `calc(${pct}% - 14px)`, width: 28, height: 28, borderRadius: '50%', background: '#FFF8E7', border: '4px solid #F28C28', boxSizing: 'border-box' }} />
    </div>
  );
}

/** Kurz vor dem Losrollen: Blick auf den Fernseher */
function PhoneGo({ view, t }: ControllerViewProps) {
  useEffect(() => { vibrate([60, 80, 60]); }, [view.turn, view.holeNo]);
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, background: '#FFD66B', color: '#1F4D2B', textAlign: 'center', padding: 24 }}>
      <div className="anim-pop" style={{ width: 140, height: 96, borderRadius: 14, border: '8px solid #1F4D2B', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <BallIcon design={view.design} size={60} />
        <span style={{ position: 'absolute', bottom: -26, left: '50%', width: 50, height: 10, marginLeft: -25, background: '#1F4D2B', borderRadius: 4 }} />
      </div>
      <b style={{ fontFamily: FONT, fontSize: 34, lineHeight: 1.1, marginTop: 14 }}>{t('go.phone')}</b>
      <span style={{ fontSize: 18, fontWeight: 700 }}>{t('go.phoneSub')}</span>
    </div>
  );
}

export default { Host, Controller } satisfies GameClientModule;
