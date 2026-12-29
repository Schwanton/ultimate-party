/**
 * Fragenpakete: am Handy eigene Fragen schreiben, vor dem Spiel Pakete anhaken (Handy des VIP und Fernseher),
 * am UP!-Rechner verwalten und aus dem Katalog „Mehr Fragen“ holen.
 */

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { NAME_TAG, OWN_NAME_MAX, OWN_NAME_MIN, type ContentItem, type GameManifest, type GameWrite, type Lang, type PackChoice, type RoomSnapshot, type Translate } from '@up/sdk';
import { LOCAL_TV, net, useNet, type FragenEntry } from '../net';
import { useT } from '../i18n';
import { vibrate } from '../ui';
import { GameCover, gameName } from './GameLibrary';
import { ConfirmButton, Icon } from './SettingsParts';

type OwnItem = ContentItem & { id: string };

/** Text eines Eintrags, egal in welchem Feld er steht; „{name}“ wird lesbar */
const textOf = (item: ContentItem, w: GameWrite, lang: Lang) => String(item[w.field] ?? '').split(NAME_TAG).join(NAME_SIGN);
const NAME_SIGN = '[Name]';
const loc = (x: Record<string, string> | undefined, lang: Lang) => x?.[lang] ?? x?.en ?? '';

export function packLabel(p: PackChoice, all: PackChoice[], t: Translate) {
  // Ein einziges mitgeliefertes Paket heißt schlicht „Normale Fragen“
  return p.kind === 'normal' && all.filter((x) => x.game === p.game && x.kind === 'normal').length === 1 ? t('packs.normal') : p.name;
}
const countText = (n: number, t: Translate) => t(n === 1 ? 'packs.countOne' : 'packs.count', { n });

/* ---------------- Vor dem Spiel: anhaken ---------------- */

/** „Welche Fragen sind dabei?“ – nur für Spiele mit zusätzlichen Paketen */
export function PackTicks({ game, packs, t, compact }: { game: GameManifest; packs: PackChoice[] | undefined; t: Translate; compact?: boolean }) {
  const list = (packs ?? []).filter((p) => p.game === game.id);
  if (!list.some((p) => p.kind !== 'normal')) return null;
  const filled = list.filter((p) => p.on && p.count > 0);
  return (
    <section role="group" aria-label={t('packs.which')} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div>
        <h3 style={{ fontSize: compact ? 17 : 22, fontWeight: 700, fontFamily: 'var(--body)' }}>{t('packs.which')}</h3>
        <p className="muted" style={{ marginTop: 2, fontSize: compact ? 14 : 16, lineHeight: 1.35 }}>{t('packs.mixed')}</p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: compact ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        {list.map((p) => {
          const last = p.on && filled.length === 1 && filled[0] === p;
          return (
            <button key={p.key} type="button" role="checkbox" aria-checked={p.on} disabled={last} title={last ? t('packs.last') : undefined} onClick={() => net.send('pakete:tick', { key: p.key, on: !p.on })}
              style={{ minWidth: 0, minHeight: 66, padding: '8px 16px 8px 14px', border: 0, borderRadius: 18, background: compact ? 'var(--surface)' : 'var(--surface-2)', color: '#fff', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left', boxShadow: `inset 0 0 0 3px ${p.on ? 'var(--green)' : 'transparent'}` }}>
              <span aria-hidden="true" style={{ flex: 'none', width: 32, height: 32, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', background: p.on ? 'var(--green)' : 'transparent', color: 'var(--bg)', boxShadow: `inset 0 0 0 3px ${p.on ? 'var(--green)' : '#8F86C4'}` }}>{p.on && <Icon name="check" size={24} />}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 18, lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{packLabel(p, list, t)}</b>
                <span style={{ display: 'block', fontSize: 15, color: 'var(--muted)' }}>{p.count === 0 ? t('packs.empty') : p.left === p.count ? countText(p.count, t) : t('packs.fresh', { left: p.left, total: p.count })}</span>
              </span>
            </button>
          );
        })}
      </div>
      {list.some((p) => p.kind === 'eigen') && <p className="muted" style={{ fontSize: compact ? 14 : 16, lineHeight: 1.35 }}>{t('packs.tonight')}</p>}
    </section>
  );
}

/* ---------------- Handy: Fragen schreiben ---------------- */

/** Knopf in der Handy-Lobby */
export function WriteButton({ t, onOpen }: { t: Translate; onOpen: () => void }) {
  return (
    <button onClick={onOpen} style={{ flex: 'none', minHeight: 76, padding: '12px 16px', border: 0, borderRadius: 22, background: 'var(--yellow)', color: 'var(--bg)', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left' }}>
      <Icon name="pen" size={28} />
      <span style={{ flex: 1 }}>
        <span className="display" style={{ display: 'block', fontSize: 21, lineHeight: 1.15, fontWeight: 800 }}>{t('packs.write')}</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 15, fontWeight: 500 }}>{t('packs.writeSub')}</span>
      </span>
      <Icon name="right" size={24} />
    </button>
  );
}

const square = { width: 48, height: 48, flex: 'none', border: 0, borderRadius: 16, background: 'var(--surface)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' } as const;
const rowStyle = { width: '100%', border: 0, borderRadius: 20, background: 'var(--surface)', color: '#fff', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left' } as const;
const listStyle = { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 } as const;

function PhonePage({ title, sub, t, onBack, onClose, children }: { title: string; sub?: string; t: Translate; onBack?: () => void; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {onBack && <button aria-label={t('packs.back')} onClick={onBack} style={square}><Icon name="left" size={24} /></button>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ fontSize: 26, lineHeight: 1.1, overflowWrap: 'anywhere' }}>{title}</h1>
          {sub && <p className="muted" style={{ marginTop: 3, fontSize: 15 }}>{sub}</p>}
        </div>
        <button aria-label={t('settings.close')} onClick={onClose} style={square}><Icon name="close" size={22} /></button>
      </header>
      <main style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{children}</main>
    </>
  );
}

/** Zuletzt offenes Paket und angefangener Text: bleibt da, wenn zwischendurch ein Spiel startet */
let lastOpen: { game: string; key: string; name: string } | null = null;
const drafts = new Map<string, Draft>();
interface Draft { text: string; answers: string[]; category?: string; id?: string }

export function PhoneWrite({ games, onClose }: { games: GameManifest[]; onClose: () => void }) {
  const s = useNet();
  const room = s.room!;
  const t = useT(room.lang);
  const lang = room.lang;
  const writable = games.filter((g) => g.write).sort((a, b) => gameName(a, lang).localeCompare(gameName(b, lang), lang));
  const packs = (s.packs ?? []).filter((p) => p.kind === 'eigen');
  // Mit angefangenem Text geht es dort weiter, wo man war
  const resume = lastOpen && drafts.get(lastOpen.key)?.text && packs.some((p) => p.key === lastOpen!.key) ? lastOpen : null;
  const [gameId, setGameId] = useState<string | null>(resume?.game ?? null);
  const [open, setOpen] = useState<{ key: string; name: string } | null>(resume);
  const [naming, setNaming] = useState(false);
  const game = writable.find((g) => g.id === gameId);
  useEffect(() => { window.scrollTo(0, 0); }, [gameId, open?.key, naming]);

  if (!game) {
    return (
      <PhonePage title={t('packs.whichGame')} t={t} onClose={onClose}>
        <ul style={listStyle}>
          {writable.map((g) => {
            const n = packs.filter((p) => p.game === g.id).length;
            return (
              <li key={g.id}>
                <button onClick={() => setGameId(g.id)} style={{ ...rowStyle, minHeight: 84, padding: '10px 14px 10px 10px' }}>
                  <span style={{ position: 'relative', flex: 'none', width: 112, height: 64, borderRadius: 12, overflow: 'hidden' }}><GameCover g={g} lang={lang} letterSize={48} /></span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 19 }}>{gameName(g, lang)}</b>
                    {n > 0 && <span className="muted" style={{ fontSize: 15 }}>{t(n === 1 ? 'packs.ownOne' : 'packs.own', { n })}</span>}
                  </span>
                  <span className="muted" style={{ display: 'flex' }}><Icon name="right" size={22} /></span>
                </button>
              </li>
            );
          })}
        </ul>
      </PhonePage>
    );
  }

  if (open) return <WritePage key={open.key} game={game} open={open} room={room} t={t} onBack={() => setOpen(null)} onClose={onClose} />;
  const enter = (key: string, name: string) => {
    lastOpen = { game: game.id, key, name };
    setNaming(false);
    setOpen({ key, name });
  };
  if (naming) return <NamePage game={game} lang={lang} t={t} onBack={() => setNaming(false)} onClose={onClose} onCreated={enter} />;

  const mine = packs.filter((p) => p.game === game.id);
  return (
    <PhonePage title={t('packs.whichPack')} sub={gameName(game, lang)} t={t} onBack={() => setGameId(null)} onClose={onClose}>
      <button className="up-btn big full" onClick={() => setNaming(true)}><Icon name="plus" size={22} /> {t('packs.new')}</button>
      {mine.length > 0 && <h2 style={{ marginTop: 10, fontSize: 16, fontWeight: 700, fontFamily: 'var(--body)', color: 'var(--muted)' }}>{t('packs.yours')}</h2>}
      <ul style={listStyle}>
        {mine.map((p) => (
          <li key={p.key}>
            <button onClick={() => enter(p.key, p.name)} style={{ ...rowStyle, minHeight: 78, padding: '12px 14px 12px 18px', gap: 10 }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: 20, overflowWrap: 'anywhere' }}>{p.name}</b>
                <span className="muted" style={{ fontSize: 15 }}>{countText(p.count, t)}</span>
              </span>
              {p.on && <span style={{ flex: 'none', padding: '4px 10px', borderRadius: 10, background: 'var(--green)', color: 'var(--bg)', fontSize: 14, fontWeight: 700 }}>{t('packs.today')}</span>}
              <span className="muted" style={{ display: 'flex' }}><Icon name="right" size={22} /></span>
            </button>
          </li>
        ))}
      </ul>
      {mine.length > 0 && <p className="muted" style={{ fontSize: 15, lineHeight: 1.4 }}>{t('packs.secret')}</p>}
    </PhonePage>
  );
}

function NamePage({ game, lang, t, onBack, onClose, onCreated }: { game: GameManifest; lang: Lang; t: Translate; onBack: () => void; onClose: () => void; onCreated: (key: string, name: string) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    const res = await net.request('pakete:create', { gameId: game.id, name });
    setBusy(false);
    if (res.ok) onCreated(res.key, name.replace(/\s+/g, ' ').trim());
    else setError(t(`error.${res.error}`));
  };
  return (
    <PhonePage title={t('packs.new')} sub={gameName(game, lang)} t={t} onBack={onBack} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= OWN_NAME_MIN && !busy) void create(); }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label htmlFor="packname" style={{ marginTop: 8, fontSize: 18, fontWeight: 700 }}>{t('packs.nameLabel')}</label>
        <input id="packname" className="up-input" value={name} maxLength={OWN_NAME_MAX} autoFocus autoComplete="off" onChange={(e) => { setName(e.target.value); setError(''); }} />
        <p className="muted" style={{ fontSize: 15, lineHeight: 1.4 }}>{t('packs.nameHelp')}</p>
        {error && <p role="alert" className="up-error">{error}</p>}
        <button className="up-btn big full" disabled={busy || name.trim().length < OWN_NAME_MIN}>{t('packs.create')}</button>
      </form>
    </PhonePage>
  );
}

function WritePage({ game, open, room, t, onBack, onClose }: { game: GameManifest; open: { key: string; name: string }; room: RoomSnapshot; t: Translate; onBack: () => void; onClose: () => void }) {
  const s = useNet();
  const lang = room.lang;
  const w = game.write!;
  const sign = NAME_SIGN;
  const empty = (category?: string): Draft => ({ text: '', answers: w.answers ? ['', ''] : [], category: category ?? w.category?.choices[0].value });
  const [draft, setDraftState] = useState<Draft>(() => drafts.get(open.key) ?? empty());
  const [mine, setMine] = useState<OwnItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const setDraft = (d: Draft) => {
    drafts.set(open.key, d);
    setDraftState(d);
    setError('');
    setSaved(false);
  };
  const online = s.status === 'open';
  useEffect(() => {
    if (!online) return;
    void net.request('pakete:mine', { key: open.key }).then((r) => { if (r.ok) setMine(r.items); else if (r.error !== 'timeout') setError(t(`error.${r.error}`)); });
    net.send('pakete:at', { key: open.key });
    return () => net.send('pakete:at', { key: null });
  }, [open.key, online]);

  const pack = s.packs?.find((p) => p.key === open.key);
  const others = (pack?.writing ?? []).filter((id) => id !== s.me!.id).map((id) => room.players.find((p) => p.id === id)?.name).filter((n): n is string => !!n);
  const answers = draft.answers.map((a) => a.trim()).filter(Boolean);
  const ready = draft.text.trim().length >= 2 && (!w.answers || answers.length >= 2);
  const example = w.category?.choices.find((c) => c.value === draft.category)?.example ?? w.example;

  const save = async () => {
    setBusy(true);
    const item: ContentItem = { [w.field]: draft.text.split(sign).join(NAME_TAG) };
    if (w.answers) item.answers = answers;
    if (w.category) item[w.category.field] = draft.category;
    const res = await net.request('pakete:write', { key: open.key, itemId: draft.id, item });
    setBusy(false);
    if (!res.ok) return setError(t(`error.${res.error}`));
    setMine(res.items);
    setDraft(empty(draft.category));
    setSaved(true);
    vibrate(20);
    field.current?.focus();
  };
  const remove = async (id: string) => {
    const res = await net.request('pakete:remove', { key: open.key, itemId: id });
    if (!res.ok) return setError(t(`error.${res.error}`));
    setMine(res.items);
    if (draft.id === id) setDraft(empty(draft.category));
  };
  const insertName = () => {
    const el = field.current;
    const at = el?.selectionStart ?? draft.text.length;
    const end = el?.selectionEnd ?? at;
    const before = draft.text.slice(0, at);
    const next = `${before}${before && !/\s$/.test(before) ? ' ' : ''}${sign}${draft.text.slice(end)}`;
    if (next.length <= w.max) setDraft({ ...draft, text: next });
    el?.focus();
  };

  return (
    <PhonePage title={pack?.name ?? open.name} sub={gameName(game, lang)} t={t} onBack={onBack} onClose={onClose}>
      {w.category && (
        <div role="radiogroup" aria-label={t('packs.kind')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {w.category.choices.map((c) => (
            <button key={c.value} type="button" role="radio" aria-checked={draft.category === c.value} className={`up-btn small${draft.category === c.value ? '' : ' ghost'}`} onClick={() => setDraft({ ...draft, category: c.value })}>{loc(c.label, lang)}</button>
          ))}
        </div>
      )}
      <label htmlFor="packtext" style={{ fontSize: 18, fontWeight: 700 }}>{loc(w.label, lang)}</label>
      <textarea id="packtext" ref={field} className="up-input" rows={w.max > 60 ? 3 : 2} maxLength={w.max} value={draft.text} autoFocus={!draft.id}
        placeholder={t('packs.example', { text: loc(example, lang) })} onChange={(e) => setDraft({ ...draft, text: e.target.value.replace(/\n/g, ' ') })} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        {w.name ? <button type="button" className="up-btn ghost small" onClick={insertName}><Icon name="plus" size={18} /> {t('packs.insertName')}</button> : <span />}
        <span className="muted" style={{ fontSize: 15 }}>{t('packs.chars', { n: draft.text.length, max: w.max })}</span>
      </div>
      {w.name && draft.text.includes(sign) && <p className="muted" style={{ fontSize: 15, lineHeight: 1.35 }}>{t('packs.nameInfo')}</p>}
      {w.answers && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <b style={{ fontSize: 18 }}>{t('packs.answers')}</b>
          {draft.answers.map((a, i) => (
            <input key={i} className="up-input" aria-label={t('packs.answer', { n: i + 1 })} placeholder={t('packs.answer', { n: i + 1 })} value={a} maxLength={w.answers!.max} autoComplete="off"
              onChange={(e) => setDraft({ ...draft, answers: draft.answers.map((x, j) => (j === i ? e.target.value : x)) })} />
          ))}
          {draft.answers.length < 4 && <button type="button" className="up-btn ghost small" style={{ alignSelf: 'flex-start' }} onClick={() => setDraft({ ...draft, answers: [...draft.answers, ''] })}><Icon name="plus" size={18} /> {t('packs.moreAnswers')}</button>}
        </div>
      )}
      {error && <p role="alert" className="up-error">{error}</p>}
      <button className="up-btn big full" disabled={!ready || busy || !online} onClick={save}>{t(draft.id ? 'packs.saveChange' : 'packs.put')}</button>
      {draft.id && <button className="up-btn ghost full" onClick={() => setDraft(empty(draft.category))}>{t('packs.cancel')}</button>}
      <p role="status" style={{ minHeight: 22, fontSize: 15, color: saved ? 'var(--green)' : 'var(--muted)', fontWeight: saved ? 700 : 400 }}>
        {saved ? `✓ ${t('packs.saved')}` : others.length === 1 ? t('packs.withOne', { name: others[0] }) : others.length ? t('packs.withMany', { names: others.slice(0, 3).join(', '), n: others.length }) : ''}
      </p>
      {mine.length > 0 && (
        <>
          <h2 style={{ fontSize: 18, fontWeight: 700, fontFamily: 'var(--body)' }}>{t('packs.mine')}</h2>
          <ul style={{ ...listStyle, gap: 8 }}>
            {[...mine].reverse().map((x) => (
              <li key={x.id} style={{ minHeight: 60, padding: '8px 8px 8px 16px', borderRadius: 18, background: 'var(--surface)', boxShadow: draft.id === x.id ? 'inset 0 0 0 3px var(--yellow)' : undefined, display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 16, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
                  {textOf(x, w, lang)}
                  {Array.isArray(x.answers) && <span className="muted" style={{ display: 'block', fontSize: 14 }}>{(x.answers as string[]).join(' · ')}</span>}
                </span>
                <button aria-label={t('packs.edit')} onClick={() => {
                  setDraft({ id: x.id, text: textOf(x, w, lang), answers: Array.isArray(x.answers) ? [...(x.answers as string[])] : [], category: w.category ? String(x[w.category.field]) : undefined });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                  field.current?.focus();
                }} style={{ ...square, width: 44, height: 44, background: 'transparent', color: 'var(--muted)' }}><Icon name="pen" size={19} /></button>
                <DeleteIcon label={t('packs.removeOne')} sure={t('packs.sure')} onConfirm={() => remove(x.id)} />
              </li>
            ))}
          </ul>
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.4 }}>{t('packs.mineHelp')}</p>
        </>
      )}
    </PhonePage>
  );
}

/** Papierkorb, der beim ersten Druck nachfragt */
function DeleteIcon({ label, sure, onConfirm, bg = 'transparent' }: { label: string; sure: string; onConfirm: () => void; bg?: string }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!ask) return;
    const id = setTimeout(() => setAsk(false), 4000);
    return () => clearTimeout(id);
  }, [ask]);
  if (ask) return <button onClick={() => { setAsk(false); onConfirm(); }} style={{ flex: 'none', height: 44, padding: '0 12px', border: 0, borderRadius: 14, background: 'var(--orange)', color: 'var(--bg)', fontSize: 15, fontWeight: 700 }}>{sure}</button>;
  return <button aria-label={label} title={label} onClick={() => setAsk(true)} style={{ ...square, width: 44, height: 44, borderRadius: 14, background: bg, color: bg === 'transparent' ? 'var(--muted)' : '#fff' }}><Icon name="trash" size={19} /></button>;
}

/* ---------------- Fernseher: verwalten ---------------- */

/** Zusätzliche Pakete eines Spiels in „Spiele & Fragen“ */
export function ExtraPackRows({ packs, t, onView, onError }: { packs: PackChoice[]; t: Translate; onView: (p: PackChoice) => void; onError: (error: string) => void }) {
  const extra = packs.filter((p) => p.kind !== 'normal');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  const act = async (type: string, payload: object) => {
    const res = await net.request(type, payload);
    onError(res.ok ? '' : t(`error.${res.error}`));
    return !!res.ok;
  };
  if (!extra.length) return null;
  const small = { minHeight: 44, padding: '0 14px', fontSize: 16, background: 'var(--line)' };
  return (
    <ul style={{ ...listStyle, gap: 8 }}>
      {extra.map((p) => (
        <li key={p.key} style={{ minHeight: 62, padding: '9px 10px 9px 18px', borderRadius: 16, background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 10 }}>
          {renaming === p.key ? (
            <form style={{ flex: 1, display: 'flex', gap: 10 }} onSubmit={async (e) => { e.preventDefault(); if (await act('pakete:rename', { key: p.key, name })) setRenaming(null); }}>
              <input className="up-input" autoFocus aria-label={t('packs.nameLabel')} value={name} maxLength={OWN_NAME_MAX} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 0, minHeight: 44, padding: '4px 14px', fontSize: 18 }} />
              <button className="up-set-btn" style={{ ...small, background: 'var(--yellow)', color: 'var(--bg)' }} disabled={name.trim().length < OWN_NAME_MIN}>{t('settings.save')}</button>
              <button type="button" className="up-set-btn" style={small} onClick={() => setRenaming(null)}>{t('packs.cancel')}</button>
            </form>
          ) : (
            <>
              <b style={{ fontSize: 20, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b>
              <span className="muted" style={{ flex: 1, fontSize: 17, whiteSpace: 'nowrap' }}>{countText(p.count, t)}{p.kind === 'katalog' ? ` · ${t('packs.downloaded')}` : ''}</span>
              {LOCAL_TV && p.kind === 'eigen' && (
                <>
                  <button className="up-set-btn" style={small} disabled={!p.count} onClick={() => onView(p)}>{t('packs.view')}</button>
                  <button aria-label={t('packs.rename')} title={t('packs.rename')} onClick={() => { setName(p.name); setRenaming(p.key); }} style={{ ...square, width: 44, height: 44, borderRadius: 14, background: 'var(--line)' }}><Icon name="pen" size={19} /></button>
                  <DeleteIcon bg="var(--line)" label={t('packs.delete')} sure={t('packs.deleteSure')} onConfirm={() => void act('pakete:delete', { key: p.key })} />
                </>
              )}
              {LOCAL_TV && p.kind === 'katalog' && <ConfirmButton style={small} label={t('settings.remove')} sure={t('packs.sure')} onConfirm={() => void act('fragen:uninstall', { gameId: p.game, packId: p.key.split('/')[2].replace(/^katalog-/, '') })} />}
            </>
          )}
        </li>
      ))}
      {!LOCAL_TV && <li className="muted" style={{ fontSize: 16 }}>{t('packs.localOnly')}</li>}
    </ul>
  );
}

/** Inhalt eines eigenen Pakets: Fragen sind verdeckt, bis man sie aufdeckt */
export function PackView({ pack, game, t, lang, all }: { pack: PackChoice; game: GameManifest; t: Translate; lang: Lang; all: boolean }) {
  const [items, setItems] = useState<OwnItem[] | null>(null);
  const [shown, setShown] = useState<string[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    void net.request('pakete:list', { key: pack.key }).then((r) => { if (r.ok) setItems(r.items); else setError(t(`error.${r.error}`)); });
  }, [pack.key, pack.count]);
  const drop = async (id: string) => {
    const r = await net.request('pakete:drop', { key: pack.key, itemId: id });
    if (r.ok) setItems((x) => x?.filter((i) => i.id !== id) ?? null);
    setError(r.ok ? '' : t(`error.${r.error}`));
  };
  const w = game.write;
  const small = { minHeight: 42, padding: '0 14px', fontSize: 16, background: 'var(--line)' };
  return (
    <>
      {error && <p role="alert" className="up-error" style={{ marginBottom: 10 }}>{error}</p>}
      <ul style={{ ...listStyle, gap: 9 }}>
        {w && items?.map((x, i) => {
          const visible = all || shown.includes(x.id);
          return (
            <li key={x.id} style={{ flex: 'none', minHeight: 58, padding: '8px 10px 8px 20px', borderRadius: 16, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ flex: 1, minWidth: 0, fontSize: 20, lineHeight: 1.3 }}>
                {visible ? <>{textOf(x, w, lang)}{Array.isArray(x.answers) && <span className="muted" style={{ fontSize: 17 }}> ({(x.answers as string[]).join(' · ')})</span>}</>
                  : <span role="img" aria-label={t('packs.hiddenOne')} style={{ display: 'block', width: 260 + ((i * 67) % 190), height: 16, borderRadius: 8, background: 'var(--line)' }} />}
              </span>
              {!all && <button className="up-set-btn" style={small} onClick={() => setShown((v) => (visible ? v.filter((id) => id !== x.id) : [...v, x.id]))}>{!visible && <Icon name="eye" size={19} />}{t(visible ? 'packs.hide' : 'packs.show')}</button>}
              <DeleteIcon bg="var(--line)" label={t('packs.removeOne')} sure={t('packs.sure')} onConfirm={() => void drop(x.id)} />
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Katalog „Mehr Fragen“ */
export function FragenKatalog({ games, lang, t }: { games: GameManifest[]; lang: Lang; t: Translate }) {
  const fragen = useNet().host?.fragen;
  const [error, setError] = useState('');
  const run = async (type: string, e: FragenEntry) => {
    const r = await net.request(type, { gameId: e.game, packId: e.id });
    // Lädt es länger, zeigt der Katalog den Stand von selbst
    setError(r.ok || r.error === 'timeout' ? '' : t(`error.${r.error}`));
  };
  const small = { minHeight: 44, padding: '0 14px', fontSize: 16 };
  return (
    <>
      {error && <p role="alert" className="up-error" style={{ marginBottom: 12 }}>{error}</p>}
      {!LOCAL_TV && <p className="muted" style={{ marginBottom: 12, fontSize: 17 }}>{t('packs.localOnly')}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
        {fragen?.list.map((e) => {
          const g = games.find((x) => x.id === e.game);
          if (!g) return null;
          const n = e.langs[lang];
          const busy = fragen.busy === `${e.game}/${e.id}`;
          return (
            <article key={`${e.game}/${e.id}`} style={{ minWidth: 0, borderRadius: 22, background: 'var(--surface-2)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ position: 'relative', height: 112 }}><GameCover g={g} lang={lang} letterSize={64} /></div>
              <div style={{ flex: 1, padding: '12px 14px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <h3 style={{ fontSize: 23, lineHeight: 1.15 }}>{loc(e.name, lang) || Object.values(e.name)[0]}</h3>
                <p className="muted" style={{ fontSize: 17 }}>{gameName(g, lang)} · {n ? countText(n, t) : t(lang === 'de' ? 'packs.onlyEn' : 'packs.onlyDe')}</p>
                {e.description && <p style={{ fontSize: 16, lineHeight: 1.35 }}>{loc(e.description, lang)}</p>}
                <div style={{ marginTop: 'auto', paddingTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  {e.installed && !e.update && <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 17, fontWeight: 700, color: 'var(--green)' }}><Icon name="check" size={22} />{t('spiele.isInstalled')}</span>}
                  {LOCAL_TV && (!e.installed || e.update) && <button className="up-set-btn" style={{ ...small, flex: 1, background: 'var(--yellow)', color: 'var(--bg)' }} disabled={!!fragen.busy || !n} onClick={() => void run('fragen:install', e)}>{busy ? t('spiele.installing') : t(e.update ? 'spiele.update' : 'spiele.install')}</button>}
                  {LOCAL_TV && e.installed && <ConfirmButton style={{ ...small, background: 'var(--line)' }} label={t('settings.remove')} sure={t('packs.sure')} onConfirm={() => void run('fragen:uninstall', e)} />}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
