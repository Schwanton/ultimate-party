/**
 * Rückblick auf die Party: Stand, Galerie und Momente über alle Spiele.
 * Am Handy öffnet ihn jeder nur für sich. Der Fernseher zeigt ihn allen, gesteuert vom Fernseher oder vom VIP.
 */

import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  PARTY_VIEWS, partyBestPic, partyLeaders, partyWinners, type GameManifest, type PartyGame, type PartyItem, type PartyState, type PartyTv, type PartyView,
  type PlayerInfo, type RoomSnapshot, type Translate,
} from '@up/sdk';
import { net } from '../net';
import { Avatar, Crown } from '../ui';
import { useWallPages } from '../ui/finale';
import { GameCover, gameName } from './GameLibrary';
import { PartyShow, useShowRunning } from './RueckblickShow';
import { GameCardTile, Hearts, INK, PersonAvatar, PicTile, QuoteTile, SaveSheet, TitleTile, clip, clock, gameTitle, personOf, picUrl, shownCards } from './RueckblickTeile';

/** Rot für unwiderrufliche Schritte (wie im Spielmenü) */
const danger: CSSProperties = { background: 'var(--red)', boxShadow: '0 5px 0 #A81B2B', color: '#fff' };

/** Was der Fernseher zeigen soll */
const showOnTv = (tv: Partial<Omit<PartyTv, 'by'>>) => net.send('party:tv', { open: true, ...tv });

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

/** Einträge der Galerie; filter = Person oder Spiel */
const itemsFor = (party: PartyState, filter: string | null) => party.items.filter((i) => !filter || i.by === filter || i.gameId === filter);

/** Auswahl für die Galerie: Spiele und Leute, von denen etwas dabei ist */
function filterChoices(party: PartyState, lang: string) {
  const games = [...new Set(party.items.map((i) => i.gameId))];
  return [
    ...(games.length > 1 ? games.map((id) => ({ id, label: gameTitle(id, lang) })) : []),
    ...party.people.filter((p) => party.items.some((i) => i.by === p.id)).map((p) => ({ id: p.id, label: p.name })),
  ];
}

function FilterChips({ party, filter, onPick, lang, t }: { party: PartyState; filter: string | null; onPick: (id: string | null) => void; lang: string; t: Translate }) {
  const choices = filterChoices(party, lang);
  if (choices.length < 2) return null;
  return (
    <div role="group" aria-label={t('party.filter')} style={{ flex: 'none', display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none' }}>
      {[{ id: null, label: t('party.all') }, ...choices].map(({ id, label }) => {
        const on = filter === id;
        return <button key={id ?? ''} type="button" aria-pressed={on} onClick={() => onPick(id)} style={{ flex: 'none', minHeight: 44, padding: '0 16px', border: `2px solid ${on ? 'var(--yellow)' : 'var(--line)'}`, borderRadius: 22, background: on ? 'var(--yellow)' : 'transparent', color: on ? INK : '#fff', fontSize: 17, fontWeight: 700, whiteSpace: 'nowrap' }}>{label}</button>;
      })}
    </div>
  );
}

/* ---------------- Zugang aus der Lobby ---------------- */

/** Fernseher: Knopf neben dem Logo */
export function PartyButton({ room, t }: { room: RoomSnapshot; t: Translate }) {
  if (!room.party || room.olympia) return null;
  return (
    <button className="up-btn small" style={{ whiteSpace: 'nowrap', marginLeft: 6 }} onClick={() => showOnTv({ view: 'stand' })}>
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

/** Handy während der Show: alle schauen auf den Fernseher */
export function PhoneShow({ me, isVip, t }: { me: PlayerInfo; isVip: boolean; t: Translate }) {
  return (
    <>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, textAlign: 'center' }}>
        <Avatar player={me} size={120} />
        <h1 style={{ fontSize: 32, lineHeight: 1.15 }}>{t('finale.look')}</h1>
        <p className="muted" style={{ fontSize: 18, lineHeight: 1.35 }}>{t('party.lookText')}</p>
      </div>
      {isVip && <button type="button" className="up-btn ghost full" onClick={() => net.send('party:skip')}>{t('finale.skip')}</button>}
    </>
  );
}

/* ---------------- Fernseher ---------------- */

const ROWS = 9;
const STRIP = 8;

export function HostParty({ room, party, games, t }: { room: RoomSnapshot; party: PartyState; games: GameManifest[]; t: Translate }) {
  const showing = useShowRunning(party);
  if (showing) return <PartyShow room={room} party={party} games={games} lead={leadText(party, t)} t={t} />;
  return <HostBoard room={room} party={party} games={games} t={t} />;
}

function HostBoard({ room, party, games, t }: { room: RoomSnapshot; party: PartyState; games: GameManifest[]; t: Translate }) {
  const [asking, setAsking] = useState(false);
  const tv = party.tv!;
  const guide = tv.by ? room.players.find((p) => p.id === tv.by) : undefined;
  const item = tv.view === 'gallery' ? party.items.find((i) => i.id === tv.item) : undefined;
  return (
    <>
      <header style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 12 }}>
        <h1 style={{ fontSize: 38, fontWeight: 800, lineHeight: 1.1, whiteSpace: 'nowrap' }}>{t(party.ended ? 'party.final' : 'party.title')}</h1>
        <nav aria-label={t('party.title')} style={{ display: 'flex', gap: 4, padding: 4, marginLeft: 12, borderRadius: 18, background: 'var(--surface)' }}>
          {PARTY_VIEWS.map((v) => (
            <button key={v} type="button" className="display" aria-current={tv.view === v ? 'page' : undefined} onClick={() => showOnTv({ view: v })}
              style={{ minHeight: 44, padding: '0 20px', border: 0, borderRadius: 14, fontSize: 19, fontWeight: 800, background: tv.view === v ? 'var(--yellow)' : 'transparent', color: tv.view === v ? INK : '#fff' }}>{t(`party.tab.${v}`)}</button>
          ))}
        </nav>
        <span style={{ flex: 1 }} />
        {guide && (
          <span style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, height: 48, padding: '0 16px 0 7px', borderRadius: 24, background: 'var(--surface)', fontSize: 17, fontWeight: 700 }}>
            <Avatar player={guide} size={34} flat /><span style={clip}>{t('party.guide', { name: guide.name })}</span>
          </span>
        )}
        <button className="up-btn ghost small" style={{ fontSize: 17, whiteSpace: 'nowrap' }} onClick={() => net.send('party:tv', { open: false })}>{t('party.toLobby')}</button>
        {!party.ended && <button className="up-btn small" style={{ fontSize: 17, whiteSpace: 'nowrap' }} onClick={() => setAsking(true)}>{t('party.end')}</button>}
      </header>
      {tv.view === 'stand' && <HostStandings room={room} party={party} games={games} t={t} />}
      {tv.view === 'gallery' && (item ? <HostItem room={room} party={party} item={item} tv={tv} t={t} /> : <HostGallery key={tv.filter} room={room} party={party} tv={tv} t={t} />)}
      {tv.view === 'moments' && <HostMoments room={room} party={party} games={games} t={t} />}
      {asking && <EndDialog t={t} onClose={() => setAsking(false)} />}
    </>
  );
}

function HostStandings({ room, party, games, t }: { room: RoomSnapshot; party: PartyState; games: GameManifest[]; t: Translate }) {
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
    </>
  );
}

const Empty = ({ text }: { text: string }) => <p className="muted" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 10%', fontSize: 20, lineHeight: 1.4, textAlign: 'center' }}>{text}</p>;

function HostGallery({ room, party, tv, t }: { room: RoomSnapshot; party: PartyState; tv: PartyTv; t: Translate }) {
  const items = itemsFor(party, tv.filter);
  const [first, ...pics] = items.filter((i) => i.kind === 'pic');
  const quotes = items.filter((i) => i.kind === 'quote');
  // Neben Bildern laufen die Antworten unten durch, ohne Bilder füllen sie den Bildschirm
  const perQuote = first ? 2 : 8;
  const picPages = Math.ceil(pics.length / 8), quotePages = Math.ceil(quotes.length / perQuote);
  const picPage = useWallPages(picPages, 10), quotePage = useWallPages(quotePages, 10);
  const best = partyBestPic(party);
  const open = (i: PartyItem) => showOnTv({ view: 'gallery', item: i.id, filter: tv.filter });
  return (
    <>
      <FilterChips party={party} filter={tv.filter} lang={room.lang} t={t} onPick={(filter) => showOnTv({ view: 'gallery', filter })} />
      {!items.length && <Empty text={t('party.noItems')} />}
      {first && (
        <main style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: pics.length ? '380px minmax(0, 1fr)' : '480px', gridTemplateRows: 'minmax(0, 1fr)', justifyContent: 'center', gap: 16 }}>
          <PicTile room={room} party={party} item={first} t={t} big best={first.id === best?.id} onOpen={() => open(first)} />
          {pics.length > 0 && (
            <div key={picPage} className="anim-fade" style={{ minHeight: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gridTemplateRows: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
              {pics.slice(picPage * 8, picPage * 8 + 8).map((i) => <PicTile key={i.id} room={room} party={party} item={i} t={t} onOpen={() => open(i)} />)}
            </div>
          )}
        </main>
      )}
      {quotes.length > 0 && (
        <div key={`q${quotePage}`} className="anim-fade" style={{ flex: 'none', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
          {quotes.slice(quotePage * perQuote, (quotePage + 1) * perQuote).map((i) => <QuoteTile key={i.id} party={party} item={i} t={t} lang={room.lang} lines={first ? 1 : 2} onOpen={() => open(i)} />)}
        </div>
      )}
    </>
  );
}

/** Ein Bild oder eine Antwort groß */
function HostItem({ room, party, item, tv, t }: { room: RoomSnapshot; party: PartyState; item: PartyItem; tv: PartyTv; t: Translate }) {
  const list = itemsFor(party, tv.filter);
  const p = personOf(party, item.by);
  const step = (d: number) => {
    const next = list[(list.findIndex((i) => i.id === item.id) + d + list.length) % list.length];
    showOnTv({ view: 'gallery', item: next.id, filter: tv.filter });
  };
  return (
    <>
      <main key={item.id} className="anim-fade" style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 60 }}>
        {item.kind === 'pic' && <div style={{ flex: 'none', padding: 18, borderRadius: 28, background: '#FFFDF7' }}><img src={picUrl(room, item.id)} alt={item.text} style={{ display: 'block', width: 460, height: 460 }} /></div>}
        <div style={{ width: item.kind === 'pic' ? 520 : 960, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {item.prompt && <p style={{ fontSize: 26, lineHeight: 1.3 }}>{item.prompt}</p>}
          <h2 style={{ fontSize: item.text.length > 40 ? 42 : item.text.length > 14 ? 50 : 68, fontWeight: 800, lineHeight: 1.05, color: 'var(--yellow)', overflowWrap: 'anywhere' }}>{item.kind === 'quote' ? (room.lang === 'de' ? `„${item.text}“` : `“${item.text}”`) : item.text}</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <PersonAvatar p={p} size={92} />
            <div style={{ minWidth: 0 }}>
              <div className="display" style={{ fontSize: 34, fontWeight: 800, ...clip }}>{p?.name}</div>
              <Hearts item={item} size={26} t={t} light />
            </div>
          </div>
          <ItemNotes party={party} item={item} t={t} size={22} />
          <p className="muted" style={{ fontSize: 20 }}>{gameTitle(item.gameId, room.lang)}, {clock(item.at, room.lang)}</p>
        </div>
      </main>
      <footer style={{ flex: 'none', display: 'flex', justifyContent: 'center', gap: 12 }}>
        {list.length > 1 && <button className="up-btn ghost small" onClick={() => step(-1)}>{t('party.prev')}</button>}
        <button className="up-btn ghost small" onClick={() => showOnTv({ view: 'gallery', filter: tv.filter })}>{t('party.toGallery')}</button>
        {list.length > 1 && <button className="up-btn ghost small" onClick={() => step(1)}>{t('party.next')}</button>}
      </footer>
    </>
  );
}

/** Falscher Titel (Vernissage) oder Reingefallene (Flunkerfakt) */
function ItemNotes({ party, item, t, size }: { party: PartyState; item: PartyItem; t: Translate; size: number }) {
  return (
    <>
      {item.sub && <p style={{ fontSize: size, lineHeight: 1.35 }}>{t('party.wrongTitle', { text: item.sub.text, name: personOf(party, item.sub.by)?.name ?? '' })}</p>}
      {!!item.fooled && <p style={{ fontSize: size, lineHeight: 1.35 }}>{item.fooled === 1 ? t('party.fooled1') : t('party.fooled', { n: item.fooled })}</p>}
    </>
  );
}

function HostMoments({ room, party, games, t }: { room: RoomSnapshot; party: PartyState; games: GameManifest[]; t: Translate }) {
  const cards = shownCards(party);
  const per = party.titles.length ? (party.titles.length > 4 ? 4 : 8) : 16;
  const pages = Math.ceil(cards.length / per);
  const page = useWallPages(pages, 8);
  if (!cards.length && !party.titles.length) return <Empty text={t('party.noMoments')} />;
  return (
    <>
      {party.titles.length > 0 && (
        <main style={{ flex: cards.length ? 1 : 'none', minHeight: 0, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gridAutoRows: cards.length ? 'minmax(0, 210px)' : 210, gap: 14 }}>
          {party.titles.map((x, i) => <TitleTile key={x.id} title={x} party={party} index={i} lang={room.lang} t={t} />)}
        </main>
      )}
      {cards.length > 0 && (
        <section style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: 24, fontWeight: 800 }}>{t('party.gameCards')}</h2>
            {pages > 1 && <span className="muted" style={{ fontSize: 17 }}>{page + 1} / {pages}</span>}
          </div>
          <div key={page} className="anim-fade" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
            {cards.slice(page * per, page * per + per).map((c, i) => <GameCardTile key={i} card={c} party={party} games={games} lang={room.lang} />)}
          </div>
        </section>
      )}
    </>
  );
}

function OlympiaBadge({ n, t }: { n: number; t: Translate }) {
  return <span title={t('party.olympiaWon')} style={{ flex: 'none', padding: '2px 9px', borderRadius: 999, boxShadow: 'inset 0 0 0 2px var(--yellow)', color: 'var(--yellow)', fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap' }}>{t('olympia.button')}{n > 1 ? ` ×${n}` : ''}</span>;
}

/** Sieger eines Spiels oder „gemeinsam“ */
function Winners({ g, party, t, size, withName }: { g: PartyGame; party: PartyState; t: Translate; size: number; withName?: boolean }) {
  const won = partyWinners(g).flatMap((id) => personOf(party, id) ?? []);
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

type Tab = PartyView | 'me';

export function PhoneParty({ room, party, me, games, t, onClose }: { room: RoomSnapshot; party: PartyState; me: PlayerInfo; games: GameManifest[]; t: Translate; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('stand');
  const [filter, setFilter] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [saving, setSaving] = useState<PartyItem[] | null>(null);
  const isVip = room.vipId === me.id;
  // Der Fernseher folgt dem VIP, solange er ihn vom Handy aus zeigt. „Ich“ bleibt privat.
  const live = isVip && party.tv?.by === me.id;
  const tvState = { view: tab === 'me' ? 'stand' as const : tab, item: tab === 'gallery' ? openId : null, filter: tab === 'gallery' ? filter : null };
  useEffect(() => {
    if (live && tab !== 'me') showOnTv(tvState);
  }, [tab, openId, filter]);
  const who = party.persons[me.id] ?? me.id;
  const item = party.items.find((i) => i.id === openId);
  const heart = (i: PartyItem) => <Hearts item={i} t={t} size={19} light={i.kind === 'quote'} me={who} onToggle={i.by === who ? undefined : () => net.send('party:heart', { item: i.id, on: !i.hearts.includes(who) })} />;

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
          {([...PARTY_VIEWS, 'me'] as Tab[]).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setOpenId(null); }} className="display"
              style={{ flex: k === 'me' ? 0.6 : 1, minWidth: 0, minHeight: 44, padding: 0, border: 0, borderRadius: 14, fontSize: 16, fontWeight: 800, background: tab === k ? 'var(--yellow)' : 'transparent', color: tab === k ? INK : '#fff' }}>{t(`party.tab.${k}`)}</button>
          ))}
        </div>
      </header>
      {tab === 'stand' && <PhoneStandings party={party} games={games} lang={room.lang} t={t} />}
      {tab === 'gallery' && (item
        ? <PhoneItem room={room} party={party} item={item} list={itemsFor(party, filter)} t={t} hearts={heart(item)} canRemove={isVip} onOpen={setOpenId} onSave={() => setSaving([item])} />
        : (
          <>
            <FilterChips party={party} filter={filter} lang={room.lang} t={t} onPick={setFilter} />
            <PhoneGallery room={room} party={party} items={itemsFor(party, filter)} t={t} onOpen={setOpenId} hearts={heart} />
          </>
        ))}
      {tab === 'moments' && <PhoneMoments room={room} party={party} games={games} t={t} />}
      {tab === 'me' && <PhoneMe room={room} party={party} me={me} games={games} t={t} onSave={setSaving} onOpen={(id) => { setTab('gallery'); setFilter(null); setOpenId(id); }} />}
      <div style={{ flex: 1 }} />
      {isVip && <VipControls party={party} live={live} onShow={() => showOnTv(tvState)} t={t} />}
      {saving && <SaveSheet room={room} party={party} items={saving} t={t} onClose={() => setSaving(null)} />}
    </>
  );
}

const picGrid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoRows: 210, gap: 10 };

function PhoneGallery({ room, party, items, t, onOpen, hearts }: { room: RoomSnapshot; party: PartyState; items: PartyItem[]; t: Translate; onOpen: (id: string) => void; hearts: (i: PartyItem) => ReactNode }) {
  const [first, ...pics] = items.filter((i) => i.kind === 'pic');
  const quotes = items.filter((i) => i.kind === 'quote');
  if (!items.length) return <Empty text={t('party.noItems')} />;
  return (
    <>
      {first && <div style={{ height: 360, display: 'grid', gridTemplateRows: 'minmax(0, 1fr)' }}><PicTile room={room} party={party} item={first} t={t} big best={first.id === partyBestPic(party)?.id} onOpen={() => onOpen(first.id)} hearts={hearts(first)} /></div>}
      {pics.length > 0 && <div style={picGrid}>{pics.map((i) => <PicTile key={i.id} room={room} party={party} item={i} t={t} onOpen={() => onOpen(i.id)} hearts={hearts(i)} />)}</div>}
      {quotes.length > 0 && <h2 style={{ fontSize: 22, fontWeight: 800 }}>{t('party.bestQuotes')}</h2>}
      {quotes.map((i) => <QuoteTile key={i.id} party={party} item={i} t={t} lang={room.lang} onOpen={() => onOpen(i.id)} hearts={hearts(i)} />)}
    </>
  );
}

/** Ein Eintrag groß: blättern, speichern, als VIP entfernen */
function PhoneItem({ room, party, item, list, t, hearts, canRemove, onOpen, onSave }: { room: RoomSnapshot; party: PartyState; item: PartyItem; list: PartyItem[]; t: Translate; hearts: ReactNode; canRemove: boolean; onOpen: (id: string | null) => void; onSave: () => void }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => setAsking(false), [item.id]);
  const step = (d: number) => onOpen(list[(list.findIndex((i) => i.id === item.id) + d + list.length) % list.length].id);
  const small: CSSProperties = { flex: 1, fontSize: 16, padding: '8px 6px' };
  return (
    <>
      {item.kind === 'pic'
        ? <div style={{ height: 'min(118vw, 480px)', display: 'grid', gridTemplateRows: 'minmax(0, 1fr)' }}><PicTile room={room} party={party} item={item} t={t} big onOpen={() => onOpen(null)} hearts={hearts} /></div>
        : <QuoteTile party={party} item={item} t={t} lang={room.lang} hearts={hearts} />}
      {item.kind === 'pic' && <ItemNotes party={party} item={item} t={t} size={17} />}
      <p className="muted" style={{ fontSize: 15 }}>{gameTitle(item.gameId, room.lang)}, {clock(item.at, room.lang)}</p>
      <div style={{ display: 'flex', gap: 8 }}>
        {list.length > 1 && <button type="button" className="up-btn ghost" style={small} onClick={() => step(-1)}>{t('party.prev')}</button>}
        <button type="button" className="up-btn ghost" style={small} onClick={() => onOpen(null)}>{t('party.overview')}</button>
        {list.length > 1 && <button type="button" className="up-btn ghost" style={small} onClick={() => step(1)}>{t('party.next')}</button>}
      </div>
      {item.kind === 'pic' && <button type="button" className="up-btn full" onClick={onSave}>{t('party.saveOne')}</button>}
      {canRemove && !asking && <button type="button" onClick={() => setAsking(true)} style={{ alignSelf: 'center', minHeight: 44, border: 0, background: 'transparent', color: 'var(--muted)', fontSize: 15, textDecoration: 'underline' }}>{t('party.remove')}</button>}
      {canRemove && asking && (
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="up-btn ghost" style={small} onClick={() => setAsking(false)}>{t('common.cancel')}</button>
          <button type="button" className="up-btn" style={{ ...small, ...danger }} onClick={() => { net.send('party:remove', { item: item.id }); onOpen(null); }}>{t('party.removeSure')}</button>
        </div>
      )}
    </>
  );
}

function PhoneMoments({ room, party, games, t }: { room: RoomSnapshot; party: PartyState; games: GameManifest[]; t: Translate }) {
  const cards = shownCards(party);
  if (!cards.length && !party.titles.length) return <Empty text={t('party.noMoments')} />;
  return (
    <>
      {party.titles.map((x, i) => <TitleTile key={x.id} title={x} party={party} index={i} lang={room.lang} t={t} compact />)}
      {cards.length > 0 && <h2 style={{ fontSize: 22, fontWeight: 800 }}>{t('party.gameCards')}</h2>}
      {cards.map((c, i) => <GameCardTile key={i} card={c} party={party} games={games} lang={room.lang} />)}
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
      <GameList list={party.games} games={games} lang={lang} end={(g) => <Winners g={g} party={party} t={t} size={36} />} detail={(g) => <GamePlaces g={g} party={party} />} />
    </>
  );
}

/** Gespielte Spiele, das neueste zuerst. Mit detail lassen sie sich aufklappen. */
function GameList({ list, games, lang, end, detail }: { list: PartyGame[]; games: GameManifest[]; lang: string; end?: (g: PartyGame) => ReactNode; detail?: (g: PartyGame) => ReactNode }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {[...list].reverse().map((g) => {
        const m = games.find((x) => x.id === g.gameId);
        const row = (
          <>
            <span style={{ position: 'relative', width: 92, height: 52, flex: 'none', borderRadius: 10, overflow: 'hidden', background: 'var(--surface-2)' }}>{m && <GameCover g={m} lang={lang} letterSize={48} />}</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 17, fontWeight: 700 }}>{gameTitle(g.gameId, lang)}</span>
              <span className="muted" style={{ fontSize: 15 }}>{clock(g.at, lang)}</span>
            </span>
            {end?.(g)}
          </>
        );
        const line: CSSProperties = { width: '100%', display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left' };
        return (
          <li key={g.at}>
            {detail && !g.coop
              ? <button type="button" aria-expanded={open === g.at} onClick={() => setOpen(open === g.at ? null : g.at)} style={{ ...line, padding: 0, border: 0, background: 'transparent', color: '#fff' }}>{row}</button>
              : <div style={line}>{row}</div>}
            {open === g.at && detail?.(g)}
          </li>
        );
      })}
    </ol>
  );
}

/** Endstand eines einzelnen Spiels */
function GamePlaces({ g, party }: { g: PartyGame; party: PartyState }) {
  return (
    <ol className="anim-fade" style={{ listStyle: 'none', margin: '8px 0 0', padding: '10px 14px', borderRadius: 14, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: 8 }}>
      {Object.entries(g.places).sort(([, a], [, b]) => a - b).map(([id, place]) => (
        <li key={id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16, fontWeight: 700 }}>
          <span className="display" style={{ minWidth: 20, fontWeight: 800 }}>{place}</span><PersonAvatar p={personOf(party, id)} size={28} />{personOf(party, id)?.name}
        </li>
      ))}
    </ol>
  );
}

function PhoneMe({ room, party, me, games, t, onSave, onOpen }: { room: RoomSnapshot; party: PartyState; me: PlayerInfo; games: GameManifest[]; t: Translate; onSave: (items: PartyItem[]) => void; onOpen: (id: string) => void }) {
  const p = personOf(party, party.persons[me.id]);
  const won = p ? party.games.filter((g) => partyWinners(g).includes(p.id)) : [];
  const pics = p ? party.items.filter((i) => i.kind === 'pic' && i.by === p.id) : [];
  const titles = party.titles.map((x, i) => ({ x, i })).filter(({ x }) => p && (x.person === p.id || x.other === p.id));
  const cards = shownCards(party).filter((c) => c.person === p?.id);
  const head = (key: string) => <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{t(key)}</h2>;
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
      {titles.map(({ x, i }) => <TitleTile key={x.id} title={x} party={party} index={i} lang={room.lang} t={t} compact />)}
      {pics.length > 0 && (
        <>
          {head('party.myPics')}
          <div style={picGrid}>{pics.map((i) => <PicTile key={i.id} room={room} party={party} item={i} t={t} onOpen={() => onOpen(i.id)} />)}</div>
          <button type="button" className="up-btn full" onClick={() => onSave(pics)}>{t(pics.length > 1 ? 'party.saveAll' : 'party.saveOne')}</button>
        </>
      )}
      {cards.length > 0 && <>{head('party.myCards')}{cards.map((c, i) => <GameCardTile key={i} card={c} party={party} games={games} lang={room.lang} />)}</>}
      {won.length > 0 && <>{head('party.myWins')}<GameList list={won} games={games} lang={room.lang} end={() => <Crown size={28} />} /></>}
    </>
  );
}

/** Fußleiste des VIP: Rückblick am Fernseher zeigen, Party beenden */
function VipControls({ party, live, onShow, t }: { party: PartyState; live: boolean; onShow: () => void; t: Translate }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <footer style={{ position: 'sticky', bottom: 0, zIndex: 20, margin: '0 -18px calc(-1 * max(22px, env(safe-area-inset-bottom)))', padding: '12px 18px max(18px, env(safe-area-inset-bottom))', background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p style={{ fontSize: 16, fontWeight: 700 }}>{t(live ? 'party.liveNow' : 'party.onlyYou')}</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="up-btn" style={{ flex: 1.35, fontSize: 17, padding: '8px 6px', ...(live ? { background: '#fff', boxShadow: '0 5px 0 #8F88B8' } : {}) }} onClick={() => (live ? net.send('party:tv', { open: false }) : onShow())}>{t(live ? 'party.hideTv' : 'party.showTv')}</button>
          {!party.ended && <button className="up-btn" style={{ flex: 1, fontSize: 17, padding: '8px 6px', background: 'var(--line)', color: '#fff', boxShadow: '0 5px 0 #0A0716' }} onClick={() => setAsking(true)}>{t('party.end')}</button>}
        </div>
      </footer>
      {asking && <EndDialog t={t} onClose={() => setAsking(false)} />}
    </>
  );
}
