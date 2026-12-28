/** Bausteine des Rückblicks: Bilder, Antworten, Titel und Karten – für Fernseher, Handy und Show. */

import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { FinaleCard, GameManifest, Lang, PartyCard, PartyItem, PartyPerson, PartyState, PartyTitle, PlayerInfo, RoomSnapshot, Translate } from '@up/sdk';
import { translate } from '../i18n';
import { clientGame } from '../registry';
import { Avatar } from '../ui';
import { CARD_COLORS } from '../ui/finale';
import { GameCover, gameName } from './GameLibrary';

export const INK = '#110D24';
const PINK = '#E8336F';
export const clip: CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };

/** Fotos liefert der Server auch für Leute, die schon gegangen sind (/photo/<raum>/<person>) */
export const asPlayer = (p: PartyPerson): PlayerInfo => ({ id: p.id, name: p.name, avatar: p.avatar, color: p.color, role: 'player', connected: true, isBot: false });

export function PersonAvatar({ p, size, flat = true }: { p?: PartyPerson; size: number; flat?: boolean }) {
  return p ? <Avatar player={asPlayer(p)} size={size} flat={flat} /> : null;
}

export const personOf = (party: PartyState, id?: string) => party.people.find((p) => p.id === id);
export const clock = (at: number, lang: string) => new Date(at).toLocaleTimeString(lang === 'de' ? 'de-DE' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
export const picUrl = (room: RoomSnapshot, id: string) => `/party-bild/${room.code}/${id}.svg`;
export const gameTitle = (gameId: string, lang: string) => {
  const m = clientGame(gameId)?.manifest;
  return m ? gameName(m, lang) : gameId;
};

export function Heart({ size = 18, on = true, color = PINK }: { size?: number; on?: boolean; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={on ? color : 'none'} stroke={color} strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2.1 0 3.6 1.2 5 3 1.4-1.8 2.9-3 5-3 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" />
    </svg>
  );
}

/** Anzahl Herzen, am Handy zum Antippen (nicht bei Eigenem) */
export function Hearts({ item, size = 18, me, onToggle, t, light }: { item: PartyItem; size?: number; me?: string; onToggle?: () => void; t: Translate; light?: boolean }) {
  const mine = !!me && item.hearts.includes(me);
  const inner = <><Heart size={size} on={!onToggle || mine} color={light ? '#FF8FB4' : PINK} />{item.hearts.length}</>;
  const style: CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, flex: 'none', fontFamily: 'var(--display)', fontWeight: 800, fontSize: size, color: light ? '#fff' : '#A81B4B' };
  if (!onToggle) return <span role="img" aria-label={t('party.hearts', { n: item.hearts.length })} style={style}>{inner}</span>;
  return (
    <button type="button" aria-pressed={mine} aria-label={t('party.giveHeart')} onClick={(e) => { e.stopPropagation(); onToggle(); }}
      style={{ ...style, minWidth: 44, minHeight: 44, padding: 0, border: 0, background: 'transparent' }}>{inner}</button>
  );
}

/** Bild auf weißem Karton mit Begriff, Künstler und Herzen; füllt seine Zelle */
export function PicTile({ room, party, item, t, big, best, onOpen, hearts }: { room: RoomSnapshot; party: PartyState; item: PartyItem; t: Translate; big?: boolean; best?: boolean; onOpen: () => void; hearts?: ReactNode }) {
  const p = personOf(party, item.by);
  return (
    <figure style={{ position: 'relative', margin: 0, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', borderRadius: 18, overflow: 'hidden', background: '#FFFDF7', color: INK }}>
      {best && <div className="display" style={{ flex: 'none', padding: '8px 18px', background: 'var(--yellow)', fontSize: 22, fontWeight: 800, lineHeight: 1.15 }}>{t('party.best')}</div>}
      <button type="button" onClick={onOpen} aria-label={item.text} style={{ flex: 1, minHeight: 0, padding: 6, border: 0, background: 'transparent', display: 'flex', justifyContent: 'center' }}>
        <img src={picUrl(room, item.id)} alt={item.text} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      </button>
      <figcaption style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: big ? 14 : 8, padding: big ? '8px 18px 14px' : '4px 10px 8px' }}>
        <PersonAvatar p={p} size={big ? 52 : 32} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="display" style={{ display: 'block', fontSize: big ? 27 : 16, fontWeight: 800, lineHeight: 1.15, ...clip }}>{item.text}</span>
          <span style={{ display: 'block', fontSize: big ? 19 : 15, fontWeight: 700, lineHeight: 1.2, color: 'var(--line)', ...clip }}>{p?.name}</span>
        </span>
        {hearts ?? <Hearts item={item} size={big ? 26 : 17} t={t} />}
      </figcaption>
    </figure>
  );
}

/** Antwort oder Lüge */
export function QuoteTile({ party, item, t, lang, lines, onOpen, hearts }: { party: PartyState; item: PartyItem; t: Translate; lang: string; /** Zeilen für den Text (Fernseher) */ lines?: number; onOpen?: () => void; hearts?: ReactNode }) {
  const p = personOf(party, item.by);
  const clamp: CSSProperties = lines ? { display: '-webkit-box', WebkitLineClamp: lines, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : {};
  const info = [p?.name, gameTitle(item.gameId, lang), item.fooled ? (item.fooled === 1 ? t('party.fooled1') : t('party.fooled', { n: item.fooled })) : ''].filter(Boolean).join(' · ');
  const body = (
    <>
      <PersonAvatar p={p} size={44} />
      <span style={{ flex: 1, minWidth: 0 }}>
        {item.prompt && !lines && <span className="muted" style={{ display: 'block', marginBottom: 3, fontSize: 15, lineHeight: 1.3 }}>{item.prompt}</span>}
        <span className="display" style={{ fontSize: 19, fontWeight: 800, lineHeight: 1.15, overflowWrap: 'anywhere', ...clamp }}>{lang === 'de' ? `„${item.text}“` : `“${item.text}”`}</span>
        <span className="muted" style={{ display: 'block', marginTop: 3, fontSize: 15, lineHeight: 1.25 }}>{info}</span>
      </span>
    </>
  );
  const box: CSSProperties = { flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', color: '#fff' };
  return (
    <blockquote style={{ margin: 0, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 18, background: 'var(--surface)' }}>
      {onOpen ? <button type="button" onClick={onOpen} style={{ ...box, padding: 0, border: 0, background: 'transparent' }}>{body}</button> : <div style={box}>{body}</div>}
      {hearts ?? (item.hearts.length > 0 && <Hearts item={item} t={t} light />)}
    </blockquote>
  );
}

/* ---------------- Titel und Karten ---------------- */

/** Texte eines Party-Titels, in derselben Form wie die Statistik-Karten der Spiele */
export function titleCard(title: PartyTitle, party: PartyState, lang: Lang): FinaleCard {
  const [a, b] = title.games ?? [];
  return {
    id: title.id, playerId: title.person,
    vars: { n: title.n, name: personOf(party, title.other)?.name ?? '', a: a ? gameTitle(a, lang) : '', b: b ? gameTitle(b, lang) : '' },
  };
}
export const titleText = (t: Translate): Translate => (key, vars) => t(`party.${key}`, vars);

export function TitleTile({ title, party, index, lang, t, compact }: { title: PartyTitle; party: PartyState; index: number; lang: Lang; t: Translate; compact?: boolean }) {
  const card = titleCard(title, party, lang);
  const text = (part: string) => t(`party.card.${title.id}.${part}`, card.vars);
  const p = personOf(party, title.person);
  return (
    <section style={{ minWidth: 0, borderRadius: 20, background: CARD_COLORS[index % CARD_COLORS.length], color: INK, padding: compact ? '12px 16px' : '14px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h3 style={{ fontSize: compact ? 21 : title.other ? 20 : 24, fontWeight: 800, lineHeight: 1.1, minWidth: 0 }}>{text('title')}</h3>
        <span style={{ flex: 'none', display: 'flex', gap: 6 }}>
          {[p, personOf(party, title.other)].map((q, i) => q && <span key={i} style={{ borderRadius: '50%', boxShadow: '0 0 0 3px #fff', lineHeight: 0 }}><PersonAvatar p={q} size={title.other && !compact ? 34 : 44} /></span>)}
        </span>
      </div>
      <div>
        <span className="display" style={{ display: compact ? 'inline' : 'block', fontSize: compact ? 18 : 38, fontWeight: 800, lineHeight: 1.05 }}>{text('big')} </span>
        <span style={{ fontSize: compact ? 16 : 18, fontWeight: 700, lineHeight: 1.2 }}>{text('text')}</span>
      </div>
      <div style={{ fontSize: compact ? 16 : 19, fontWeight: 700, ...clip }}>{p?.name}</div>
    </section>
  );
}

/** Nur Karten von Spielen, die (noch) installiert sind */
export const shownCards = (party: PartyState) => party.cards.filter((c) => clientGame(c.gameId));

export function GameCardTile({ card, party, games, lang }: { card: PartyCard; party: PartyState; games: GameManifest[]; lang: Lang }) {
  const m = games.find((g) => g.id === card.gameId);
  const text = (part: string) => translate(lang, card.gameId, `card.${card.id}.${part}`, card.vars);
  return (
    <section style={{ minWidth: 0, minHeight: 92, display: 'flex', borderRadius: 16, overflow: 'hidden', background: 'var(--surface)' }}>
      <span style={{ position: 'relative', width: 78, flex: 'none' }}>{m && <GameCover g={m} lang={lang} letterSize={60} />}</span>
      <span style={{ minWidth: 0, padding: '8px 12px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 2 }}>
        <span className="display" style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.1 }}>{text('title')}</span>
        <span style={{ fontSize: 16, fontWeight: 700, ...clip }}>{personOf(party, card.person)?.name}</span>
        <span className="muted" style={{ fontSize: 15, lineHeight: 1.15 }}>{text('big')} {text('text')}</span>
      </span>
    </section>
  );
}

/* ---------------- Bilder aufs Handy speichern ---------------- */

async function loadImage(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Ein Bild oder mehrere als eine Collage, jeweils mit Begriff und Name darunter */
async function renderPics(room: RoomSnapshot, party: PartyState, items: PartyItem[]): Promise<Blob> {
  const cols = Math.ceil(Math.sqrt(items.length));
  const rows = Math.ceil(items.length / cols);
  // iPhones können sehr große Zeichenflächen nicht speichern
  const cell = Math.min(1000, Math.floor(3000 / cols));
  const foot = Math.round(cell * 0.13);
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = rows * (cell + foot);
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#FFFDF7';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [i, item] of items.entries()) {
    const x = (i % cols) * cell, y = Math.floor(i / cols) * (cell + foot);
    c.drawImage(await loadImage(picUrl(room, item.id)), x, y, cell, cell);
    c.fillStyle = INK;
    c.font = `800 ${Math.round(foot * 0.42)}px 'Bricolage Grotesque', sans-serif`;
    c.fillText(`${item.text} · ${personOf(party, item.by)?.name ?? ''}`, x + cell / 2, y + cell + foot * 0.45, cell * 0.92);
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
}

/** Blatt mit dem fertigen Bild: Knopf zum Speichern, auf dem iPhone geht auch gedrückt halten */
export function SaveSheet({ room, party, items, t, onClose }: { room: RoomSnapshot; party: PartyState; items: PartyItem[]; t: Translate; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const key = items.map((i) => i.id).join();
  useEffect(() => {
    let made: string | null = null;
    let gone = false;
    renderPics(room, party, items).then((blob) => {
      if (gone) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
    }).catch(() => setFailed(true));
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [key]);
  const name = items.length === 1 ? items[0].text.replace(/[^\p{L}\p{N}]+/gu, '-') : t('party.fileName');
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 96, background: 'rgba(10,7,22,.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18 }}>
      <div role="dialog" aria-modal="true" aria-label={t('party.save')} onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {url && <img src={url} alt={items.map((i) => i.text).join(', ')} style={{ width: '100%', maxHeight: '58dvh', objectFit: 'contain', borderRadius: 16 }} />}
        {failed ? <p className="up-error">{t('party.saveFailed')}</p> : <p className="muted" style={{ fontSize: 16, lineHeight: 1.35, textAlign: 'center' }}>{t(url ? 'party.saveHint' : 'party.savePrepare')}</p>}
        {url && <a className="up-btn full" href={url} download={`UP-${name}.png`} style={{ textDecoration: 'none' }}>{t('party.save')}</a>}
        <button type="button" className="up-btn ghost full" onClick={onClose}>{t('settings.close')}</button>
      </div>
    </div>
  );
}
