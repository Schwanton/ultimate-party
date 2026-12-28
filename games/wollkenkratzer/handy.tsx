/** Wollkenkratzer: Handy als Wettbude. */

import { useState, type CSSProperties, type ReactNode } from 'react';
import type { ControllerViewProps, PlayerInfo } from '@up/sdk';
import { PhoneTimer } from '@up/ui';
import { Badge, BellImg, big, CREAM, GOLD, img, INK, Klee, Sheep, Sign, Slip, Styles, Tower, towerHeight, WOOL } from './figuren';

type T = ControllerViewProps['t'];
type Mode = 'menu' | 'tip' | 'tile' | 'bet';

const card: CSSProperties = { background: CREAM, color: INK, border: `4px solid ${INK}`, borderRadius: 12, boxShadow: '0 5px 0 rgba(10,4,30,.6)', boxSizing: 'border-box' };
const yellow: CSSProperties = { ...big(24, INK), width: '100%', minHeight: 64, padding: '8px 14px', borderRadius: 16, background: GOLD, border: `4px solid ${INK}`, boxShadow: `0 5px 0 ${INK}`, boxSizing: 'border-box' };

/** Rahmen mit Markise und Lichterkette. Links oben bleibt Platz für den Verlassen-Knopf von UP!. */
function Booth({ title, money, onBack, children, t }: { title: string; money?: number; onBack?: () => void; children: ReactNode; t: T }) {
  const pill: CSSProperties = { ...big(20), height: 40, padding: '0 14px', borderRadius: 20, background: INK, border: 0, display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' };
  return (
    <>
      <Styles />
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: 'linear-gradient(#33246E, #2A1C5C 50%, #1A1040)' }}>
        <svg viewBox="0 0 390 112" width="100%" style={{ display: 'block', minHeight: 100 }} preserveAspectRatio="none">
          {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${i * 48.75} 0H${(i + 1) * 48.75}V54a24.375 19 0 0 1-48.75 0Z`} fill={i % 2 ? CREAM : '#EC4B55'} stroke={INK} strokeWidth="4" />)}
          <path d="M-6 82Q195 112 396 82" fill="none" stroke={INK} strokeWidth="3" />
          {[24, 68, 112, 156, 200, 244, 288, 332, 374].map((x, i) => {
            const y = 82 + 15 * (1 - ((x - 195) / 201) ** 2);
            const c = ['#FF7F6B', '#7FE3FF', '#A6F08A', '#FF9BE0', '#FFD85C'][i % 5];
            return <g key={x} fill={c}><circle cx={x} cy={y + 7} r="15" opacity=".2" /><ellipse cx={x} cy={y + 7} rx="5.500" ry="7.500" /></g>;
          })}
        </svg>
      </div>
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 32, height: 40, marginTop: -8, marginBottom: 46 }}>
          {onBack && <button type="button" onClick={onBack} aria-label={t('back')} style={{ ...pill, background: GOLD, color: INK, border: `3px solid ${INK}`, padding: '0 12px' }}>{t('back')}</button>}
          <h1 style={{ ...pill, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', display: 'block', lineHeight: '40px' }}>{title}</h1>
          {money !== undefined && <span style={{ ...pill, marginLeft: 'auto', flex: 'none' }}>{money}<Klee size={22} /></span>}
        </div>
        {children}
      </div>
    </>
  );
}

const personOf = (view: any, me: PlayerInfo) => view.table.people.find((x: any) => x.id === me.id);

/** Türme vom letzten zum ersten Feld */
function towers(table: any): { field: number; stack: number[] }[] {
  const fields = [...new Set<number>(table.sheep.map((s: any) => s.field))].filter((f) => f > 0).sort((a, b) => a - b);
  return fields.map((field) => ({
    field,
    stack: table.sheep.map((s: any, k: number) => ({ ...s, k })).filter((s: any) => s.field === field).sort((a: any, b: any) => a.level - b.level).map((s: any) => s.k),
  }));
}

function RaceStrip({ table, t }: { table: any; t: T }) {
  const list = towers(table);
  if (!list.length) return null;
  const tall = Math.max(...list.map((x) => towerHeight(x.stack)));
  const scale = Math.min(list.length > 4 ? 0.27 : 0.33, 132 / tall);
  return (
    <div style={{ border: `4px solid ${INK}`, borderRadius: 16, background: 'linear-gradient(#4F9A6A 62%, #D9A874 62%)', padding: '10px 0 6px', display: 'flex', justifyContent: 'space-around', flex: 'none' }}>
      {list.map(({ field, stack }) => (
        <div key={field} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
          <div style={{ height: tall * scale, width: 58, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}><Tower stack={stack} scale={scale} /></div>
          <span style={{ fontSize: 15, fontWeight: 800, color: INK }}>{t('field', { n: field })}</span>
        </div>
      ))}
    </div>
  );
}

function Mine({ view, me, t }: { view: any; me: PlayerInfo; t: T }) {
  const p = personOf(view, me);
  if (!p) return null;
  const bets = [...view.bets.win.map((s: number) => ['win', s]), ...view.bets.lose.map((s: number) => ['lose', s])];
  const label: CSSProperties = { fontSize: 16, fontWeight: 800 };
  return (
    <div style={{ ...card, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 16 }}>
      <span style={label}>{t('mine')}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {p.tips.map((x: any, i: number) => <Slip key={i} sheep={x.sheep} size={18}>{x.value}</Slip>)}
        {p.bells > 0 && <b style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><BellImg size={24} />+{p.bells}</b>}
        {!p.tips.length && !p.bells && t('mine.none')}
      </div>
      <span style={label}>{t('myBets')}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {bets.map(([on, s]: any) => <Slip key={s} sheep={s} size={17}>{t(on)}</Slip>)}
        {!bets.length && t('myBets.none')}
      </div>
    </div>
  );
}

/** Was zuletzt passiert ist: der letzte Zug jeder Person, neuester zuerst */
function LastMoves({ table, player, t }: { table: any; player: ControllerViewProps['player']; t: T }) {
  if (!table.log.length) return null;
  const text = (m: any) => {
    const name = player(m.by)?.name ?? '?';
    if (m.kind === 'roll') return t(m.tile ? 'log.rollTile' : 'log.roll', { name, sheep: t(`s${m.sheep}`), n: m.steps, tile: m.tile ? t(m.tile) : '', to: m.to });
    if (m.kind === 'tip') return t('note.tip', { name, sheep: t(`s${m.sheep}`) });
    if (m.kind === 'place') return t('note.place', { name, tile: t(m.tile), n: m.field });
    return t(m.on === 'win' ? 'note.betWin' : 'note.betLose', { name });
  };
  return (
    <div style={{ ...card, padding: '12px 14px' }}>
      <span style={{ fontSize: 16, fontWeight: 800 }}>{t('log')}</span>
      <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {[...table.log].reverse().map((m: any) => (
          <li key={m.by} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16, fontWeight: 600, lineHeight: 1.3 }}>
            {m.sheep !== undefined ? <Badge sheep={m.sheep} size={28} /> : m.kind === 'place' ? <img src={img(m.tile)} alt="" width={28} style={{ flex: 'none' }} /> : <span style={{ width: 28, flex: 'none', textAlign: 'center', ...big(22, INK) }}>?</span>}
            <span>{text(m)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Ticket({ icon, color, title, sub, onClick, disabled }: { icon: ReactNode; color: string; title: string; sub: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} style={{ ...card, width: '100%', minHeight: 82, padding: 0, display: 'flex', alignItems: 'stretch', textAlign: 'left', opacity: disabled ? 0.5 : 1 }}>
      <span style={{ width: 82, flex: 'none', boxSizing: 'border-box', borderRadius: '8px 0 0 8px', background: color, borderRight: `4px dashed ${INK}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</span>
      <span style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 5 }}>
        <span style={big(23, INK)}>{title}</span><span style={{ fontSize: 16, fontWeight: 600 }}>{sub}</span>
      </span>
    </button>
  );
}

function Toggle<K extends string>({ items, value, set }: { items: [K, ReactNode][]; value: K; set: (k: K) => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
      {items.map(([k, node]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)} style={{ ...big(21, value === k ? INK : '#fff'), minHeight: 56, padding: 8, borderRadius: 12, border: `4px solid ${INK}`, background: value === k ? GOLD : '#4A3A8C', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>{node}</button>
      ))}
    </div>
  );
}

function Turn({ view, t, send, me }: ControllerViewProps) {
  const [mode, setMode] = useState<Mode>('menu');
  const [sheep, setSheep] = useState<number | null>(null);
  const [field, setField] = useState<number | null>(null);
  const [tile, setTile] = useState<'klee' | 'matsch'>('klee');
  const [on, setOn] = useState<'win' | 'lose'>('win');
  const [sent, setSent] = useState(false);
  const act = (action: object) => { setSent(true); send(action); };
  const open = (m: Mode) => { setMode(m); setSheep(null); setField(null); window.scrollTo(0, 0); };
  const { table, hand, fields } = view;
  const hasTile = table.tiles.some((x: any) => x.owner === me.id);
  const anyTip = table.tipsLeft.some((x: number[]) => x.length);
  const order: number[] = towers(table).reverse().flatMap((x) => [...x.stack].reverse());
  const titles: Record<Mode, string> = { menu: t('yourTurn'), tip: t('act.tip'), tile: t('act.tile.title'), bet: t('act.bet') };
  return (
    <Booth title={titles[mode]} money={personOf(view, me)?.money} onBack={mode === 'menu' ? undefined : () => open('menu')} t={t}>
      <PhoneTimer deadline={view.deadline} duration={view.duration} hurryText={t('timer.hurry')} />
      {mode === 'menu' && (
        <>
          <RaceStrip table={table} t={t} />
          <button type="button" disabled={sent} onClick={() => act({ type: 'ring' })} style={{ border: 0, padding: 0, background: 'radial-gradient(circle at 50% 42%, rgba(255,190,80,.5), rgba(255,170,60,0) 66%)', display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: sent ? 0.5 : 1 }}>
            <BellImg size={150} style={{ transformOrigin: '50% 6%', animation: sent ? 'ttRing 1.2s ease-in-out both' : 'ttRing 1.6s ease-in-out 1s 1 both' }} />
            <span style={{ ...yellow, width: 'auto', minHeight: 52, padding: '6px 22px', borderRadius: 28, marginTop: -16, position: 'relative', display: 'flex', alignItems: 'center', gap: 8 }}>{t('act.ring')} +1 <Klee size={24} /></span>
          </button>
          <Ticket color="#CDEBD3" icon={<Slip sheep={order[0]} size={24}>{table.tipsLeft[order[0]]?.[0] ?? ''}</Slip>} title={t('act.tip')} sub={anyTip ? t('act.tip.menu') : t('act.none')} disabled={sent || !anyTip} onClick={() => open('tip')} />
          <Ticket color="#A9DDB7" icon={<Klee size={50} />} title={t(hasTile ? 'act.tile.move' : 'act.tile.short')} sub={fields.length ? t('act.tile.sub') : t('act.none')} disabled={sent || !fields.length} onClick={() => open('tile')} />
          <Ticket color={GOLD} icon={<Sign sheep={3} size={48} color="#A85A0C" />} title={t('act.bet')} sub={hand.length ? t('act.bet.sub') : t('act.none')} disabled={sent || !hand.length} onClick={() => open('bet')} />
          <Mine view={view} me={me} t={t} />
        </>
      )}
      {mode === 'tip' && (
        <>
          <h2 style={big(25)}>{t('act.tip.sub')}</h2>
          {order.map((s, place) => {
            const value = table.tipsLeft[s][0];
            const on = sheep === s;
            return (
              <button key={s} type="button" disabled={!value} aria-pressed={on} onClick={() => setSheep(s)} style={{ ...card, height: 88, padding: 0, display: 'flex', alignItems: 'stretch', textAlign: 'left', background: on ? GOLD : CREAM, outline: on ? `4px solid ${GOLD}` : undefined, outlineOffset: 1, opacity: value ? 1 : 0.5 }}>
                <span style={{ position: 'relative', width: 106, flex: 'none' }}><span style={{ position: 'absolute', left: 48, top: 74 }}><Sheep sheep={s} scale={s === 4 || s === 1 ? 0.41 : 0.45} /></span></span>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 5 }}>
                  <span style={big(24, INK)}>{t(`s${s}`)}</span>
                  <span style={{ fontSize: 16, fontWeight: 700 }}>{t('place', { n: place + 1 })}, {t(table.rolled[s] === null ? 'still' : 'was')}</span>
                </span>
                <span style={{ ...big(value ? 34 : 16, INK), width: 84, flex: 'none', boxSizing: 'border-box', background: WOOL[s], borderLeft: `4px dashed ${INK}`, borderRadius: '0 8px 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, animation: on ? 'ttTear .25s ease-out both' : undefined }}>{value ? <>{value}<Klee size={25} /></> : t('tip.gone')}</span>
              </button>
            );
          })}
          <button type="button" style={{ ...yellow, opacity: sheep === null || sent ? 0.5 : 1 }} disabled={sheep === null || sent} onClick={() => act({ type: 'tip', sheep })}>{sheep === null ? t('bet.go0') : t('tip.go', { sheep: t(`s${sheep}`) })}</button>
          <p style={{ margin: 0, textAlign: 'center', fontSize: 16, fontWeight: 600, color: '#E9E0FF' }}>{t('tip.help')}</p>
        </>
      )}
      {mode === 'tile' && (
        <>
          <Toggle value={tile} set={setTile} items={(['klee', 'matsch'] as const).map((k) => [k, <><img src={img(k)} alt="" width={84} />{t(k)}<span style={{ fontFamily: 'var(--body)', fontSize: 16, fontWeight: 700 }}>{t(`tile.${k}`)}</span></>])} />
          <h2 style={big(23)}>{t('tile.pick')}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
            {Array.from({ length: 16 }, (_, i) => i + 1).map((f) => {
              const here = table.sheep.flatMap((s: any, i: number) => (s.field === f ? [i] : []));
              const free = fields.includes(f);
              return (
                <button key={f} type="button" disabled={!free} aria-pressed={field === f} onClick={() => setField(f)} style={{ ...big(23, free ? '#4A2E63' : '#BDB0E6'), height: 58, padding: 0, borderRadius: '50%', border: `4px solid ${INK}`, outline: field === f ? `4px solid ${GOLD}` : undefined, background: field === f ? GOLD : free ? '#D8CBE6' : '#3A2C74', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                  {f}
                  {here.length > 0 && <span style={{ display: 'flex', gap: 2 }}>{here.map((s: number) => <i key={s} style={{ width: 10, height: 10, borderRadius: 5, background: WOOL[s] }} />)}</span>}
                </button>
              );
            })}
          </div>
          <button type="button" style={{ ...yellow, fontSize: 22, opacity: field === null || sent ? 0.5 : 1 }} disabled={field === null || sent} onClick={() => act({ type: 'tile', field, kind: tile })}>{field === null ? t('tile.go0') : t('tile.go', { tile: t(tile), n: field })}</button>
        </>
      )}
      {mode === 'bet' && (
        <>
          <Toggle value={on} set={setOn} items={[['win', t('win')], ['lose', t('lose')]]} />
          <div style={{ height: 206, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', background: 'radial-gradient(circle at 50% 55%, rgba(255,190,80,.4), rgba(255,170,60,0) 65%)' }}>
            {sheep === null ? <span style={big(25)}>{t('bet.go0')}</span> : (
              <>
                <div key={sheep} className="anim-pop" style={{ marginLeft: -16 }}><Tower stack={[sheep]} scale={0.7} /></div>
                <span style={{ ...big(30), marginTop: 16 }}>{t(`s${sheep}`)}</span>
                <span style={{ fontSize: 16, fontWeight: 600, marginTop: 3 }}>{t('bet.place', { n: order.indexOf(sheep) + 1 })}</span>
              </>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 7 }}>
            {WOOL.map((color, i) => {
              const free = hand.includes(i);
              return (
                <button key={i} type="button" disabled={!free} aria-pressed={sheep === i} onClick={() => setSheep(i)} style={{ height: 88, padding: 0, borderRadius: 12, border: `4px solid ${INK}`, outline: sheep === i ? `4px solid ${GOLD}` : undefined, background: free ? color : '#4A3A78', color: free ? INK : '#D6CCF5', fontSize: 15, fontWeight: 800, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <Sign sheep={i} size={32} color={free ? INK : '#D6CCF5'} />{free ? t(`s${i}`) : t('bet.used')}
                </button>
              );
            })}
          </div>
          <div style={{ ...card, padding: '10px 14px' }}>
            <span style={{ fontSize: 16, fontWeight: 800 }}>{t('bet.help')}</span>
            <div style={{ marginTop: 7, display: 'flex', alignItems: 'center', gap: 6 }}>
              {[8, 5, 3, 2, 1].map((v, i) => <span key={v} style={{ ...big(20, INK), width: 38, height: 38, boxSizing: 'border-box', borderRadius: '50%', border: `3px solid ${INK}`, background: i ? '#fff' : GOLD, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{v}</span>)}
              <span style={{ marginLeft: 'auto', fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap' }}>{t('bet.wrong')}</span>
            </div>
          </div>
          <button type="button" style={{ ...yellow, opacity: sheep === null || sent ? 0.5 : 1 }} disabled={sheep === null || sent} onClick={() => act({ type: 'bet', sheep, on })}>{sheep === null ? t('bet.go0') : t('bet.go', { sheep: t(`s${sheep}`) })}</button>
        </>
      )}
    </Booth>
  );
}

/** Ruhiger Bildschirm mit einem Schaf und einer Nachricht */
function Moment({ sheep, title, text, wow, booth, money, t }: { sheep: number; title: string; text: string; wow?: boolean; booth: string; money?: number; t: T }) {
  return (
    <Booth title={booth} money={money} t={t}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 10, paddingBottom: 60 }}>
        <div className="anim-pop" style={{ height: 230, display: 'flex', alignItems: 'flex-end', marginLeft: -20 }}><Tower stack={[sheep]} scale={1.05} wow={wow} /></div>
        <h2 style={{ ...big(36), marginTop: 18 }}>{title}</h2>
        <p style={{ margin: 0, fontSize: 18, fontWeight: 600, lineHeight: 1.4 }}>{text}</p>
      </div>
    </Booth>
  );
}

export function Controller(props: ControllerViewProps) {
  const { view, t, me, player } = props;
  if (view.screen === 'turn') return <Turn key={view.deadline} {...props} />;
  const mine = view.table ? personOf(view, me)?.money : undefined;
  if (view.screen === 'watch') {
    return (
      <Booth title={view.active === me.id ? t('yourTurn') : t('wait', { name: player(view.active)?.name ?? '?' })} money={mine} t={t}>
        <RaceStrip table={view.table} t={t} />
        <LastMoves table={view.table} player={player} t={t} />
        <Mine view={view} me={me} t={t} />
      </Booth>
    );
  }
  const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');
  if (view.screen === 'leg' && view.row) {
    const d = view.row.after - view.row.before;
    return <Moment booth={t('leg.short')} money={view.row.after} t={t} sheep={view.first} wow={d > 0} title={`${signed(d)} ${t('leaves')}`} text={`${t('leg.first')}: ${t(`s${view.first}`)}, ${t('leg.second')}: ${t(`s${view.second}`)}`} />;
  }
  if (view.screen === 'bets') return <Moment booth={t('act.bet')} money={mine} t={t} sheep={view.sheep} wow={view.on === 'win'} title={t(view.on === 'win' ? 'bets.winner' : 'bets.loser', { sheep: t(`s${view.sheep}`) })} text={view.rows.map((r: any) => `${t(`s${r.sheep}`)} ${signed(r.gain)}`).join(' · ') || t('bets.noneMine')} />;
  if (view.screen === 'final') return <Moment booth={t('title')} money={view.money} t={t} sheep={view.won ? 3 : 1} wow={view.won} title={t(view.won ? 'final.won' : 'final.end')} text={`${view.money} ${t('leaves')}`} />;
  if (view.screen === 'audience') return <Moment booth={t('title')} t={t} sheep={4} title={t('audience')} text={t('game.lookAtTv')} />;
  return <Moment booth={t('title')} t={t} sheep={2} title={t('title')} text={t('intro.phone')} />;
}
