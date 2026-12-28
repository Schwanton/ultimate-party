/** Erklär-Film vor dem Spiel: Bild, Untertitel und Stimme am TV, Überspringen am TV und beim VIP. Den Ablauf plant sdk/film.ts. */

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { filmAt, type GameFilm, type PlayerInfo, type RoomSnapshot } from '@up/sdk';
import { net } from '../net';
import { Avatar, sfx } from '../ui';
import { gameNow } from '../ui/Timer';
import type { SoundName } from '../ui/sound';

type T = (k: string, v?: Record<string, string | number>) => string;

export function FilmHost({ film, room, t }: { film: GameFilm; room: RoomSnapshot; t: T }) {
  const { startAt, plan, data } = room.film!;
  const picture = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState(0);
  const [half, setHalf] = useState(0);
  const [over, setOver] = useState(false);

  // Bild: jede Einzelaufnahme hängt nur von der Spiel-Uhr ab, deshalb stimmen Pause und „Von vorn“ von selbst
  useEffect(() => {
    let raf = 0;
    let before: { scene: number; at: number } | null = null;
    const loop = () => {
      const clock = Math.max(0, (gameNow() - startAt) / 1000);
      const now = filmAt(plan, clock);
      if (picture.current) picture.current.innerHTML = film.draw({ scene: now.scene, at: now.at, clock, outro: now.outro, data, lang: room.lang });
      const l = plan.lines[now.line];
      const parts = (film.texts[l.key]?.[room.lang] ?? '').split('|').map((x) => x.length);
      const share = Math.min(1, (clock - l.start) / l.sec) * parts.reduce((a, b) => a + b, 0);
      setLine(now.line);
      setHalf(parts.length > 1 && share > parts[0] ? 1 : 0);
      setOver(now.outro > 0);
      for (const s of film.sounds ?? []) {
        if (before && s.scene === now.scene && (before.scene === now.scene ? before.at : -1) < s.at && now.at >= s.at) {
          if (typeof s.play === 'string') sfx.play(s.play as SoundName);
          else sfx.custom(s.play);
        }
      }
      before = { scene: now.scene, at: now.at };
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [film, startAt, room.lang]);

  // Stimme (nur Deutsch): springt mit, hält in der Pause an und bricht beim Überspringen ab
  const [voices, setVoices] = useState<Record<string, AudioBuffer>>({});
  const keys = plan.lines.map((l) => l.key).join();
  useEffect(() => {
    if (room.lang !== 'de') return;
    let gone = false;
    for (const key of keys.split(',')) {
      void sfx.loadSample(`/game/${room.gameId}/klaenge/film-${key}.mp3`).then((b) => { if (b && !gone) setVoices((v) => ({ ...v, [key]: b })); });
    }
    return () => { gone = true; };
  }, [keys, room.lang, room.gameId]);
  const unlocked = useSyncExternalStore(sfx.subscribe, () => sfx.unlocked);
  const paused = !!room.pause;
  const voice = room.lang === 'de' ? voices[plan.lines[line].key] : undefined;
  useEffect(() => {
    if (!voice || paused || over) return;
    return sfx.playVoice(voice, (gameNow() - startAt) / 1000 - plan.lines[line].start) ?? undefined;
  }, [voice, line, paused, over, startAt, unlocked]);

  const text = (film.texts[plan.lines[line].key]?.[room.lang] ?? '').split('|')[half]?.trim();
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', zIndex: 2 }}>
      {film.defs && <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}><defs dangerouslySetInnerHTML={{ __html: film.defs }} /></svg>}
      <div ref={picture} aria-hidden="true" style={{ position: 'absolute', inset: 0 }} />
      {!over && (
        <>
          <p aria-live="polite" className="display" style={{ position: 'absolute', left: 150, right: 150, bottom: 14, height: 94, padding: '0 30px', borderRadius: 20, background: 'rgba(20,6,42,.88)', color: '#fff', fontSize: 33, fontWeight: 700, lineHeight: 1.18, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', textWrap: 'balance' }}>{text}</p>
          <button className="up-btn ghost small" style={{ position: 'absolute', top: 16, right: 18 }} onClick={() => net.send('film:skip')}>{t('finale.skip')}</button>
        </>
      )}
    </div>
  );
}

export function FilmPhone({ me, isVip, t }: { me: PlayerInfo; isVip: boolean; t: T }) {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, textAlign: 'center' }}>
      <Avatar player={me} size={120} />
      <h1 style={{ fontSize: 32, lineHeight: 1.15 }}>{t(isVip ? 'film.running' : 'film.look')}</h1>
      <p className="muted" style={{ fontSize: 18, lineHeight: 1.35 }}>{t(isVip ? 'film.vipText' : 'film.lookText')}</p>
      {isVip && (
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14, marginTop: 24 }}>
          <button className="up-btn big full" onClick={() => net.send('film:skip')}>{t('finale.skip')}</button>
          <button className="up-btn ghost full" onClick={() => net.send('film:restart')}>{t('film.again')}</button>
        </div>
      )}
    </div>
  );
}
