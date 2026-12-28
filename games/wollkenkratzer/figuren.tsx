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
@keyframes ttDieX { from { transform: translateX(-680px); } to { transform: none; } }
@keyframes ttDieY {
  0% { transform: translateY(-260px); animation-timing-function: cubic-bezier(.5,0,.9,.6); }
  26% { transform: translateY(60px); animation-timing-function: cubic-bezier(.1,.5,.5,1); }
  43% { transform: translateY(-70px); animation-timing-function: cubic-bezier(.5,0,.9,.5); }
  60% { transform: translateY(60px); animation-timing-function: cubic-bezier(.1,.5,.5,1); }
  71% { transform: translateY(16px); animation-timing-function: cubic-bezier(.5,0,.9,.5); }
  82%, 100% { transform: translateY(60px); }
}
@keyframes ttDieShade { 0%, 43% { opacity: .15; } 26%, 60%, 82%, 100% { opacity: .5; } 71% { opacity: .35; } }
@keyframes ttSpin { from { transform: rotate3d(1,.62,.2,var(--spin)) rotateX(var(--rx)) rotateY(var(--ry)); } to { transform: rotate3d(1,.62,.2,0deg) rotateX(var(--rx)) rotateY(var(--ry)); } }
@keyframes ttFly { 0% { transform: translate(var(--x0),var(--y0)) scale(var(--s0)); opacity: 1; } 99% { opacity: 1; } 100% { transform: translate(var(--x1),var(--y1)) scale(var(--s1)); opacity: var(--end); } }
@keyframes ttArc { 0%, 100% { transform: none; } 50% { transform: translateY(var(--arc)); } }
@keyframes ttTurn { from { transform: rotate(var(--turn)); } to { transform: none; } }
@keyframes ttPadIn { 0% { transform: translateY(-420px) rotate(-10deg); } 65% { transform: translateY(16px) rotate(2deg); } 100% { transform: none; } }
@keyframes ttPadOut { to { transform: translateY(420px) rotate(9deg); opacity: 0; } }
@keyframes ttRip {
  0% { transform: none; animation-timing-function: ease-in; }
  22% { transform: perspective(900px) rotateX(-14deg) rotate(1deg) translateY(4px); }
  34% { transform: perspective(900px) rotateX(-10deg) rotate(-2deg) translateY(8px); animation-timing-function: cubic-bezier(.2,.7,.3,1); }
  62% { transform: perspective(900px) rotateX(16deg) rotate(9deg) translate(46px,52px) scale(1.06); }
  100% { transform: perspective(900px) rotateX(0deg) rotate(-5deg) translate(36px,20px) scale(1.08); }
}
@keyframes ttAppear { from { opacity: 0; } to { opacity: 1; } }
@keyframes ttLand { 0% { transform: scale(1.7); opacity: 0; } 55% { transform: scale(.88); opacity: 1; } 100% { transform: none; opacity: 1; } }
@keyframes ttGrow { 0% { transform: scale(0,.1); } 45% { transform: scale(1.22,1.3); } 65% { transform: scale(.9,.85); } 82% { transform: scale(1.06,1.08); } 100% { transform: none; } }
@keyframes ttSplat { 0% { transform: scale(.15,1.6); opacity: 0; } 15% { opacity: 1; } 35% { transform: scale(1.5,.55); } 60% { transform: scale(.92,1.1); } 100% { transform: none; opacity: 1; } }
@keyframes ttSpring { 0% { transform: none; } 70% { transform: scale(1.12,.45); } 80% { transform: scale(.92,1.7); } 90% { transform: scale(1.05,.85); } 100% { transform: none; } }
@keyframes ttCrouch { 0% { transform: none; } 45% { transform: scale(1.12,.8); } 60% { transform: scale(1.1,.84) rotate(2deg); } 75% { transform: scale(1.16,.74) rotate(-2deg); } 100% { transform: scale(1.22,.66); } }
@keyframes ttFlip { 0% { transform: scale(1.22,.66); } 14% { transform: scale(.86,1.2); } 50% { transform: translateY(-150px) scale(.97,1.05) rotate(8deg); } 86% { transform: translateY(0) scale(1.2,.78); } 100% { transform: none; } }
@keyframes ttSink { 0% { transform: none; } 20% { transform: translateY(13px) scale(1.08,.86); } 40% { transform: translateY(13px) rotate(9deg); } 60% { transform: translateY(15px) rotate(-10deg); } 80% { transform: translateY(15px) rotate(7deg); } 100% { transform: translateY(15px) rotate(-6deg); } }
@keyframes ttSkid { 0% { transform: translateY(15px) rotate(-6deg); } 30% { transform: translateY(-8px) rotate(15deg); } 65% { transform: rotate(-11deg); } 85% { transform: rotate(5deg); } 100% { transform: none; } }
@keyframes ttBlob { 0% { transform: scale(0); opacity: 1; } 12% { transform: scale(1.25,.9); } 20% { transform: none; } 60% { transform: translateY(14px) scale(.98,1.08); opacity: 1; } 100% { transform: translateY(90px) scale(.8,1.35); opacity: 0; } }
@keyframes ttRingOut { 0% { transform: translate(-50%,-50%) scale(.2); opacity: 0; } 5% { opacity: .9; } 100% { transform: translate(-50%,-50%) scale(1); opacity: 0; } }
@keyframes ttRays { to { transform: rotate(360deg); } }
@keyframes ttSplash { 0% { transform: translate(-50%,-50%) scale(.2); opacity: 0; } 4% { opacity: 1; } 45% { transform: translate(calc(-50% + var(--dx) * .7), calc(-50% + var(--dy))) scale(1); opacity: 1; animation-timing-function: ease-in; } 100% { transform: translate(calc(-50% + var(--dx)), calc(-50% + 34px)) scale(.8); opacity: 0; } }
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

export const SIGNS = [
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
/** Drehung, die die Augenzahl nach vorn bringt */
const TURN: Record<number, { rx: number; ry: number }> = { 1: { rx: 0, ry: 0 }, 2: { rx: 0, ry: -90 }, 3: { rx: -90, ry: 0 } };
const FACES: [number, string][] = [[1, ''], [2, 'rotateY(90deg)'], [1, 'rotateY(180deg)'], [2, 'rotateY(-90deg)'], [3, 'rotateX(90deg)'], [3, 'rotateX(-90deg)']];

/** Dauer des großen Wurfs in Sekunden */
export const THROW = 2.4;

/**
 * Würfel, der sich um eine einzige schräge Achse dreht, dabei stetig langsamer wird und
 * ohne Kippen oder Umspringen genau auf seiner Augenzahl stehen bleibt.
 */
export function Cube({ sheep, value, size, seconds, turns, delay = 0 }: { sheep: number; value: number; size: number; seconds: number; turns: number; delay?: number }) {
  const a = TURN[value];
  return (
    <div style={{ width: size, height: size, perspective: size * 6 }}>
      <div style={{ width: size, height: size, transformStyle: 'preserve-3d', transform: 'rotateX(-16deg) rotateY(20deg)' }}>
        <div style={{
          position: 'relative', width: size, height: size, transformStyle: 'preserve-3d', animation: `ttSpin ${seconds}s cubic-bezier(.2,.5,.55,1) ${delay}s both`,
          '--rx': `${a.rx}deg`, '--ry': `${a.ry}deg`, '--spin': `${-360 * turns}deg`,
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

/** Großer Wurf: fliegt von links herein und springt aus */
export function ThrownCube({ sheep, value, size }: { sheep: number; value: number; size: number }) {
  return (
    <div style={{ position: 'relative', animation: `ttDieX ${THROW}s cubic-bezier(.2,.5,.55,1) both` }}>
      <div style={{ position: 'absolute', left: -size * 0.1, top: size * 1.36, width: size * 1.2, height: size * 0.26, borderRadius: '50%', background: 'radial-gradient(rgba(4,0,20,.95), rgba(4,0,20,0) 70%)', animation: `ttDieShade ${THROW}s linear both` }} />
      <div style={{ animation: `ttDieY ${THROW}s linear both` }}><Cube sheep={sheep} value={value} size={size} seconds={THROW} turns={3} /></div>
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
/** Aufschläge passend zur Bewegung ttDieY (2,4 s) */
const dice = (s: SynthApi) => {
  for (const [at, vol] of [[0.62, 0.5], [1.44, 0.4], [1.97, 0.26]]) {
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
const splatAt = (s: SynthApi, at: number) => {
  s.noise(0.35, { vol: 0.4, at, filter: 900, sweepTo: 160, type: 'lowpass' });
  s.tone(170, 0.3, { type: 'sine', vol: 0.3, at, to: 60 });
};
const whoosh = (s: SynthApi, at: number) => s.noise(0.4, { vol: 0.14, at, filter: 500, sweepTo: 2400 });
const coin = (s: SynthApi, at: number) => {
  s.tone(1319, 0.12, { type: 'triangle', vol: 0.22, at });
  s.tone(1760, 0.4, { type: 'triangle', vol: 0.22, at: at + 0.1 });
};
const splat = (s: SynthApi) => splatAt(s, 0);
/** Spannung vor dem Sprung, dann der Absprung (nach 1 s) */
const boing = (s: SynthApi) => {
  s.tone(300, 0.7, { type: 'sine', vol: 0.12, to: 170 });
  s.tone(240, 0.34, { type: 'triangle', vol: 0.32, at: 1, to: 1000 });
};
/** Kleeblatt fliegt zum Besitzer und kommt an */
const pay = (s: SynthApi) => { whoosh(s, 0.55); coin(s, 1.4); };
const rip = (s: SynthApi) => {
  s.tone(140, 0.12, { type: 'triangle', vol: 0.3, at: 0.36, to: 80 });
  for (let i = 0; i < 9; i++) s.noise(0.05, { vol: 0.16 + (i % 3) * 0.06, at: 0.95 + i * 0.035, filter: 2200 + i * 260 });
  whoosh(s, 1.75);
  s.tone(620, 0.12, { type: 'triangle', vol: 0.25, at: 2.45, to: 880 });
};
const plant = (s: SynthApi) => {
  whoosh(s, 0.2);
  for (const [i, f] of [523, 659, 784, 1047].entries()) s.tone(f, 0.22, { type: 'triangle', vol: 0.2, at: 0.95 + i * 0.08 });
};
const mudball = (s: SynthApi) => { whoosh(s, 0.2); splatAt(s, 0.95); };
const secret = (s: SynthApi) => {
  whoosh(s, 0.05);
  s.tone(330, 0.2, { type: 'sine', vol: 0.18, at: 0.7 });
  s.tone(311, 0.35, { type: 'sine', vol: 0.18, at: 0.92 });
  whoosh(s, 1.3);
  s.noise(0.06, { vol: 0.35, at: 1.95, filter: 700 });
  s.tone(150, 0.12, { type: 'triangle', vol: 0.3, at: 1.95, to: 80 });
};
const tick = (s: SynthApi) => s.tone(880, 0.05, { type: 'square', vol: 0.09 });
export const SOUNDS = { bell, dice, hop, splat, boing, tick, pay, rip, plant, mudball, secret };

/** Klang abspielen, sobald sich der Schlüssel ändert (null = still) */
export function useSound(key: string | null, name: keyof typeof SOUNDS) {
  useEffect(() => {
    if (key) sfx.custom(SOUNDS[name]);
  }, [key, name]);
}
