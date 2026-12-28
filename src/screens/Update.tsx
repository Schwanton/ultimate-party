import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { GameManifest, Translate } from '@up/sdk';
import { LOCAL_TV, net, useNet } from '../net';
import { useT } from '../i18n';
import { GameCover } from './GameLibrary';

/** Wartet nach einem Neustart, bis der Server wieder antwortet (neue Start-Kennung), und lädt dann die Seite neu */
export function useReloadAfterRestart(restarting: boolean, boot: string | undefined) {
  useEffect(() => {
    if (!restarting) return;
    const id = setInterval(async () => {
      try {
        const info = await (await fetch('/api/info', { cache: 'no-store' })).json();
        if (info.boot && info.boot !== boot) location.reload();
      } catch { /* Server startet noch */ }
    }, 1500);
    return () => clearInterval(id);
  }, [restarting, boot]);
}

/** Was gerade ansteht: UP!-Update und Updates für installierte Spiele */
export function useUpdateInfo() {
  const s = useNet();
  const u = s.host?.update;
  const sp = s.host?.spiele;
  const gameUpdates = sp?.installed.filter((g) => !g.git && g.update?.latest && !g.update.needsNewerUp && g.update.latest !== g.version && g.update.latest !== g.failedVersion) ?? [];
  const gameBusy = sp?.busy && sp.busy.id !== '*' && sp.busy.step !== 'checking' && sp.installed.some((g) => g.id === sp.busy!.id) ? sp.busy : undefined;
  const restarting = u?.state === 'restarting' || sp?.busy?.step === 'restarting';
  const upBusy = u?.state === 'downloading' || u?.state === 'installing' || u?.state === 'restarting';
  const needsRestart = (u?.state === 'manual' && u.error === 'restart') || !!sp?.restartNeeded;
  const failed = u?.state === 'error';
  return { s, u, sp, gameUpdates, gameBusy, restarting, upBusy, needsRestart, failed, offer: u?.state === 'available' || (sp?.updates ?? 0) > 0 };
}

/** Steht der Update-Knopf gerade in der Kopfzeile? */
export function useUpdateOffer() {
  const i = useUpdateInfo();
  return i.offer || i.failed || i.needsRestart || i.upBusy || !!i.gameBusy;
}

const DownloadIcon = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
    <path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M5 21h14" />
  </svg>
);

const Spinner = ({ size = 22 }: { size?: number }) => (
  <span aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', border: '4px solid rgba(75,227,161,.25)', borderTopColor: 'var(--green)', animation: 'upSpin 1s linear infinite', flex: 'none' }} />
);

/**
 * Update-Hinweis in der Kopfzeile der TV-Lobby: ein kleiner Knopf, der nichts verdeckt.
 * Erst ein Klick öffnet das Fenster „Was ist neu?“; während der Installation zeigt es den Fortschritt.
 */
export function UpdateButton({ compact }: { compact?: boolean }) {
  const info = useUpdateInfo();
  const { s, u, gameBusy, restarting, upBusy, needsRestart, failed } = info;
  const t = useT(s.room?.lang ?? 'de');
  const show = useUpdateOffer();
  const [open, setOpen] = useState(false);
  useReloadAfterRestart(restarting, s.host?.boot);
  if (!u) return null;
  const attention = failed || needsRestart;
  return (
    <>
      <UpdateToast />
      {show && (
        <button className="up-btn small" aria-label={t('update.whatsNew')} title={t('update.whatsNew')} onClick={() => setOpen(true)}
          style={{ height: 52, minWidth: 52, whiteSpace: 'nowrap', gap: 8, borderRadius: 16, background: 'var(--surface)', color: attention ? 'var(--orange)' : 'var(--green)', boxShadow: `0 0 0 2px ${attention ? 'var(--orange)' : 'var(--green)'}`, animation: 'upTick 1.2s ease-in-out 3' }}>
          {upBusy || gameBusy ? <Spinner /> : <DownloadIcon />}{!compact && t('update.button')}
        </button>
      )}
      {(open && show || upBusy || u.state === 'manual') && <UpdateDialog info={info} t={t} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Kurze Rückmeldung oben in der Mitte: Update fertig (verschwindet von selbst) oder etwas ging schief (zum Schließen) */
function UpdateToast() {
  const { s, u, sp } = useUpdateInfo();
  const t = useT(s.room?.lang ?? 'de');
  const [done, setDone] = useState(false);
  const current = u?.current;
  useEffect(() => {
    if (!current) return;
    try {
      const before = localStorage.getItem('up:version');
      localStorage.setItem('up:version', current);
      if (before && before !== current) setDone(true);
    } catch { /* egal */ }
  }, [current]);
  const msg = sp?.message && ['spiele.msg.updated', 'spiele.msg.rolledBack', 'spiele.msg.updateFailed'].includes(sp.message.key) ? sp.message : undefined;
  const good = msg ? msg.kind === 'ok' : done;
  const at = msg?.at;
  useEffect(() => {
    if (!good) return;
    const id = setTimeout(() => (at ? net.send('spiele:dismiss') : setDone(false)), 8000);
    return () => clearTimeout(id);
  }, [good, at]);
  if (!msg && !done) return null;
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 176, zIndex: 65, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div role="status" className="anim-up" style={{ pointerEvents: 'auto', maxWidth: 800, display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px 12px 20px', borderRadius: 20, background: 'var(--surface)', boxShadow: `0 0 0 2px ${good ? 'var(--green)' : 'var(--orange)'}, 0 12px 30px rgba(0,0,0,.5)`, fontSize: 18, fontWeight: 700 }}>
        <span aria-hidden="true" style={{ color: good ? 'var(--green)' : 'var(--orange)', fontSize: 22, fontWeight: 800 }}>{good ? '✓' : '!'}</span>
        <span style={{ paddingRight: 6 }}>{msg ? t(msg.key, msg.vars) : t('update.done', { version: current ?? '' })}</span>
        {!good && <button className="up-btn ghost small" onClick={() => net.send('spiele:dismiss')}>{t('settings.close')}</button>}
      </div>
    </div>
  );
}

/* ---------------- Fenster „Was ist neu?“ ---------------- */

export interface Note { game?: GameManifest; title: string; text: string }

/** „**Mic Drop: neuer Fragenkatalog.** 160 neue …“ → Spiel, Überschrift und Text */
export function parseNote(raw: string, games: GameManifest[]): Note {
  const plain = (x: string) => x.replace(/\*\*|`/g, '').trim();
  const m = /^\*\*(.+?)\*\*\s*(.*)$/.exec(raw);
  if (!m) return { title: '', text: plain(raw) };
  let title = plain(m[1]).replace(/[:.]$/, '');
  const text = plain(m[2]).replace(/^[:–]\s*/, '');
  let game: GameManifest | undefined;
  for (const g of games) {
    const name = Object.values(g.name).find((n) => title === n || title.startsWith(`${n}:`));
    if (!name) continue;
    game = g;
    const rest = title.slice(name.length + 1).trim();
    title = rest ? rest[0].toUpperCase() + rest.slice(1) : name;
    break;
  }
  return { game, title, text: text ? text[0].toUpperCase() + text.slice(1) : '' };
}

function NoteRow({ game, label, title, text, lang }: { game?: GameManifest; label?: string; title: string; text?: string; lang: string }) {
  return (
    <li style={{ display: 'flex', gap: 18, alignItems: 'flex-start' }}>
      <span aria-hidden="true" style={{ position: 'relative', width: 96, height: 60, flex: 'none', borderRadius: 12, overflow: 'hidden', background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {game ? <GameCover g={game} lang={lang} letterSize={60} /> : <span className="up-logo" style={{ fontSize: 24 }}>UP<span>!</span></span>}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        {label && <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--muted)' }}>{label}</div>}
        {title && <h3 style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.2 }}>{title}</h3>}
        {text && <p style={{ fontSize: 17, lineHeight: 1.4, marginTop: 3, color: title ? 'var(--muted)' : undefined }}>{text}</p>}
      </div>
    </li>
  );
}

const listStyle = { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 20 } as const;

/** Ältere, übersprungene Version: eine Zeile mit den Überschriften, aufklappbar */
function OlderVersion({ version, notes, lang, t }: { version: string; notes: Note[]; lang: string; t: Translate }) {
  const [open, setOpen] = useState(false);
  const titles = notes.map((n) => (n.game && n.title !== n.game.name[lang] ? `${n.game.name[lang] ?? n.game.name.en}: ${n.title}` : n.title)).filter(Boolean);
  return (
    <div style={{ background: 'var(--surface-2)', borderRadius: 16 }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        style={{ width: '100%', minHeight: 52, display: 'flex', alignItems: 'center', gap: 14, padding: '10px 16px', border: 0, background: 'transparent', color: 'var(--text)', textAlign: 'left', cursor: 'pointer' }}>
        <b className="display" style={{ fontSize: 17, width: 64, flex: 'none' }}>{version}</b>
        <span style={{ flex: 1, minWidth: 0, fontSize: 16, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{!open && titles[0]}</span>
        {!open && notes.length > 1 && <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{t('update.more', { n: notes.length - 1 })}</span>}
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', transform: open ? 'rotate(180deg)' : undefined }}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && <ul style={{ ...listStyle, padding: '6px 16px 18px' }}>{notes.map((n, i) => <NoteRow key={i} game={n.game} title={n.title} text={n.text} lang={lang} label={labelOf(n, lang)} />)}</ul>}
    </div>
  );
}

const labelOf = (n: Note, lang: string) => {
  const name = n.game?.name[lang] ?? n.game?.name.en;
  return name && name !== n.title ? name : undefined;
};

export function UpdateDialog({ info, t, onClose }: { info: ReturnType<typeof useUpdateInfo>; t: Translate; onClose: () => void }) {
  const { s, gameUpdates, gameBusy, restarting, upBusy, needsRestart, failed, offer } = info;
  const u = info.u!;
  const lang = s.room?.lang ?? 'de';
  const games = s.host?.games ?? [];
  const busy = upBusy || restarting || !!gameBusy;
  useEffect(() => {
    // Escape schließt nur dieses Fenster, statt die Einstellungen zu öffnen
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (!busy) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [busy, onClose]);

  const frame = (width: number, label: string, children: ReactNode) => (
    <div role="dialog" aria-modal="true" aria-label={label} onClick={() => !busy && onClose()}
      style={{ position: 'absolute', inset: 0, zIndex: 90, background: 'rgba(10,7,22,.82)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="up-card anim-pop" onClick={(e) => e.stopPropagation()} style={{ width, maxHeight: 640, padding: 0, borderRadius: 28, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>{children}</div>
    </div>
  );

  if (busy) {
    const step = restarting ? 2 : u.state === 'installing' || gameBusy?.step === 'installing' ? 1 : 0;
    const name = gameBusy && (info.sp?.installed.find((g) => g.id === gameBusy.id)?.name?.[lang] ?? gameBusy.id);
    return frame(680, t('update.running'), (
      <div role="status" style={{ padding: '40px 44px', display: 'flex', flexDirection: 'column', gap: 30 }}>
        <div>
          <h2 style={{ fontSize: 34 }}>{name ? t('update.gamesUpdating', { name }) : t('update.running')}</h2>
          <p className="muted" style={{ fontSize: 18, marginTop: 8 }}>{t('update.wait')}</p>
        </div>
        <ol style={{ ...listStyle, gap: 16 }}>
          {['update.stepDownload', 'update.stepInstall', 'update.stepRestart'].map((k, i) => (
            <li key={k} style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 22, fontWeight: 700, color: i > step ? 'var(--faint)' : 'var(--text)' }}>
              {i === step ? <Spinner size={30} /> : (
                <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: '50%', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800, color: '#110D24', background: i < step ? 'var(--green)' : 'var(--surface-2)' }}>{i < step ? '✓' : ''}</span>
              )}
              {t(k)}
            </li>
          ))}
        </ol>
      </div>
    ));
  }

  if (failed || needsRestart) {
    const title = failed ? t('update.failed') : t(u.state === 'manual' ? 'update.restartManually' : 'spiele.restartNeeded');
    return frame(680, title, (
      <div style={{ padding: '36px 44px', display: 'flex', flexDirection: 'column', gap: 26 }}>
        <div>
          <h2 style={{ fontSize: 30, color: 'var(--orange)' }}>{title}</h2>
          <p style={{ fontSize: 19, lineHeight: 1.4, marginTop: 10 }}>{failed ? u.error : t('update.restartHint')}</p>
        </div>
        {failed && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 14 }}>
            <button className="up-btn ghost" onClick={onClose}>{t('update.later')}</button>
            {/* Erst neu suchen: Das setzt den Fehler zurück und bietet das Update wieder an */}
            <button className="up-btn" disabled={u.checking} onClick={() => net.send('update:check')}>{t(u.checking ? 'update.checking' : 'update.retry')}</button>
          </div>
        )}
      </div>
    ));
  }

  if (!offer) return null;
  const upAvailable = u.state === 'available';
  const versions = upAvailable ? (u.changes ?? []).map((c) => ({ version: c.version, notes: c.notes.map((n) => parseNote(n, games)) })) : [];
  const [newest, ...older] = versions;
  return frame(940, t('update.whatsNew'), (
    <>
      <div style={{ padding: '30px 40px 20px' }}>
        <h2 style={{ fontSize: 36 }}>{t('update.whatsNew')}</h2>
        {upAvailable && <p className="muted" style={{ fontSize: 18, marginTop: 4 }}>{t('update.fromTo', { to: u.latest ?? '', from: u.current })}</p>}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '4px 40px 26px', display: 'flex', flexDirection: 'column', gap: 28 }}>
        {newest && <ul style={listStyle}>{newest.notes.map((n, i) => <NoteRow key={i} game={n.game} title={n.title} text={n.text} lang={lang} label={labelOf(n, lang)} />)}</ul>}
        {gameUpdates.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {upAvailable && <h3 style={{ fontSize: 20, fontWeight: 800 }}>{t('update.forGames')}</h3>}
            <ul style={listStyle}>
              {gameUpdates.map((g) => (
                <NoteRow key={g.id} game={games.find((x) => x.id === g.id)} title={g.name?.[lang] ?? g.id} lang={lang}
                  label={`${g.version} → ${g.update!.latest}`} text={(g.update!.notes ?? []).map((n) => { const x = parseNote(n, []); return [x.title, x.text].filter(Boolean).join(': '); }).join('. ')} />
              ))}
            </ul>
          </section>
        )}
        {older.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={{ fontSize: 20, fontWeight: 800 }}>{t('update.alsoNew')}</h3>
            {older.map((v) => <OlderVersion key={v.version} version={v.version} notes={v.notes} lang={lang} t={t} />)}
          </section>
        )}
      </div>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 14, padding: '18px 40px 24px', background: 'var(--surface-2)' }}>
        <p style={{ flex: 1, fontSize: 16, lineHeight: 1.35, color: 'var(--muted)' }}>{t(LOCAL_TV ? 'update.restartNote' : 'update.localOnly')}</p>
        <button className="up-btn ghost" style={{ background: 'var(--line)' }} onClick={onClose}>{t('update.later')}</button>
        {LOCAL_TV && <button className="up-btn" onClick={() => net.send('update:all')}>{t('update.install')}</button>}
      </div>
    </>
  ));
}
