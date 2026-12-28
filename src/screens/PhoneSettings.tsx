/** Einstellungen am Handy des VIP: Party, Spieler und Ton des Fernsehers. Alles andere gibt es nur am TV. */

import { useEffect, useRef, useState } from 'react';
import type { SoundLevels } from '@up/sdk';
import { net, useNet } from '../net';
import { useT } from '../i18n';
import { Avatar, Crown } from '../ui';
import { Icon, PartyRows, SOUND_DEFAULTS, SoundSliders, partyChanged, resetParty } from './SettingsParts';
import { listGames } from './PhoneLobby';

const AREAS = ['party', 'players', 'sound'] as const;

export function PhoneSettings({ onClose }: { onClose: () => void }) {
  const room = useNet().room!;
  const t = useT(room.lang);
  const [area, setArea] = useState<(typeof AREAS)[number]>('party');
  const games = listGames(room.dev);
  return (
    <>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 style={{ fontSize: 30, lineHeight: 1.1 }}>{t('settings.title')}</h1>
        <button aria-label={t('settings.close')} onClick={onClose} style={{ width: 48, height: 48, border: 0, borderRadius: 16, background: '#fff', color: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={22} /></button>
      </header>
      <nav aria-label={t('settings.areas')} style={{ display: 'flex', gap: 2, padding: 5, borderRadius: 18, background: 'var(--surface)' }}>
        {AREAS.map((a) => (
          <button key={a} aria-current={a === area ? 'page' : undefined} onClick={() => setArea(a)} className="display"
            style={{ flex: 1, height: 46, border: 0, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, fontSize: 16, fontWeight: 800, background: a === area ? 'var(--yellow)' : 'transparent', color: a === area ? 'var(--bg)' : '#fff' }}>
            <Icon name={a} size={19} />{t(`settings.${a}`)}
          </button>
        ))}
      </nav>
      <main style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {area === 'party' && (
          <>
            <PartyRows room={room} games={games} t={t} />
            <button className="up-set-btn" style={{ minHeight: 52 }} disabled={!partyChanged(room, games)} onClick={resetParty}>{t('settings.reset')}</button>
          </>
        )}
        {area === 'players' && <Players />}
        {area === 'sound' && <TvSound />}
      </main>
    </>
  );
}

function Players() {
  const s = useNet();
  const room = s.room!;
  const t = useT(room.lang);
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <>
      {room.players.map((p) => {
        const mine = p.id === s.me!.id;
        const open = openId === p.id && !mine;
        const row = (
          <>
            <Avatar player={p} size={46} flat />
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 19, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b>
              <span style={{ fontSize: 15, color: mine ? 'var(--yellow)' : 'var(--muted)' }}>{mine ? t('lobby.youAreVip') : p.isBot ? t('settings.bot') : t(p.connected ? 'settings.playing' : 'settings.away')}</span>
            </span>
            {mine ? <Crown size={28} /> : <span style={{ color: 'var(--muted)', display: 'flex' }}><Icon name="down" flip={open} /></span>}
          </>
        );
        const style = { width: '100%', minHeight: 72, padding: '12px 14px', border: 0, background: 'transparent', color: '#fff', display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left' } as const;
        return (
          <section key={p.id} style={{ borderRadius: 20, background: 'var(--surface)' }}>
            {mine ? <div style={style}>{row}</div> : <button aria-expanded={open} onClick={() => setOpenId(open ? null : p.id)} style={style}>{row}</button>}
            {open && (
              <div style={{ display: 'flex', gap: 8, padding: '0 14px 14px' }}>
                {!p.isBot && p.connected && <button className="up-set-btn" style={{ flex: 1.3, padding: 0, fontSize: 16 }} onClick={() => net.send('vip', { playerId: p.id })}>{t('settings.makeVipLong')}</button>}
                <button className="up-set-btn" style={{ flex: 1, padding: 0, fontSize: 16 }} onClick={() => net.send('kick', { playerId: p.id })}>{t('settings.kick')}</button>
              </div>
            )}
          </section>
        );
      })}
      {room.players.length > 1 && <p className="muted" style={{ fontSize: 16, padding: '4px 6px' }}>{t('settings.tapPlayer')}</p>}
    </>
  );
}

/** Regler für den Fernseher: Beim Ziehen gilt der eigene Wert, sonst der gemeldete */
function TvSound() {
  const room = useNet().room!;
  const t = useT(room.lang);
  const [local, setLocal] = useState<SoundLevels | null>(null);
  const sending = useRef<{ timer?: ReturnType<typeof setTimeout>; next?: SoundLevels }>({});
  const release = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = () => {
    const q = sending.current;
    if (q.next) net.send('sound', { sound: q.next });
    q.next = undefined;
    q.timer = undefined;
  };
  useEffect(() => () => { clearTimeout(sending.current.timer); clearTimeout(release.current); flush(); }, []);
  if (!room.sound) return <p className="muted" style={{ fontSize: 17, padding: 6 }}>{t('settings.soundNoTv')}</p>;
  const change = (next: SoundLevels) => {
    setLocal(next);
    sending.current.next = next;
    sending.current.timer ??= setTimeout(flush, 120);
    clearTimeout(release.current);
    release.current = setTimeout(() => setLocal(null), 1200);
  };
  const value = local ?? room.sound;
  return (
    <>
      <SoundSliders compact value={value} t={t} onChange={change} />
      <button className="up-set-btn" style={{ minHeight: 52 }} disabled={(['fx', 'music', 'voice'] as const).every((k) => value[k] === SOUND_DEFAULTS[k])} onClick={() => change(SOUND_DEFAULTS)}>{t('settings.reset')}</button>
      <p className="muted" style={{ fontSize: 16, lineHeight: 1.35, padding: '4px 6px' }}>{t('settings.soundPhone')}</p>
    </>
  );
}
