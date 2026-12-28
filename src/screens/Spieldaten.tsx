/** Spieldaten: Frage nach dem Spiel am Handy (Bewertung oder Grund für den Abbruch), Schalter am UP!-Rechner, Ruckler melden. */

import { useEffect, useState } from 'react';
import { ABORT_REASONS, type GameManifest, type PlayerInfo, type RoomSnapshot, type Translate } from '@up/sdk';
import { LOCAL_TV, net, useNet } from '../net';
import { gameName } from './GameLibrary';
import { ConfirmButton, Row, Switch } from './SettingsParts';

/* ---------------- Handy ---------------- */

export function FeedbackCard({ room, me, games, t }: { room: RoomSnapshot; me: PlayerInfo; games: GameManifest[]; t: Translate }) {
  const f = room.feedback;
  const open = !!f?.ask.includes(me.id);
  // Nach dem Antippen kurz danken, dann verschwindet die Karte
  const [thanks, setThanks] = useState(false);
  useEffect(() => {
    if (!thanks) return;
    const id = setTimeout(() => setThanks(false), 1600);
    return () => clearTimeout(id);
  }, [thanks]);
  if (!open && !thanks) return null;
  const answer = (value: string | null) => {
    if (value) setThanks(true);
    net.send('feedback', { value });
  };
  const game = games.find((g) => g.id === f?.gameId);
  const name = game ? gameName(game, room.lang) : '';
  const button: React.CSSProperties = { minHeight: 52, border: 0, borderRadius: 16, background: 'var(--surface-2)', color: '#fff', fontSize: 17, fontWeight: 700, padding: '6px 10px' };
  return (
    <section className="up-card" aria-label={t('data.question')} style={{ flex: 'none', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {thanks || !f ? <p role="status" style={{ padding: '12px 0', fontSize: 18, fontWeight: 700, textAlign: 'center' }}>{t('data.thanks')}</p> : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <p style={{ flex: 1, fontSize: 18, lineHeight: 1.25, fontWeight: 700 }}>{t(f.kind === 'rating' ? 'data.rate' : 'data.why', { game: name })}</p>
            <button type="button" aria-label={t('data.skip')} onClick={() => answer(null)}
              style={{ width: 44, height: 44, flex: 'none', padding: 0, border: 0, borderRadius: 14, background: 'transparent', color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {f.kind === 'rating'
              ? (['up', 'down'] as const).map((v) => <button key={v} type="button" aria-label={t(`data.${v}`)} onClick={() => answer(v)} style={{ ...button, fontSize: 28 }}>{v === 'up' ? '👍' : '👎'}</button>)
              : ABORT_REASONS.map((v) => <button key={v} type="button" onClick={() => answer(v)} style={button}>{t(`data.reason.${v}`)}</button>)}
          </div>
        </>
      )}
    </section>
  );
}

/* ---------------- Fernseher ---------------- */

export function DataRow({ t }: { t: Translate }) {
  const { on, count } = useNet().host?.daten ?? { on: false, count: 0 };
  const help = !LOCAL_TV ? t('data.localOnly') : `${t('data.help')} ${count ? t(count === 1 ? 'data.countOne' : 'data.count', { n: count }) : ''}`.trim();
  return (
    <Row t={t} title={t('data.title')} help={help}>
      {LOCAL_TV && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {count > 0 && <ConfirmButton label={t('data.delete')} sure={t('data.deleteSure')} onConfirm={() => net.send('daten:delete')} />}
          <Switch on={on} label={t('data.title')} onChange={(v) => net.send('daten:set', { on: v })} />
        </div>
      )}
    </Row>
  );
}

/** Ein Bild, das länger steht als so viele Millisekunden, zählt als Ruckler */
const STUTTER_MS = 200;

/** Zählt im Spiel, wie oft das Bild am Fernseher hängt, und meldet es alle 15 Sekunden (nur bei eingeschalteten Spieldaten) */
export function useStutterReport() {
  const s = useNet();
  const active = !!s.host?.daten?.on && s.room?.phase === 'game' && !s.room.finished;
  useEffect(() => {
    if (!active) return;
    let last = 0;
    let n = 0;
    let worst = 0;
    let frame = 0;
    const tick = (now: number) => {
      // Im Hintergrund zeichnet der Browser nichts, das ist kein Ruckeln
      if (last && !document.hidden && now - last > STUTTER_MS) {
        n++;
        worst = Math.max(worst, now - last);
      }
      last = document.hidden ? 0 : now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const reset = () => { last = 0; };
    document.addEventListener('visibilitychange', reset);
    const flush = () => {
      if (n) net.send('daten:stutter', { n, worst });
      n = 0;
      worst = 0;
    };
    const timer = setInterval(flush, 15_000);
    return () => {
      flush();
      clearInterval(timer);
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [active]);
}
