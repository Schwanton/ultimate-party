/**
 * Endbildschirm: Rangliste von hinten, Statistik-Karten, Treppchen, Sieger.
 * Den Zeitplan berechnet sdk/finale.ts, damit TV und Server dasselbe Tempo haben.
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { CARD_SEC, finalePlan, podiumGroups, type FinaleCard, type FinaleInfo, type FinaleKind, type FinalePlan, type PlayerInfo, type RankingEntry, type Translate } from '@up/sdk';
import { net } from '../net';
import { Avatar, Crown } from './Avatar';
import { Confetti } from './layout';
import { gameNow } from './Timer';
import { sfx } from './sound';

type Player = (id: string) => PlayerInfo | undefined;

const INK = '#110D24';
export const CARD_COLORS = ['#FFD447', '#7FD3FF', '#6BEBB4', '#FFB06B', '#CDB4FF'];
export const STEP_COLORS: Record<number, string> = { 1: '#FFD447', 2: '#C9C6DD', 3: '#E59A5C' };

const TEXT = {
  de: {
    standings: 'Endstand', place: 'Platz {n}', more: '+ {n} weitere', and: ' und ',
    wins: '{name} gewinnt!', win: '{names} gewinnen!', many: '{n} Leute teilen sich den Sieg!',
  },
  en: {
    standings: 'Final standings', place: 'Place {n}', more: '+ {n} more', and: ' and ',
    wins: '{name} wins!', win: '{names} win!', many: '{n} players share the win!',
  },
};
const lang = () => (net.state.room?.lang === 'en' ? 'en' : 'de');
const tx = (key: keyof (typeof TEXT)['de'], vars: Record<string, string | number> = {}) =>
  TEXT[lang()][key].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
const num = (n: number) => n.toLocaleString(lang() === 'de' ? 'de-DE' : 'en-US');

/* ---------------- Ablauf ---------------- */

export interface FinaleState {
  info: FinaleInfo;
  plan: FinalePlan;
  /** Sekunden seit Beginn (Infinity = fertig oder übersprungen) */
  sec: number;
}

const subscribeRoom = (l: () => void) => net.subscribe(l);
const roomFinale = () => net.state.room?.finale ?? null;

/** Stand der Enthüllung. Ohne Angaben vom Server (ältere Spiele) läuft sie ab dem Einblenden, ohne Karten. */
export function useFinale(ranking: RankingEntry[] = [], kind: FinaleKind = 'podium'): FinaleState {
  const fromServer = useSyncExternalStore(subscribeRoom, roomFinale);
  const mountedAt = useRef(gameNow()).current;
  const info: FinaleInfo = fromServer ?? { kind, cards: [], ranking, fast: false, known: true, startAt: mountedAt, winnerMs: 0, totalMs: 0, skipped: false };
  const key = `${info.startAt}|${info.ranking.map((r) => `${r.playerId}:${r.score}`).join()}`;
  const plan = useMemo(() => finalePlan(info.ranking, info.cards, info.kind, info.fast), [key]);
  const elapsed = () => {
    const s = (gameNow() - info.startAt) / 1000;
    return info.skipped || s >= plan.total ? Infinity : s;
  };
  const [, tick] = useState(0);
  const sec = elapsed();
  const running = sec !== Infinity;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 60);
    return () => clearInterval(id);
  }, [running]);
  return { info, plan, sec };
}

/** Klänge und Konfetti zum Ablauf */
function useFinaleSounds({ info, plan, sec }: FinaleState) {
  const last = useRef(sec);
  useEffect(() => {
    const from = last.current;
    last.current = sec;
    const passed = (t: number) => from < t && sec >= t;
    if (sec === Infinity) {
      if (from < plan.winnerAt) sfx.play('fanfare');
      return;
    }
    if (info.kind !== 'cards') {
      if (passed(plan.winnerAt)) sfx.play('fanfare');
      else if (passed(plan.winnerAt - 1.6)) sfx.play('drumroll');
      else if (Object.values(plan.shows).some(passed)) sfx.play('pop');
    }
    if (plan.cards.some((c) => c.big != null && passed(c.big))) sfx.play('reveal');
    else if (plan.cards.some((c) => passed(c.slot))) sfx.play('select');
  }, [sec]);
}

/* ---------------- Karten ---------------- */

const cardText = (t: Translate, c: FinaleCard, part: 'title' | 'big' | 'text') => t(`card.${c.id}.${part}`, c.vars);

function Rays({ color }: { color: string }) {
  return (
    <svg width="1100" height="1100" viewBox="-550 -550 1100 1100" aria-hidden="true" style={{ display: 'block' }}>
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i * Math.PI) / 7, b = a + 0.2;
        return <path key={i} d={`M0 0 L${Math.cos(a) * 550} ${Math.sin(a) * 550} L${Math.cos(b) * 550} ${Math.sin(b) * 550} Z`} fill={color} fillOpacity=".2" />;
      })}
    </svg>
  );
}

/** Große Karte im Rampenlicht. x/y = Mitte innerhalb des umgebenden Bereichs */
export function BigCard({ card, color, player, t, x, y }: { card: FinaleCard; color: string; player: Player; t: Translate; x: string; y: string }) {
  const p = player(card.playerId);
  if (!p) return null;
  const dur = `${CARD_SEC}s`;
  const big = cardText(t, card, 'big');
  return (
    <div style={{ position: 'absolute', left: x, top: y, zIndex: 20, pointerEvents: 'none' }}>
      <div className="fin-anim" style={{ position: 'absolute', left: -550, top: -550, animation: `finRays ${dur} linear both` }}><Rays color={color} /></div>
      <section className="fin-anim" style={{
        textAlign: 'left', position: 'absolute', left: -290, top: -150, width: 580, height: 300, padding: '26px 34px', borderRadius: 34, background: color, color: INK,
        boxShadow: '0 12px 0 rgba(0,0,0,.45)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', transform: 'rotate(-2deg)',
        animation: `finBig ${dur} ease-out both`,
      }}>
        <h2 style={{ fontSize: 52, fontWeight: 800, lineHeight: 1 }}>{cardText(t, card, 'title')}</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
          <div className="fin-anim" style={{ flex: 'none', animation: 'finHop .55s ease-in-out .45s both' }}><Avatar player={p} size={132} /></div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.15, ...clip }}>{p.name}</div>
            <div className="display fin-anim" style={{ fontSize: big.length > 9 ? 50 : 72, fontWeight: 800, lineHeight: 1.05, whiteSpace: 'nowrap', transformOrigin: '0 50%', animation: 'finNum .6s ease-out .75s both' }}>{big}</div>
            <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.15 }}>{cardText(t, card, 'text')}</div>
          </div>
        </div>
      </section>
    </div>
  );
}

const clip: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

function SmallCard({ card, color, player, t, shown, big }: { card: FinaleCard; color: string; player: Player; t: Translate; shown: boolean; big?: boolean }) {
  const p = player(card.playerId);
  return (
    <section className="fin-anim" style={{
      minWidth: 0, background: 'var(--surface)', borderRadius: 18, padding: big ? '18px 26px' : '11px 14px', display: 'flex', flexDirection: 'column', gap: big ? 12 : 7,
      visibility: shown ? 'visible' : 'hidden', animation: shown ? 'finSlot .5s ease-out both' : undefined,
    }}>
      <h2 style={{ fontSize: big ? 28 : 21, fontWeight: 800, lineHeight: 1.1, color }}>{cardText(t, card, 'title')}</h2>
      <div style={{ display: 'flex', alignItems: 'center', gap: big ? 18 : 11 }}>
        {p && <Avatar player={p} size={big ? 68 : 46} />}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: big ? 24 : 18, fontWeight: 700, lineHeight: 1.2, ...clip }}>{p?.name ?? '?'}</div>
          <div style={{ fontSize: big ? 21 : 16, lineHeight: 1.2, color: 'var(--muted)' }}><b style={{ color: '#fff' }}>{cardText(t, card, 'big')}</b> {cardText(t, card, 'text')}</div>
        </div>
      </div>
    </section>
  );
}

/** Nur die Karten – für Spiele mit eigenem Schlussbild (ctx.finish mit kind: 'cards') */
export function FinaleCards({ player, t, columns = 2, x = '50%', y = '50%' }: { player: Player; t: Translate; columns?: number; x?: string; y?: string }) {
  const f = useFinale([], 'cards');
  useFinaleSounds(f);
  const { info, plan, sec } = f;
  if (!info.cards.length) return null;
  const active = plan.cards.findIndex((c) => c.big != null && sec >= c.big && sec < c.big + CARD_SEC);
  return (
    <>
      {active >= 0 && <BigCard key={active} card={info.cards[active]} color={CARD_COLORS[active]} player={player} t={t} x={x} y={y} />}
      <div style={{ width: '100%', display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 12, textAlign: 'left' }}>
        {info.cards.map((c, i) => <SmallCard key={c.id} card={c} color={CARD_COLORS[i]} player={player} t={t} shown={sec >= plan.cards[i].slot} />)}
      </div>
    </>
  );
}

/* ---------------- Wand (Bilder, Antworten) ---------------- */

/** Blättert automatisch durch mehrere Seiten */
export function useWallPages(pages: number, seconds = 8): number {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (pages < 2) return;
    const id = setInterval(() => setI((n) => n + 1), seconds * 1000);
    return () => clearInterval(id);
  }, [pages, seconds]);
  return i % Math.max(1, pages);
}

export function WallHead({ title, hint, page, pages }: { title: string; hint: string; page: number; pages: number }) {
  return (
    <div style={{ height: 30, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <span className="display" style={{ fontSize: 22, fontWeight: 800 }}>{title} <span className="muted" style={{ fontFamily: 'var(--body)', fontSize: 17, fontWeight: 500 }}>{hint}</span></span>
      {pages > 1 && (
        <span className="muted" style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 17, whiteSpace: 'nowrap' }}>
          {page + 1} / {pages}
          {pages <= 12 && (
            <span aria-hidden="true" style={{ display: 'flex', gap: 6 }}>
              {Array.from({ length: pages }, (_, k) => <span key={k} style={{ width: k === page ? 22 : 9, height: 9, borderRadius: 9, background: k === page ? 'var(--yellow)' : '#4A4378', transition: 'width .3s' }} />)}
            </span>
          )}
        </span>
      )}
    </div>
  );
}

/* ---------------- Rangliste und Treppchen ---------------- */

function Row({ entry, place, player, h, tight, shown, glow }: { entry: RankingEntry; place: number; player: Player; h: number; tight: boolean; shown: boolean; glow?: string }) {
  const p = player(entry.playerId);
  const fs = tight ? 18 : h >= 48 ? 24 : h >= 40 ? 20 : 18;
  return (
    <li className="fin-anim" style={{
      height: h, flex: 'none', display: 'flex', alignItems: 'center', gap: h >= 40 && !tight ? 12 : 7, padding: `0 ${h >= 48 ? 18 : 11}px`, borderRadius: 14, background: 'var(--surface)',
      boxShadow: glow ? `0 0 0 4px ${glow}` : undefined, transition: 'box-shadow .25s',
      visibility: shown ? 'visible' : 'hidden', animation: shown ? 'finRow .55s cubic-bezier(.2,1.3,.4,1) both' : undefined,
    }}>
      <span className="display" style={{ minWidth: tight && place < 10 ? 12 : fs * 1.25, textAlign: 'right', fontWeight: 800, fontSize: fs, color: 'var(--muted)' }}>{place}</span>
      {p && <Avatar player={p} size={Math.min(tight ? 28 : 38, h - 9)} flat />}
      <span style={{ flex: 1, minWidth: 0, fontSize: fs, fontWeight: 700, ...clip }}>{p?.name ?? '?'}</span>
      <span className="display" style={{ fontSize: fs, fontWeight: 800 }}>{num(entry.score)}</span>
    </li>
  );
}

/** Größe der Liste: Spalten, Zeilenhöhe und wie viele hineinpassen */
function listLayout(n: number, height: number, stacked: boolean) {
  const gap = 5;
  const fit = (rows: number) => Math.floor((height - (rows - 1) * gap) / rows);
  const oneCol = stacked ? 3 : 7;
  if (n <= oneCol) return { cols: 1, h: Math.min(52, fit(n)), rows: n, gap, shown: n };
  const maxRows = Math.max(1, Math.floor((height + gap) / (33 + gap)));
  const rows = Math.min(maxRows, Math.ceil(n / 2));
  const room = rows * 2;
  return { cols: 2, h: Math.min(stacked ? 42 : 48, fit(rows)), rows, gap, shown: n > room ? room - 1 : n };
}

interface PodiumProps {
  ranking: RankingEntry[];
  player: Player;
  pointsLabel: string;
  /** Übersetzung des Spiels: nötig, wenn das Spiel Statistik-Karten schickt */
  t?: Translate;
  /** Bilder, Antworten …: füllt die rechte Seite, sobald der Sieger feststeht */
  wall?: ReactNode;
  /** Liste unter statt neben das Treppchen (wenn das Spiel daneben noch etwas zeigt) */
  stacked?: boolean;
  /** eigene Siegerzeile; null = keine */
  title?: ReactNode | null;
  /** ersetzt Treppchen und Liste, z. B. durch zwei Teams (kind: 'team') */
  left?: ReactNode;
}

/** Siegerehrung: Plätze von hinten, Karten, Treppchen mit Konfetti. */
export function Podium({ ranking, player, pointsLabel, t, wall, stacked: stackedProp, title, left }: PodiumProps) {
  const f = useFinale(ranking, left ? 'team' : 'podium');
  useFinaleSounds(f);
  const { info, plan, sec } = f;
  const { groups, rest } = useMemo(() => podiumGroups(info.ranking), [info]);
  const cards = t ? info.cards : [];
  const stacked = !!wall || !!stackedProp;
  const sideCards = !stacked && rest.length === 0 && cards.length > 0;

  // Platz für die Liste messen (Spiele haben unterschiedlich große Rahmen)
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1168, h: 480 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    read();
    const ob = new ResizeObserver(read);
    ob.observe(el);
    return () => ob.disconnect();
  }, []);

  const won = sec >= plan.winnerAt;
  // Neben Bildern oder Antworten hört das Konfetti nach kurzer Zeit auf, damit man in Ruhe lesen kann
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    if (!won) return;
    const id = setTimeout(() => setCalm(true), 8000);
    return () => clearTimeout(id);
  }, [won]);
  const seen = (id: string) => sec >= (plan.shows[id] ?? 0);
  const active = cards.length ? plan.cards.findIndex((c) => c.big != null && sec >= c.big && sec < c.big + CARD_SEC) : -1;
  const glowOf = (id: string) => (active >= 0 && cards[active].playerId === id ? CARD_COLORS[active] : undefined);
  const activeInList = active >= 0 && rest.some((r) => r.playerId === cards[active].playerId);

  const listH = stacked ? Math.min(size.h * 0.36, 176) : size.h;
  const layout = listLayout(rest.length, listH, stacked);
  const listUsed = rest.length ? (stacked ? layout.rows * (layout.h + layout.gap) + 7 : 0) : 0;
  // Höchste Stufe: was nach Avatar, Name und Krone übrig bleibt
  const H = Math.max(124, Math.min(250, size.h - listUsed - 168));
  const podiumW = stacked ? Math.min(size.w, wall ? 500 : size.w) : rest.length || sideCards ? Math.min(layout.cols > 1 ? 500 : 600, size.w * 0.5) : Math.min(720, size.w);

  const names = (groups[0]?.ids ?? []).map((id) => player(id)?.name ?? '?');
  const winText = names.length === 1 ? tx('wins', { name: names[0] })
    : names.length > 4 ? tx('many', { n: names.length })
    : tx('win', { names: names.slice(0, -1).join(', ') + tx('and') + names[names.length - 1] });
  const heading = title === undefined ? winText : title;

  const list = rest.length > 0 && (
    <div style={{ flex: stacked ? 'none' : 1, minWidth: 0, display: 'flex', gap: 10, alignItems: 'flex-end' }}>
      {Array.from({ length: layout.cols }, (_, c) => {
        const from = c * layout.rows;
        const part = rest.slice(from, Math.min(from + layout.rows, layout.shown));
        return (
          <ol key={c} style={{ listStyle: 'none', margin: 0, padding: 0, flex: 1, minWidth: 0, height: layout.rows * (layout.h + layout.gap) - layout.gap, display: 'flex', flexDirection: 'column', gap: layout.gap }}>
            {part.map((r) => <Row key={r.playerId} entry={r} place={info.ranking.filter((x) => x.score > r.score).length + 1} player={player} h={layout.h} tight={layout.cols > 1 && (!!wall || !stacked)} shown={seen(r.playerId)} glow={glowOf(r.playerId)} />)}
            {c === layout.cols - 1 && layout.shown < rest.length && (
              <li className="muted" style={{ height: layout.h, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, fontWeight: 700 }}>{tx('more', { n: rest.length - layout.shown })}</li>
            )}
          </ol>
        );
      })}
    </div>
  );

  const slots = cards.length > 0 && (
    <div style={sideCards
      ? { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14, justifyContent: 'flex-end' }
      : { flex: 'none', display: 'grid', gridTemplateColumns: `repeat(${wall && cards.length > 3 ? 2 : cards.length}, minmax(0, 1fr))`, gap: 12 }}>
      {cards.map((c, i) => <SmallCard key={c.id} card={c} color={CARD_COLORS[i]} player={player} t={t!} shown={sec >= plan.cards[i].slot} big={sideCards} />)}
    </div>
  );

  const steps = left ?? <Steps groups={groups} width={podiumW} H={H} player={player} pointsLabel={pointsLabel} seen={seen} won={won} glowOf={glowOf} />;

  return (
    <div style={{ position: 'relative', color: '#fff', flex: 1, width: '100%', minHeight: 0, paddingLeft: 28 /* Platz für den QR-Code in der Ecke */, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {won && !(wall && calm) && <Confetti pieces={36} loop silent />}
      {heading !== null && (
        <h1 key={won ? 'won' : 'wait'} className="fin-anim" style={{
          flex: 'none', textAlign: 'center', fontWeight: 800, lineHeight: 1.1, fontSize: won && typeof heading === 'string' && heading.length > 30 ? 40 : 54,
          color: won ? 'var(--yellow)' : '#fff', animation: won ? 'finTitle 1s ease-out both' : undefined, ...clip,
        }}>{won ? heading : tx('standings')}</h1>
      )}
      {active >= 0 && t && (
        <BigCard key={active} card={cards[active]} color={CARD_COLORS[active]} player={player} t={t} x={!stacked && activeInList ? '25%' : '75%'} y="54%" />
      )}
      {stacked ? (
        <div ref={box} style={{ flex: 1, minHeight: 0, display: 'flex', gap: 30, justifyContent: 'center' }}>
          <div style={{ width: wall ? 500 : '100%', flex: 'none', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'stretch', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: left ? 'stretch' : 'center' }}>{steps}</div>
            {!left && list}
          </div>
          {wall && (
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                {sec >= plan.wallAt && <div className="fin-anim" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 8, animation: 'finWall .7s ease-out both' }}>{wall}</div>}
              </div>
              {slots}
            </div>
          )}
        </div>
      ) : (
        <>
          <div ref={box} style={{ flex: 1, minHeight: 0, display: 'flex', gap: 36, alignItems: 'flex-end', justifyContent: 'center' }}>
            {steps}
            {list}
            {sideCards && slots}
          </div>
          {!sideCards && slots}
        </>
      )}
    </div>
  );
}

/** Die Stufen: 2 – 1 – 3. Die Höhe deutet den Punkteabstand an. */
function Steps({ groups, width, H, player, pointsLabel, seen, won, glowOf }: {
  groups: { place: number; score: number; ids: string[] }[]; width: number; H: number; player: Player; pointsLabel: string;
  seen: (id: string) => boolean; won: boolean; glowOf: (id: string) => string | undefined;
}) {
  const top = groups[0]?.score ?? 0;
  const gapTo = (score: number) => (top > 0 ? 1 - Math.max(0, Math.min(1, score / top)) : 0);
  const heights = [H, 0, 0];
  if (groups[1]) heights[1] = Math.max(106, Math.round(H * (0.88 - 0.2 * gapTo(groups[1].score))));
  if (groups[2]) heights[2] = Math.max(98, Math.round(Math.min(heights[1] - 14, H * (0.72 - 0.2 * gapTo(groups[2].score)))));
  const order = [1, 0, 2].filter((i) => groups[i]);
  const gap = 10;
  // Breite nach Anzahl der Personen auf der Stufe
  const shownIds = (g: { ids: string[] }) => g.ids.slice(0, g.ids.length > 6 ? 5 : 6);
  const weight = (i: number) => (i === 0 ? 1.12 : 1) + (Math.min(6, groups[i].ids.length) - 1) * 0.6;
  const total = order.reduce((n, i) => n + weight(i), 0);
  const unit = Math.min(210, (width - gap * (order.length - 1)) / total);
  return (
    <div style={{ width, maxWidth: '100%', flex: 'none', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap }}>
      {order.map((i) => {
        const g = groups[i];
        const w = unit * weight(i);
        const faces = shownIds(g);
        const slot = w / Math.max(1, faces.length);
        const face = Math.min(i === 0 ? 96 : 78, slot - 10);
        const shown = g.ids.every(seen);
        const color = STEP_COLORS[g.place] ?? STEP_COLORS[3];
        const glow = g.ids.map(glowOf).find(Boolean);
        const label = num(g.score);
        return (
          <div key={g.place} className="fin-anim" style={{ width: w, flex: 'none', display: 'flex', flexDirection: 'column', gap: 6, visibility: shown ? 'visible' : 'hidden', animation: shown ? 'finStep .7s cubic-bezier(.2,1.2,.4,1) both' : undefined }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              {faces.map((id) => {
                const p = player(id);
                return p ? (
                  <div key={id} style={{ width: slot, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                    {i === 0 && won && <Crown size={36} style={{ marginBottom: -2 }} />}
                    <Avatar player={p} size={Math.max(28, face)} />
                    <span className="display" style={{ maxWidth: '100%', fontSize: faces.length > 3 ? 17 : i === 0 ? 24 : 21, fontWeight: 800, lineHeight: 1.2, ...clip }}>{p.name}</span>
                  </div>
                ) : null;
              })}
            </div>
            {g.ids.length > faces.length && <span className="muted" style={{ textAlign: 'center', fontSize: 17, fontWeight: 700 }}>{tx('more', { n: g.ids.length - faces.length })}</span>}
            <div style={{ height: heights[i], borderRadius: '18px 18px 0 0', background: color, color: INK, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 10, boxShadow: glow ? `0 0 0 5px ${glow}` : undefined }}>
              <span style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.2 }}>{tx('place', { n: g.place })}</span>
              <span className="display" style={{ fontSize: Math.min(i === 0 ? 42 : 35, (w - 14) / (label.length * 0.6)), fontWeight: 800, lineHeight: 1.1 }}>{label}</span>
              <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.2 }}>{pointsLabel}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
