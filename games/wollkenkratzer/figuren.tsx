/** Wollkenkratzer: Schafe, Zeichen, Würfel und Klänge für TV und Handy. */

import { useEffect, type CSSProperties, type ReactNode } from 'react';
import { sfx, type SynthApi } from '@up/ui';

export const INK = '#1D1336';
export const CREAM = '#FFF3D6';
export const GOLD = '#FFD85C';
export const KEYS = ['rosi', 'bert', 'gerti', 'goldie', 'wolke'] as const;
/** Farbe je Schaf, hell genug für dunkle Schrift */
export const WOOL = ['#F0606A', '#64A6FF', '#55CC7C', '#FFC93F', '#F6F1FC'];
export const DISPLAY = "'Lilita One', var(--display)";
export const img = (name: string) => `/game/wollkenkratzer/bilder/${name}.webp`;

/** Schrift und Bewegungen, einmal je Gerät */
const CSS = `
@font-face { font-family: 'Lilita One'; src: url(/game/wollkenkratzer/schriften/lilita-one.woff2) format('woff2'); font-display: swap; }
@property --tt-sway { syntax: '<number>'; inherits: true; initial-value: 0; }
@keyframes ttSway { from { --tt-sway: -1; } to { --tt-sway: 1; } }
@keyframes ttHopA { 0% { transform: scale(1.1,.86); } 12% { transform: translateY(0) scale(.94,1.1); } 50% { transform: translateY(-46px) scale(.97,1.05); } 86% { transform: translateY(0) scale(1.14,.84); } 100% { transform: none; } }
@keyframes ttHopB { 0% { transform: scale(1.1,.86); } 12% { transform: translateY(0) scale(.94,1.1); } 50% { transform: translateY(-46px) scale(.97,1.05); } 86% { transform: translateY(0) scale(1.14,.84); } 100% { transform: none; } }
@keyframes ttLeap { 0% { transform: scale(1.14,.82); } 15% { transform: scale(.92,1.12); } 50% { transform: translateY(-92px) rotate(-5deg) scale(.97,1.05); } 88% { transform: translateY(0) scale(1.16,.82); } 100% { transform: none; } }
@keyframes ttRing { 0% { transform: rotate(0); } 12% { transform: rotate(26deg); } 32% { transform: rotate(-24deg); } 52% { transform: rotate(18deg); } 72% { transform: rotate(-12deg); } 88% { transform: rotate(6deg); } 100% { transform: rotate(0); } }
@keyframes ttWave { 0% { transform: scale(.35); opacity: .9; } 100% { transform: scale(1.9); opacity: 0; } }
@keyframes ttBellIn { 0% { transform: translateY(-300px); } 70% { transform: translateY(14px); } 100% { transform: none; } }
@keyframes ttDim { from { opacity: 0; } to { opacity: 1; } }
@keyframes ttDieIn { 0% { transform: translateY(260px) rotate(50deg); opacity: 0; } 70% { transform: translateY(-14px) rotate(-6deg); opacity: 1; } 100% { transform: none; opacity: 1; } }
@keyframes ttDieOut { to { transform: translateY(300px) rotate(70deg); opacity: 0; } }
@keyframes ttPick { 0% { transform: scale(1); } 40% { transform: scale(1.5) rotate(-8deg); } 70% { transform: scale(1.32) rotate(6deg); } 100% { transform: scale(1.4); } }
@keyframes ttThrow {
  0% { transform: translate3d(-620px,-240px,0) rotateX(calc(var(--rx) + 1080deg)) rotateY(calc(var(--ry) + 900deg)); animation-timing-function: cubic-bezier(.5,.1,.9,.6); }
  24% { transform: translate3d(-300px,70px,0) rotateX(calc(var(--rx) + 720deg)) rotateY(calc(var(--ry) + 560deg)); animation-timing-function: cubic-bezier(.2,.6,.5,1); }
  36% { transform: translate3d(-170px,-90px,0) rotateX(calc(var(--rx) + 500deg)) rotateY(calc(var(--ry) + 380deg)); animation-timing-function: cubic-bezier(.5,0,.9,.6); }
  48% { transform: translate3d(-60px,64px,0) rotateX(calc(var(--rx) + 270deg)) rotateY(calc(var(--ry) + 180deg)); animation-timing-function: cubic-bezier(.2,.6,.5,1); }
  57% { transform: translate3d(-8px,8px,0) rotateX(calc(var(--rx) + 120deg)) rotateY(calc(var(--ry) + 60deg)); }
  66% { transform: translate3d(22px,30px,0) rotateX(calc(var(--rx) + var(--ex))) rotateY(calc(var(--ry) + var(--ey))); }
  73% { transform: translate3d(26px,30px,0) rotateX(calc(var(--rx) + var(--ex) * 1.22)) rotateY(calc(var(--ry) + var(--ey) * 1.22)); }
  81% { transform: translate3d(24px,30px,0) rotateX(calc(var(--rx) + var(--ex) * .9)) rotateY(calc(var(--ry) + var(--ey) * .9)); }
  87% { transform: translate3d(26px,30px,0) rotateX(calc(var(--rx) + var(--ex) * 1.12)) rotateY(calc(var(--ry) + var(--ey) * 1.12)); animation-timing-function: cubic-bezier(.6,0,.9,.5); }
  96% { transform: translate3d(0,48px,0) rotateX(var(--rx)) rotateY(var(--ry)); }
  100% { transform: translate3d(0,40px,0) rotateX(var(--rx)) rotateY(var(--ry)); }
}
@keyframes ttSmall { 0% { transform: rotateX(calc(var(--rx) + 900deg)) rotateY(calc(var(--ry) + 540deg)); } 100% { transform: rotateX(var(--rx)) rotateY(var(--ry)); } }
@keyframes ttRays { to { transform: rotate(360deg); } }
@keyframes ttSplash { 0% { transform: translate(-50%,-50%) scale(.2); opacity: 1; } 100% { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(1); opacity: 0; } }
@keyframes ttHang { 0% { transform: rotate(-9deg) translateY(-16px); opacity: 0; } 50% { transform: rotate(5deg); opacity: 1; } 75% { transform: rotate(-3deg); } 100% { transform: none; } }
@keyframes ttTear { 0% { transform: none; } 100% { transform: rotate(7deg) translate(7px,3px); } }
`;

export function Styles() {
  return <style>{CSS}</style>;
}

/** Text in der Festschrift */
export const big = (size: number, color = '#fff', extra?: CSSProperties): CSSProperties => ({
  fontFamily: DISPLAY, fontWeight: 400, fontSize: size, lineHeight: 1.05, letterSpacing: 0, color, ...extra,
});

export const WOOD: CSSProperties = {
  background: 'linear-gradient(#A86C3F, #7A4829)', border: `3px solid ${INK}`, boxShadow: 'inset 0 3px 0 rgba(255,226,170,.35), 0 5px 0 rgba(20,8,40,.55)',
};

const SIGNS = [
  'M0 14C-20 0-15-15-5-13Q-1-12 0-7Q1-12 5-13C15-15 20 0 0 14Z',
  'M0-16C10-3 13 2 11 7A11.500 11.500 0 0 1-11 7C-13 2-10-3 0-16Z',
  'M0-15A6 6 0 0 1 5-5A6 6 0 1 1 2 5L4 14H-4L-2 5A6 6 0 1 1-5-5A6 6 0 0 1 0-15Z',
  'M0-16L4.700-5.500L16-4.500L7.500 3.200L10 14.500L0 8.500L-10 14.500L-7.500 3.200L-16-4.500L-4.700-5.500Z',
  'M6-14A14 14 0 1 0 12 8A12 12 0 0 1 6-14Z',
];

/** Zeichen des Schafs, damit man es auch ohne Farbe erkennt */
export function Sign({ sheep, size, color = INK }: { sheep: number; size: number; color?: string }) {
  return <svg viewBox="-20 -20 40 40" width={size} height={size} aria-hidden="true" style={{ display: 'block', flex: 'none' }}><path d={SIGNS[sheep]} fill={color} /></svg>;
}

export function Badge({ sheep, size = 30 }: { sheep: number; size?: number }) {
  return (
    <span style={{ width: size, height: size, flex: 'none', boxSizing: 'border-box', borderRadius: '50%', background: WOOL[sheep], border: `${size > 28 ? 3 : 2}px solid ${INK}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Sign sheep={sheep} size={size * 0.66} />
    </span>
  );
}

export function Klee({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="-30 -30 60 60" width={size} height={size} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <path d="M2 6Q4 18 12 26" stroke={INK} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M2 6Q4 18 12 26" stroke="#2E9B57" strokeWidth="4.500" fill="none" strokeLinecap="round" />
      {[45, 135, 225, 315].map((a) => <path key={a} d="M0 0C-20-6-20-26-8-26Q-2-26 0-20Q2-26 8-26C20-26 20-6 0 0Z" transform={`rotate(${a}) scale(.85)`} fill="#5BE08A" stroke={INK} strokeWidth="4.500" strokeLinejoin="round" />)}
      <circle r="4" fill="#B9FFC9" />
    </svg>
  );
}

export function BellImg({ size, style }: { size: number; style?: CSSProperties }) {
  return <img src={img('glocke')} alt="" width={size} height={size * 1.083} style={{ display: 'block', flex: 'none', ...style }} />;
}

/** Wettschein in der Farbe des Schafs */
export function Slip({ sheep, children, size = 17, off }: { sheep: number; children?: ReactNode; size?: number; off?: boolean }) {
  return (
    <span style={{ ...big(size, INK), height: size * 1.55, flex: 'none', boxSizing: 'border-box', padding: `0 ${size * 0.4}px 0 ${size * 0.25}px`, border: `${size > 20 ? 3 : 2}px solid ${INK}`, borderRadius: 5, background: off ? '#D9CDBA' : WOOL[sheep], display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
      <Sign sheep={sheep} size={size} />{children}
    </span>
  );
}

/* ---------- Schafe und Türme ---------- */

export type Pose = 'steh' | 'last' | 'staun' | 'sitz' | 'sitzlast' | 'sitzstaun' | 'lauf';

/** Schaf mit den Füßen genau auf dem Nullpunkt des Elternelements */
export function Sheep({ sheep, pose = 'steh', scale = 1, flip }: { sheep: number; pose?: Pose; scale?: number; flip?: boolean }) {
  return (
    <img src={img(`${KEYS[sheep]}-${pose}`)} alt="" width={260} height={235} draggable={false}
      style={{ position: 'absolute', left: -118, top: -215, maxWidth: 'none', transformOrigin: '118px 215px', transform: `scale(${flip ? -scale : scale}, ${scale})` }} />
  );
}

/** Höhe des Rückens über dem Boden (unterstes Schaf) und zusätzliche Höhe im Stapel */
const BACK = [106, 100, 96, 106, 126];
const SEAT = [80, 88, 76, 84, 120];
const WOBBLE = [0, -9, 3, -5, 3];

/** Verschiebung jedes Schafs im Stapel, von unten nach oben */
export function offsets(stack: number[]): { x: number; y: number }[] {
  let y = 0;
  return stack.map((s, i) => {
    const at = { x: WOBBLE[i], y };
    y -= i ? SEAT[s] : BACK[s];
    return at;
  });
}

export const towerHeight = (stack: number[]) => 95 - offsets([...stack, 0]).at(-1)!.y;

export function poseFor(level: number, count: number, o: { run?: boolean; wow?: boolean } = {}): Pose {
  const above = count - level - 1;
  if (!level) return o.run && above < 2 ? 'lauf' : above >= 2 ? 'last' : o.wow ? 'staun' : 'steh';
  if (above >= 2) return 'sitzlast';
  return o.wow || o.run ? 'sitzstaun' : 'sitz';
}

/** Fertiger Turm als ein Bild (Etappenende, Finale, Handy). Füße unten in der Mitte. */
export function Tower({ stack, scale, wow }: { stack: number[]; scale: number; wow?: boolean }) {
  const off = offsets(stack);
  return (
    <div style={{ position: 'relative', width: 0, height: 0 }}>
      <div style={{ position: 'absolute', left: -88 * scale, top: -9 * scale, width: 176 * scale, height: 20 * scale, borderRadius: '50%', background: 'rgba(18,8,43,.45)' }} />
      {stack.map((s, i) => (
        <div key={s} style={{ position: 'absolute', left: off[i].x * scale, top: off[i].y * scale, zIndex: 9 - i }}>
          <Sheep sheep={s} pose={poseFor(i, stack.length, { wow })} scale={scale} />
        </div>
      ))}
    </div>
  );
}

/* ---------- Würfel ---------- */

const PIPS: Record<number, [number, number][]> = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[24, 24], [50, 50], [76, 76]] };
/** Drehung, die die Augenzahl nach vorn bringt, und die Kante, auf der der Würfel kurz balanciert */
const TURN: Record<number, { rx: number; ry: number; ex: number; ey: number }> = {
  1: { rx: 0, ry: 0, ex: 0, ey: 45 }, 2: { rx: 0, ry: -90, ex: 0, ey: 45 }, 3: { rx: -90, ry: 0, ex: 45, ey: 0 },
};
const FACES: [number, string][] = [[1, ''], [2, 'rotateY(90deg)'], [1, 'rotateY(180deg)'], [2, 'rotateY(-90deg)'], [3, 'rotateX(90deg)'], [3, 'rotateX(-90deg)']];

export function Cube({ sheep, value, size, animation }: { sheep: number; value: number; size: number; animation?: string }) {
  const a = TURN[value];
  return (
    <div style={{ width: size, height: size, perspective: size * 6 }}>
      <div style={{ width: size, height: size, transformStyle: 'preserve-3d', transform: 'rotateX(-16deg) rotateY(20deg)' }}>
        <div style={{
          position: 'relative', width: size, height: size, transformStyle: 'preserve-3d', animation, transform: `translate3d(0,0,0) rotateX(${a.rx}deg) rotateY(${a.ry}deg)`,
          '--rx': `${a.rx}deg`, '--ry': `${a.ry}deg`, '--ex': `${a.ex}deg`, '--ey': `${a.ey}deg`,
        } as CSSProperties}>
          {FACES.map(([n, turn], i) => (
            <svg key={i} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={{ position: 'absolute', inset: 0, transform: `${turn} translateZ(${size / 2 - 0.5}px)`, backfaceVisibility: 'hidden' }}>
              <rect x="0" y="0" width="100" height="100" rx="12" fill={INK} />
              <rect x="4" y="4" width="92" height="92" rx="16" fill={WOOL[sheep]} />
              <rect x="9" y="8" width="82" height="34" rx="14" fill="#fff" opacity=".22" />
              {PIPS[n].map(([x, y]) => <circle key={x} cx={x} cy={y} r="11" fill={INK} />)}
            </svg>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Würfel mit dem Zeichen des Schafs, für die Auslosung */
export function SignDie({ sheep, size }: { sheep: number; size: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={{ display: 'block' }}>
      <rect width="100" height="100" rx="20" fill={INK} />
      <rect x="5" y="5" width="90" height="90" rx="16" fill={WOOL[sheep]} />
      <rect x="11" y="10" width="78" height="32" rx="13" fill="#fff" opacity=".22" />
      <path d={SIGNS[sheep]} fill={INK} transform="translate(50 52) scale(1.65)" />
    </svg>
  );
}

/* ---------- Klänge ---------- */

const bell = (s: SynthApi) => {
  for (const at of [0, 0.42, 0.84]) {
    s.tone(660, 1.3, { type: 'sine', vol: 0.32, at });
    s.tone(1325, 0.9, { type: 'sine', vol: 0.16, at });
    s.tone(1990, 0.5, { type: 'triangle', vol: 0.08, at });
    s.noise(0.04, { vol: 0.12, at, filter: 3800 });
  }
};
/** Aufschläge passend zur Bewegung ttThrow (2,4 s) */
const dice = (s: SynthApi) => {
  for (const [at, vol] of [[0.57, 0.5], [1.14, 0.4], [1.58, 0.26], [1.95, 0.12], [2.08, 0.12], [2.3, 0.45]]) {
    s.noise(0.07, { vol, at, filter: 900 });
    s.tone(190, 0.09, { type: 'triangle', vol: vol * 0.7, at, to: 90 });
  }
  s.tone(784, 0.5, { type: 'triangle', vol: 0.22, at: 2.42 });
  s.tone(1175, 0.7, { type: 'triangle', vol: 0.2, at: 2.52 });
};
const hop = (s: SynthApi) => {
  s.tone(300, 0.16, { type: 'sine', vol: 0.22, to: 560 });
  s.noise(0.06, { vol: 0.16, at: 0.4, filter: 420 });
};
const splat = (s: SynthApi) => {
  s.noise(0.35, { vol: 0.4, filter: 900, sweepTo: 160, type: 'lowpass' });
  s.tone(170, 0.3, { type: 'sine', vol: 0.3, to: 60 });
};
const boing = (s: SynthApi) => {
  s.tone(260, 0.28, { type: 'triangle', vol: 0.3, to: 900 });
  s.tone(1047, 0.35, { type: 'triangle', vol: 0.16, at: 0.2 });
};
const tick = (s: SynthApi) => s.tone(880, 0.05, { type: 'square', vol: 0.09 });
export const SOUNDS = { bell, dice, hop, splat, boing, tick };

/** Klang abspielen, sobald sich der Schlüssel ändert (null = still) */
export function useSound(key: string | null, name: keyof typeof SOUNDS) {
  useEffect(() => {
    if (key) sfx.custom(SOUNDS[name]);
  }, [key, name]);
}
