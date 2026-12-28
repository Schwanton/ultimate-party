import { useEffect, useMemo, useRef, useState } from 'react';
import type { ControllerViewProps, GameClientModule, HostViewProps, PlayerInfo, Translate } from '@up/sdk';
import { Avatar, Confetti, Crown, HostHeader, HostTimer, PhoneTimer, PhoneWait, Podium, QrCode, Scoreboard, TextAnswer, sfx, useServerNow, vibrate, useDraft } from '@up/ui';
import { Strahl } from './strahl';

const RED = '#FF5A4E';

function fmt(n: number, lang: string) {
  return new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-US').format(n);
}

/** „1,2 Mio.“ / „1.2M“ */
function short(n: number, lang: string, t: Translate) {
  const nf = (x: number) => new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: 1 }).format(x);
  if (n >= 1e9) return `${nf(n / 1e9)} ${t('unit.b')}`;
  if (n >= 1e6) return `${nf(n / 1e6)} ${t('unit.m')}`;
  if (n >= 1e4) return `${nf(n / 1e3)} ${t('unit.k')}`;
  return fmt(n, lang);
}

function duration(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function Host(props: HostViewProps) {
  const { view, t, player, room } = props;
  const lang = room.lang;
  switch (view.screen) {
    case 'setup':
      return <HostSetup {...props} />;
    case 'loading':
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
          <span style={{ width: 64, height: 64, borderRadius: '50%', border: '8px solid var(--surface-2)', borderTopColor: RED, animation: 'upSpin 1s linear infinite' }} />
          <p style={{ fontSize: 26 }}>{t('loading')}</p>
        </div>
      );
    case 'error':
      return (
        <>
          <HostHeader title={t('title')} color={RED} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 18 }}>
            <h1 style={{ fontSize: 44 }}>{t('error.title')}</h1>
            <p style={{ fontSize: 22 }}>{view.kind === 'quota' ? t('error.quota') : view.kind === 'key' ? t('error.key') : t('error.text', { msg: view.message })}</p>
          </div>
        </>
      );
    case 'intro':
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, textAlign: 'center' }}>
          <span className="up-tag anim-pop" style={{ background: RED, color: '#fff', boxShadow: '0 8px 0 #C22E24', fontSize: 72, padding: '12px 36px', borderRadius: 26, transform: 'rotate(-3deg)' }}>{t('title')}</span>
          <p className="anim-up" style={{ fontSize: 28, maxWidth: 900, lineHeight: 1.35, animationDelay: '.4s' }}>{t('intro.text')}</p>
          <p className="anim-up up-chip" style={{ fontSize: 22, maxWidth: 1000, lineHeight: 1.35, animationDelay: '.9s', padding: '10px 20px' }}>
            {view.hl ? t('hl.intro') : <>{t(`mode.${view.mode ?? 'best'}.intro`)}{view.loose && (view.mode === 'distance' || view.mode === 'bonus') ? ` ${t('mode.loose')}` : ''}</>}
          </p>
        </div>
      );
    case 'guess': {
      const v = view.video;
      const date = new Date(v.published).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      return (
        <>
          <HostHeader title={t('title')} color={RED} info={t('video', { n: view.n, total: view.total })} right={<HostTimer deadline={view.deadline} duration={view.duration} />} />
          <div style={{ flex: 1, display: 'flex', gap: 32, alignItems: 'center', minHeight: 0 }}>
            <VideoPlayer id={v.id} t={t} />
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <h1 style={{ fontSize: 30, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{v.title}</h1>
              <p className="muted" style={{ fontSize: 19 }}>{v.channel}</p>
              <p className="muted" style={{ fontSize: 17 }}>{date} · {duration(v.durationSec)}</p>
              <h2 className="display" style={{ fontSize: 34, color: 'var(--yellow)', marginTop: 20 }}>{t('guess.title')}</h2>
              <span className="up-chip" style={{ alignSelf: 'flex-start', fontSize: 17 }}>{t('guess.count', { n: view.guessed, total: view.players })}</span>
              <span className="up-chip" style={{ alignSelf: 'flex-start', fontSize: 17, background: view.extendVotes ? 'var(--surface-2)' : undefined }}>
                {t('extend.tv', { n: view.extendVotes, need: view.extendNeeded })}
              </span>
              {view.extensions > 0 && (
                <span key={view.extensions} className="up-tag" style={{ alignSelf: 'flex-start', fontSize: 20, background: 'var(--yellow)', color: '#110D24', boxShadow: '0 5px 0 var(--yellow-d)', animation: 'upBadge .5s ease-out both' }}>
                  {t('extend.done', { n: view.extensions })}
                </span>
              )}
            </div>
          </div>
        </>
      );
    }
    case 'hlGuess': {
      const a = view.a, b = view.b;
      return (
        <>
          <HostHeader title={t('title')} color={RED} info={`${t('video', { n: view.n, total: view.total })}${view.mult > 1 ? ' · ×2' : ''}`} right={<HostTimer deadline={view.deadline} duration={view.duration} />} />
          <div style={{ flex: 1, display: 'flex', gap: 28, alignItems: 'center', minHeight: 0 }}>
            <div style={{ width: 330, flex: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <img src={`https://i.ytimg.com/vi/${a.id}/mqdefault.jpg`} alt="" style={{ width: 330, height: 186, objectFit: 'cover', borderRadius: 18 }} />
              <p style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{a.title}</p>
              <span className="display" style={{ fontSize: 40, fontWeight: 800, color: 'var(--yellow)' }}>{fmt(a.views, lang)}</span>
              <span className="muted" style={{ fontSize: 16 }}>{t('reveal.views')}</span>
            </div>
            <span className="display" style={{ fontSize: 44, fontWeight: 800, color: RED }}>VS</span>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <VideoPlayer id={b.id} t={t} />
              <p style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.25, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{b.title}</p>
              <h2 className="display" style={{ fontSize: 30, color: 'var(--yellow)' }}>{t('hl.question')}</h2>
              <span className="up-chip" style={{ alignSelf: 'flex-start', fontSize: 17 }}>{t('guess.count', { n: view.picked, total: view.players })}</span>
            </div>
          </div>
        </>
      );
    }
    case 'hlReveal':
      return <HostHL {...props} />;
    case 'countdown':
      return <HostCountdown key={view.key} n={view.n} total={view.total} t={t} />;
    case 'reveal':
      return <HostReveal {...props} />;
    case 'scores': {
      const rows = Object.keys(view.after).map((id) => ({ player: player(id)!, before: view.before[id] ?? 0, after: view.after[id] })).filter((r) => r.player);
      return (
        <>
          <HostHeader title={t('title')} color={RED} info={t('scores.title')} />
          <h1 style={{ fontSize: 36 }}>{t('scores.title')}</h1>
          <Scoreboard rows={rows} max={rows.length > 10 ? 10 : 8} />
        </>
      );
    }
    case 'final':
      return (
        <>
          <HostHeader title={t('title')} color={RED} info={t('final.title')} />
          <Podium t={t} ranking={view.ranking} player={player} pointsLabel={t('points')} />
        </>
      );
  }
  return null;
}

/** Höher oder tiefer: Aufrufe von Video B zählen hoch, dann wer richtig lag */
function HostHL({ view, t, player, room }: HostViewProps) {
  const lang = room.lang;
  const now = useServerNow(50);
  const k = Math.max(0, Math.min(1, (now - view.startAt) / 2600));
  const shownViews = Math.round(view.b.views * (k < 1 ? (10 ** (k * 3) - 1) / 999 : 1));
  const done = k >= 1;
  const col = (key: 'more' | 'less') => {
    const ids = (view[key] as string[]).map((id) => player(id)).filter(Boolean) as PlayerInfo[];
    const ok = done && (view.right as string[]).includes(key);
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: 16, borderRadius: 22, background: ok ? 'rgba(75,227,161,.15)' : 'var(--surface)', border: `3px solid ${ok ? 'var(--green)' : 'transparent'}`, opacity: done && !ok ? 0.45 : 1, transition: 'all .4s' }}>
        <span className="display" style={{ fontSize: 30, fontWeight: 800 }}>{key === 'more' ? `▲ ${t('hl.more')}` : `▼ ${t('hl.less')}`}</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>{ids.map((p) => <Avatar key={p.id} player={p} size={ids.length > 12 ? 34 : 46} />)}</div>
        {ok && <b className="display anim-pop" style={{ fontSize: 26, color: 'var(--green)' }}>+{view.points}</b>}
      </div>
    );
  };
  return (
    <>
      <HostHeader title={t('title')} color={RED} info={t('video', { n: view.n, total: view.total })} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 40 }}>
        <div style={{ textAlign: 'center' }}>
          <p className="muted" style={{ fontSize: 17, maxWidth: 360, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{view.a.title}</p>
          <span className="display" style={{ fontSize: 40, fontWeight: 800 }}>{fmt(view.a.views, lang)}</span>
        </div>
        <span className="display" style={{ fontSize: 34, color: RED, fontWeight: 800 }}>VS</span>
        <div style={{ textAlign: 'center' }}>
          <p className="muted" style={{ fontSize: 17, maxWidth: 360, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{view.b.title}</p>
          <span className="display" style={{ fontSize: 56, fontWeight: 800, color: 'var(--yellow)' }}>{fmt(shownViews, lang)}</span>
        </div>
      </div>
      <div style={{ flex: 1, display: 'flex', gap: 24, alignItems: 'stretch', padding: '18px 0' }}>{col('more')}{col('less')}</div>
    </>
  );
}

/** 3 – 2 – 1 vor jeder Runde, mit Piepton (der einzige Sound in diesem Spiel) */
function HostCountdown({ n, total, t }: { n: number; total: number; t: Translate }) {
  const [left, setLeft] = useState(3);
  useEffect(() => {
    sfx.play('beep', { always: true });
    const id = setInterval(() => {
      setLeft((x) => {
        const next = x - 1;
        if (next > 0) sfx.play('beep', { always: true });
        else if (next === 0) sfx.play('go', { always: true });
        return Math.max(0, next);
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      <HostHeader title={t('title')} color={RED} info={t('video', { n, total })} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <p className="muted" style={{ fontSize: 28 }}>{t('video', { n, total })}</p>
        <h1 key={left} style={{ fontSize: 220, lineHeight: 1, color: left === 0 ? 'var(--yellow)' : '#fff', animation: 'upPop .45s ease-out both' }}>{left || '▶'}</h1>
      </div>
    </>
  );
}

const KEY_URL = 'https://console.cloud.google.com/apis/library/youtube.googleapis.com';

function HostSetup({ view, t, setSecret }: HostViewProps) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    await setSecret('youtubeApiKey', key.trim());
    setBusy(false);
  };
  const error = view.error === 'key' ? t('error.key') : view.error === 'quota' ? t('error.quota') : view.error ? t('error.network') : null;
  return (
    <>
      <HostHeader title={t('title')} color={RED} info={t('setup.title')} />
      <div style={{ flex: 1, display: 'flex', gap: 40, alignItems: 'center' }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h1 style={{ fontSize: 40 }}>{t('setup.title')}</h1>
          <p style={{ fontSize: 21 }}>{t('setup.text')}</p>
          <ol style={{ fontSize: 19, lineHeight: 1.55, paddingLeft: 26, margin: 0 }}>
            <li>{t('setup.step1')}</li><li>{t('setup.step2')}</li><li>{t('setup.step3')}</li><li>{t('setup.step4tv')}</li>
          </ol>
          <p className="muted" style={{ fontSize: 16 }}>{t('setup.phoneHint')}</p>
        </div>
        <div className="up-card" style={{ width: 460, padding: 28, display: 'flex', flexDirection: 'column', gap: 14, borderRadius: 28 }}>
          <QrCode text={KEY_URL} size={150} />
          <p className="muted" style={{ fontSize: 15 }}>{t('setup.scan')}</p>
          <form onSubmit={(e) => { e.preventDefault(); if (key.trim()) void save(); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label className="up-label" htmlFor="ytkey">{t('setup.keyLabel')}</label>
            <input id="ytkey" className="up-input" autoComplete="off" spellCheck={false} placeholder="AIza…" value={key} onChange={(e) => setKey(e.target.value)} style={{ fontSize: 18 }} />
            {error && <p className="up-error" style={{ fontSize: 15 }}>{error}</p>}
            <button className="up-btn" disabled={!key.trim() || busy}>{busy ? '…' : t('setup.save')}</button>
          </form>
        </div>
      </div>
    </>
  );
}

/** YouTube-Player mit Ton. Blockiert der Browser Autoplay mit Ton, läuft das Video stumm und ein Klick schaltet den Ton ein. */
let ytApi: Promise<any> | null = null;
function loadYouTubeApi(): Promise<any> {
  const w = window as any;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (!ytApi) {
    ytApi = new Promise((resolve) => {
      const prev = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => { prev?.(); resolve(w.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    });
  }
  return ytApi;
}

function VideoPlayer({ id, t }: { id: string; t: Translate }) {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<any>(null);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void loadYouTubeApi().then((YT) => {
      if (cancelled || !box.current) return;
      const el = document.createElement('div');
      box.current.innerHTML = '';
      box.current.appendChild(el);
      player.current = new YT.Player(el, {
        videoId: id, width: '100%', height: '100%', host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 1, controls: 0, loop: 1, playlist: id, modestbranding: 1, rel: 0, playsinline: 1, iv_load_policy: 3 },
        events: {
          onReady: (e: any) => {
            e.target.setVolume(70);
            e.target.unMute();
            e.target.playVideo();
            // Prüfen, ob der Browser Ton erlaubt hat – sonst stumm weiterspielen
            setTimeout(() => {
              if (cancelled) return;
              const state = e.target.getPlayerState?.();
              if (state !== 1 || e.target.isMuted?.()) {
                e.target.mute();
                e.target.playVideo();
                setMuted(true);
              }
            }, 1500);
          },
        },
      });
    });
    return () => {
      cancelled = true;
      try { player.current?.destroy?.(); } catch { /* egal */ }
    };
  }, [id]);
  useEffect(() => {
    if (!muted) return;
    const unmute = () => {
      player.current?.unMute?.();
      player.current?.playVideo?.();
      setMuted(false);
    };
    window.addEventListener('pointerdown', unmute, { once: true });
    window.addEventListener('keydown', unmute, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unmute);
      window.removeEventListener('keydown', unmute);
    };
  }, [muted]);
  return (
    <div style={{ position: 'relative', width: 720, aspectRatio: '16 / 9', borderRadius: 24, overflow: 'hidden', background: '#000', boxShadow: '0 10px 0 #0A0716', flex: 'none' }}>
      <div ref={box} style={{ width: '100%', height: '100%' }} />
      {muted && (
        <button onClick={() => { player.current?.unMute?.(); setMuted(false); }} className="up-btn small" style={{ position: 'absolute', left: 16, bottom: 16 }}>
          {t('sound.on')}
        </button>
      )}
    </div>
  );
}

interface Entry { playerId: string; guess: number; points: number; place: number }

/** „+820“ bzw. „+1“ */
const plus = (n: number) => `+${n}`;

/**
 * Auflösung als Zahlenstrahl (siehe reveal.ts). Entfernung als Faktor; bei allen Modi außer „Nur der Nächste“
 * kommen am Ende alle Tipps mit ihren Punkten zurück auf den Strahl.
 */
function HostReveal({ view, t, player, room }: HostViewProps) {
  const lang = room.lang;
  const entries = (view.entries as Entry[]).filter((e) => player(e.playerId));
  const winners = new Set<string>(view.winners);
  const mode: string = view.mode ?? 'best';
  const winnerEntries = entries.filter((e) => winners.has(e.playerId));
  const winnerNames = winnerEntries.map((e) => player(e.playerId)!.name);
  const top = winnerEntries[0]?.points ?? 0;
  return (
    <>
      <HostHeader title={t('title')} color={RED} info={t('video', { n: view.n, total: view.total })} />
      <Strahl
        answer={view.views} startAt={view.startAt} player={player} color={RED} planOptions={view.plan ?? { log: true }}
        entries={entries.map((e) => ({ playerId: e.playerId, guess: e.guess, win: winners.has(e.playerId), badge: e.points > 0 ? plus(e.points) : undefined }))}
        short={(n) => short(n, lang, t)}
        answerText={fmt(view.views, lang)}
        labels={{ placing: t('reveal.placing'), zoom: t('reveal.zoom'), out: (names) => t('reveal.out', { names }), drum: t('reveal.drum'), answer: t('reveal.real'), all: t(`mode.${mode}.all`) }}
      >
        {(phase) => (
          <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', width: 600 }}>
            <img src={`https://i.ytimg.com/vi/${view.video.id}/mqdefault.jpg`} alt="" width={224} height={126} style={{ borderRadius: 14, objectFit: 'cover', flex: 'none' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
              <p className="muted" style={{ fontSize: 17, lineHeight: 1.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{view.video.title}</p>
              {(phase === 'done' || phase === 'all') && (
                <div className="anim-pop" style={{ background: RED, borderRadius: 16, padding: '8px 14px', boxShadow: '0 5px 0 #C22E24' }}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>{winnerNames.length ? t('reveal.closest') : t('reveal.noGuess')}</span>
                  {winnerNames.length > 0 && (
                    <p className="display" style={{ fontSize: 22, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {winnerNames.join(' & ')} <span style={{ color: 'var(--yellow)' }}>{plus(top)}</span>
                    </p>
                  )}
                </div>
              )}
              {(phase === 'done' || phase === 'all') && mode !== 'best' && (
                <span className="muted anim-fade" style={{ fontSize: 14 }}>{t(`mode.${mode}.short`)}</span>
              )}
            </div>
          </div>
        )}
      </Strahl>
    </>
  );
}

/** „2,3“ – Faktor mit höchstens einer Nachkommastelle, ab 10 ganz */
function factorText(f: number, lang: string) {
  return new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: f >= 10 ? 0 : 1 }).format(f);
}

/* ================= Handy ================= */

function Keypad({ lang, t, initial, onSubmit, onDraft, deadline, locked }: { lang: string; t: Translate; initial: number | null; onSubmit: (n: number) => void; onDraft?: (n: number | null) => void; deadline?: number; locked: boolean }) {
  const [digits, setDigits] = useState(initial != null ? String(initial) : '');
  const value = digits ? Number(digits) : 0;
  // Eingetippte Zahl automatisch übertragen – zählt bei Zeitablauf, auch ohne „Abschicken“
  useDraft(digits ? value : null, onDraft, deadline);
  const press = (d: string) => {
    vibrate(8);
    setDigits((cur) => {
      const next = (cur === '0' ? '' : cur) + d;
      return next.length > 11 ? cur : next.replace(/^0+(?=\d)/, '');
    });
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="up-card" style={{ textAlign: 'center', padding: '14px 16px' }}>
        <div className="display" style={{ fontSize: digits.length > 9 ? 34 : 42, fontWeight: 800, fontVariantNumeric: 'tabular-nums', minHeight: 50 }}>{digits ? fmt(value, lang) : '0'}</div>
        <div className="muted" style={{ fontSize: 15, minHeight: 20 }}>{value >= 1e4 ? short(value, lang, t) : ' '}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {keys.map((k) => (
          <button key={k} type="button" className="up-btn ghost" style={{ minHeight: 52, fontSize: 24 }}
            aria-label={k === '⌫' ? 'Löschen' : k}
            onClick={() => (k === '⌫' ? setDigits((c) => c.slice(0, -1)) : press(k))}>{k}</button>
        ))}
      </div>
      <button type="button" className="up-btn big full" disabled={!digits || locked} onClick={() => onSubmit(value)}>{t('guess.send')}</button>
    </div>
  );
}

function Controller({ view, t, send, me, room }: ControllerViewProps) {
  const lang = room.lang;
  const now = useServerNow(250);
  switch (view.screen) {
    case 'setup':
      return (
        <>
          <h1 style={{ fontSize: 26 }}>{t('setup.title')}</h1>
          <p className="muted" style={{ fontSize: 15 }}>{t('setup.text')}</p>
          <ol style={{ fontSize: 15, lineHeight: 1.5, paddingLeft: 22, margin: 0 }}>
            <li>{t('setup.step1')}</li><li>{t('setup.step2')}</li><li>{t('setup.step3')}</li><li>{t('setup.step4phone')}</li>
          </ol>
          <a className="up-btn ghost full" href={KEY_URL} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>{t('setup.open')}</a>
          {view.error && <p className="up-error" style={{ fontSize: 14 }}>{view.error === 'key' ? t('error.key') : view.error === 'quota' ? t('error.quota') : t('error.network')}</p>}
          <TextAnswer button={t('setup.save')} placeholder="AIza…" maxLength={200} autoFocus={false} onSubmit={(key) => send({ type: 'setKey', key })} />
        </>
      );
    case 'intro':
      return <PhoneWait title={t('title')} text={t('lookAtTv')} emoji={<Avatar player={me} size={96} />} />;
    case 'guess':
      return (
        <>
          <PhoneTimer deadline={view.deadline} duration={view.duration} hurryText={view.guess == null ? t('timer.hurry') : undefined} />
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <img src={`https://i.ytimg.com/vi/${view.videoId}/default.jpg`} alt="" width={96} height={72} style={{ borderRadius: 10, objectFit: 'cover', flex: 'none' }} />
            <p className="display" style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.25, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>{view.title}</p>
          </div>
          <span className="up-label">{t('guess.title')}</span>
          <Keypad key={view.videoId} lang={lang} t={t} initial={view.guess} locked={false} onSubmit={(n) => send({ type: 'guess', value: n })}
            onDraft={(n) => send({ type: 'guessDraft', draft: true, value: n })} deadline={view.deadline} />
          {view.canExtend && (
            <button type="button" className={`up-btn full ${view.wantsExtend ? 'cyan' : 'ghost'}`} aria-pressed={view.wantsExtend}
              onClick={() => send({ type: 'extend', on: !view.wantsExtend })} style={{ minHeight: 52, fontSize: 17 }}>
              {view.wantsExtend ? t('extend.on', { n: view.extendVotes, need: view.extendNeeded }) : t('extend.ask', { n: view.extendVotes, need: view.extendNeeded })}
            </button>
          )}
          {view.guess != null && (
            <p role="status" style={{ textAlign: 'center', fontSize: 15 }}>
              <b style={{ color: 'var(--green)' }}>✓ {t('guess.done')}: {fmt(view.guess, lang)}</b><br /><span className="muted">{t('guess.change')}</span>
            </p>
          )}
        </>
      );
    case 'result':
      if (view.doneAt && now < view.doneAt) return <PhoneWait title={t('lookAtTv')} text={view.guess != null ? `${t('guess.yours')}: ${fmt(view.guess, lang)}` : undefined} emoji={<Avatar player={me} size={96} />} />;
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center' }} className="anim-fade">
          {view.won && <Confetti pieces={14} />}
          <div style={{ position: 'relative' }}>
            <Avatar player={me} size={104} />
            {view.won && <Crown size={44} style={{ position: 'absolute', top: -24, left: 30 }} />}
          </div>
          <h1 style={{ fontSize: 28 }}>{view.guess == null ? t('lookAtTv') : view.won ? t('result.won') : view.mode === 'best' || view.mode == null ? t('result.lost') : t('result.place', { n: view.place, of: view.of })}</h1>
          {view.points != null && (
            <p className="display anim-pop" style={{ fontSize: 34, fontWeight: 800, color: view.points > 0 ? 'var(--green)' : 'var(--muted, #8F88B8)' }}>
              {view.points > 0 ? `+${view.points}` : '0'} {view.points === 1 ? t('point') : t('points')}
            </p>
          )}
          <p className="muted" style={{ fontSize: 16 }}>{t('reveal.views')}</p>
          <p className="display" style={{ fontSize: 40, fontWeight: 800, color: 'var(--yellow)' }}>{fmt(view.views, lang)}</p>
          {view.guess != null && <p style={{ fontSize: 18 }}>{t('guess.yours')}: <b>{fmt(view.guess, lang)}</b></p>}
          {view.factor != null && (
            <p className="muted" style={{ fontSize: 16 }}>
              {view.exact ? t('result.exact') : t(view.high ? 'result.high' : 'result.low', { f: factorText(view.factor, lang) })}
            </p>
          )}
          {view.place && (view.won || view.mode === 'best' || view.mode == null) && <p className="muted">{t('result.place', { n: view.place, of: view.of })}</p>}
        </div>
      );
    case 'hlGuess':
      return (
        <>
          <PhoneTimer deadline={view.deadline} duration={view.duration} hurryText={view.pick == null ? t('timer.hurry') : undefined} />
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <img src={`https://i.ytimg.com/vi/${view.aId}/default.jpg`} alt="" width={80} height={60} style={{ borderRadius: 10, objectFit: 'cover', flex: 'none' }} />
            <div style={{ minWidth: 0 }}>
              <p style={{ fontSize: 14, fontWeight: 700, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{view.aTitle}</p>
              <p className="display" style={{ fontSize: 22, fontWeight: 800, color: 'var(--yellow)' }}>{fmt(view.aViews, lang)}</p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <img src={`https://i.ytimg.com/vi/${view.bId}/default.jpg`} alt="" width={80} height={60} style={{ borderRadius: 10, objectFit: 'cover', flex: 'none' }} />
            <p style={{ fontSize: 14, fontWeight: 700, minWidth: 0, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{view.bTitle}</p>
          </div>
          <span className="up-label">{t('hl.phone')}</span>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, justifyContent: 'center' }}>
            {(['more', 'less'] as const).map((k) => (
              <button key={k} type="button" className={`up-btn big full ${view.pick === k ? '' : 'ghost'}`} onClick={() => send({ type: 'hl', pick: k })} style={{ minHeight: 96, fontSize: 28 }}>
                {k === 'more' ? `▲ ${t('hl.more')}` : `▼ ${t('hl.less')}`}
              </button>
            ))}
          </div>
          {view.pick && <p className="muted" style={{ textAlign: 'center' }}>{t('guess.change')}</p>}
        </>
      );
    case 'hlResult':
      if (now < view.doneAt) return <PhoneWait title={t('lookAtTv')} emoji={<Avatar player={me} size={96} />} />;
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center' }} className="anim-fade">
          {view.right && <Confetti pieces={14} />}
          <Avatar player={me} size={100} />
          <h1 style={{ fontSize: 30 }}>{view.pick == null ? t('lookAtTv') : view.right ? t('hl.right') : t('hl.wrong')}</h1>
          {view.points > 0 && <p className="display anim-pop" style={{ fontSize: 34, fontWeight: 800, color: 'var(--green)' }}>+{view.points}</p>}
          <p className="muted" style={{ fontSize: 16 }}>{t('reveal.views')}</p>
          <p className="display" style={{ fontSize: 36, fontWeight: 800, color: 'var(--yellow)' }}>{fmt(view.views, lang)}</p>
        </div>
      );
    case 'audienceWait':
      return <PhoneWait title={t('game.audience')} text={t('audience.wait')} emoji={<Avatar player={me} size={96} />} />;
    case 'scoresMe':
    case 'finalMe':
      return <PhoneWait title={t('me.place', { place: view.place, of: view.of })} text={t('me.score', { n: view.score })} emoji={<Avatar player={me} size={110} />} />;
    default:
      return <PhoneWait title={t('lookAtTv')} emoji={<Avatar player={me} size={96} />} />;
  }
}

export default { Host, Controller } satisfies GameClientModule;
