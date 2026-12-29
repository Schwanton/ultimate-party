/** Bausteine der Einstellungen, gemeinsam für Fernseher (HostSettings) und Handy des VIP (PhoneSettings) */

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { GameManifest, Lang, RoomSettings, RoomSnapshot, SoundLevels, Translate } from '@up/sdk';
import { net } from '../net';

/** Spiele, die zur Wahl stehen: ohne die in den Einstellungen ausgeblendeten (nie eine leere Liste) */
export function offeredGames<G extends GameManifest>(games: G[], room: RoomSnapshot): G[] {
  const all = games.filter((g) => !g.hidden || room.dev);
  const shown = all.filter((g) => !room.settings.hiddenGames?.includes(g.id));
  return shown.length ? shown : all;
}

/* ---------------- Symbole ---------------- */

const PATHS = {
  party: 'M4 20 L9 7 L17 15 Z M14 6q1 -3 4 -3 M18 10q3 -1 3 -3 M13 3v.1 M21 13v.1',
  players: 'M12.6 8a3.6 3.6 0 1 1 -7.2 0a3.6 3.6 0 1 1 7.2 0 M2.5 20q0 -6 6.5 -6t6.5 6 M16 4.8a3.4 3.4 0 0 1 0 6.4 M18.5 14.6q3 1.2 3 5.4',
  sound: 'M4 9.5v5h3.5L13 19V5L7.5 9.5Z M16.5 9a4.5 4.5 0 0 1 0 6 M19 6a8.5 8.5 0 0 1 0 12',
  games: 'M5.5 7h7A2.5 2.5 0 0 1 15 9.5v9a2.5 2.5 0 0 1 -2.5 2.5h-7A2.5 2.5 0 0 1 3 18.5v-9A2.5 2.5 0 0 1 5.5 7Z M8 3.5h10a2.5 2.5 0 0 1 2.5 2.5v11',
  system: 'M20 12a8 8 0 1 1 -2.4 -5.7 M20 3v4.5h-4.5',
  muted: 'M4 9.5v5h3.5L13 19V5L7.5 9.5Z M17 9.5l5 5 M22 9.5l-5 5',
  down: 'M6 9l6 6l6 -6',
  close: 'M5 5L19 19 M19 5L5 19',
  left: 'M15 5L8 12L15 19',
  right: 'M9 5L16 12L9 19',
  plus: 'M12 5V19 M5 12H19',
  check: 'M5 12.5L10 17.5L19.5 7',
  pen: 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5',
  eye: 'M2.5 12Q12 2 21.5 12Q12 22 2.5 12Z M15 12a3 3 0 1 1 -6 0a3 3 0 1 1 6 0',
  download: 'M12 4V15 M7 10.5L12 15.5L17 10.5 M4 20H20',
  shuffle: 'M3 7h4L16 17h5 M3 17h4l2.5 -2.8 M13.2 9.8L16 7h5 M18.5 4.5L21 7l-2.5 2.5 M18.5 14.5L21 17l-2.5 2.5',
};
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 24, flip }: { name: IconName; size?: number; flip?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    style={{ flex: 'none', transform: flip ? 'rotate(180deg)' : undefined }}><path d={PATHS[name]} /></svg>
);

export const IconGear = ({ size = 24 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
);

/* ---------------- Zeile, Schalter, Auswahl ---------------- */

export function Row({ title, help, changed, t, children }: { title: string; help: string; changed?: boolean; t: Translate; children: ReactNode }) {
  return (
    <section className="up-set-row">
      <div style={{ flex: '1 1 0', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h3 style={{ fontSize: 22, lineHeight: 1.2, fontWeight: 700, fontFamily: 'var(--body)' }}>{title}</h3>
          {changed && <span style={{ padding: '2px 10px', borderRadius: 10, background: '#4A3F1F', color: 'var(--yellow)', fontSize: 15, fontWeight: 700 }}>{t('settings.changed')}</span>}
        </div>
        <p style={{ marginTop: 4, fontSize: 17, lineHeight: 1.3, color: 'var(--muted)' }}>{help}</p>
      </div>
      {children}
    </section>
  );
}

export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" role="switch" className="up-switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />;
}

function Segment<V extends string | number>({ label, value, options, onChange }: { label: string; value: V | null; options: [V, string][]; onChange: (v: V) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className={`up-seg${options.length === 4 ? ' four' : ''}`}>
      {options.map(([v, text]) => <button key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

/** Knopf, der erst beim zweiten Druck auslöst: Der erste zeigt für kurze Zeit die Rückfrage */
export function ConfirmButton({ label, sure, done, onConfirm, style }: { label: string; sure: string; done?: string; onConfirm: () => void; style?: React.CSSProperties }) {
  const [step, setStep] = useState<'idle' | 'ask' | 'done'>('idle');
  useEffect(() => {
    if (step === 'idle') return;
    const id = setTimeout(() => setStep('idle'), step === 'ask' ? 4000 : 2000);
    return () => clearTimeout(id);
  }, [step]);
  const ask = step === 'ask';
  return (
    <button type="button" className="up-set-btn" disabled={step === 'done'} onClick={() => { if (!ask) return setStep('ask'); setStep(done ? 'done' : 'idle'); onConfirm(); }}
      /* Rückfrage bleibt an derselben Stelle, notfalls zweizeilig */
      style={{ ...style, ...(ask ? { background: 'var(--orange)', color: 'var(--bg)', whiteSpace: 'normal', lineHeight: 1.05 } : {}) }}>{ask ? sure : step === 'done' ? done : label}</button>
  );
}

/* ---------------- Bereich Party ---------------- */

type Stufe = NonNullable<RoomSettings['stufe']>;
const patch = (p: Partial<RoomSettings> & { lang?: Lang }) => net.send('settings', { patch: p });

/** Gemeinsame Fragen-Stufe aller Spiele; null = in den Spielen unterschiedlich, undefined = kein Spiel hat Stufen */
function stufeOfAll(games: GameManifest[], settings: RoomSettings): Stufe | null | undefined {
  const values = games.flatMap((g) => {
    const def = g.options?.find((o) => o.id === 'stufe');
    return def ? [(settings.gameOptions?.[g.id]?.stufe ?? settings.stufe ?? def.default) as Stufe] : [];
  });
  if (!values.length) return undefined;
  return values.every((v) => v === values[0]) ? values[0] : null;
}

export function resetParty() {
  patch({ timeFactor: 1, films: 'always', allowPhotos: true, stufe: 'normal' });
}

export function partyChanged(room: RoomSnapshot, games: GameManifest[]) {
  const s = room.settings;
  const stufe = stufeOfAll(games, s);
  return s.timeFactor !== 1 || (s.films ?? 'always') !== 'always' || !s.allowPhotos || (stufe !== undefined && stufe !== 'normal');
}

export function PartyRows({ room, games, t }: { room: RoomSnapshot; games: GameManifest[]; t: Translate }) {
  const s = room.settings;
  const stufe = stufeOfAll(games, s);
  const films = s.films ?? 'always';
  return (
    <>
      <Row t={t} title={t('settings.time')} help={t('settings.timeHelp')} changed={s.timeFactor !== 1}>
        <Segment label={t('settings.time')} value={s.timeFactor} onChange={(timeFactor) => patch({ timeFactor })}
          options={[[0.75, t('settings.timeLess')], [1, t('settings.timeNormal')], [1.5, t('settings.timeMore')], [2, t('settings.timeMuchMore')]]} />
      </Row>
      {stufe !== undefined && (
        <Row t={t} title={t('settings.stufe')} help={t(`settings.stufeHelp.${stufe ?? 'mixed'}`)} changed={stufe !== 'normal'}>
          <Segment label={t('settings.stufe')} value={stufe} onChange={(v) => patch({ stufe: v })}
            options={(['familie', 'normal', 'frech'] as Stufe[]).map((v) => [v, t(`settings.stufe.${v}`)])} />
        </Row>
      )}
      <Row t={t} title={t('settings.films')} help={t('settings.filmsHelp')} changed={films !== 'always'}>
        <Segment label={t('settings.films')} value={films} onChange={(v) => patch({ films: v })} options={[['always', t('settings.filmsAlways')], ['first', t('settings.filmsFirst')]]} />
      </Row>
      <Row t={t} title={t('settings.photos')} help={t('settings.photosHelp')} changed={!s.allowPhotos}>
        <Switch on={s.allowPhotos} label={t('settings.photos')} onChange={(allowPhotos) => patch({ allowPhotos })} />
      </Row>
      <Row t={t} title={t('settings.language')} help={t('settings.languageHelp')}>
        <Segment label={t('settings.language')} value={room.lang} onChange={(lang) => patch({ lang })} options={[['de', 'Deutsch'], ['en', 'English']]} />
      </Row>
    </>
  );
}

/* ---------------- Bereich Ton ---------------- */

export const SOUND_DEFAULTS: SoundLevels = { fx: 0.8, music: 0.35, voice: 0.8 };

/** Die drei Regler. `value` ist der bekannte Stand, `onChange` bekommt jede Bewegung. */
export function SoundSliders({ value, compact, t, onChange }: { value: SoundLevels; compact?: boolean; t: Translate; onChange: (next: SoundLevels, moved: keyof SoundLevels) => void }) {
  // Wert vor dem Stummschalten, damit derselbe Knopf ihn zurückholt
  const before = useRef<Partial<SoundLevels>>({});
  return (
    <>
      {(['fx', 'music', 'voice'] as const).map((k) => {
        const v = value[k];
        const off = v <= 0;
        const name = t(`settings.${k}`);
        const percent = Math.round(v * 100);
        const set = (x: number) => onChange({ ...value, [k]: x }, k);
        const mute = () => {
          if (!off) before.current[k] = v;
          set(off ? before.current[k] ?? SOUND_DEFAULTS[k] : 0);
        };
        const text = <b className="display" style={{ flex: 'none', width: compact ? undefined : 104, textAlign: 'right', fontSize: compact ? 22 : 30, fontWeight: 800 }}>{off ? t('settings.muted') : `${percent} %`}</b>;
        const size = compact ? 52 : 60;
        return (
          <section key={k} style={{ flex: compact ? 'none' : 1, padding: compact ? 18 : '12px 26px', borderRadius: 22, background: compact ? 'var(--surface)' : 'var(--surface-2)', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: compact ? 14 : 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3 style={{ fontSize: compact ? 21 : 25, lineHeight: 1.15 }}>{name}</h3>
                <p style={{ marginTop: 3, fontSize: compact ? 16 : 17, lineHeight: 1.3, color: 'var(--muted)' }}>{t(`settings.${k}Help`)}</p>
              </div>
              {compact && text}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: compact ? 14 : 24 }}>
              <button type="button" aria-label={t(off ? 'settings.unmute' : 'settings.mute', { name })} onClick={mute}
                style={{ width: size, height: size, flex: 'none', border: 0, borderRadius: 18, background: off ? 'var(--orange)' : 'var(--line)', color: off ? 'var(--bg)' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={off ? 'muted' : 'sound'} size={26} />
              </button>
              <input type="range" className="up-slider" min={0} max={100} step={5} value={percent} aria-label={name} aria-valuetext={off ? t('settings.muted') : `${percent} %`}
                style={{ '--v': `${percent}%` } as React.CSSProperties} onChange={(e) => set(Number(e.target.value) / 100)} />
              {!compact && text}
            </div>
          </section>
        );
      })}
    </>
  );
}
