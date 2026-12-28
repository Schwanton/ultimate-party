/** Wollkenkratzer: Fernseher (Dorffest bei Nacht). */

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { HostViewProps } from '@up/sdk';
import { Avatar, Confetti, HostTimer, Podium, sfx } from '@up/ui';
import { Badge, BellImg, big, CREAM, Cube, GOLD, img, INK, KEYS, Klee, offsets, poseFor, Sheep, SignDie, Slip, Styles, THROW, ThrownCube, Tower, towerHeight, useSound, WOOD, WOOL } from './figuren';

type T = HostViewProps['t'];
type Player = HostViewProps['player'];

/* ---------- Strecke ---------- */

/** Mitte der Trittsteine, passend zum Bild fest.webp. 0 = Startbogen, davor warten die Schafe außerhalb. */
const STONES: [number, number][] = [
  [92, 604], [205, 598], [330, 604], [455, 606], [580, 606], [705, 606], [830, 604], [955, 597], [1072, 570], [1140, 508],
  [1128, 436], [1040, 384], [920, 364], [795, 356], [670, 353], [545, 353], [420, 356],
];
const LAST = STONES.length - 1;
export const stone = (f: number): [number, number] => (f < 0 ? [-120, 604] : f > LAST ? [118, 378] : STONES[f]);
export const size = (f: number) => 0.44 + ((stone(f)[1] - 350) / 256) * 0.24;

interface Spot { field: number; level: number }

function Flock({ table, note }: { table: any; note: any }) {
  const spots: Spot[] = table.sheep;
  const kind = note?.kind;
  return (
    <div style={{ position: 'absolute', inset: 0, animation: 'ttSway 1.1s ease-in-out infinite alternate' }}>
      {spots.map((s, i) => {
        const stack = spots.map((x, k) => ({ ...x, k })).filter((x) => x.field === s.field).sort((a, b) => a.level - b.level).map((x) => x.k);
        const at = offsets(stack)[stack.indexOf(i)] ?? { x: 0, y: 0 };
        const [x, y] = stone(s.field);
        const low = s.field > 9 && stack.length > 3 ? 0.84 : 1;
        const scale = size(s.field) * low;
        const flip = s.field >= 9;
        const runner = note?.sheep;
        const inGroup = runner !== undefined && s.field === spots[runner]?.field && s.level >= spots[runner].level;
        const running = inGroup && (kind === 'roll' || kind === 'enter');
        const wow = (inGroup && kind === 'tile') || kind === 'ring' || (kind === 'throw' && runner === i);
        const slow = running && note.slow;
        const hopping = running && s.field > 0;
        const onTile = inGroup && kind === 'tile';
        // Klee: ducken, dann hoch hinaus. Matsch: einsinken, dann zurückrutschen.
        const tileMove = note?.tile === 'klee' ? (note.paid ? 'ttFlip .8s' : 'ttCrouch 1s') : note?.paid ? 'ttSkid .8s' : 'ttSink 1s';
        const move = s.field < 0 ? 0 : slow ? 1.3 : onTile ? 0.72 : 0.44;
        return (
          <div key={i} style={{ position: 'absolute', left: 0, top: 0, zIndex: Math.round(y) * 10 + 9 - s.level, transform: `translate(${x}px, ${y - 2}px)`, transition: `transform ${move}s cubic-bezier(.4,.1,.5,1)` }}>
            {!s.level && <div style={{ position: 'absolute', left: -88 * scale, top: -10 * scale, width: 176 * scale, height: 22 * scale, borderRadius: '50%', background: 'rgba(18,8,43,.45)' }} />}
            <div style={{ animation: hopping ? `${s.field % 2 ? 'ttHopA' : 'ttHopB'} ${slow ? 1.3 : 0.46}s ease-in-out ${s.level * 0.03}s both` : onTile ? `${tileMove} ease-in-out ${note.paid ? s.level * 0.04 : 0}s both` : undefined }}>
              <div style={{ transform: stack.length > 2 ? `rotate(calc(var(--tt-sway) * ${stack.length * 0.42}deg))` : undefined }}>
                <div style={{ transform: `translate(${(flip ? -at.x : at.x) * scale}px, ${at.y * scale}px)`, transition: 'transform .35s ease-out' }}>
                  <Sheep sheep={i} pose={poseFor(s.level, stack.length, { run: running, wow })} scale={scale} flip={flip} />
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Spur des letzten Laufs: gestrichelte Bögen vom alten zum neuen Feld */
function Trail({ move }: { move: any }) {
  let d = '';
  const dir = move.to >= move.from ? 1 : -1;
  for (let f = move.from; f !== move.to; f += dir) {
    const [a, b] = stone(f);
    const [x, y] = stone(f + dir);
    d += `M${a} ${b}Q${(a + x) / 2} ${Math.min(b, y) - 52} ${x} ${y}`;
  }
  const [x, y] = stone(move.from);
  return (
    <svg viewBox="0 0 1280 720" width="1280" height="720" aria-hidden="true" style={{ position: 'absolute', inset: 0 }} className="anim-fade">
      <ellipse cx={x} cy={y} rx={78 * size(move.from)} ry={34 * size(move.from)} fill="none" stroke={INK} strokeWidth="9" />
      <ellipse cx={x} cy={y} rx={78 * size(move.from)} ry={34 * size(move.from)} fill="none" stroke={WOOL[move.sheep]} strokeWidth="5" />
      <path d={d} fill="none" stroke={INK} strokeWidth="10" strokeLinecap="round" strokeDasharray="1 15" />
      <path d={d} fill="none" stroke={WOOL[move.sheep]} strokeWidth="6" strokeLinecap="round" strokeDasharray="1 15" />
    </svg>
  );
}

function Tiles({ table, note, player }: { table: any; note: any; player: Player }) {
  return table.tiles.map((tile: any) => {
    const [x, y] = stone(tile.field);
    const w = 172 * size(tile.field);
    const o = player(tile.owner);
    const fresh = note?.kind === 'place' && note.by === tile.owner;
    const hit = note?.kind === 'tile' && note.owner === tile.owner && !note.paid;
    const grow = tile.kind === 'klee' ? 'ttGrow .7s' : 'ttSplat .6s';
    const animation = hit ? `${tile.kind === 'klee' ? 'ttSpring 1.15s' : 'ttSplat .6s'} ease-out both` : fresh ? `${grow} ease-out ${LANDING}s both` : undefined;
    return (
      <div key={tile.owner + tile.field} style={{ position: 'absolute', left: x - w / 2, top: y - w * 0.226, width: w, zIndex: Math.round(y) * 10 - 1 }}>
        <div style={{ position: 'absolute', left: w * 0.86, top: -30, animation: fresh ? `ttLand .4s ease-out ${LANDING + 0.35}s both` : undefined }}>
          <span style={{ position: 'absolute', left: 0, top: 0, width: 6, height: 44, background: '#B5753F', border: `2px solid ${INK}` }} />
          {o && <span style={{ position: 'absolute', left: -16, top: -30 }}><Avatar player={o} size={38} flat /></span>}
          <span style={{ ...big(16, INK), position: 'absolute', left: -20, top: 8, height: 24, padding: '0 5px', borderRadius: 8, background: CREAM, border: `2px solid ${INK}`, display: 'flex', alignItems: 'center', gap: 2 }}>+1<Klee size={15} /></span>
        </div>
        <img src={img(tile.kind)} alt="" width={w} style={{ display: 'block', position: 'relative', transformOrigin: '50% 80%', animation }} />
      </div>
    );
  });
}

/** Spritzer aus Matsch oder Klee samt Druckwelle am Boden */
function Splash({ field, kind, delay = 0 }: { field: number; kind: string; delay?: number }) {
  const [x, y] = stone(field);
  return (
    <div style={{ position: 'absolute', left: x, top: y, zIndex: 6400 }}>
      <span style={{ position: 'absolute', width: 250, height: 100, boxSizing: 'border-box', borderRadius: '50%', border: `8px solid ${kind === 'klee' ? '#8BF0A8' : '#9A6440'}`, animation: `ttRingOut .6s ease-out ${delay}s both` }} />
      {Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        const style = { position: 'absolute', '--dx': `${Math.cos(a) * (80 + (i % 4) * 26)}px`, '--dy': `${-70 - ((i * 7) % 5) * 26 + Math.sin(a) * 26}px`, animation: `ttSplash ${0.8 + (i % 3) * 0.14}s ease-out ${delay}s both` } as CSSProperties;
        const d = 12 + (i % 4) * 6;
        return kind === 'klee'
          ? <span key={i} style={style}><Klee size={20 + (i % 3) * 8} /></span>
          : <span key={i} style={{ ...style, width: d, height: d, borderRadius: '50% 50% 46% 54%', background: i % 3 ? '#6B4028' : '#8A5636', border: `3px solid ${INK}` }} />;
      })}
    </div>
  );
}

/** Matsch spritzt bis auf die Scheibe des Fernsehers */
function ScreenMud() {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 6650, overflow: 'hidden' }}>
      {[[190, 250, 96], [330, 420, 54], [985, 300, 118], [1110, 470, 60], [800, 210, 44], [470, 230, 38]].map(([x, y, d], i) => (
        <span key={i} style={{ position: 'absolute', left: x, top: y, width: d, height: d * 0.9, borderRadius: '46% 54% 60% 40% / 52% 44% 56% 48%', background: 'radial-gradient(circle at 34% 28%, #A9724A 0 9%, #6B4028 16%)', border: `4px solid ${INK}`, boxShadow: `${d * 0.62}px ${-d * 0.34}px 0 ${-d * 0.38}px #6B4028, ${-d * 0.6}px ${d * 0.3}px 0 ${-d * 0.36}px #6B4028, ${d * 0.3}px ${d * 0.66}px 0 ${-d * 0.4}px #6B4028`, boxSizing: 'border-box', animation: `ttBlob 1.9s ease-out ${0.12 + i * 0.05}s both` }} />
      ))}
    </div>
  );
}

/* ---------- Fliegende Dinge ---------- */

type Point = [number, number];
/** Sekunden, bis Klee oder Matsch auf dem Feld landet */
const LANDING = 0.95;

/** Bewegt den Inhalt (um seine Mitte) von a nach b. arc = Höhe des Bogens. */
function Fly({ a, b, from = 1, to = 1, seconds, delay = 0, arc = 0, turn = 0, stay, children }: { a: Point; b: Point; from?: number; to?: number; seconds: number; delay?: number; arc?: number; turn?: number; stay?: boolean; children: ReactNode }) {
  const time = `${seconds}s`;
  const vars = { '--x0': `${a[0]}px`, '--y0': `${a[1]}px`, '--x1': `${b[0]}px`, '--y1': `${b[1]}px`, '--s0': from, '--s1': to, '--end': stay ? 1 : 0, '--arc': `${-arc}px`, '--turn': `${turn}deg` } as CSSProperties;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, ...vars, animation: `ttFly ${time} cubic-bezier(.45,.05,.4,1) ${delay}s both` }}>
      <div style={{ animation: arc ? `ttArc ${time} ease-in-out ${delay}s both` : undefined }}>
        <div style={{ animation: turn ? `ttTurn ${time} ease-out ${delay}s both` : undefined }}>{children}</div>
      </div>
    </div>
  );
}

const Center = ({ children }: { children: ReactNode }) => <div style={{ position: 'absolute', transform: 'translate(-50%,-50%)' }}>{children}</div>;

/** Falsch, bis die Animation zum Schlüssel die angegebene Zeit gelaufen ist. Ohne Schlüssel immer wahr. */
function useLater(key: string | null, seconds: number): boolean {
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return setDone(null);
    const id = setTimeout(() => setDone(key), seconds * 1000);
    return () => clearTimeout(id);
  }, [key, seconds]);
  return !key || done === key;
}

const PAGE = { width: 210, height: 246 };
const TORN = `polygon(${Array.from({ length: 22 }, (_, i) => `${(i / 21) * 100}% ${i % 2 ? 0 : 3}%`).join(',')},100% 100%,0 100%)`;

function SlipPage({ sheep, value, t }: { sheep: number; value: number; t: T }) {
  return (
    <div style={{ ...PAGE, boxSizing: 'border-box', background: INK, padding: 4, clipPath: TORN }}>
      <div style={{ height: '100%', background: CREAM, clipPath: TORN, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ width: '100%', height: 138, overflow: 'hidden', background: WOOL[sheep], borderBottom: `4px dashed ${INK}`, display: 'flex', justifyContent: 'center', alignItems: 'flex-end' }}>
          <img src={img(`${KEYS[sheep]}-steh`)} alt="" width={196} style={{ margin: '0 0 -10px 8px' }} />
        </div>
        <span style={{ ...big(25, INK), marginTop: 9 }}>{t(`s${sheep}`)}</span>
        <span style={{ ...big(46, INK), display: 'flex', alignItems: 'center', gap: 6 }}>{value}<Klee size={40} /></span>
      </div>
    </div>
  );
}

/** Etappentipp: Der Block fällt herein, der oberste Schein wird abgerissen und fliegt zum Spieler. */
function TipShow({ note, left, target, t }: { note: any; left: number[]; target: Point; t: T }) {
  const at: Point = [640, 372];
  useSound('tip', 'rip');
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, zIndex: 6500, background: 'radial-gradient(circle at 50% 54%, rgba(20,8,58,.35), rgba(12,4,38,.75))', animation: 'ttDim .3s ease-out both' }} />
      <div style={{ position: 'absolute', left: 0, top: 0, zIndex: 7100 }}>
        <div style={{ position: 'absolute', left: at[0] - PAGE.width / 2, top: at[1] - PAGE.height / 2, animation: 'ttPadOut .45s ease-in 2.8s forwards' }}>
          <div style={{ animation: 'ttPadIn .5s ease-out both', transformOrigin: '50% 0' }}>
            <div style={{ position: 'absolute', left: -14, top: -16, width: PAGE.width + 28, height: PAGE.height + 38, boxSizing: 'border-box', borderRadius: 14, ...WOOD }} />
            <div style={{ position: 'absolute', width: PAGE.width, height: PAGE.height, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', ...big(25, CREAM) }}>{t('tip.last')}</div>
            {[...left].reverse().map((value, i) => {
              const depth = left.length - i;
              return <div key={value} style={{ position: 'absolute', left: depth * 5, top: depth * 6 }}><SlipPage sheep={note.sheep} value={value} t={t} /></div>;
            })}
          </div>
        </div>
        <Fly a={at} b={target} to={0.16} seconds={0.7} delay={1.75} arc={-60}>
          <Center>
            <div style={{ animation: 'ttPadIn .5s ease-out both', transformOrigin: '50% 0' }}>
              <div style={{ animation: 'ttRip .85s ease-in-out .85s both', transformOrigin: '0 0' }}><SlipPage sheep={note.sheep} value={note.value} t={t} /></div>
            </div>
          </Center>
        </Fly>
        <div style={{ position: 'absolute', left: at[0] - PAGE.width / 2 - 20, top: at[1] - PAGE.height / 2 - 24, animation: 'ttPadOut .45s ease-in 2.8s forwards' }}>
          <div style={{ ...WOOD, width: PAGE.width + 40, height: 30, boxSizing: 'border-box', borderRadius: 10, background: 'linear-gradient(#7C5BC0, #4B3390)', animation: 'ttPadIn .5s ease-out both', display: 'flex', alignItems: 'center', justifyContent: 'space-around' }}>
            {[0, 1, 2].map((i) => <i key={i} style={{ width: 11, height: 11, borderRadius: 6, background: '#E9E0FF', border: `2px solid ${INK}` }} />)}
          </div>
        </div>
      </div>
    </>
  );
}

/** Klee oder Matsch legen: Ein Kleeblatt wirbelt heran und wird zur Wiese, eine Matschkugel klatscht auf. */
function PlaceShow({ note, from }: { note: any; from: Point }) {
  const klee = note.tile === 'klee';
  useSound('place', klee ? 'plant' : 'mudball');
  return (
    <>
      <div style={{ position: 'absolute', left: 0, top: 0, zIndex: 7100 }}>
        <Fly a={from} b={stone(note.field)} from={0.4} to={klee ? 0.6 : 0.75} seconds={LANDING} arc={note.field > 9 ? 40 : 110} turn={klee ? -900 : -500}>
          <Center>{klee ? <Klee size={150} /> : <div style={{ width: 118, height: 108, boxSizing: 'border-box', borderRadius: '46% 54% 60% 40% / 52% 44% 56% 48%', background: 'radial-gradient(circle at 34% 28%, #A9724A 0 12%, #6B4028 20%)', border: `6px solid ${INK}` }} />}</Center>
        </Fly>
      </div>
      <Splash field={note.field} kind={note.tile} delay={LANDING} />
    </>
  );
}

/** Rückseite einer geheimen Wettkarte */
function SecretCard({ width, style }: { width: number; style?: CSSProperties }) {
  return (
    <div style={{ width, height: width * 1.3, boxSizing: 'border-box', borderRadius: width * 0.11, border: `${Math.max(3, width * 0.035)}px solid ${INK}`, background: `repeating-linear-gradient(45deg, #6A48B4 0 ${width * 0.09}px, #7C5BC8 ${width * 0.09}px ${width * 0.18}px)`, boxShadow: `inset 0 0 0 ${width * 0.045}px ${CREAM}`, display: 'flex', alignItems: 'center', justifyContent: 'center', ...style }}>
      <span style={big(width * 0.62, GOLD, { WebkitTextStroke: `${width * 0.07}px ${INK}`, paintOrder: 'stroke' })}>?</span>
    </div>
  );
}

/** Mitte der beiden Wettstapel auf der Wiese, links und rechts der Glocke */
const PILE: Record<'win' | 'lose', Point> = { win: [506, 484], lose: [774, 484] };
/** Sekunden, bis die geheime Karte auf dem Stapel liegt */
const STACKED = 1.95;

function BetPiles({ table, note, t }: { table: any; note: any; t: T }) {
  const landed = useLater(note?.kind === 'bet' ? `${note.by}-${table.win}-${table.lose}` : null, STACKED);
  return (['win', 'lose'] as const).map((on) => {
    const fresh = note?.kind === 'bet' && note.on === on;
    const count: number = table[on] - (fresh && !landed ? 1 : 0);
    const cards = Math.min(9, table[on]);
    const [x, y] = PILE[on];
    return (
      <div key={on} style={{ position: 'absolute', left: x, top: y, zIndex: 5200 }}>
        <div style={{ position: 'absolute', left: -46, top: 16, width: 92, height: 32, borderRadius: '50%', background: 'rgba(10,4,34,.45)' }} />
        {!count && <div style={{ position: 'absolute', left: -31, top: -46, width: 62, height: 80, boxSizing: 'border-box', borderRadius: 8, border: '3px dashed rgba(255,243,214,.55)' }} />}
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} style={{ position: 'absolute', left: -31, top: -46 - i * 2.5, animation: fresh && i === cards - 1 ? `ttAppear .01s linear ${STACKED}s both` : undefined }}>
            <SecretCard width={62} style={{ transform: `rotate(${[-4, 5, -2, 7, -6, 3, -3, 6, 0][i]}deg)` }} />
          </div>
        ))}
        <div style={{ ...WOOD, position: 'absolute', left: -62, top: -90, width: 124, height: 38, boxSizing: 'border-box', borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <span style={big(19, CREAM)}>{t(on)}</span>
          <span key={count} className="anim-pop" style={big(25, GOLD)}>{count}</span>
        </div>
      </div>
    );
  });
}

/** Rennwette: verdeckte Karte steigt vom Spieler auf, zeigt sich kurz und landet auf ihrem Stapel. */
function BetShow({ note, from, height }: { note: any; from: Point; height: number }) {
  const mid: Point = [640, 330];
  const [x, y] = PILE[note.on as 'win' | 'lose'];
  useSound('bet', 'secret');
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, zIndex: 7100 }}>
      <Fly a={from} b={mid} from={0.2} seconds={0.6} turn={-380} stay>
        <Fly a={[0, 0]} b={[x - mid[0], y - 6 - (height - 1) * 2.5 - mid[1]]} to={62 / 150} seconds={0.6} delay={STACKED - 0.6} arc={70} turn={-14}>
          <Center><SecretCard width={150} style={{ filter: `drop-shadow(0 0 22px ${GOLD})` }} /></Center>
        </Fly>
      </Fly>
    </div>
  );
}

/* ---------- Schilder oben: Spieler und ihr letzter Zug ---------- */

function LastMove({ move, fresh, wide, delay, t }: { move: any; fresh: boolean; wide: boolean; delay: number; t: T }) {
  const pic = (kind: string) => <img src={img(kind)} alt={t(kind)} width={38} style={{ flex: 'none' }} />;
  let body: ReactNode;
  if (move.kind === 'roll') body = <><Badge sheep={move.sheep} size={22} /><span>{t(`s${move.sheep}`)} +{move.steps}</span>{move.tile && pic(move.tile)}</>;
  else if (move.kind === 'tip') body = <><span>{t('last.tip')}</span><Slip sheep={move.sheep} size={15}>{move.value}</Slip></>;
  else if (move.kind === 'place') body = <>{pic(move.tile)}<span>{t('last.place', { n: move.field })}</span></>;
  else body = <span>{t(wide ? (move.on === 'win' ? 'last.betWin' : 'last.betLose') : 'last.bet')}</span>;
  return (
    <div key={JSON.stringify(move)} style={{ alignSelf: 'center', maxWidth: '100%', boxSizing: 'border-box', marginTop: 3, height: 31, padding: '0 9px', borderRadius: 8, background: fresh ? GOLD : CREAM, border: `3px solid ${INK}`, color: INK, fontSize: 16, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', overflow: 'hidden', transformOrigin: '50% -20px', animation: `ttHang .7s ease-out ${delay}s both` }}>
      {wide && <span style={{ fontWeight: 600 }}>{t('last')}</span>}{body}
    </div>
  );
}

/** Maße der Schilder; Flugziele brauchen dieselben Werte */
function signSize(n: number) {
  const gap = n > 6 ? 8 : 14;
  return { gap, width: Math.min(290, (1256 - gap * (n - 1)) / n) };
}

function signAt(table: any, id: string): Point {
  const n = table.people.length;
  const { gap, width } = signSize(n);
  const i = table.people.findIndex((p: any) => p.id === id);
  return [640 + (i - (n - 1) / 2) * (width + gap), 62];
}

function PlayerSigns({ table, note, active, player, t }: { table: any; note: any; active: string; player: Player; t: T }) {
  const n = table.people.length;
  const { gap, width } = signSize(n);
  const paid = useLater(note?.paid ? `${note.owner}-${note.sheep}` : null, 1.4);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 10, display: 'flex', justifyContent: 'center', gap, zIndex: 7000 }}>
      {table.people.map((p: any) => {
        const info = player(p.id);
        const move = table.log.find((m: any) => m.by === p.id);
        const amount = p.money - (!paid && note.owner === p.id ? 1 : 0);
        const tipping = note?.kind === 'tip' && note.by === p.id;
        const money = <><span key={amount} className="anim-pop" style={big(24)}>{amount}</span><Klee size={21} /></>;
        return (
          <div key={p.id} style={{ width, display: 'flex', flexDirection: 'column' }}>
            <div style={{ ...WOOD, boxSizing: 'border-box', height: 74, padding: '5px 9px', borderRadius: 10, outline: p.id === active ? `4px solid ${GOLD}` : undefined, outlineOffset: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: n > 6 ? 5 : 8 }}>
                {info && <Avatar player={info} size={30} flat />}
                <b style={{ flex: 1, minWidth: 0, fontSize: n > 6 ? 17 : 19, color: '#FFF8E6', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{info?.name}</b>
                {n <= 6 && money}
              </div>
              <div style={{ display: 'flex', gap: 4, height: 27, alignItems: 'center', overflow: 'hidden' }}>
                {p.bells > 0 && <span style={{ ...big(17, CREAM), display: 'flex', alignItems: 'center', gap: 2, flex: 'none' }}><BellImg size={20} />{p.bells}</span>}
                {p.tips.map((x: any, i: number) => <span key={i} style={{ display: 'flex', animation: tipping && i === p.tips.length - 1 ? 'ttLand .35s ease-out 2.4s both' : undefined }}><Slip sheep={x.sheep} size={n > 6 ? 14 : 16}>{x.value}</Slip></span>)}
                {n > 6 && <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 3 }}>{money}</span>}
              </div>
            </div>
            {move && <LastMove move={move} fresh={move === table.log.at(-1)} wide={width > 215} delay={note && move === table.log.at(-1) ? ({ tip: 2.4, place: 1, bet: 2 } as Record<string, number>)[note.kind] ?? 0 : 0} t={t} />}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Anschlagtafel unten ---------- */

function NoticeBoard({ table, lit, t }: { table: any; lit: number | null; t: T }) {
  return (
    <div style={{ ...WOOD, position: 'absolute', left: 92, right: 104, bottom: 5, boxSizing: 'border-box', padding: 5, borderRadius: 12, display: 'flex', gap: 9, zIndex: 7000 }}>
      <div style={{ width: 104, flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
        <span style={big(20, CREAM)}>{t('leg.word')}</span>
        <span style={big(36, GOLD)}>{table.leg}</span>
      </div>
      {table.rolled.map((r: number | null, i: number) => (
        <div key={i} style={{ flex: 1, minWidth: 0, height: 70, boxSizing: 'border-box', padding: '5px 6px', borderRadius: 8, background: lit === i ? GOLD : CREAM, border: `3px solid ${INK}`, color: INK, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Badge sheep={i} size={24} /><span style={big(19, INK)}>{t(`s${i}`)}</span>
            <span style={{ marginLeft: 'auto', fontSize: 15, fontWeight: 800, whiteSpace: 'nowrap', color: r === null ? '#A3213C' : '#6B4A2B' }}>{r === null ? t('still') : t('ran', { n: r })}</span>
          </div>
          <div style={{ display: 'flex', gap: 5 }}>
            {[5, 3, 2].map((v) => {
              const there = table.tipsLeft[i].includes(v);
              return <span key={v} style={{ ...big(18, INK), width: 30, height: 29, boxSizing: 'border-box', borderRadius: 4, border: there ? `2px solid ${INK}` : '2px dashed #9A7350', background: there ? WOOL[i] : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{there ? v : ''}</span>;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Glocke, Auslosung, Wurf ---------- */

/** Die Laterne springt von Würfel zu Würfel, wird langsamer und bleibt auf dem gezogenen stehen. */
function useLantern(note: any): { at: number; done: boolean } {
  const drawing = note?.kind === 'draw';
  const key = drawing ? JSON.stringify(note) : null;
  const [state, setState] = useState({ at: 0, done: false });
  useEffect(() => {
    if (!key) return;
    const { dice, sheep } = JSON.parse(key) as { dice: number[]; sheep: number };
    const target = dice.indexOf(sheep);
    const gaps: number[] = [];
    if (dice.length > 1) for (let sum = 0, gap = 75; sum + gap < 2150; gap *= 1.16) { gaps.push(gap); sum += gap; }
    // Hin und her von Rand zu Rand, rückwärts vom Ziel gerechnet
    const lap = Math.max(1, 2 * dice.length - 2);
    const place = (step: number) => {
      const k = (((target - gaps.length + step) % lap) + lap) % lap;
      return k < dice.length ? k : lap - k;
    };
    setState({ at: place(0), done: false });
    let time = 350;
    const timers = gaps.map((gap, i) => setTimeout(() => {
      setState({ at: place(i + 1), done: false });
      sfx.custom((s) => s.tone(620 + i * 28, 0.06, { type: 'square', vol: 0.09 }));
    }, (time += gap)));
    timers.push(setTimeout(() => {
      setState({ at: target, done: true });
      sfx.play('reveal');
    }, time + 300));
    return () => timers.forEach(clearTimeout);
  }, [key]);
  return state;
}

function RollShow({ note, lantern, name, t }: { note: any; lantern: { at: number; done: boolean }; name: string; t: T }) {
  const { kind } = note;
  const dice: number[] = note.dice ?? [];
  const gap = 156;
  const x = (i: number) => 640 + (i - (dice.length - 1) / 2) * gap;
  const [shown, setShown] = useState(false);
  useSound(kind === 'ring' ? 'ring' : null, 'bell');
  useSound(kind === 'throw' ? 'throw' : null, 'dice');
  useEffect(() => {
    setShown(false);
    if (kind !== 'throw') return;
    const id = setTimeout(() => setShown(true), THROW * 1000);
    return () => clearTimeout(id);
  }, [kind]);
  const title = kind === 'ring' ? t('note.ring', { name }) : kind === 'draw' ? (lantern.done ? t('draw.done', { sheep: t(`s${note.sheep}`) }) : t('draw')) : shown ? t('note.roll', { sheep: t(`s${note.sheep}`), n: note.steps }) : t('throw', { sheep: t(`s${note.sheep}`) });
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 6800, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at 50% 52%, rgba(20,8,58,.62), rgba(12,4,38,.9))', animation: 'ttDim .35s ease-out both' }} />
      {kind === 'ring' && [0, 0.42, 0.84].map((d) => (
        <span key={d} style={{ position: 'absolute', left: 440, top: 180, width: 400, height: 400, boxSizing: 'border-box', borderRadius: '50%', border: `10px solid ${GOLD}`, animation: `ttWave 1s ease-out ${d}s both` }} />
      ))}
      {kind === 'ring' && (
        <div style={{ position: 'absolute', left: 500, top: 224, animation: 'ttBellIn .35s ease-out both' }}>
          <BellImg size={280} style={{ transformOrigin: '50% 6%', animation: 'ttRing 1.25s ease-in-out .1s both' }} />
        </div>
      )}
      {kind === 'draw' && (
        <>
          {dice.map((s, i) => {
            const on = lantern.at === i;
            return (
              <div key={s} style={{ position: 'absolute', left: x(i) - 55, top: 372, animation: `ttDieIn .45s ease-out ${i * 0.05}s both` }}>
                <div style={{ transition: 'opacity .15s, filter .15s', opacity: on ? 1 : lantern.done ? 0.25 : 0.6, animation: on && lantern.done ? 'ttPick .6s ease-out both' : undefined, filter: on ? `drop-shadow(0 0 26px ${GOLD})` : undefined }}>
                  <SignDie sheep={s} size={110} />
                </div>
                {!lantern.done && <div style={{ ...big(24, on ? GOLD : CREAM), textAlign: 'center', marginTop: 12 }}>{t(`s${s}`)}</div>}
              </div>
            );
          })}
          <div style={{ position: 'absolute', left: 0, top: 268, transform: `translateX(${x(lantern.at)}px)`, transition: 'transform .07s ease-out' }}>
            <div style={{ position: 'absolute', left: -150, top: -120, width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,216,92,.55), rgba(255,184,77,0) 68%)' }} />
            <svg viewBox="-24 -38 48 60" width="72" height="90" aria-hidden="true" style={{ position: 'absolute', left: -36, top: -34 }}>
              <path d="M0-38V-26" stroke={INK} strokeWidth="4" />
              <path d="M-12-15H12L15 15H-15Z" fill="#FFE08A" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
              <path d="M-17-15Q0-33 17-15Z" fill="#8A4FA0" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
              <ellipse cy="3" rx="6" ry="9" fill="#fff" />
            </svg>
          </div>
        </>
      )}
      {kind === 'throw' && (
        <>
          {shown && <div style={{ position: 'absolute', left: 140, top: -90, width: 1000, height: 1000, borderRadius: '50%', background: `repeating-conic-gradient(rgba(255,216,92,.2) 0 12deg, transparent 12deg 30deg)`, maskImage: 'radial-gradient(circle, #000 20%, transparent 62%)', WebkitMaskImage: 'radial-gradient(circle, #000 20%, transparent 62%)', animation: 'ttRays 14s linear infinite' }} />}
          <div style={{ position: 'absolute', left: 555, top: 262 }}>
            <ThrownCube sheep={note.sheep} value={note.steps} size={170} />
          </div>
          {shown && <div className="anim-pop" style={{ ...big(150, GOLD), position: 'absolute', left: 830, top: 326, WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke' }}>+{note.steps}</div>}
          {shown && <div className="anim-pop" style={{ position: 'absolute', left: 360, top: 520 }}><Sheep sheep={note.sheep} pose="staun" scale={1.05} /></div>}
        </>
      )}
      <h1 key={title} className="anim-pop" style={{ ...big(50, '#fff', { textShadow: `0 4px 0 ${INK}` }), position: 'absolute', left: 60, right: 60, top: 154, textAlign: 'center' }}>{title}</h1>
    </div>
  );
}

/* ---------- Bildschirme ---------- */

function noteText(note: any, name: (id: string) => string, t: T): string {
  const sheep = t(`s${note.sheep}`);
  switch (note.kind) {
    case 'enter': return `${sheep}, ${t(`type${note.sheep}`)}`;
    case 'ready': return t('note.ready');
    case 'roll': return note.slow ? t('note.home', { sheep }) : t('note.roll', { sheep, n: note.steps });
    case 'tile': return t(`note.${note.tile}`, { name: name(note.owner) });
    case 'tip': return t('note.tip', { name: name(note.by), sheep });
    case 'place': return t('note.place', { name: name(note.by), tile: t(note.tile), n: note.field });
    default: return t(note.on === 'win' ? 'note.betWin' : 'note.betLose', { name: name(note.by) });
  }
}

function Ribbon({ children, top }: { children: ReactNode; top: number }) {
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top, display: 'flex', justifyContent: 'center', zIndex: 6700 }}>
      <div style={{ ...big(28, INK), minHeight: 56, boxSizing: 'border-box', padding: '4px 26px 4px 14px', borderRadius: 16, background: CREAM, border: `4px solid ${INK}`, boxShadow: '0 6px 0 rgba(20,8,40,.5)', display: 'flex', alignItems: 'center', gap: 14 }}>{children}</div>
    </div>
  );
}

const Backdrop = ({ name }: { name: string }) => <img src={img(name)} alt="" style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720 }} />;

/** Dorffest mit dem Schild am Stall */
function Village({ t }: { t: T }) {
  return <><Backdrop name="fest" /><span style={{ ...big(24, CREAM), position: 'absolute', left: 72, width: 92, top: 195, textAlign: 'center' }}>{t('barn')}</span></>;
}

function Race({ view, t, player }: HostViewProps) {
  const { table, note } = view;
  const name = (id: string) => player(id)?.name ?? '?';
  const kind = note?.kind;
  const show = kind === 'ring' || kind === 'draw' || kind === 'throw';
  const setup = kind === 'enter' || kind === 'ready';
  const lantern = useLantern(note);
  const runner = note?.sheep !== undefined ? table.sheep[note.sheep] : null;
  const trail = table.log.findLast?.((m: any) => m.kind === 'roll');
  const hop = (kind === 'roll' || kind === 'enter') && runner?.field > 0 ? `${note.sheep}-${runner.field}` : null;
  useSound(hop, 'hop');
  useSound(kind === 'tile' ? `${note.sheep}-${note.tile}` : null, note?.tile === 'matsch' ? 'splat' : 'boing');
  useSound(note?.paid ? 'paid' : null, 'pay');
  useEffect(() => {
    if (kind === 'ready') sfx.play('go');
  }, [kind]);
  const lit = kind === 'draw' ? note.dice[lantern.at] : kind === 'throw' ? note.sheep : null;
  const active = player(view.active);
  const tileField = kind === 'tile' ? table.tiles.find((x: any) => x.owner === note.owner)?.field : undefined;
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Village t={t} />
      <BellImg size={78} style={{ position: 'absolute', left: 601, top: 409, transformOrigin: '50% 6%' }} />
      {trail && !setup && kind !== 'roll' && !show && <Trail move={trail} />}
      {!setup && <BetPiles table={table} note={note} t={t} />}
      <Tiles table={table} note={note} player={player} />
      <Flock table={table} note={note} />
      {tileField !== undefined && (note.tile === 'matsch' || note.paid) && <Splash key={tileField} field={tileField} kind={note.tile} />}
      {tileField !== undefined && note.tile === 'matsch' && <ScreenMud />}
      {tileField !== undefined && note.paid && (
        <div style={{ position: 'absolute', left: 0, top: 0, zIndex: 7100 }}>
          <Fly a={stone(tileField)} b={signAt(table, note.owner)} from={0.5} to={0.4} seconds={0.9} delay={0.5} arc={50} turn={-540}><Center><Klee size={90} /></Center></Fly>
        </div>
      )}
      {kind === 'tip' && <TipShow note={note} left={table.tipsLeft[note.sheep]} target={signAt(table, note.by)} t={t} />}
      {kind === 'place' && <PlaceShow note={note} from={signAt(table, note.by)} />}
      {kind === 'bet' && <BetShow note={note} from={signAt(table, note.by)} height={Math.min(9, table[note.on])} />}
      {show && <RollShow note={note} lantern={lantern} name={name(view.active)} t={t} />}
      {!setup && <PlayerSigns table={table} note={note} active={view.active} player={player} t={t} />}
      {!show && (
        <Ribbon top={setup ? 40 : 124}>
          {kind === 'enter' ? <><Badge sheep={note.sheep} size={40} /><span>{noteText(note, name, t)}</span><Cube key={note.sheep} sheep={note.sheep} value={note.steps} size={46} seconds={1.3} turns={2} delay={0.2} /></>
            : note ? <>{note.sheep !== undefined ? <Badge sheep={note.sheep} size={40} /> : active && kind !== 'ready' && <Avatar player={active} size={40} flat />}<span style={{ paddingLeft: kind === 'ready' ? 12 : 0 }}>{noteText(note, name, t)}</span></>
              : <>{active && <Avatar player={active} size={40} flat />}<span>{t('turn', { name: name(view.active) })}</span><HostTimer deadline={view.deadline} duration={view.duration} size={46} /></>}
        </Ribbon>
      )}
      {!setup && <NoticeBoard table={table} lit={lit} t={t} />}
    </div>
  );
}

function Intro({ t }: { t: T }) {
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Backdrop name="buehne" />
      <h1 className="anim-pop" style={{ ...big(92, GOLD, { textShadow: `0 4px 0 ${INK}, 0 8px 0 ${INK}, 3px 0 0 ${INK}, -3px 0 0 ${INK}` }), position: 'absolute', left: 0, right: 0, top: 206, textAlign: 'center' }}>{t('title')}</h1>
      {WOOL.map((_, i) => (
        <div key={i} className="anim-up" style={{ position: 'absolute', left: 136 + i * 245, top: 526, animationDelay: `${0.4 + i * 0.25}s` }}>
          <Sheep sheep={i} scale={1.1} />
        </div>
      ))}
      <div style={{ position: 'absolute', left: 100, right: 100, top: 552, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 18 }}>
        {[1, 2, 3].map((n) => (
          <p key={n} className="anim-up" style={{ animationDelay: `${1.6 + n * 0.5}s`, margin: 0, padding: '14px 18px', borderRadius: 12, background: CREAM, border: `4px solid ${INK}`, boxShadow: '0 5px 0 rgba(20,8,40,.5)', color: INK, fontSize: 21, fontWeight: 700, lineHeight: 1.3 }}>{t(`intro.${n}`)}</p>
        ))}
      </div>
    </div>
  );
}

/** Überschrift über dem Schaf links (Etappenende und Rennwetten) */
function StageTitle({ small, children }: { small: string; children: string }) {
  return (
    <div className="anim-pop" style={{ position: 'absolute', left: 30, top: 34, width: 600, textAlign: 'center' }}>
      <div style={big(30, GOLD)}>{small}</div>
      <h1 style={{ ...big(children.length > 16 ? 48 : 60, '#fff', { textShadow: `0 5px 0 ${INK}` }), marginTop: 8 }}>{children}</h1>
    </div>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function LegEnd({ view, t, player }: HostViewProps) {
  const spots: Spot[] = view.table.sheep;
  const field = spots[view.first].field;
  const stack = spots.map((s, k) => ({ ...s, k })).filter((s) => s.field === field).sort((a, b) => a.level - b.level).map((s) => s.k);
  const n = view.rows.length;
  const h = Math.min(74, (548 - 8 * n) / n);
  useEffect(() => sfx.play('fanfare'), []);
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Backdrop name="etappe" />
      <div style={{ position: 'absolute', left: 316, top: 642, animation: 'ttLeap .8s ease-in-out .3s both' }}><Tower stack={stack} scale={Math.min(1.4, 440 / towerHeight(stack))} wow /></div>
      <StageTitle small={t(view.over ? 'leg.over' : 'leg.done', { n: view.table.leg })}>{t('leg.leads', { sheep: t(`s${view.first}`) })}</StageTitle>
      <div style={{ ...WOOD, position: 'absolute', right: 40, top: 26, width: 590, boxSizing: 'border-box', padding: 16, borderRadius: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ height: 38, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={big(27, CREAM)}>{t('leg.tips')}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18, fontWeight: 800, color: CREAM }}>{t('leg.second')}: {t(`s${view.second}`)} <Badge sheep={view.second} /></span>
        </div>
        {[...view.rows].sort((a: any, b: any) => b.after - a.after).map((r: any, i: number) => {
          const p = player(r.id);
          const d = r.after - r.before;
          const s = r.tips.length > 3 || h < 60 ? 17 : 22;
          return (
            <div key={r.id} className="anim-up" style={{ animationDelay: `${0.3 + i * 0.15}s`, height: h, boxSizing: 'border-box', padding: '0 14px', borderRadius: 10, background: CREAM, border: `3px solid ${INK}`, color: INK, display: 'flex', alignItems: 'center', gap: 10 }}>
              {p && <Avatar player={p} size={Math.min(44, h - 14)} flat />}
              <b style={{ width: 112, flex: 'none', fontSize: 20, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.name}</b>
              <div style={{ flex: 1, minWidth: 0, maxHeight: h - 8, overflow: 'hidden', display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                {r.tips.map((x: any, j: number) => <Slip key={j} sheep={x.sheep} size={s} off={x.gain < 0}>{signed(x.gain)}</Slip>)}
                {r.bells > 0 && <span style={{ ...big(s, INK), display: 'flex', alignItems: 'center', gap: 3 }}><BellImg size={s + 5} />+{r.bells}</span>}
              </div>
              <span style={{ ...big(28, d > 0 ? '#14693C' : d < 0 ? '#A3213C' : '#6B4A2B'), width: 46, textAlign: 'right' }}>{signed(d)}</span>
              <span style={{ ...big(28, INK), width: 40, textAlign: 'right' }}>{r.after}</span><Klee size={26} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Bets({ view, t, player }: HostViewProps) {
  const win = view.on === 'win';
  const n = view.rows.length;
  const cols = n > 16 ? 4 : n > 6 ? 2 : 1;
  const small = cols === 4;
  const sheep = t(`s${view.sheep}`);
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Backdrop name={win ? 'ziel' : 'etappe'} />
      {win && <Confetti pieces={40} />}
      <div style={{ position: 'absolute', left: 322, top: win ? 644 : 642, animation: 'ttLeap .8s ease-in-out .2s both' }}><Tower stack={[view.sheep]} scale={1.5} wow={win} /></div>
      <StageTitle small={t(win ? 'win' : 'lose')}>{t(win ? 'bets.winner' : 'bets.loser', { sheep })}</StageTitle>
      <div style={{ ...WOOD, position: 'absolute', right: 40, top: 60, width: 590, boxSizing: 'border-box', padding: 18, borderRadius: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span style={big(28, CREAM)}>{t(`bets.${view.on}`)}</span>
        {!n && <p style={{ margin: 0, fontSize: 22, fontWeight: 700, color: CREAM }}>{t('bets.none')}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: small ? 6 : 9 }}>
          {view.rows.map((r: any, i: number) => {
            const p = player(r.owner);
            const good = r.gain > 0;
            return (
              <div key={i} className="anim-pop" style={{ animationDelay: `${0.8 + i * 0.6}s`, height: small ? 44 : 58, boxSizing: 'border-box', padding: small ? '0 6px' : '0 12px', borderRadius: 10, border: `3px solid ${INK}`, background: good ? '#BFF0C8' : CREAM, color: INK, display: 'flex', alignItems: 'center', gap: small ? 4 : 9 }}>
                {p && <Avatar player={p} size={small ? 28 : 40} flat />}
                {!small && <b style={{ flex: 1, minWidth: 0, fontSize: 20, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.name}</b>}
                {small ? <Badge sheep={r.sheep} size={26} /> : <Slip sheep={r.sheep} size={19} off={!good}>{t(`s${r.sheep}`)}</Slip>}
                <span style={{ ...big(small ? 21 : 28, good ? '#14693C' : '#A3213C'), marginLeft: 'auto', minWidth: small ? 26 : 38, textAlign: 'right' }}>{signed(r.gain)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Host(props: HostViewProps) {
  const { view, t, player } = props;
  // Alle Bilder vorab laden, damit beim ersten Hüpfen nichts flackert
  useEffect(() => {
    for (const k of ['rosi', 'bert', 'gerti', 'goldie', 'wolke']) {
      for (const p of ['steh', 'last', 'staun', 'sitz', 'sitzlast', 'sitzstaun', 'lauf']) new Image().src = img(`${k}-${p}`);
    }
    for (const n of ['fest', 'etappe', 'ziel', 'matsch', 'klee', 'glocke']) new Image().src = img(n);
  }, []);
  let screen: ReactNode;
  if (view.screen === 'intro') screen = <Intro t={t} />;
  else if (view.screen === 'race') screen = <Race {...props} />;
  else if (view.screen === 'leg') screen = <LegEnd {...props} />;
  else if (view.screen === 'bets') screen = <Bets key={view.on} {...props} />;
  else {
    screen = (
      <>
        <div style={{ position: 'absolute', inset: 0 }}><Village t={t} /><div style={{ position: 'absolute', inset: 0, background: 'rgba(16,6,46,.72)' }} /></div>
        <div style={{ position: 'relative', flex: 1, minHeight: 0, marginTop: 58, display: 'flex', flexDirection: 'column' }}><Podium t={t} ranking={view.ranking} player={player} pointsLabel={t('leaves')} /></div>
      </>
    );
  }
  // Eigene Ebene, damit Pause und Menü von UP! immer über den Schafen liegen
  return (
    <div style={{ position: 'absolute', inset: 0, padding: '32px 56px', display: 'flex', flexDirection: 'column', gap: 22, isolation: 'isolate' }}>
      <Styles />{screen}
    </div>
  );
}
