/**
 * Rückblick auf die Party: wer wie oft gewonnen hat und was schon gespielt wurde.
 * Am Handy öffnet ihn jeder nur für sich. Der Fernseher zeigt ihn allen, gesteuert vom Fernseher oder vom VIP.
 */

import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { partyLeaders, type GameManifest, type PartyGame, type PartyPerson, type PartyState, type PlayerInfo, type RoomSnapshot, type Translate } from '@up/sdk';
import { net } from '../net';
import { Avatar, Confetti, Crown } from '../ui';
import { GameCover, gameName } from './GameLibrary';

const INK = '#110D24';

/** Rot für unwiderrufliche Schritte (wie im Spielmenü) */
const danger: CSSProperties = { background: 'var(--red)', boxShadow: '0 5px 0 #A81B2B', color: '#fff' };

function PersonAvatar({ p, size, flat = true }: { p: PartyPerson; size: number; flat?: boolean }) {
  // Fotos liefert der Server auch für Leute, die schon gegangen sind (/photo/<raum>/<person>)
  const info: PlayerInfo = { id: p.id, name: p.name, avatar: p.avatar, color: p.color, role: 'player', connected: true, isBot: false };
  return <Avatar player={info} size={size} flat={flat} />;
}

const winsText = (n: number, t: Translate) => (n === 1 ? t('party.win1') : t('party.wins', { n }));

/** „Lena führt mit 3 Siegen“ bzw. „Lena gewinnt die Party!“ */
function leadText(party: PartyState, t: Translate) {
  const lead = partyLeaders(party);
  if (!lead.length) return t('party.noWinner');
  const wins = lead[0].wins === 1 ? t('party.withWin1') : t('party.withWins', { n: lead[0].wins });
  if (lead.length > 2) return t(party.ended ? 'party.wonMany' : 'party.leadMany', { n: lead.length, wins });
  if (lead.length === 2) return t(party.ended ? 'party.wonTwo' : 'party.leadTwo', { a: lead[0].name, b: lead[1].name, wins });
  return t(party.ended ? 'party.wonOne' : 'party.leadOne', { name: lead[0].name, wins });
}

const clock = (at: number, lang: string) => new Date(at).toLocaleTimeString(lang === 'de' ? 'de-DE' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

/* ---------------- Zugang aus der Lobby ---------------- */

/** Fernseher: Knopf neben dem Logo */
export function PartyButton({ room, t }: { room: RoomSnapshot; t: Translate }) {
  if (!room.party || room.olympia) return null;
  return (
    <button className="up-btn small" style={{ whiteSpace: 'nowrap', marginLeft: 6 }} onClick={() => net.send('party:tv', { open: true })}>
      <Crown size={22} color="#fff" />{t('party.title')}
    </button>
  );
}

/** Handy: Leiste unter der Profil-Karte */
export function PartyBar({ party, t, onOpen }: { party: PartyState; t: Translate; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 58, padding: '8px 14px', border: 0, borderRadius: 18, background: 'var(--yellow)', color: INK, textAlign: 'left' }}>
      <Crown size={30} color="#fff" style={{ flex: 'none' }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="display" style={{ display: 'block', fontSize: 19, fontWeight: 800, lineHeight: 1.1 }}>{t('party.title')}</span>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 700, lineHeight: 1.25 }}>{leadText(party, t)}</span>
      </span>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}><path d="M9 5l7 7-7 7" /></svg>
    </button>
  );
}

/* ---------------- Rückfrage: Party beenden oder löschen ---------------- */

function EndDialog({ t, onClose }: { t: Translate; onClose: () => void }) {
  const [remove, setRemove] = useState(false);
  const confirm = () => {
    net.send(remove ? 'party:delete' : 'party:end');
    onClose();
  };
  const title = t(remove ? 'party.deleteAsk' : 'party.endAsk');
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(10,7,22,.82)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div role="alertdialog" aria-modal="true" aria-label={title} className="up-card anim-pop" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 14, padding: 24 }}>
        <h2 style={{ fontSize: 24, fontWeight: 800 }}>{title}</h2>
        <p className="muted" style={{ fontSize: 17, lineHeight: 1.35 }}>{t(remove ? 'party.deleteText' : 'party.endText')}</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="up-btn ghost full" style={{ fontSize: 17 }} onClick={onClose}>{t('common.cancel')}</button>
          <button className="up-btn full" style={{ fontSize: 17, ...(remove ? danger : {}) }} onClick={confirm}>{t(remove ? 'party.delete' : 'party.end')}</button>
        </div>
        {!remove && <button type="button" onClick={() => setRemove(true)} style={{ alignSelf: 'center', minHeight: 44, border: 0, background: 'transparent', color: 'var(--muted)', fontSize: 15, textDecoration: 'underline' }}>{t('party.deleteInstead')}</button>}
      </div>
    </div>
  );
}

/* ---------------- Fernseher ---------------- */

const ROWS = 9;
const STRIP = 8;

export function HostParty({ room, party, games, t }: { room: RoomSnapshot; party: PartyState; games: GameManifest[]; t: Translate }) {
  const [asking, setAsking] = useState(false);
  const guide = party.tv?.by ? room.players.find((p) => p.id === party.tv!.by) : undefined;
  const lead = partyLeaders(party);
  // Große Runden: Die Tabelle blättert von selbst weiter
  const pages = Math.ceil(party.people.length / ROWS);
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (pages < 2) return;
    const id = setInterval(() => setPage((p) => p + 1), 8000);
    return () => clearInterval(id);
  }, [pages]);
  const from = (page % pages) * ROWS;
  const rows = party.people.slice(from, from + ROWS);
  const rowH = rows.length > 6 ? 36 : 50;
  const strip = party.games.slice(-STRIP);

  return (
    <>
      {party.ended && lead.length > 0 && <Confetti />}
      <header style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 12 }}>
        <h1 style={{ fontSize: 42, fontWeight: 800, lineHeight: 1.1, flex: 1 }}>{t(party.ended ? 'party.final' : 'party.title')}</h1>
        {guide && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 10, height: 50, padding: '0 18px 0 8px', borderRadius: 25, background: 'var(--surface)', fontSize: 19, fontWeight: 700 }}>
            <Avatar player={guide} size={36} flat />{t('party.guide', { name: guide.name })}
          </span>
        )}
        <button className="up-btn ghost small" style={{ fontSize: 18 }} onClick={() => net.send('party:tv', { open: false })}>{t('party.toLobby')}</button>
        {!party.ended && <button className="up-btn small" style={{ fontSize: 18 }} onClick={() => setAsking(true)}>{t('party.end')}</button>}
      </header>

      <main style={{ flex: 1, minHeight: 0, display: 'flex', gap: 36 }}>
        <section className="anim-pop" style={{ width: 280, flex: 'none', padding: '16px 18px', borderRadius: 24, background: 'var(--yellow)', color: INK, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, textAlign: 'center' }}>
          <Crown size={68} color="#fff" />
          {lead.length > 0 && (
            <div style={{ display: 'flex', justifyContent: 'center', margin: '6px 0' }}>
              {lead.slice(0, 4).map((p, i) => (
                <span key={p.id} style={{ borderRadius: '50%', boxShadow: '0 0 0 5px #fff', marginLeft: i ? -16 : 0, lineHeight: 0 }}>
                  <PersonAvatar p={p} size={lead.length === 1 ? 124 : lead.length === 2 ? 92 : 68} />
                </span>
              ))}
            </div>
          )}
          <h2 style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.08, overflowWrap: 'anywhere' }}>{leadText(party, t)}</h2>
          <p style={{ fontSize: 19, fontWeight: 700 }}>{party.games.length === 1 ? t('party.after1') : t('party.after', { n: party.games.length })}</p>
        </section>

        <table key={from} className="anim-fade" style={{ flex: 1, alignSelf: 'flex-start', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 21 }}>
          <thead>
            <tr style={{ fontSize: 17, color: 'var(--muted)' }}>
              {([['place', '9%'], ['name', '36%'], ['winsHead', '22%'], ['second', '12%'], ['third', '12%'], ['played', '10%']] as const).map(([k, width], i) => (
                <th key={k} scope="col" style={{ width, padding: '0 0 6px', fontWeight: 500, whiteSpace: 'nowrap', textAlign: i === 1 || i === 2 ? 'left' : 'center' }}>{t(`party.${k}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} style={{ height: rowH, borderTop: '2px solid var(--surface-2)', fontWeight: 700, textAlign: 'center' }}>
                <td className="display" style={{ padding: 0, fontWeight: 800 }}>{p.place}</td>
                <th scope="row" style={{ padding: 0, textAlign: 'left' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <PersonAvatar p={p} size={rowH - 8} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                    {p.olympia > 0 && <OlympiaBadge n={p.olympia} t={t} />}
                    {!p.here && <span className="muted" style={{ fontSize: 16, fontWeight: 500, whiteSpace: 'nowrap' }}>{t('party.left')}</span>}
                  </span>
                </th>
                <td style={{ padding: 0 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="display" style={{ minWidth: 22, fontSize: 26, fontWeight: 800, color: p.wins ? 'var(--yellow)' : 'var(--muted)' }}>{p.wins}</span>
                    <span aria-hidden="true" style={{ display: 'flex', gap: 3 }}>{Array.from({ length: Math.min(5, p.wins) }, (_, i) => <Crown key={i} size={24} />)}</span>
                  </span>
                </td>
                {[p.second, p.third].map((n, i) => <td key={i} style={{ padding: 0, color: n ? undefined : 'var(--muted)' }}>{n}</td>)}
                <td style={{ padding: 0 }}>{p.played}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </main>

      <section style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 22, fontWeight: 800 }}>{t('party.yours')}{party.games.length > STRIP && <span className="muted" style={{ marginLeft: 12, fontSize: 17, fontWeight: 500 }}>{t('party.lastGames', { n: STRIP })}</span>}</h2>
        <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: `repeat(${STRIP}, minmax(0, 1fr))`, gap: 12 }}>
          {strip.map((g) => {
            const m = games.find((x) => x.id === g.gameId);
            return (
              <li key={g.at} style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <div style={{ position: 'relative', height: 76, borderRadius: 12, overflow: 'hidden', background: 'var(--surface-2)' }}>
                  {m && <GameCover g={m} lang={room.lang} letterSize={70} />}
                  <span style={{ position: 'absolute', left: 6, bottom: 6, padding: '1px 7px', borderRadius: 8, background: INK, fontSize: 15, fontWeight: 700 }}>{clock(g.at, room.lang)}</span>
                </div>
                <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m ? gameName(m, room.lang) : g.gameId}</span>
                <Winners g={g} party={party} t={t} size={28} withName />
              </li>
            );
          })}
        </ol>
      </section>
      {asking && <EndDialog t={t} onClose={() => setAsking(false)} />}
    </>
  );
}

function OlympiaBadge({ n, t }: { n: number; t: Translate }) {
  return <span title={t('party.olympiaWon')} style={{ flex: 'none', padding: '2px 9px', borderRadius: 999, boxShadow: 'inset 0 0 0 2px var(--yellow)', color: 'var(--yellow)', fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}>{t('olympia.button')}{n > 1 ? ` ×${n}` : ''}</span>;
}

/** Sieger eines Spiels oder „gemeinsam“ */
function Winners({ g, party, t, size, withName }: { g: PartyGame; party: PartyState; t: Translate; size: number; withName?: boolean }) {
  const won = g.winners.flatMap((id) => party.people.find((p) => p.id === id) ?? []);
  return (
    <span className="muted" style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, minHeight: size, fontSize: withName ? 17 : 15 }}>
      {g.coop ? t('party.together') : (
        <>
          <span style={{ display: 'flex', flex: 'none' }}>{won.slice(0, 3).map((p, i) => <span key={p.id} style={{ marginLeft: i ? -10 : 0, lineHeight: 0 }}><PersonAvatar p={p} size={size} /></span>)}</span>
          {won.length > 3 && `+${won.length - 3}`}
          {withName && won.length === 1 && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{won[0].name}</span>}
        </>
      )}
    </span>
  );
}

/* ---------------- Handy ---------------- */

export function PhoneParty({ room, party, me, games, t, onClose }: { room: RoomSnapshot; party: PartyState; me: PlayerInfo; games: GameManifest[]; t: Translate; onClose: () => void }) {
  const [tab, setTab] = useState<'stand' | 'me'>('stand');
  const isVip = room.vipId === me.id;
  return (
    <>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h1 style={{ fontSize: 31, fontWeight: 800 }}>{t(party.ended ? 'party.final' : 'party.title')}</h1>
          <button type="button" aria-label={t('settings.close')} onClick={onClose} style={{ width: 44, height: 44, border: 0, borderRadius: 14, background: 'var(--surface-2)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
          </button>
        </div>
        <div role="tablist" style={{ display: 'flex', gap: 2, padding: 5, borderRadius: 18, background: 'var(--surface)' }}>
          {(['stand', 'me'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="display"
              style={{ flex: 1, minHeight: 44, border: 0, borderRadius: 14, fontSize: 17, fontWeight: 800, background: tab === k ? 'var(--yellow)' : 'transparent', color: tab === k ? INK : '#fff' }}>{t(`party.tab.${k}`)}</button>
          ))}
        </div>
      </header>
      {tab === 'stand' ? <PhoneStandings party={party} games={games} lang={room.lang} t={t} /> : <PhoneMe party={party} me={me} games={games} lang={room.lang} t={t} />}
      <div style={{ flex: 1 }} />
      {isVip && <VipControls party={party} t={t} />}
    </>
  );
}

function PhoneStandings({ party, games, lang, t }: { party: PartyState; games: GameManifest[]; lang: string; t: Translate }) {
  return (
    <>
      <h2 style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.2 }}>{leadText(party, t)}</h2>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {party.people.map((p) => {
          const top = p.place === 1 && p.wins > 0;
          const sub = [p.second ? `${p.second}× ${t('party.place2')}` : '', p.third ? `${p.third}× ${t('party.place3')}` : '', p.here ? '' : t('party.left')].filter(Boolean).join(', ');
          return (
            <li key={p.id} style={{ minHeight: 60, display: 'flex', alignItems: 'center', gap: 12, padding: '7px 14px', borderRadius: 16, background: top ? 'var(--yellow)' : 'var(--surface)', color: top ? INK : '#fff' }}>
              <span className="display" style={{ minWidth: 16, fontSize: 20, fontWeight: 800 }}>{p.place}</span>
              <PersonAvatar p={p} size={42} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 18, fontWeight: 700, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                {sub && <span style={{ display: 'block', fontSize: 15, lineHeight: 1.25, color: top ? INK : 'var(--muted)' }}>{sub}</span>}
              </span>
              <span aria-label={winsText(p.wins, t)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="display" style={{ fontSize: 28, fontWeight: 800 }}>{p.wins}</span>
                <Crown size={24} color={top ? '#fff' : undefined} style={{ visibility: p.wins ? undefined : 'hidden' }} />
              </span>
            </li>
          );
        })}
      </ol>
      <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{t('party.gamesHead')}</h2>
      <GameList list={party.games} games={games} lang={lang} end={(g) => <Winners g={g} party={party} t={t} size={36} />} />
    </>
  );
}

/** Gespielte Spiele, das neueste zuerst */
function GameList({ list, games, lang, end }: { list: PartyGame[]; games: GameManifest[]; lang: string; end?: (g: PartyGame) => ReactNode }) {
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {[...list].reverse().map((g) => {
        const m = games.find((x) => x.id === g.gameId);
        return (
          <li key={g.at} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ position: 'relative', width: 92, height: 52, flex: 'none', borderRadius: 10, overflow: 'hidden', background: 'var(--surface-2)' }}>{m && <GameCover g={m} lang={lang} letterSize={48} />}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 17, fontWeight: 700 }}>{m ? gameName(m, lang) : g.gameId}</span>
              <span className="muted" style={{ fontSize: 15 }}>{clock(g.at, lang)}</span>
            </span>
            {end?.(g)}
          </li>
        );
      })}
    </ol>
  );
}

function PhoneMe({ party, me, games, lang, t }: { party: PartyState; me: PlayerInfo; games: GameManifest[]; lang: string; t: Translate }) {
  const p = party.people.find((x) => x.id === party.persons[me.id]);
  const won = p ? party.games.filter((g) => g.winners.includes(p.id)) : [];
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Avatar player={me} size={84} />
        <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
          <span className="display" style={{ fontSize: 28, fontWeight: 800, lineHeight: 1.1, overflowWrap: 'anywhere' }}>{me.name}</span>
          {p && <span className="muted" style={{ fontSize: 17 }}>{t('party.placeOf', { n: p.place, total: party.people.length })}</span>}
          {p && p.olympia > 0 && <OlympiaBadge n={p.olympia} t={t} />}
        </div>
      </div>
      {!p && <p className="muted" style={{ fontSize: 17, lineHeight: 1.35 }}>{t('party.notYet')}</p>}
      {p && (
        <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
          {([['winsHead', p.wins], ['second', p.second], ['third', p.third], ['played', p.played]] as const).map(([k, n]) => (
            <div key={k} style={{ display: 'flex', flexDirection: 'column-reverse', gap: 5, padding: '12px 4px', borderRadius: 16, background: 'var(--surface)', textAlign: 'center' }}>
              <dt style={{ fontSize: 14 }}>{t(`party.${k}`)}</dt>
              <dd className="display" style={{ margin: 0, fontSize: 32, fontWeight: 800, lineHeight: 1, color: 'var(--yellow)' }}>{n}</dd>
            </div>
          ))}
        </dl>
      )}
      {won.length > 0 && (
        <>
          <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{t('party.myWins')}</h2>
          <GameList list={won} games={games} lang={lang} end={() => <Crown size={28} />} />
        </>
      )}
    </>
  );
}

/** Fußleiste des VIP: Rückblick am Fernseher zeigen, Party beenden */
function VipControls({ party, t }: { party: PartyState; t: Translate }) {
  const [asking, setAsking] = useState(false);
  const live = !!party.tv;
  return (
    <>
      <footer style={{ position: 'sticky', bottom: 0, zIndex: 20, margin: '0 -18px calc(-1 * max(22px, env(safe-area-inset-bottom)))', padding: '12px 18px max(18px, env(safe-area-inset-bottom))', background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p style={{ fontSize: 16, fontWeight: 700 }}>{t(live ? 'party.liveNow' : 'party.onlyYou')}</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="up-btn" style={{ flex: 1.35, fontSize: 17, padding: '8px 6px', ...(live ? { background: '#fff', boxShadow: '0 5px 0 #8F88B8' } : {}) }} onClick={() => net.send('party:tv', { open: !live })}>{t(live ? 'party.hideTv' : 'party.showTv')}</button>
          {!party.ended && <button className="up-btn" style={{ flex: 1, fontSize: 17, padding: '8px 6px', background: 'var(--line)', color: '#fff', boxShadow: '0 5px 0 #0A0716' }} onClick={() => setAsking(true)}>{t('party.end')}</button>}
        </div>
      </footer>
      {asking && <EndDialog t={t} onClose={() => setAsking(false)} />}
    </>
  );
}
