/** Trödelturm: Ansichten für TV und Handy. */

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { ControllerViewProps, GameClientModule, HostViewProps, PlayerInfo } from '@up/sdk';
import { Avatar, HostHeader, HostTimer, PhoneTimer, PhoneWait, Podium, sfx } from '@up/ui';

const COLOR = '#41BE6C';
const INK = '#1B1530';
const LEAF = '#5BE08A';
type T = HostViewProps['t'];

/* ---------- Bilder ---------- */

const WOOL = ['#E5484D', '#4A90FF', '#41BE6C', '#FFCB3D', '#F6F2E8'];
const PUFFS = [[24, 42, 17], [34, 26, 16], [54, 22, 17], [74, 28, 16], [80, 46, 16], [62, 54, 16], [40, 55, 16]];
const SIGNS: ReactNode[] = [
  <path key="h" d="M50 50 C36 40 39 28 46 29 Q49 30 50 34 Q51 30 54 29 C61 28 64 40 50 50Z" />,
  <path key="d" d="M50 27 C58 38 60 42 58 46 A9 9 0 0 1 42 46 C40 42 42 38 50 27Z" />,
  <g key="c"><circle cx="50" cy="33" r="5.5" /><circle cx="44" cy="41" r="5.5" /><circle cx="56" cy="41" r="5.5" /><rect x="48.5" y="40" width="3" height="11" /></g>,
  <path key="s" d="M50 26 L53.6 35 L63 35.6 L55.7 41.6 L58.2 51 L50 45.8 L41.8 51 L44.3 41.6 L37 35.6 L46.4 35Z" />,
  <path key="m" d="M56 28 A12 12 0 1 0 60 46 A10 10 0 0 1 56 28Z" />,
];

function Sheep({ n, w, flip, asleep, style }: { n: number; w: number; flip?: boolean; asleep?: boolean; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 124 86" width={w} height={(w * 86) / 124} aria-hidden="true" style={{ display: 'block', flex: 'none', transform: flip ? 'scaleX(-1)' : undefined, ...style }}>
      <g fill={INK}>
        {[28, 42, 62, 76].map((x) => <rect key={x} x={x} y="58" width="10" height="26" rx="4" />)}
        {PUFFS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r + 3} />)}
      </g>
      <g fill={WOOL[n]}>{PUFFS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}<circle cx="52" cy="40" r="22" /></g>
      <circle cx="50" cy="39" r="17" fill="#FFFDF5" />
      <g fill={INK}>{SIGNS[n]}</g>
      <ellipse cx="86" cy="30" rx="10" ry="5" transform="rotate(24 86 30)" fill="#5A4E7D" />
      <ellipse cx="103" cy="42" rx="15" ry="19" fill="#5A4E7D" stroke={INK} strokeWidth="3" />
      {asleep ? <path d="M96 38h8M107 38h7" stroke="#fff" strokeWidth="3" strokeLinecap="round" /> : (
        <>
          <circle cx="100" cy="37" r="5" fill="#fff" /><circle cx="111" cy="37" r="4.5" fill="#fff" />
          <circle cx="102" cy="38" r="2.2" fill={INK} /><circle cx="112.5" cy="38" r="2.2" fill={INK} />
          <path d="M94 33h12M106 33h10" stroke="#5A4E7D" strokeWidth="4" />
        </>
      )}
      <path d="M101 52q4 3 8 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="98" cy="25" r="8" fill={WOOL[n]} stroke={INK} strokeWidth="2.5" />
    </svg>
  );
}

function Leaf({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ flex: 'none' }}>
      <g fill={LEAF}><circle cx="12" cy="7" r="5" /><circle cx="7" cy="13" r="5" /><circle cx="17" cy="13" r="5" /><path d="M11 12h2l1 10h-4z" /></g>
    </svg>
  );
}

function Bell({ size = 28, swing }: { size?: number; swing?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ flex: 'none', animation: swing ? 'upWobble .3s ease-in-out infinite' : undefined }}>
      <path d="M12 2a2 2 0 0 1 2 2c3 1 5 4 5 7v4l2 3H3l2-3v-4c0-3 2-6 5-7a2 2 0 0 1 2-2z" fill="#FFD447" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="12" cy="20.500" r="2.300" fill="#FFD447" stroke={INK} strokeWidth="1.4" />
    </svg>
  );
}

function TileArt({ kind, w }: { kind: 'klee' | 'matsch'; w: number }) {
  return (
    <svg viewBox="0 0 90 40" width={w} height={(w * 40) / 90} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      {kind === 'klee' ? (
        <>
          <ellipse cx="45" cy="27" rx="42" ry="11" fill="#1F7A44" stroke={INK} strokeWidth="2" />
          {[16, 36, 56, 74].map((x, i) => <g key={x} fill={LEAF}><circle cx={x} cy={12 + (i % 2) * 5} r="5" /><circle cx={x - 5} cy={19 + (i % 2) * 5} r="5" /><circle cx={x + 5} cy={19 + (i % 2) * 5} r="5" /></g>)}
        </>
      ) : (
        <>
          <path d="M6 26 Q4 14 22 16 Q32 8 46 14 Q64 8 72 17 Q90 18 84 29 Q70 38 46 36 Q18 39 6 26Z" fill="#6B4426" stroke={INK} strokeWidth="2" />
          <path d="M24 23q8-4 16 0M50 27q8-4 16 0" stroke="#B98556" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/* ---------- TV ---------- */

const UP = 306;
const LOW = 588;
const W = 106;
/** Mitte eines Feldes: unten von links nach rechts, oben zurück zum Stall */
const pos = (f: number) => (f <= 8 ? { x: 140 + 106 * (f - 1), y: LOW } : f <= 16 ? { x: 882 - 100 * (f - 9), y: UP } : { x: 78, y: UP });
const PATH = `M60 ${LOW + 12} H905 Q975 ${LOW + 12} 975 ${LOW - 58} V${UP + 82} Q975 ${UP + 12} 905 ${UP + 12} H78`;

function Meadow({ t }: { t: T }) {
  return (
    <svg viewBox="0 0 1280 720" width="1280" height="720" aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
      <rect width="1280" height="720" fill="#2B2F6B" />
      <circle cx="930" cy="58" r="30" fill="#FFF3C9" /><circle cx="943" cy="51" r="27" fill="#2B2F6B" />
      {[[250, 30], [420, 100], [560, 26], [700, 90], [830, 24], [980, 120]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.500" fill="#FFF3C9" />)}
      <path d="M0 240 Q220 165 480 225 T960 205 T1280 230 V720 H0Z" fill="#2C5A5C" />
      <path d="M0 460 Q300 395 640 446 T1280 425 V720 H0Z" fill="#3A7A5C" />
      <path d={PATH} fill="none" stroke="#7A5C33" strokeWidth="50" strokeLinecap="round" />
      <path d={PATH} fill="none" stroke="#E8CF9A" strokeWidth="42" strokeLinecap="round" />
      {Array.from({ length: 16 }, (_, i) => i + 1).map((f) => (
        <text key={f} x={pos(f).x} y={pos(f).y + 20} textAnchor="middle" fontSize="22" fontWeight="800" fill="#5B4120" style={{ fontFamily: 'var(--display)' }}>{f}</text>
      ))}
      <path d={`M20 ${UP - 4} V${UP - 118} L78 ${UP - 170} L136 ${UP - 118} V${UP - 4}Z`} fill="#B23A3A" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d={`M10 ${UP - 112} L78 ${UP - 174} L146 ${UP - 112}`} fill="none" stroke="#F6F2E8" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="44" y={UP - 80} width="68" height="76" fill="#FFD447" stroke={INK} strokeWidth="4" />
      <text x="78" y={UP + 19} textAnchor="middle" fontSize="20" fontWeight="800" fill="#5B4120" style={{ fontFamily: 'var(--display)' }}>{t('barn')}</text>
    </svg>
  );
}

function Track({ table, player, t }: { table: any; player: HostViewProps['player']; t: T }) {
  return (
    <>
      <Meadow t={t} />
      {table.tiles.map((tile: any) => {
        const p = pos(tile.field);
        const o = player(tile.owner);
        return (
          <div key={tile.owner + tile.field} className="anim-pop" style={{ position: 'absolute', left: p.x - 44, top: p.y - 78, width: 88, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            {o && <Avatar player={o} size={38} />}
            <TileArt kind={tile.kind} w={88} />
          </div>
        );
      })}
      {table.sheep.map((s: any, i: number) => {
        const p = pos(s.field);
        return (
          <div key={i} style={{
            position: 'absolute', left: 0, top: 0, zIndex: 2 + s.level, transition: 'transform 1s cubic-bezier(.45,.05,.35,1.1)',
            transform: `translate(${p.x - W / 2}px, ${p.y - 70 - s.level * 47}px)`,
          }}>
            <Sheep n={i} w={W} flip={s.field > 8} />
          </div>
        );
      })}
    </>
  );
}

const big: CSSProperties = { fontFamily: 'var(--display)', fontWeight: 800 };

function PlayerPanel({ table, active, player, t }: { table: any; active: string; player: HostViewProps['player']; t: T }) {
  const many = table.people.length > 5;
  return (
    <aside style={{ position: 'absolute', right: 0, top: 0, width: 272, height: 720, background: '#110D24', padding: '12px 12px 62px', display: 'flex', flexDirection: 'column', gap: many ? 6 : 10, zIndex: 20 }}>
      {table.people.map((p: any) => {
        const info = player(p.id);
        const on = p.id === active;
        return (
          <div key={p.id} style={{ background: on ? 'var(--surface-2)' : 'var(--surface)', boxShadow: on ? 'inset 0 0 0 3px var(--yellow)' : undefined, borderRadius: 14, padding: many ? '4px 10px' : '9px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {info && <Avatar player={info} size={many ? 30 : 34} flat />}
              <b style={{ flex: 1, minWidth: 0, fontSize: 19, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{info?.name}</b>
              <span style={{ ...big, fontSize: 24 }}>{p.money}</span><Leaf size={22} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, minHeight: 24, marginTop: many ? 2 : 4 }}>
              {p.tips.map((x: any, i: number) => <Chip key={i} sheep={x.sheep}>{x.value}</Chip>)}
              {p.bells > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 17, fontWeight: 800 }}><Bell size={22} />{p.bells}</span>}
            </div>
          </div>
        );
      })}
      <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', gap: 6, fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap' }}>
        <span className="muted">{t('secretBets')}</span>
        <span>{table.win + table.lose}</span>
      </div>
    </aside>
  );
}

/** Tipp-Plättchen in der Farbe des Schafs */
function Chip({ sheep, children, size = 17 }: { sheep: number; children: ReactNode; size?: number }) {
  return (
    <span style={{ ...big, display: 'inline-flex', alignItems: 'center', gap: 3, background: WOOL[sheep], color: INK, borderRadius: 8, padding: '1px 7px', fontSize: size }}>
      <svg viewBox="35 23 30 32" width={size} height={size} fill={INK} aria-hidden="true">{SIGNS[sheep]}</svg>{children}
    </span>
  );
}

function BottomStrip({ table, t }: { table: any; t: T }) {
  return (
    <div style={{ position: 'absolute', left: 0, right: 272, bottom: 0, height: 88, background: '#110D24', display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px 0 92px', zIndex: 20 }}>
      <span style={{ ...big, fontSize: 22, width: 88, whiteSpace: 'nowrap' }}>{t('leg', { n: table.leg })}</span>
      {table.rolled.map((r: number | null, i: number) => (
        <div key={i} style={{ flex: 1, height: 70, borderRadius: 14, background: r === null ? '#3A3270' : 'var(--surface)', display: 'flex', alignItems: 'center', gap: 6, padding: '0 7px' }}>
          <Sheep n={i} w={54} asleep={r !== null} style={{ opacity: r === null ? 1 : 0.55 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <span style={{ ...big, fontSize: r === null ? 16 : 22, lineHeight: 1, whiteSpace: 'nowrap', color: r === null ? '#fff' : 'var(--yellow)' }}>{r === null ? t('still') : `+${r}`}</span>
            <span style={{ display: 'flex', gap: 4, minHeight: 22 }}>
              {table.tipsLeft[i].map((v: number) => <span key={v} style={{ ...big, width: 22, height: 22, borderRadius: 6, background: WOOL[i], color: INK, fontSize: 16, lineHeight: '22px', textAlign: 'center' }}>{v}</span>)}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function noteText(note: any, name: (id: string) => string, t: T): { title: string; sub?: string } {
  const by = name(note.by);
  switch (note.kind) {
    case 'ring': return { title: t('note.ring', { name: by }) };
    case 'roll': return { title: t('note.roll', { sheep: t(`s${note.sheep}`), n: note.steps }) };
    case 'tile': return { title: t(`note.${note.tile}`), sub: t('note.tileOwner', { name: name(note.owner) }) };
    case 'tip': return { title: t('note.tip', { name: by, sheep: t(`s${note.sheep}`) }) };
    case 'place': return { title: t('note.place', { name: by, tile: t(note.tile), n: note.field }) };
    default: return { title: t(note.on === 'win' ? 'note.betWin' : 'note.betLose', { name: by }) };
  }
}

const NOTE_SOUND: Record<string, any> = { ring: 'ding', roll: 'whoosh', tile: 'pop', tip: 'stamp', place: 'pop', bet: 'sneaky' };

function Host({ view, t, player }: HostViewProps) {
  const name = (id: string) => player(id)?.name ?? '?';
  const kind = view.note?.kind;
  useEffect(() => {
    if (kind) sfx.play(NOTE_SOUND[kind]);
  }, [kind]);

  if (view.screen === 'intro') {
    return (
      <div style={{ position: 'absolute', inset: 0 }}>
        <Meadow t={t} />
        <div style={{ position: 'absolute', left: 200, right: 60, top: 40, background: 'rgba(17,13,36,.94)', borderRadius: 28, padding: '28px 36px', zIndex: 20 }} className="anim-up">
          <h1 style={{ fontSize: 58 }}>{t('title')}</h1>
          {['intro.1', 'intro.2', 'intro.3'].map((k) => <p key={k} style={{ fontSize: 27, fontWeight: 600, lineHeight: 1.35, marginTop: 14 }}>{t(k)}</p>)}
        </div>
        <div style={{ position: 'absolute', left: 170, right: 330, bottom: 156, display: 'flex', justifyContent: 'space-between', zIndex: 20 }}>
          {WOOL.map((_, i) => (
            <div key={i} className="anim-up" style={{ animationDelay: `${i * 0.2}s`, textAlign: 'center' }}><Sheep n={i} w={124} /><b style={{ ...big, fontSize: 26 }}>{t(`s${i}`)}</b></div>
          ))}
        </div>
      </div>
    );
  }

  if (view.screen === 'race') {
    const note = view.note && noteText(view.note, name, t);
    const active = player(view.active);
    return (
      <div style={{ position: 'absolute', inset: 0 }}>
        <Track table={view.table} player={player} t={t} />
        <div style={{ position: 'absolute', left: 168, top: 16, display: 'flex', alignItems: 'center', gap: 14, zIndex: 15 }}>
          {kind === 'ring' ? <Bell size={62} swing /> : kind === 'roll' ? <Sheep n={view.note.sheep} w={84} /> : kind === 'tip' ? <Chip sheep={view.note.sheep} size={34}>{view.note.value}</Chip> : active && <Avatar player={active} size={56} />}
          <div style={{ textShadow: '0 2px 8px rgba(17,13,36,.8)' }}>
            <h1 style={{ fontSize: 38, lineHeight: 1.1 }}>{note ? note.title : t('turn', { name: name(view.active) })}</h1>
            {note?.sub && <p style={{ fontSize: 23, fontWeight: 700 }}>{note.sub}</p>}
          </div>
          {!note && <HostTimer deadline={view.deadline} duration={view.duration} size={60} />}
        </div>
        <BottomStrip table={view.table} t={t} />
        <PlayerPanel table={view.table} active={view.active} player={player} t={t} />
      </div>
    );
  }

  if (view.screen === 'leg') {
    const tight = view.rows.length > 5;
    return (
      <>
        <HostHeader title={t('title')} color={COLOR} info={<span style={{ fontSize: 24, color: '#fff' }}>{t(view.over ? 'leg.over' : 'leg.done')}</span>} right={
          <div style={{ display: 'flex', gap: 24 }}>
            {[['leg.first', view.first], ['leg.second', view.second]].map(([k, s]) => (
              <span key={k} style={{ ...big, display: 'flex', alignItems: 'center', gap: 10, fontSize: 24 }}>{t(k)} <Sheep n={s} w={78} /></span>
            ))}
          </div>
        } />
        <div style={{ display: 'flex', flexDirection: 'column', gap: tight ? 6 : 12 }}>
          {[...view.rows].sort((a: any, b: any) => b.after - a.after).map((r: any, i: number) => {
            const p = player(r.id);
            return (
              <div key={r.id} className="anim-up" style={{ animationDelay: `${i * 0.12}s`, background: 'var(--surface)', borderRadius: 16, height: tight ? 52 : 76, padding: '0 20px', display: 'flex', alignItems: 'center', gap: 16 }}>
                {p && <Avatar player={p} size={tight ? 38 : 44} />}
                <b style={{ width: 170, fontSize: 23, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.name}</b>
                <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', maxHeight: 60, overflow: 'hidden' }}>
                  {r.tips.map((x: any, j: number) => <Chip key={j} sheep={x.sheep} size={r.tips.length > 6 ? 16 : 21}>{x.gain > 0 ? `+${x.gain}` : `−${-x.gain}`}</Chip>)}
                  {r.bells > 0 && <span style={{ ...big, display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 21 }}><Bell />+{r.bells}</span>}
                </div>
                <span style={{ ...big, fontSize: 24, width: 60, textAlign: 'right', color: r.after > r.before ? 'var(--green)' : r.after < r.before ? 'var(--orange)' : 'var(--muted)' }}>{r.after > r.before ? '+' : r.after < r.before ? '−' : '±'}{Math.abs(r.after - r.before)}</span>
                <span style={{ ...big, fontSize: 32, width: 60, textAlign: 'right' }}>{r.after}</span><Leaf size={28} />
              </div>
            );
          })}
        </div>
      </>
    );
  }

  if (view.screen === 'bets') {
    const small = view.rows.length > 12;
    return (
      <>
        <HostHeader title={t('title')} color={COLOR} right={<span style={{ ...big, display: 'flex', alignItems: 'center', gap: 12, fontSize: 28 }}>{t(view.on)}: {t(`s${view.sheep}`)} <Sheep n={view.sheep} w={92} /></span>} />
        <h1 style={{ fontSize: 40 }}>{t(`bets.${view.on}`)}</h1>
        {!view.rows.length && <p style={{ fontSize: 28 }}>{t('bets.none')}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${small ? 5 : 3}, minmax(0, 1fr))`, gap: small ? 8 : 12 }}>
          {view.rows.map((r: any, i: number) => {
            const p = player(r.owner);
            return (
              <div key={i} className="anim-pop" style={{ animationDelay: `${0.6 + i * 0.6}s`, background: r.gain > 0 ? '#245B3D' : 'var(--surface)', borderRadius: 16, padding: small ? '6px 10px' : '12px 16px', display: 'flex', alignItems: 'center', gap: small ? 6 : 12 }}>
                {p && <Avatar player={p} size={small ? 32 : 46} flat />}
                {!small && <b style={{ flex: 1, minWidth: 0, fontSize: 21, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.name}</b>}
                <Sheep n={r.sheep} w={small ? 54 : 74} />
                <span style={{ ...big, marginLeft: 'auto', fontSize: small ? 22 : 30, color: r.gain > 0 ? 'var(--yellow)' : '#fff' }}>{r.gain > 0 ? `+${r.gain}` : '−1'}</span>
              </div>
            );
          })}
        </div>
      </>
    );
  }

  return (
    <>
      <HostHeader title={t('title')} color={COLOR} info={<span style={{ fontSize: 24, color: '#fff' }}>{view.winners?.length > 1 ? t('final.shared', { names: view.winners.map(name).join(', ') }) : t('final')}</span>} />
      <Podium ranking={view.ranking} player={player} pointsLabel={t('leaves')} />
    </>
  );
}

/* ---------- Handy ---------- */

type Mode = 'menu' | 'tip' | 'tile' | 'bet';

function MenuButton({ icon, title, sub, onClick, disabled }: { icon: ReactNode; title: string; sub: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="up-choice" onClick={onClick} disabled={disabled} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', minHeight: 82, opacity: disabled ? 0.5 : 1 }}>
      <span style={{ width: 62, display: 'flex', justifyContent: 'center', flex: 'none' }}>{icon}</span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <span>{title}</span>
        <span style={{ fontFamily: 'var(--body)', fontSize: 15, fontWeight: 600, color: 'var(--muted)' }}>{sub}</span>
      </span>
    </button>
  );
}

function SheepGrid({ picked, onPick, info, off, t }: { picked: number | null; onPick: (n: number) => void; info: (n: number) => ReactNode; off: (n: number) => boolean; t: T }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
      {WOOL.map((_, i) => (
        <button key={i} type="button" disabled={off(i)} aria-pressed={picked === i} onClick={() => onPick(i)} style={{
          border: `4px solid ${picked === i ? 'var(--yellow)' : '#3A3270'}`, background: picked === i ? '#3A3270' : 'var(--surface)', borderRadius: 18, padding: 8, minHeight: 112,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, opacity: off(i) ? 0.4 : 1,
        }}>
          <Sheep n={i} w={84} /><b style={{ fontSize: 17 }}>{t(`s${i}`)}</b><span style={{ fontSize: 15, fontWeight: 700, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>{info(i)}</span>
        </button>
      ))}
    </div>
  );
}

function Mine({ view, me, t }: { view: any; me: PlayerInfo; t: T }) {
  const p = view.table.people.find((x: any) => x.id === me.id);
  if (!p) return null;
  const bets = [...view.bets.win.map((s: number) => ['win', s]), ...view.bets.lose.map((s: number) => ['lose', s])];
  return (
    <div className="up-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 16 }}>
      <span className="muted" style={{ fontWeight: 700 }}>{t('mine')}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {p.tips.map((x: any, i: number) => <Chip key={i} sheep={x.sheep} size={18}>{x.value}</Chip>)}
        {p.bells > 0 && <b style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Bell size={22} />{t('mine.bells')} +{p.bells}</b>}
        {!p.tips.length && !p.bells && t('mine.none')}
      </div>
      <span className="muted" style={{ fontWeight: 700 }}>{t('myBets')}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {bets.map(([on, s]: any) => <Chip key={s} sheep={s} size={17}>{t(on)}</Chip>)}
        {!bets.length && t('myBets.none')}
      </div>
    </div>
  );
}

function Money({ view, me }: { view: any; me: PlayerInfo }) {
  return <span style={{ ...big, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 24 }}>{view.table.people.find((x: any) => x.id === me.id)?.money}<Leaf /></span>;
}

function Turn({ view, t, send, me }: ControllerViewProps) {
  const [mode, setMode] = useState<Mode>('menu');
  const [sheep, setSheep] = useState<number | null>(null);
  const [field, setField] = useState<number | null>(null);
  const [tile, setTile] = useState<'klee' | 'matsch'>('klee');
  const [on, setOn] = useState<'win' | 'lose'>('win');
  const [sent, setSent] = useState(false);
  const act = (action: object) => { setSent(true); send(action); };
  const open = (m: Mode) => { setMode(m); setSheep(null); setField(null); };
  const { table, hand, fields } = view;
  const hasTile = table.tiles.some((x: any) => x.owner === me.id);
  const head = (title: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {mode !== 'menu' && <button type="button" className="up-btn ghost small" onClick={() => open('menu')}>{t('back')}</button>}
      <h1 style={{ fontSize: 25, flex: 1 }}>{title}</h1><Money view={view} me={me} />
    </div>
  );
  const toggle = <K extends string>(items: [K, ReactNode][], value: K, set: (k: K) => void) => (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      {items.map(([k, node]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)} style={{ border: `4px solid ${value === k ? 'var(--yellow)' : '#3A3270'}`, background: value === k ? '#3A3270' : 'var(--surface)', borderRadius: 16, minHeight: 56, padding: 8, fontSize: 17, fontWeight: 800, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>{node}</button>
      ))}
    </div>
  );
  return (
    <>
      <PhoneTimer deadline={view.deadline} duration={view.duration} hurryText={t('timer.hurry')} />
      {mode === 'menu' && (
        <>
          {head(t('yourTurn'))}
          <MenuButton icon={<Bell size={46} />} title={t('act.ring')} sub={t('act.ring.sub')} disabled={sent} onClick={() => act({ type: 'ring' })} />
          <MenuButton icon={<Chip sheep={3} size={28}>5</Chip>} title={t('act.tip')} sub={table.tipsLeft.some((x: number[]) => x.length) ? t('act.tip.sub') : t('act.none')} disabled={sent || !table.tipsLeft.some((x: number[]) => x.length)} onClick={() => open('tip')} />
          <MenuButton icon={<TileArt kind="klee" w={62} />} title={t(hasTile ? 'act.tile.move' : 'act.tile')} sub={fields.length ? t('act.tile.sub') : t('act.none')} disabled={sent || !fields.length} onClick={() => open('tile')} />
          <MenuButton icon={<Sheep n={0} w={60} />} title={t('act.bet')} sub={hand.length ? t('act.bet.sub') : t('act.none')} disabled={sent || !hand.length} onClick={() => open('bet')} />
          <Mine view={view} me={me} t={t} />
        </>
      )}
      {mode === 'tip' && (
        <>
          {head(t('act.tip'))}
          <p className="muted" style={{ fontSize: 16 }}>{t('tip.help')}</p>
          <SheepGrid t={t} picked={sheep} onPick={setSheep} off={(i) => !table.tipsLeft[i].length} info={(i) => (table.tipsLeft[i].length ? <><b style={{ color: 'var(--yellow)', fontSize: 18 }}>{table.tipsLeft[i][0]}</b><Leaf size={17} />{table.rolled[i] === null ? `· ${t('still')}` : ''}</> : t('tip.gone'))} />
          <button type="button" className="up-btn big full" disabled={sheep === null || sent} onClick={() => act({ type: 'tip', sheep })}>{sheep === null ? t('bet.go0') : t('tip.go', { sheep: t(`s${sheep}`) })}</button>
        </>
      )}
      {mode === 'tile' && (
        <>
          {head(t('tile.pick'))}
          {toggle([['klee', <><TileArt kind="klee" w={64} />{t('klee')}<span className="muted" style={{ fontSize: 15 }}>{t('tile.klee')}</span></>], ['matsch', <><TileArt kind="matsch" w={64} />{t('matsch')}<span className="muted" style={{ fontSize: 15 }}>{t('tile.matsch')}</span></>]], tile, setTile)}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
            {Array.from({ length: 16 }, (_, i) => i + 1).map((f) => {
              const here = table.sheep.flatMap((s: any, i: number) => (s.field === f ? [i] : []));
              const free = fields.includes(f);
              return (
                <button key={f} type="button" disabled={!free} aria-pressed={field === f} onClick={() => setField(f)} style={{ ...big, height: 62, borderRadius: 14, border: `4px solid ${field === f ? 'var(--yellow)' : 'transparent'}`, background: free ? '#E8CF9A' : 'var(--surface)', color: free ? '#5B4120' : 'var(--faint)', fontSize: 21, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                  {f}
                  {here.length > 0 && <span style={{ display: 'flex', gap: 3 }}>{here.map((s: number) => <i key={s} style={{ width: 9, height: 9, borderRadius: 5, background: WOOL[s] }} />)}</span>}
                </button>
              );
            })}
          </div>
          <button type="button" className="up-btn big full" style={{ fontSize: 21 }} disabled={field === null || sent} onClick={() => act({ type: 'tile', field, kind: tile })}>{field === null ? t('tile.go0') : t('tile.go', { tile: t(tile), n: field })}</button>
        </>
      )}
      {mode === 'bet' && (
        <>
          {head(t('act.bet'))}
          {toggle([['win', t('win')], ['lose', t('lose')]], on, setOn)}
          <p className="muted" style={{ fontSize: 15 }}>{t('bet.help')}</p>
          <SheepGrid t={t} picked={sheep} onPick={setSheep} off={(i) => !hand.includes(i)} info={(i) => (hand.includes(i) ? '' : t('bet.used'))} />
          <button type="button" className="up-btn big full" disabled={sheep === null || sent} onClick={() => act({ type: 'bet', sheep, on })}>{sheep === null ? t('bet.go0') : t('bet.go', { sheep: t(`s${sheep}`) })}</button>
        </>
      )}
    </>
  );
}

function Controller(props: ControllerViewProps) {
  const { view, t, me, player } = props;
  if (view.screen === 'turn') return <Turn key={view.deadline} {...props} />;
  if (view.screen === 'watch') {
    return (
      <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h1 style={{ fontSize: 25, flex: 1 }}>{view.active === me.id ? t('yourTurn') : t('wait', { name: player(view.active)?.name ?? '?' })}</h1><Money view={view} me={me} />
        </div>
        <Mine view={view} me={me} t={t} />
        <p className="muted" style={{ fontSize: 17, textAlign: 'center' }}>{t('game.lookAtTv')}</p>
      </>
    );
  }
  if (view.screen === 'leg' && view.row) {
    const d = view.row.after - view.row.before;
    return <PhoneWait emoji={<Sheep n={view.first} w={140} />} title={`${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)} → ${view.row.after} ${t('leaves')}`} text={`${t('leg.first')}: ${t(`s${view.first}`)} · ${t('leg.second')}: ${t(`s${view.second}`)}`} />;
  }
  if (view.screen === 'bets') return <PhoneWait emoji={<Sheep n={view.sheep} w={140} />} title={`${t(view.on)}: ${t(`s${view.sheep}`)}`} text={view.rows.map((r: any) => `${t(`s${r.sheep}`)} ${r.gain > 0 ? '+' : '−'}${Math.abs(r.gain)}`).join(' · ') || t('myBets.none')} />;
  if (view.screen === 'final') return <PhoneWait emoji={<Leaf size={70} />} title={t(view.won ? 'final.won' : 'final.end')} text={`${view.money} ${t('leaves')}`} />;
  if (view.screen === 'audience') return <PhoneWait title={t('audience')} text={t('game.lookAtTv')} />;
  return <PhoneWait emoji={<Sheep n={4} w={150} />} title={t('title')} text={t('intro.phone')} />;
}

export default { Host, Controller } satisfies GameClientModule;
