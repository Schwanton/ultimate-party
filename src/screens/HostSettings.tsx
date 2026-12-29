/** Einstellungen am Fernseher: fünf Bereiche, links die Leiste, rechts immer nur der gewählte Bereich. */

import { useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { PackChoice, SoundLevels, Translate } from '@up/sdk';
import { LOCAL_TV, net, useNet, type HostData } from '../net';
import { useT } from '../i18n';
import { Avatar, Crown, sfx } from '../ui';
import { GameCover, gameName } from './GameLibrary';
import { GameManager } from './GameManager';
import { ExtraPackRows, FragenKatalog, PackView } from './Fragenpakete';
import { ConfirmButton, Icon, PartyRows, Row, SOUND_DEFAULTS, SoundSliders, Switch, partyChanged, resetParty } from './SettingsParts';
import { ReportsDialog, canReadReports } from './Melden';
import { DataRow, DataShareDialog } from './Spieldaten';
import { UpdateDialog, parseNote, useUpdateInfo, useUpdateOffer } from './Update';

const AREAS = ['party', 'players', 'sound', 'games', 'system'] as const;
type Area = (typeof AREAS)[number];
type HostGame = HostData['games'][number];

const keyMissing = (g: HostGame) => !!g.secrets?.some((x) => !g.secretsSet?.[x.id]);

/** Was in den Einstellungen wartet: Punkt am Zahnrad und in der Leiste */
function useAlerts(): Partial<Record<Area, { key: string; color: string }>> {
  const s = useNet();
  const { failed, needsRestart } = useUpdateInfo();
  const update = useUpdateOffer();
  const hidden = s.room?.settings.hiddenGames ?? [];
  const missing = s.host?.games.some((g) => !g.hidden && !hidden.includes(g.id) && keyMissing(g));
  return {
    games: missing ? { key: 'settings.keyMissing', color: 'var(--orange)' } : undefined,
    system: update ? { key: 'update.button', color: failed || needsRestart ? 'var(--orange)' : 'var(--green)' } : undefined,
  };
}

export function useSettingsAlert() {
  const a = useAlerts();
  return a.games ?? a.system;
}

export function HostSettings({ onClose }: { onClose: () => void }) {
  const s = useNet();
  const room = s.room!;
  const t = useT(room.lang);
  const [area, setArea] = useState<Area>('party');
  const [manager, setManager] = useState(false);
  const [news, setNews] = useState(false);
  const [reports, setReports] = useState(false);
  const [share, setShare] = useState(false);
  const update = useUpdateInfo();
  const alerts = useAlerts();
  const page = { t, onClose, title: t(`settings.${area}`) };

  return (
    <div role="dialog" aria-modal="true" aria-label={t('settings.title')} onClick={onClose}
      style={{ position: 'absolute', inset: 0, zIndex: 70, background: 'rgba(10,7,22,.82)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="anim-pop" onClick={(e) => e.stopPropagation()} style={{ width: 1200, height: 660, borderRadius: 30, overflow: 'hidden', display: 'flex', background: 'var(--surface)' }}>
        <nav aria-label={t('settings.areas')} style={{ width: 288, flex: 'none', padding: '30px 16px 24px', background: '#161130', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1 style={{ fontSize: 32, lineHeight: 1.1, padding: '0 14px', marginBottom: 18 }}>{t('settings.title')}</h1>
          {AREAS.map((a) => {
            const on = a === area;
            const alert = alerts[a];
            return (
              <button key={a} aria-current={on ? 'page' : undefined} onClick={() => setArea(a)}
                style={{ height: 60, padding: '0 16px', border: 0, borderRadius: 18, display: 'flex', alignItems: 'center', gap: 12, fontSize: 20, fontWeight: 700, textAlign: 'left', cursor: 'pointer', background: on ? 'var(--yellow)' : 'transparent', color: on ? 'var(--bg)' : '#fff' }}>
                <Icon name={a} size={26} />
                <span style={{ flex: 1, whiteSpace: 'nowrap' }}>{t(`settings.${a}`)}</span>
                {alert && <span role="img" aria-label={t(alert.key)} style={{ flex: 'none', width: 14, height: 14, borderRadius: '50%', background: alert.color, boxShadow: `0 0 0 3px ${on ? 'var(--bg)' : '#161130'}` }} />}
              </button>
            );
          })}
          <p style={{ margin: 'auto 14px 0', fontSize: 17, color: 'var(--muted)' }}>{t('settings.instant')}</p>
        </nav>
        {area === 'party' && <PartyPage {...page} />}
        {area === 'players' && <PlayersPage {...page} />}
        {area === 'sound' && <SoundPage {...page} />}
        {area === 'games' && <GamesPage {...page} onManage={() => setManager(true)} />}
        {area === 'system' && <SystemPage {...page} onNews={() => setNews(true)} onReports={() => setReports(true)} onShare={() => setShare(true)} />}
      </div>
      {news && update.u && update.offer && <div onClick={(e) => e.stopPropagation()}><UpdateDialog info={update} t={t} onClose={() => setNews(false)} /></div>}
      {reports && <div onClick={(e) => e.stopPropagation()}><ReportsDialog t={t} onClose={() => setReports(false)} /></div>}
      {share && <div onClick={(e) => e.stopPropagation()}><DataShareDialog t={t} onClose={() => setShare(false)} /></div>}
      {manager && <div onClick={(e) => e.stopPropagation()}><GameManager onClose={() => setManager(false)} /></div>}
    </div>
  );
}

interface PageProps { t: Translate; title: string; onClose: () => void }

function Page({ t, title, sub, action, onBack, onClose, children }: PageProps & { sub?: string; action?: ReactNode; onBack?: () => void; children: ReactNode }) {
  return (
    <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', padding: '26px 32px 0 36px' }}>
      <header style={{ flex: 'none', minHeight: 66, display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 14 }}>
        {onBack && <button aria-label={t('packs.back')} title={t('packs.back')} onClick={onBack} style={{ width: 52, height: 52, flex: 'none', border: 0, borderRadius: 16, background: 'var(--surface-2)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon name="left" /></button>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontSize: 34, lineHeight: 1.1 }}>{title}</h2>
          {sub && <p style={{ marginTop: 4, fontSize: 17, lineHeight: 1.3, color: 'var(--muted)' }}>{sub}</p>}
        </div>
        {action}
        <button aria-label={t('settings.close')} title={t('settings.close')} onClick={onClose}
          style={{ width: 52, height: 52, flex: 'none', border: 0, borderRadius: 16, background: '#fff', color: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon name="close" /></button>
      </header>
      {/* Etwas Rand rundum, damit der Fokus-Rahmen nicht abgeschnitten wird */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', margin: '0 -10px', padding: '0 10px 22px', display: 'flex', flexDirection: 'column' }}>{children}</div>
    </main>
  );
}

/* ---------------- Party ---------------- */

function PartyPage(p: PageProps) {
  const s = useNet();
  const room = s.room!;
  const games = s.host!.games;
  return (
    <Page {...p} action={<button className="up-set-btn" disabled={!partyChanged(room, games)} onClick={resetParty}>{p.t('settings.reset')}</button>}>
      <PartyRows room={room} games={games} t={p.t} />
    </Page>
  );
}

/* ---------------- Spieler ---------------- */

function PlayersPage(p: PageProps) {
  const room = useNet().room!;
  const { t } = p;
  const n = room.players.length;
  const small = { flex: '1 1 0', minWidth: 0, minHeight: 46, padding: '0 6px', fontSize: 16, background: 'var(--line)' };
  return (
    <Page {...p} sub={n ? t(n === 1 ? 'settings.playersSubOne' : 'settings.playersSub', { n }) : t('settings.playersNone')}>
      <div style={{ flex: '1 0 auto' }}>
        <ul style={{ listStyle: 'none', margin: 0, padding: '0 0 18px', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
          {room.players.map((x) => {
            const vip = x.id === room.vipId;
            return (
              <li key={x.id} style={{ padding: 16, borderRadius: 22, background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, opacity: x.connected || x.isBot ? 1 : 0.7 }}>
                  <Avatar player={x} size={58} flat />
                  <div style={{ minWidth: 0 }}>
                    <div className="display" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 17, color: vip ? 'var(--yellow)' : 'var(--muted)', fontWeight: vip ? 700 : 400 }}>
                      {vip && <Crown size={20} />}{vip ? t('settings.isVip') : x.isBot ? t('settings.bot') : t(x.connected ? 'settings.playing' : 'settings.away')}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {!vip && !x.isBot && x.connected && <button className="up-set-btn" style={small} onClick={() => net.send('vip', { playerId: x.id })}>{t('settings.makeVip')}</button>}
                  <ConfirmButton style={small} label={t('settings.kick')} sure={t('settings.kickSure')} onConfirm={() => net.send('kick', { playerId: x.id })} />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      <div style={{ borderTop: '2px solid var(--surface-2)' }}>
        <Row t={t} title={t('settings.bots')} help={t('settings.botsHelp')}>
          <Switch on={!!room.settings.bots || room.dev} disabled={room.dev} label={t('settings.bots')} onChange={(bots) => net.send('settings', { patch: { bots } })} />
        </Row>
      </div>
    </Page>
  );
}

/* ---------------- Ton ---------------- */

const setSound = (v: SoundLevels) => sfx.setVolumes(v.fx, v.music, v.voice);

function SoundPage(p: PageProps) {
  // Der Regler kann sich auch bewegen, weil der VIP am Handy etwas ändert
  const key = useSyncExternalStore(sfx.subscribe, () => `${sfx.fxVolume}|${sfx.musicVolume}|${sfx.voiceVolume}`);
  const [fx, music, voice] = key.split('|').map(Number);
  const changed = fx !== SOUND_DEFAULTS.fx || music !== SOUND_DEFAULTS.music || voice !== SOUND_DEFAULTS.voice;
  return (
    <Page {...p} sub={p.t('settings.soundSub')} action={<button className="up-set-btn" disabled={!changed} onClick={() => setSound(SOUND_DEFAULTS)}>{p.t('settings.reset')}</button>}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <SoundSliders value={{ fx, music, voice }} t={p.t} onChange={(v, moved) => { setSound(v); if (moved !== 'music') sfx.preview(moved); }} />
      </div>
    </Page>
  );
}

/* ---------------- Spiele & Fragen ---------------- */

function GamesPage({ onManage, ...p }: PageProps & { onManage: () => void }) {
  const s = useNet();
  const room = s.room!;
  const host = s.host!;
  const { t } = p;
  const lang = room.lang;
  const [openId, setOpenId] = useState<string | null>(null);
  const hidden = room.settings.hiddenGames ?? [];
  const disabled = room.settings.disabledPacks;
  const games = host.games.filter((g) => !g.hidden).sort((a, b) => gameName(a, lang).localeCompare(gameName(b, lang), lang));
  const visible = games.filter((g) => !hidden.includes(g.id)).length;
  const updates = host.spiele?.updates ?? 0;
  const [viewKey, setViewKey] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [catalog, setCatalog] = useState(false);
  const [error, setError] = useState('');
  const viewed = host.choices?.find((x) => x.key === viewKey);
  const viewedGame = viewed && games.find((g) => g.id === viewed.game);
  if (viewed && viewedGame) {
    return (
      <Page {...p} title={viewed.name} sub={t('packs.viewSub', { game: gameName(viewedGame, lang) })} onBack={() => { setViewKey(null); setShowAll(false); }}
        action={<button className="up-set-btn" aria-pressed={showAll} onClick={() => setShowAll((x) => !x)}><Icon name="eye" size={20} />{t(showAll ? 'packs.hideAll' : 'packs.showAll')}</button>}>
        <PackView pack={viewed} game={viewedGame} t={t} lang={lang} all={showAll} />
      </Page>
    );
  }
  if (catalog) {
    return <Page {...p} title={t('packs.catalog')} sub={t('packs.catalogSub')} onBack={() => setCatalog(false)}><FragenKatalog games={games} lang={lang} t={t} /></Page>;
  }
  return (
    <Page {...p} sub={t('settings.gamesSub')} action={(<>
      {!!host.fragen?.list.length && <button className="up-set-btn" style={{ background: 'var(--yellow)', color: 'var(--bg)' }} onClick={() => setCatalog(true)}><Icon name="download" size={20} />{t('packs.catalog')}</button>}
      <button className="up-set-btn" onClick={onManage}>{t('spiele.manage')}{updates > 0 && <span style={{ color: 'var(--green)' }}>{updates}</span>}</button>
    </>)}>
      {error && <p role="alert" className="up-error" style={{ marginBottom: 10 }}>{error}</p>}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {games.map((g) => {
          const name = gameName(g, lang);
          const off = hidden.includes(g.id);
          const packs = host.packs.filter((x) => x.game === g.id && x.lang === lang);
          // Schalter erst ab zwei Paketen: Ein einzelnes lässt sich nicht sinnvoll abschalten
          const showPacks = packs.length > 1 || packs.some((x) => x.error);
          const usable = packs.filter((x) => !x.error);
          const chosen = usable.filter((x) => !disabled.includes(x.key));
          const packsOn = chosen.length ? chosen : usable; // alle aus = alle an (wie im Server)
          const setPack = (key: string, on: boolean) => {
            const off = usable.filter((x) => (x.key === key ? !on : !packsOn.includes(x))).map((x) => x.key);
            net.send('settings', { patch: { disabledPacks: [...disabled.filter((k) => !usable.some((x) => x.key === k)), ...off] } });
          };
          const deck = host.decks?.find((d) => d.game === g.id);
          const missing = keyMissing(g);
          const choices: PackChoice[] = (host.choices ?? []).filter((x) => x.game === g.id);
          const canOpen = choices.length > 0 || showPacks || !!deck || !!g.secrets?.length;
          const open = canOpen && openId === g.id;
          const status = off ? t('settings.hidden') : choices.length ? t('packs.packs', { n: choices.length }) : deck ? t(deck.left === deck.total ? 'settings.deckFresh' : 'settings.deckLeft', { left: deck.left, total: deck.total }) : '';
          const head = (
            <>
              <span style={{ position: 'relative', flex: 'none', width: 96, height: 54, borderRadius: 12, overflow: 'hidden', filter: off ? 'grayscale(1) brightness(.55)' : undefined }}><GameCover g={g} lang={lang} letterSize={48} /></span>
              <b style={{ flex: 1, minWidth: 0, fontSize: 21, color: off ? 'var(--muted)' : undefined, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</b>
              {missing && !off && <span style={{ flex: 'none', padding: '6px 14px', borderRadius: 14, background: 'var(--orange)', color: 'var(--bg)', fontSize: 16, fontWeight: 700 }}>{t('settings.keyMissing')}</span>}
              {deck && !off && !choices.length && <span aria-hidden="true" style={{ flex: 'none', width: 84, height: 10, borderRadius: 5, background: 'var(--bg)', overflow: 'hidden' }}><span style={{ display: 'block', height: 10, borderRadius: 5, width: `${deck.total ? (deck.left / deck.total) * 100 : 0}%`, background: 'var(--yellow)' }} /></span>}
              <span style={{ flex: 'none', minWidth: status ? 162 : 0, fontSize: 17, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{status}</span>
              <span style={{ width: 26, flex: 'none', display: 'flex' }}>{canOpen && <Icon name="down" size={26} flip={open} />}</span>
            </>
          );
          const headStyle = { flex: 1, minWidth: 0, height: 74, padding: '0 12px 0 10px', border: 0, background: 'transparent', color: '#fff', display: 'flex', alignItems: 'center', gap: 16, textAlign: 'left' } as const;
          return (
            <li key={g.id} style={{ flex: 'none', borderRadius: 20, background: 'var(--surface-2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', paddingRight: 16 }}>
                {canOpen ? <button aria-expanded={open} onClick={() => setOpenId(open ? null : g.id)} style={{ ...headStyle, cursor: 'pointer' }}>{head}</button> : <div style={headStyle}>{head}</div>}
                <Switch on={!off} label={t('settings.showGame', { name })} disabled={!off && visible <= 1} onChange={(show) => net.send('game:hide', { gameId: g.id, hide: !show })} />
              </div>
              {open && (
                <div style={{ padding: '4px 16px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {showPacks && (
                    <div role="group" aria-label={t('settings.packs')} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
                      {packs.map((x) => (
                        <div key={x.key} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 14px 10px 18px', borderRadius: 16, background: 'var(--surface)' }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 19, fontWeight: 700 }}>{x.name}</div>
                            <div style={{ fontSize: 16, color: x.error ? 'var(--orange)' : 'var(--muted)' }}>{x.error ?? t('settings.packCount', { n: x.count })}</div>
                          </div>
                          <Switch on={packsOn.includes(x)} disabled={!!x.error || (packsOn.length === 1 && packsOn[0] === x)} label={x.name}
                            onChange={(on) => setPack(x.key, on)} />
                        </div>
                      ))}
                    </div>
                  )}
                  <ExtraPackRows packs={choices} t={t} onError={setError} onView={(x) => setViewKey(x.key)} />
                  {deck && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
                      <p style={{ fontSize: 17, color: 'var(--muted)' }}>{deck.left === deck.total ? t('settings.deckHelpFresh') : t('settings.deckHelp', { n: deck.total - deck.left })}</p>
                      <button className="up-set-btn" style={{ background: 'var(--line)' }} disabled={deck.left === deck.total} onClick={() => net.send('deck:reset', { gameId: g.id })}><Icon name="shuffle" size={20} />{t('settings.deckShuffle')}</button>
                    </div>
                  )}
                  {g.secrets?.map((sec) => (
                    <SecretField key={sec.id} gameId={g.id} id={sec.id} isSet={!!g.secretsSet?.[sec.id]} t={t}
                      label={sec.label[lang] ?? sec.label.en} help={sec.help?.[lang] ?? sec.help?.en} url={sec.url} />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

function SecretField({ gameId, id, isSet, label, help, url, t }: { gameId: string; id: string; isSet: boolean; label: string; help?: string; url?: string; t: Translate }) {
  const [value, setValue] = useState('');
  const [saved, setSaved] = useState(false);
  const save = async (v: string) => {
    const res = await net.request('secret', { gameId, id, value: v });
    if (!res.ok) return;
    setValue('');
    setSaved(!!v);
  };
  return (
    <div style={{ padding: '16px 18px', borderRadius: 16, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <b style={{ fontSize: 19 }}>{label} <span style={{ color: isSet ? 'var(--green)' : 'var(--orange)' }}>{isSet ? `✓ ${t('settings.secretSet')}` : t('settings.secretMissing')}</span></b>
      {help && <p style={{ fontSize: 16, lineHeight: 1.35, color: 'var(--muted)' }}>{help} {url && <a href={url} target="_blank" rel="noreferrer" style={{ color: 'var(--yellow)' }}>{t('settings.howTo')}</a>}</p>}
      {!LOCAL_TV ? <p style={{ fontSize: 16, color: 'var(--muted)' }}>{t('settings.secretLocalOnly')}</p> : (
        <div style={{ display: 'flex', gap: 12 }}>
          <input className="up-input" type="password" autoComplete="off" aria-label={label} placeholder={isSet ? '••••••••' : label} value={value} onChange={(e) => { setValue(e.target.value); setSaved(false); }} style={{ flex: 1, minWidth: 0, fontSize: 17, minHeight: 52 }} />
          <button className="up-set-btn" style={value.trim() ? { background: 'var(--yellow)', color: 'var(--bg)' } : undefined} disabled={!value.trim()} onClick={() => save(value)}>{saved ? '✓' : t('settings.save')}</button>
          {isSet && <button className="up-set-btn" onClick={() => save('')}>{t('settings.remove')}</button>}
        </div>
      )}
    </div>
  );
}

/* ---------------- System ---------------- */

function SystemPage({ onNews, onReports, onShare, ...p }: PageProps & { onNews: () => void; onReports: () => void; onShare: () => void }) {
  const { t } = p;
  const info = useUpdateInfo();
  const { u, offer, failed, needsRestart, upBusy } = info;
  const s = info.s;
  const reports = s.host?.reports ?? 0;
  if (!u) return <Page {...p}>{null}</Page>;
  const upNew = u.state === 'available';
  const status = u.checking ? t('update.checking') : failed ? `${t('update.failed')}: ${u.error ?? ''}` : needsRestart ? t('update.restartManually') : u.checkFailed ? t('update.offline') : u.checkedAt ? t('update.upToDate') : '';
  const dark = { minHeight: 56, fontSize: 19 };
  return (
    <Page {...p} action={<button className="up-set-btn" disabled={u.checking || upBusy} onClick={() => net.send('update:check')}>{t(u.checking ? 'update.checking' : 'update.check')}</button>}>
      {offer ? (
        <section style={{ flex: 'none', padding: '24px 28px', borderRadius: 24, background: 'var(--green)', color: 'var(--bg)', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: 30, lineHeight: 1.1 }}>{upNew ? t('settings.updateTo', { version: u.latest ?? '' }) : t('settings.updateGames')}</h3>
            <p style={{ marginTop: 7, fontSize: 18, lineHeight: 1.3, fontWeight: 500 }}>{LOCAL_TV ? t('settings.updateHave', { version: u.current }) : t('update.localOnly')}</p>
          </div>
          <button className="up-set-btn" style={{ ...dark, background: 'transparent', color: 'var(--bg)', boxShadow: 'inset 0 0 0 3px var(--bg)' }} onClick={onNews}>{t('update.whatsNew')}</button>
          {LOCAL_TV && <button className="up-set-btn" style={{ ...dark, background: 'var(--bg)' }} disabled={upBusy} onClick={() => net.send('update:all')}>{t('update.stepInstall')}</button>}
        </section>
      ) : (
        <section style={{ flex: 'none', padding: '22px 28px', borderRadius: 24, background: 'var(--surface-2)' }}>
          <h3 style={{ fontSize: 28, lineHeight: 1.1 }}>{t('update.version', { version: u.current })}</h3>
          {status && <p role="status" style={{ marginTop: 6, fontSize: 18, color: failed || needsRestart || u.checkFailed ? 'var(--orange)' : 'var(--muted)' }}>{status}</p>}
        </section>
      )}
      {!!u.recent?.length && (
        <>
          <h3 style={{ flex: 'none', margin: '24px 0 6px', fontSize: 23 }}>{t('settings.recent')}</h3>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {u.recent.map((r) => {
              const n = parseNote(r.notes[0], s.host?.games ?? []);
              const name = n.game ? gameName(n.game, s.room!.lang) : '';
              const title = n.title && name && name !== n.title ? `${name}: ${n.title}` : n.title || n.text;
              const line = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const;
              return (
                <li key={r.version} style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '11px 0' }}>
                  <b className="display" style={{ flex: 'none', width: 74, fontSize: 19, color: 'var(--muted)' }}>{r.version}</b>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ ...line, fontSize: 19, fontWeight: 700 }}>{title}</div>
                    {n.title && n.text && <div style={{ ...line, marginTop: 2, fontSize: 16, color: 'var(--muted)' }}>{n.text}</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div style={{ marginTop: 'auto', borderTop: '2px solid var(--surface-2)' }}>
        <Row t={t} title={t('report.button')} help={canReadReports ? t(reports === 0 ? 'report.none' : reports === 1 ? 'report.countOne' : 'report.count', { n: reports }) : t('report.localOnly')}>
          {canReadReports && <button type="button" className="up-set-btn" disabled={!reports} onClick={onReports}>{t('report.show')}</button>}
        </Row>
        <DataRow t={t} onShare={onShare} />
        <Row t={t} title={t('settings.resetAll')} help={t('settings.resetAllHelp')}>
          <ConfirmButton label={t('settings.reset')} sure={t('settings.resetSure')} done={t('settings.resetDone')} onConfirm={() => { net.send('settings:reset'); setSound(SOUND_DEFAULTS); }} />
        </Row>
      </div>
    </Page>
  );
}
