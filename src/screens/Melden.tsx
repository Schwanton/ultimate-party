/** „Hier hakt was“: am Handy melden, am Fernseher (UP!-Rechner) lesen, kopieren und abhaken. */

import { useEffect, useState } from 'react';
import { REPORT_KINDS, type GameManifest, type Lang, type Report, type ReportKind, type RoomSnapshot, type Translate } from '@up/sdk';
import { LOCAL_TV, net, useNet } from '../net';
import { copyText } from '../ui/copy';
import { gameName } from './GameLibrary';
import { optionsSummary } from './GameOptions';
import { ConfirmButton } from './SettingsParts';

/* ---------------- Fehler auf diesem Handy ---------------- */

const errors: string[] = [];
function keep(text: string) {
  errors.push(text.slice(0, 300));
  if (errors.length > 3) errors.shift();
}
window.addEventListener('error', (e) => keep(`${e.message} (${e.filename?.split('/').pop() ?? ''}:${e.lineno})`));
window.addEventListener('unhandledrejection', (e) => keep(String((e.reason as Error)?.message ?? e.reason)));

/* ---------------- Handy ---------------- */

const FlagIcon = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 21V4M5 5h11l-2 4 2 4H5" /></svg>
);

/** Fähnchen ohne Text, für alle: in der Lobby in der oberen Leiste, nach dem Spiel oben links (wo der VIP sonst das Spielmenü hat) */
export function ReportButton({ t, onOpen, corner }: { t: Translate; onOpen: () => void; corner?: boolean }) {
  const style: React.CSSProperties = corner
    ? { position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 6px)', left: 'calc(env(safe-area-inset-left, 0px) + 6px)', zIndex: 93, width: 44, height: 44 }
    : { width: 44, height: 44, flex: '0 1 44px', minWidth: 34 };
  return (
    <button type="button" aria-label={t('report.button')} title={t('report.button')} onClick={onOpen}
      style={{ ...style, padding: 0, border: 0, borderRadius: 14, background: 'rgba(28,23,56,.8)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <FlagIcon size={20} />
    </button>
  );
}

export function ReportSheet({ room, games, t, onClose }: { room: RoomSnapshot; games: GameManifest[]; t: Translate; onClose: () => void }) {
  // Beim Öffnen festhalten, worum es geht: Startet inzwischen ein neues Spiel, meldet man nicht versehentlich das
  const [gameId] = useState(room.gameId ?? room.lastGameId ?? null);
  const game = games.find((g) => g.id === gameId);
  const [general, setGeneral] = useState(!game);
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [text, setText] = useState('');
  const [state, setState] = useState<'edit' | 'sending' | 'done'>('edit');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (state !== 'done') return;
    const id = setTimeout(onClose, 1600);
    return () => clearTimeout(id);
  }, [state]);

  const submit = async () => {
    setState('sending');
    setError(null);
    const lost = net.lostAt ? (Date.now() - net.lostAt) / 1000 : null;
    const res = await net.request('report', { kind, text, general, gameId, screen: `${window.innerWidth}x${window.innerHeight}`, lostAgo: lost !== null && lost < 300 ? lost : null, errors });
    if (res.ok) return setState('done');
    setState('edit');
    setError(t(res.error === 'too_fast' ? 'report.tooFast' : 'report.failed'));
  };
  const chip = (on: boolean): React.CSSProperties => ({
    minHeight: 48, padding: '8px 16px', border: 0, borderRadius: 16, fontSize: 17, fontWeight: 700, background: on ? 'var(--yellow)' : 'var(--surface-2)', color: on ? 'var(--bg)' : 'var(--text)',
  });

  return (
    <div role="dialog" aria-modal="true" aria-label={t('report.button')} onClick={onClose} className="anim-fade"
      style={{ position: 'fixed', inset: 0, zIndex: 96, background: 'rgba(10,7,22,.88)', display: 'flex', padding: 16, overflowY: 'auto' }}>
      <div className="up-card anim-pop" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 400, margin: 'auto', display: 'flex', flexDirection: 'column', gap: 16, padding: 20 }}>
        {state === 'done' ? (
          <p role="status" className="display" style={{ padding: '28px 0', fontSize: 26, fontWeight: 800, textAlign: 'center' }}>{t('report.thanks')}</p>
        ) : (
          <>
            <h2 style={{ fontSize: 26, fontWeight: 800 }}>{t('report.title')}</h2>
            {game && (
              <div role="radiogroup" aria-label={t('report.about')} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button type="button" role="radio" aria-checked={!general} onClick={() => setGeneral(false)} style={chip(!general)}>{gameName(game, room.lang)}</button>
                <button type="button" role="radio" aria-checked={general} onClick={() => setGeneral(true)} style={chip(general)}>{t('report.general')}</button>
              </div>
            )}
            <div role="radiogroup" aria-label={t('report.title')} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {REPORT_KINDS.map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} style={chip(kind === k)}>{t(`report.kind.${k}`)}</button>
              ))}
            </div>
            <textarea className="up-input" value={text} maxLength={300} rows={3} aria-label={t('report.text')} placeholder={t('report.text')} onChange={(e) => setText(e.target.value)}
              style={{ resize: 'none', fontSize: 17, fontWeight: 500, lineHeight: 1.35, fontFamily: 'inherit' }} />
            {error && <p role="alert" className="up-error">{error}</p>}
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="up-btn ghost full" onClick={onClose}>{t('common.cancel')}</button>
              <button type="button" className="up-btn full" disabled={!kind || state === 'sending'} onClick={submit}>{t('report.send')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- Fernseher ---------------- */

const when = (at: number, lang: Lang) => new Date(at).toLocaleString(lang === 'de' ? 'de-DE' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Worum es geht: Name des Spiels oder „UP! allgemein“ */
function subject(r: Report, games: GameManifest[], lang: Lang, t: Translate) {
  if (!r.game) return t('report.general');
  const g = games.find((x) => x.id === r.game!.id);
  return g ? gameName(g, lang) : r.game.id;
}

/** Alles zu einer Meldung in Worten: für die Liste am Fernseher und zum Kopieren */
function details(r: Report, games: GameManifest[], lang: Lang, t: Translate): string[] {
  const g = r.game;
  const manifest = g && games.find((x) => x.id === g.id);
  const lines = [`UP! ${r.version}, ${t('report.d.players', { n: r.players })}${r.device ? `, ${r.device}` : ''}${r.screen ? `, ${r.screen}` : ''}`];
  if (g) {
    lines.push([
      g.version ? `${t('report.d.game')} ${g.version}` : '',
      t('report.d.inGame', { n: g.players }),
      g.round !== undefined ? t('report.d.round', { n: g.round }) : '',
      g.view ? t('report.d.view', { view: g.view }) : '',
      t('report.d.minutes', { n: g.minutes }),
      g.endedAgo !== null ? t('report.d.ended', { n: g.endedAgo }) : '',
    ].filter(Boolean).join(', '));
    const options = manifest ? optionsSummary(manifest, g.options, lang) : JSON.stringify(g.options);
    const time = g.timeFactor !== 1 ? t('report.d.time', { n: g.timeFactor }) : '';
    if (options || time) lines.push([options, time].filter(Boolean).join(' · '));
  }
  if (r.lostAgo !== undefined) lines.push(t('report.d.lost', { n: r.lostAgo }));
  for (const e of r.errors) lines.push(`${t('report.d.error')}: ${e}`);
  return lines;
}

/** Liste aller Meldungen, neueste zuerst */
export function ReportsDialog({ t, onClose }: { t: Translate; onClose: () => void }) {
  const s = useNet();
  const lang = s.room!.lang;
  const games = s.host!.games;
  const count = s.host!.reports ?? 0;
  const [list, setList] = useState<Report[] | null>(null);
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  useEffect(() => {
    let on = true;
    void net.request('reports:list').then((res) => { if (on) setList(res.ok ? res.reports : []); });
    return () => { on = false; };
  }, [count]);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(id);
  }, [copied]);
  const done = (ids: string[]) => net.send('reports:done', { ids });
  const copyAll = async () => {
    const text = [...list!].reverse().map((r, i) => [
      `${i + 1}. ${subject(r, games, lang, t)}: ${t(`report.kind.${r.kind}`)} (${r.name}${r.vip ? ', VIP' : ''}, ${when(r.at, lang)})`,
      ...(r.text ? [`„${r.text}“`] : []),
      ...details(r, games, lang, t),
    ].join('\n   ')).join('\n\n');
    setCopied(await copyText(`${t('report.button')} (${list!.length})\n\n${text}`) ? 'yes' : 'no');
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={t('report.button')} onClick={onClose}
      style={{ position: 'absolute', inset: 0, zIndex: 75, background: 'rgba(10,7,22,.82)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="anim-pop" onClick={(e) => e.stopPropagation()} style={{ width: 1000, height: 620, borderRadius: 30, background: 'var(--surface)', padding: '28px 34px 0', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <header style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 12 }}>
          <h2 style={{ flex: 1, fontSize: 34, lineHeight: 1.1 }}>{t('report.button')}</h2>
          {!!list?.length && <>
            <ConfirmButton label={t('report.doneAll')} sure={t('report.doneAllSure')} onConfirm={() => done(list.map((r) => r.id))} />
            <button type="button" className="up-set-btn" style={{ background: 'var(--yellow)', color: 'var(--bg)' }} onClick={copyAll}>{t(copied === 'yes' ? 'report.copied' : copied === 'no' ? 'report.copyFailed' : 'report.copyAll')}</button>
          </>}
          <button type="button" className="up-set-btn" onClick={onClose}>{t('settings.close')}</button>
        </header>
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', margin: '0 -10px', padding: '0 10px 24px' }}>
          {list?.length === 0 && <p className="muted" style={{ marginTop: 60, textAlign: 'center', fontSize: 20 }}>{t('report.none')}</p>}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {list?.map((r) => (
              <li key={r.id} style={{ flex: 'none', padding: '18px 22px', borderRadius: 22, background: 'var(--surface-2)', display: 'flex', alignItems: 'flex-start', gap: 18 }}>
                <div style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                  <h3 style={{ fontSize: 22, lineHeight: 1.2 }}>{subject(r, games, lang, t)}: {t(`report.kind.${r.kind}`)}</h3>
                  <p style={{ marginTop: 3, fontSize: 17, color: 'var(--muted)' }}>{r.name}{r.vip ? ' (VIP)' : ''}, {when(r.at, lang)}</p>
                  {r.text && <p style={{ marginTop: 8, fontSize: 20, lineHeight: 1.35 }}>„{r.text}“</p>}
                  <p style={{ marginTop: 8, fontSize: 15, lineHeight: 1.4, color: 'var(--muted)', whiteSpace: 'pre-line' }}>{details(r, games, lang, t).join('\n')}</p>
                </div>
                <button type="button" className="up-set-btn" style={{ background: 'var(--line)' }} onClick={() => done([r.id])}>{t('report.done')}</button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export const canReadReports = LOCAL_TV;
