import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ControllerViewProps, GameClientModule, HostViewProps, PlayerInfo, Translate } from '@up/sdk';
import { Avatar, Confetti, Crown, HostHeader, PhoneTimer, PhoneWait, Podium, QrCode, Scoreboard, TextAnswer, sfx, useCountdown, useServerNow, vibrate, useDraft } from '@up/ui';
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
  const { view, t } = props;
  const videoId: string | null = view.screen === 'guess' ? view.video.id : view.screen === 'hlGuess' ? view.b.id : null;
  return (
    <>
      <TvPlayer videoId={videoId} round={view.n ?? 0} t={t} />
      <HostScreen {...props} />
    </>
  );
}

function HostScreen(props: HostViewProps) {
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
          <p className="anim-up" style={{ fontSize: 22, maxWidth: 1000, lineHeight: 1.35, animationDelay: '1.3s' }}><JokerBadge /> {t('joker.intro')}</p>
          <SoundHint t={t} />
        </div>
      );
    case 'guess': {
      const v = view.video;
      const date = new Date(v.published).toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      const long = v.title.length > 36;
      return (
        <Kino view={view} videoId={v.id} t={t}
          extra={view.extensions > 0 && (
            <span key={view.extensions} style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.2, background: 'var(--yellow)', color: '#110D24', borderRadius: 12, padding: '7px 8px', animation: 'upBadge .5s ease-out both' }}>
              {t('extend.done', { n: view.extensions })}
            </span>
          )}
          count={<>
            <b>{t('kino.count', { n: view.guessed, total: view.players })}</b>
            <span style={{ fontSize: 18, color: view.extendVotes ? '#fff' : 'var(--muted)' }}>{t('extend.tv', { n: view.extendVotes, need: view.extendNeeded })}</span>
          </>}
        >
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h1 style={{ fontSize: long ? 20 : 26, lineHeight: 1.15, ...clamp(long ? 2 : 1) }}>{v.title}</h1>
            <p className="muted" style={{ display: 'flex', fontSize: 18, lineHeight: 1.25, whiteSpace: 'nowrap' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{v.channel}</span>
              <span style={{ flex: 'none', whiteSpace: 'pre' }}> · {date} · {duration(v.durationSec)}</span>
            </p>
          </div>
          <h2 className="display" style={{ flex: 'none', fontSize: 32, color: 'var(--yellow)', whiteSpace: 'nowrap' }}>{t('guess.title')}</h2>
        </Kino>
      );
    }
    case 'hlGuess': {
      const a = view.a, b = view.b;
      return (
        <Kino view={view} videoId={b.id} t={t}
          badge={view.mult > 1 && <b className="display" style={{ fontSize: 26, fontWeight: 800, background: RED, borderRadius: 12, padding: '2px 12px' }}>×{view.mult}</b>}
          count={<b>{t('kino.count', { n: view.picked, total: view.players })}</b>}
        >
          <img src={`https://i.ytimg.com/vi/${a.id}/mqdefault.jpg`} alt="" style={{ width: 114, height: 64, objectFit: 'cover', borderRadius: 10, flex: 'none', marginRight: -16 }} />
          <div style={{ width: 290, flex: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <p className="muted" style={{ fontSize: 18, lineHeight: 1.2, ...clamp(1) }}>{a.title}</p>
            <span className="display" style={{ fontSize: 28, lineHeight: 1.1, fontWeight: 800, whiteSpace: 'nowrap' }}>{fmt(a.views, lang)} <span style={{ fontSize: 17 }}>{t('reveal.views')}</span></span>
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <p style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.2, ...clamp(1) }}>{b.title}</p>
            <h2 className="display" style={{ fontSize: 27, lineHeight: 1.1, color: 'var(--yellow)', whiteSpace: 'nowrap' }}>{t('hl.question')}</h2>
          </div>
        </Kino>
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

/** Text nach n Zeilen mit „…“ abschneiden */
const clamp = (n: number): CSSProperties => ({ overflow: 'hidden', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: n, WebkitBoxOrient: 'vertical' });

/**
 * Videoansicht „Kino“: großes Video, der Rand leuchtet in dessen Farben, darunter Zeitbalken und eine Zeile Infos.
 * Über dem Video selbst darf nichts liegen (YouTube-Regel) – alles steht daneben oder darunter.
 */
function Kino({ view, videoId, t, badge, extra, count, children }: { view: any; videoId: string; t: Translate; badge?: ReactNode; extra?: ReactNode; count: ReactNode; children: ReactNode }) {
  const { seconds, fraction, urgency, active } = useCountdown(view.deadline, view.duration);
  // Haben alle getippt, startet ein kurzer neuer Timer: Der Balken bleibt trotzdem auf die ganze Runde bezogen
  const longest = useRef(0);
  longest.current = Math.max(longest.current, view.duration ?? 0);
  const rest = longest.current ? (fraction * (view.duration ?? 0)) / longest.current : 0;
  const urgent = active && urgency !== 'calm';
  const color = urgency === 'critical' ? 'var(--red)' : urgency === 'warn' ? 'var(--orange)' : 'var(--yellow)';
  const side: CSSProperties = { position: 'absolute', top: 28, width: 120, padding: '0 8px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 4 };
  return (
    <>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
        <img src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(44px) saturate(1.4)' }} />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to bottom, rgba(17,13,36,.45), rgba(17,13,36,.5) 60%, var(--bg) 87%)' }} />
        {urgent && <div style={{ position: 'absolute', inset: 0, boxShadow: `inset 0 0 120px 20px ${color}`, animation: `upVignette ${urgency === 'critical' ? '.5s' : '1s'} ease-in-out infinite` }} />}
      </div>
      <div style={{ ...side, left: 0 }}>
        <span style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.15 }}>{t('kino.video')}</span>
        <span className="display" style={{ fontSize: view.total > 9 ? 32 : 38, fontWeight: 800, lineHeight: 1.15, whiteSpace: 'nowrap' }}>{view.n}/{view.total}</span>
        {badge}
      </div>
      <VideoSlot />
      <div style={{ ...side, right: 0 }}>
        <span style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.15 }}>{t('kino.left')}</span>
        <span role="timer" className="display" style={{ fontSize: 46, fontWeight: 800, lineHeight: 1, color: urgency === 'critical' ? '#fff' : color, fontVariantNumeric: 'tabular-nums', animation: urgent ? `upBeat ${urgency === 'critical' ? '.5s' : '.8s'} ease-in-out infinite` : undefined }}>{seconds}</span>
        {extra}
      </div>
      <div aria-hidden="true" style={{ position: 'absolute', left: 120, top: 617, width: 1040, height: 10, borderRadius: 5, background: 'var(--line)' }}>
        <div style={{ position: 'relative', width: `${rest * 100}%`, height: '100%', borderRadius: 5, background: color, transition: 'width .25s linear, background .3s' }}>
          <span style={{ position: 'absolute', right: -11, top: -6, width: 22, height: 22, borderRadius: '50%', background: color, transition: 'background .3s' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 120, top: 638, width: 1040, height: 72, display: 'flex', alignItems: 'center', gap: 32 }}>
        {children}
        <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, fontSize: 20, lineHeight: 1.15 }}>{count}</div>
      </div>
    </>
  );
}

/** kleines gelbes „×2“ */
function JokerBadge({ size = 18 }: { size?: number }) {
  return <b className="display" style={{ display: 'inline-block', background: 'var(--yellow)', color: '#110D24', borderRadius: size / 2.5, padding: `${size / 9}px ${size / 2.5}px`, fontSize: size, lineHeight: 1.1, fontWeight: 800 }}>×2</b>;
}

/** Handy: Joker „Doppelte Punkte“ – an- und abwählbar, solange die Zeit läuft; danach verbraucht */
function JokerButton({ joker, t, send }: { joker?: 'free' | 'set' | 'used' | null; t: Translate; send: (a: any) => void }) {
  if (!joker) return null;
  if (joker === 'used') return <p className="muted" style={{ textAlign: 'center', fontSize: 14 }}>{t('joker.used')}</p>;
  const on = joker === 'set';
  return (
    <button type="button" className={`up-btn full ${on ? '' : 'ghost'}`} aria-pressed={on} onClick={() => { vibrate(15); send({ type: 'joker', on: !on }); }} style={{ minHeight: 52, fontSize: 17 }}>
      {on ? t('joker.on') : t('joker.ask')}
    </button>
  );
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
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>{ids.map((p) => (
          <span key={p.id} style={{ position: 'relative' }}>
            <Avatar player={p} size={ids.length > 12 ? 34 : 46} />
            {done && (view.jokers as string[]).includes(p.id) && <span className="anim-pop" style={{ position: 'absolute', right: -6, bottom: -4, display: 'flex' }}><JokerBadge size={ids.length > 12 ? 11 : 15} /></span>}
          </span>
        ))}</div>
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

/** Platzhalter: Hierhin legt sich der eine YouTube-Player (siehe TvPlayer). */
function VideoSlot() {
  return <div data-video-slot style={{ position: 'absolute', left: 120, top: 20, width: 1040, height: 585, borderRadius: 20, background: '#000', boxShadow: '0 18px 60px rgba(0,0,0,.6)' }} />;
}

/**
 * Ein einziger YouTube-Player für das ganze Spiel. Er bleibt zwischen den Runden bestehen und lädt nur das nächste
 * Video, damit eine einmal erteilte Ton-Erlaubnis des Browsers für alle weiteren Videos gilt.
 * Stumm geschaltet wird nur, wenn der Browser den Ton wirklich blockiert – nicht, wenn das Video bloß langsam lädt.
 * `videoId` null = gerade kein Video (Player pausiert unsichtbar). `round` unterscheidet gleiche Videos.
 */
function TvPlayer({ videoId, round, t }: { videoId: string | null; round: number; t: Translate }) {
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<any>(null);
  const ready = useRef(false);
  const wanted = useRef<string | null>(null);
  const watcher = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const [muted, setMuted] = useState(false);
  const [rect, setRect] = useState({ left: 120, top: 20, width: 1040, height: 585 });

  // Player auf den Platzhalter legen (Maße in Bühnen-Pixeln, unabhängig von der Fenstergröße)
  useLayoutEffect(() => {
    const stage = frame.current?.offsetParent as HTMLElement | null;
    const slot = stage?.querySelector<HTMLElement>('[data-video-slot]');
    if (!stage || !slot) return;
    const a = stage.getBoundingClientRect(), b = slot.getBoundingClientRect();
    const k = a.width / stage.offsetWidth || 1;
    const r = { left: Math.round((b.left - a.left) / k), top: Math.round((b.top - a.top) / k), width: slot.offsetWidth, height: slot.offsetHeight };
    setRect((old) => (old.left === r.left && old.top === r.top && old.width === r.width && old.height === r.height ? old : r));
  });

  const playMuted = () => {
    clearInterval(watcher.current);
    player.current?.mute?.();
    player.current?.playVideo?.();
    setMuted(true);
  };

  const playLoud = () => {
    const p = player.current;
    if (!ready.current || !p) return;
    setMuted(false);
    p.unMute();
    p.setVolume(70);
    p.playVideo();
    // Beobachten: Laden (3) ist in Ordnung. Nur wenn das Video stehen bleibt, blockiert der Browser den Ton.
    clearInterval(watcher.current);
    const patience = (navigator as any).userActivation?.hasBeenActive ? 12 : 6;
    let ticks = 0, stuck = 0;
    watcher.current = setInterval(() => {
      const state = p.getPlayerState?.();
      if (state === 1 && p.isMuted?.()) p.unMute();
      stuck = state === 1 || state === 3 || state === 0 ? 0 : stuck + 1;
      if (stuck >= patience) playMuted();
      else if (++ticks > 40) clearInterval(watcher.current);
    }, 500);
  };

  const active = videoId != null;
  useEffect(() => {
    wanted.current = videoId;
    if (!videoId) {
      clearInterval(watcher.current);
      setMuted(false);
      if (ready.current) player.current.pauseVideo();
      return;
    }
    if (player.current) {
      if (ready.current) {
        player.current.loadVideoById(videoId);
        playLoud();
      }
      return;
    }
    void loadYouTubeApi().then((YT) => {
      if (player.current || !box.current) return;
      const el = document.createElement('div');
      box.current.innerHTML = '';
      box.current.appendChild(el);
      player.current = new YT.Player(el, {
        videoId, width: '100%', height: '100%', host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 1, controls: 0, modestbranding: 1, rel: 0, playsinline: 1, iv_load_policy: 3 },
        events: {
          onReady: () => {
            if (!player.current) return;
            ready.current = true;
            if (!wanted.current) return player.current.pauseVideo();
            if (wanted.current !== videoId) player.current.loadVideoById(wanted.current);
            playLoud();
          },
          // Endlosschleife
          onStateChange: (e: any) => {
            if (e.data === 0 && wanted.current) {
              player.current?.seekTo?.(0);
              player.current?.playVideo?.();
            }
          },
          onAutoplayBlocked: () => { if (ready.current && wanted.current) playMuted(); },
        },
      });
    });
  }, [videoId, round]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    clearInterval(watcher.current);
    try { player.current?.destroy?.(); } catch { /* egal */ }
    player.current = null;
    ready.current = false;
  }, []);

  // Blockiert: ein Klick oder Tastendruck irgendwo schaltet den Ton ein
  useEffect(() => {
    if (!muted) return;
    window.addEventListener('pointerdown', playLoud);
    window.addEventListener('keydown', playLoud);
    return () => {
      window.removeEventListener('pointerdown', playLoud);
      window.removeEventListener('keydown', playLoud);
    };
  }, [muted]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={frame} aria-hidden={!active} style={{ position: 'absolute', ...rect, zIndex: 1, opacity: active ? 1 : 0, pointerEvents: active ? undefined : 'none' }}>
      {/* Klicks gehen an UP!, nicht an YouTube – sonst hielte ein Klick das Video an, statt den Ton einzuschalten */}
      <div ref={box} style={{ width: '100%', height: '100%', borderRadius: 20, overflow: 'hidden', pointerEvents: 'none' }} />
      {/* neben dem Video, nicht darauf */}
      {active && muted && <button className="up-btn small" style={{ position: 'absolute', left: -112, bottom: 0, width: 104, padding: '10px 6px', fontSize: 16, lineHeight: 1.15 }}>{t('sound.on')}</button>}
    </div>
  );
}

/** Vor dem ersten Video: Der Browser erlaubt Ton erst nach einem Klick auf dem TV-Bildschirm */
function SoundHint({ t }: { t: Translate }) {
  const [ok, setOk] = useState(() => sfx.unlocked);
  useEffect(() => {
    const check = () => setOk(sfx.unlocked);
    check();
    const off = sfx.subscribe(check);
    return () => void off();
  }, []);
  if (ok || (navigator as any).userActivation?.hasBeenActive) return null;
  return <p className="anim-pop" style={{ fontSize: 22, fontWeight: 700, color: 'var(--yellow)' }}>{t('sound.hint')}</p>;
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
  // gleich nah, aber nur einer mit Joker: dann ist die einfache Punktzahl gemeint, die Joker stehen darunter
  const top = winnerEntries.length ? Math.min(...winnerEntries.map((e) => e.points)) : 0;
  const jokerNames = (view.jokers as string[]).map((id) => player(id)?.name).filter(Boolean).join(', ');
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
              {(phase === 'done' || phase === 'all') && jokerNames && (
                <span className="anim-pop" style={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><JokerBadge size={13} /> {jokerNames}</span>
              )}
              {(phase === 'done' || phase === 'all') && !jokerNames && mode !== 'best' && (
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
          <JokerButton joker={view.joker} t={t} send={send} />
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
          {view.joker && <p style={{ fontSize: 16, fontWeight: 700 }}><JokerBadge size={15} /> {t('joker.result')}</p>}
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
          <JokerButton joker={view.joker} t={t} send={send} />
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
          {view.joker && <p style={{ fontSize: 16, fontWeight: 700 }}><JokerBadge size={15} /> {t('joker.result')}</p>}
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
