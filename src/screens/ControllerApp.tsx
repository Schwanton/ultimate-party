import { useCallback, useEffect, useRef, useState } from 'react';
import { ANIMALS, type Animal } from '@up/sdk';
import { deviceId, net, useNet, loadLook, loadSession, saveLook, saveSession } from '../net';
import { guessLang, useT } from '../i18n';
import { clientGame } from '../registry';
import { Avatar, Logo, useKeepAwake, vibrate } from '../ui';
import { OlympiaPhone, olympiaRunning } from './Olympia';
import { useFinaleRunning } from './finale';
import { FilmPhone } from './Film';
import { PhoneIntro, PhoneLobby, listGames } from './PhoneLobby';
import { ReportButton, ReportSheet } from './Melden';
import { PhoneWrite } from './Fragenpakete';
import { FeedbackCard } from './Spieldaten';
import { PhoneSettings } from './PhoneSettings';
import { offeredGames } from './SettingsParts';
import { PhoneParty, PhoneShow } from './Rueckblick';
import { useShowRunning } from './RueckblickShow';
import { PauseIcon, PhonePause, PlayIcon } from './Pause';

const params = new URLSearchParams(location.search);

/** Letzter Entwurf (Aktion mit draft: true) – wird nach einem Verbindungsabbruch erneut geschickt */
let lastDraft: { action: unknown; at: number } | null = null;

async function tryResume(): Promise<boolean> {
  const saved = loadSession('player');
  const code = params.get('r')?.toUpperCase();
  if (!saved || (code && saved.code !== code)) return false;
  let res = await net.request('resume', saved);
  // Vom TV entfernt, während das Handy gesperrt war: nicht von selbst zurückkommen
  if (res.error === 'kicked') {
    saveSession('player', null);
    net.set({ kicked: true });
    return false;
  }
  // Länger gesperrt und deshalb aus der Lobby verschwunden, oder UP! wurde neu gestartet (z. B. Update):
  // mit gleichem Namen und Bild automatisch wieder beitreten
  if (!res.ok && (res.error === 'session_expired' || res.error === 'room_not_found' || res.error === 'room_restarted') && saved.name) {
    const look = loadLook();
    const avatar = look.animal ? { kind: 'animal', animal: look.animal } : saved.avatar;
    for (let i = 0; i < 8; i++) {
      const j = await net.request('join', { code: saved.code, name: saved.name, avatar, photo: look.photo, device: deviceId() });
      if (j.ok) {
        saveSession('player', { code: j.code, token: j.token, name: saved.name, avatar });
        return true;
      }
      if (j.error !== 'room_not_found') break;
      await new Promise((r) => setTimeout(r, 2000)); // Fernseher ist evtl. noch nicht wieder da
    }
    res = { ok: false };
  }
  if (!res.ok) saveSession('player', null);
  if (res.ok && lastDraft && Date.now() - lastDraft.at < 60_000) net.send('action', { action: lastDraft.action });
  return !!res.ok;
}

export function ControllerApp() {
  const s = useNet();
  const [joined, setJoined] = useState(false);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    net.onOpen = async () => {
      const ok = await tryResume();
      setJoined(ok);
      setChecked(true);
    };
    net.start();
  }, []);

  // Name und Tier fürs automatische Wieder-Beitreten aktuell halten
  const meKey = s.me ? `${s.me.name}|${JSON.stringify(s.me.avatar)}` : '';
  useEffect(() => {
    const cur = loadSession('player');
    if (!s.me || !cur) return;
    saveSession('player', { ...cur, name: s.me.name, avatar: s.me.avatar.kind === 'animal' ? s.me.avatar : undefined });
  }, [meKey]);

  const lang = s.room?.lang ?? guessLang();
  const t = useT(lang, s.room?.phase === 'game' ? s.room.gameId : null);

  if (s.kicked) {
    return <div className="up-phone"><p style={{ margin: 'auto', fontSize: 20 }}>{t('status.kicked')}</p></div>;
  }
  if (!checked) {
    return <div className="up-phone" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '100dvh' }}><Logo size={48} /></div>;
  }
  if (!joined || !s.room || !s.me) {
    return <JoinForm onJoined={() => setJoined(true)} />;
  }
  return <InRoom />;
}

/* ---------------- Beitreten ---------------- */

function JoinForm({ onJoined }: { onJoined: () => void }) {
  const lang = guessLang();
  const t = useT(lang);
  const [code, setCode] = useState((params.get('r') ?? '').toUpperCase().slice(0, 4));
  const [name, setName] = useState(params.get('name') ?? (() => { try { return localStorage.getItem('up:name') ?? ''; } catch { return ''; } })());
  // Bild vom letzten Mal behalten, sonst ein zufälliges Tier
  const [look] = useState(loadLook);
  const [animal] = useState<Animal>(() => look.animal ?? ANIMALS[Math.floor(Math.random() * ANIMALS.length)]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const join = async () => {
    setBusy(true);
    setError(null);
    const res = await net.request('join', { code, name, avatar: { kind: 'animal', animal }, photo: look.photo, device: deviceId() });
    setBusy(false);
    if (!res.ok) return setError(t(`error.${res.error}`));
    try { localStorage.setItem('up:name', name.trim()); } catch { /* egal */ }
    saveSession('player', { code: res.code, token: res.token, name: name.trim(), avatar: { kind: 'animal', animal } });
    saveLook({ ...look, animal });
    onJoined();
  };

  // Entwicklermodus: simulierte Handys treten automatisch bei
  const auto = useRef(false);
  useEffect(() => {
    if (params.get('auto') === '1' && code.length === 4 && name && !auto.current) {
      auto.current = true;
      void join();
    }
  });

  return (
    <form className="up-phone up-phone-scroll" onSubmit={(e) => { e.preventDefault(); void join(); }}>
      <div style={{ display: 'flex', justifyContent: 'center', padding: '28px 0 8px' }}><Logo size={56} /></div>
      <h1 style={{ fontSize: 34, fontWeight: 800, textAlign: 'center' }}>{t('join.title')}</h1>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        {look.photo
          ? <img src={look.photo} alt="" width={96} height={96} style={{ borderRadius: '50%', objectFit: 'cover', border: '4px solid #FFD447' }} />
          : <Avatar avatar={{ kind: 'animal', animal }} color="#FFD447" size={96} />}
      </div>
      <label className="up-label" htmlFor="code">{t('join.code')}</label>
      <input id="code" className="up-input display" value={code} maxLength={4} autoCapitalize="characters" autoComplete="off" inputMode="text"
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
        style={{ fontSize: 32, letterSpacing: '0.4em', textAlign: 'center', fontWeight: 800 }} placeholder="ABCD" />
      <label className="up-label" htmlFor="name">{t('join.name')}</label>
      <input id="name" className="up-input" value={name} maxLength={16} autoComplete="nickname" placeholder={t('join.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
      <button className="up-btn big full" disabled={busy || code.length !== 4 || !name.trim()}>{t('join.button')}</button>
    </form>
  );
}

/* ---------------- Im Raum ---------------- */

function InRoom() {
  // Handy bleibt wach, solange man im Raum ist
  useKeepAwake();
  const s = useNet();
  const room = s.room!;
  const me = s.me!;
  const t = useT(room.lang, room.phase === 'game' ? room.gameId : null);
  const [picking, setPicking] = useState(false);
  // Rückblick: öffnet jeder nur für sich; geht zu, sobald ein Spiel startet, und auf, wenn die Party beendet wird
  const [partyOpen, setPartyOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  // Einstellungen am Handy: nur für den VIP, gehen zu, wenn ein Spiel startet oder die Krone weitergeht
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [writing, setWriting] = useState(false);
  const busy = room.phase === 'game' || !!room.intro || !!room.olympia;
  useEffect(() => { if (busy) { setPartyOpen(false); setWriting(false); } }, [busy]);
  const ended = room.party?.ended;
  const wasEnded = useRef(ended);
  useEffect(() => {
    if (ended && wasEnded.current === false) setPartyOpen(true);
    wasEnded.current = ended;
  }, [ended]);
  const player = (id: string) => room.players.find((p) => p.id === id);
  const isVip = room.vipId === me.id;
  const noSettings = !isVip || room.phase === 'game' || !!room.intro || olympiaRunning(room);
  useEffect(() => { if (noSettings) setSettingsOpen(false); }, [noSettings]);
  const send = useCallback((action: any) => {
    if (action?.draft === true) lastDraft = { action, at: Date.now() };
    else if (action && typeof action === 'object') lastDraft = null; // echte Eingabe ersetzt den Entwurf
    net.send('action', { action });
  }, []);

  // Kurz vibrieren, wenn eine neue Aufgabe kommt
  const lastScreen = useRef<string | null>(null);
  useEffect(() => {
    const key = s.view?.screen ?? null;
    if (key && key !== lastScreen.current && s.view?.input) vibrate(40);
    lastScreen.current = key;
  }, [s.view]);

  // Enthüllung am Spielende: Das Handy verrät den Platz erst, wenn der Sieger am TV steht
  const secret = useFinaleRunning(room, 'winner') && !room.finale?.known;
  const revealing = useFinaleRunning(room, 'total');

  const partyShow = useShowRunning(room.party);

  let content;
  if (partyShow) {
    content = <PhoneShow me={me} isVip={isVip} t={t} />;
  } else if (secret) {
    content = (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, textAlign: 'center' }}>
        <Avatar player={me} size={120} />
        <h1 style={{ fontSize: 32, lineHeight: 1.15 }}>{t('finale.look')}</h1>
        <p className="muted" style={{ fontSize: 18, lineHeight: 1.35 }}>{t('finale.lookText')}</p>
      </div>
    );
  } else if (room.phase === 'game' && room.film) {
    content = <FilmPhone me={me} isVip={isVip} t={t} />;
  } else if (room.phase === 'game' && room.gameId) {
    const Controller = clientGame(room.gameId)?.client.Controller;
    content = s.view && Controller ? (
      <Controller key={room.gameId} view={s.view} room={room} me={me} t={t} player={player} send={send} />
    ) : (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, textAlign: 'center' }}>
        <Avatar player={me} size={96} />
        <p style={{ fontSize: 19 }}>{t('game.spectating')}</p>
      </div>
    );
  } else if (room.intro) {
    content = <PhoneIntro room={room} me={me} t={t} />;
  } else if (olympiaRunning(room)) {
    content = <OlympiaPhone room={room} me={me} games={offeredGames(listGames(true), room)} t={t} />;
  } else if (picking) {
    content = <AvatarPicker onDone={() => setPicking(false)} />;
  } else if (settingsOpen && !noSettings) {
    content = <PhoneSettings onClose={() => setSettingsOpen(false)} />;
  } else if (writing && !busy) {
    content = <PhoneWrite games={offeredGames(listGames(true), room)} onClose={() => setWriting(false)} />;
  } else if (partyOpen && room.party && !busy) {
    content = <PhoneParty room={room} party={room.party} me={me} games={listGames(true)} t={t} onClose={() => setPartyOpen(false)} />;
  } else {
    content = <PhoneLobby onEditAvatar={() => setPicking(true)} onParty={() => setPartyOpen(true)} onSettings={() => setSettingsOpen(true)} onReport={() => setReportOpen(true)} onWrite={() => setWriting(true)} />;
  }

  return (
    <div className="up-phone up-phone-scroll">
      {s.status !== 'open' && (
        <div className="up-chip" style={{ alignSelf: 'center' }}>
          <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--orange)', animation: 'upPulse 1s infinite' }} /> {t('status.reconnecting')}
        </div>
      )}
      {content}
      {room.phase === 'game' && room.finished && !secret && !revealing && <FeedbackCard room={room} me={me} games={listGames(true)} t={t} />}
      {room.phase === 'game' && !room.finished && <PhonePause room={room} t={t} isVip={isVip} />}
      {room.phase === 'game' && !room.finished && isVip && <EndGameButton t={t} paused={!!room.pause} onReport={() => setReportOpen(true)} />}
      {room.phase === 'game' && room.finished && olympiaRunning(room) && (
        <p className="muted" style={{ textAlign: 'center' }}>{t('olympia.medalsSoonPhone')}</p>
      )}
      {room.phase === 'game' && room.finished && !olympiaRunning(room) && revealing && isVip && (
        <button className="up-btn ghost full" onClick={() => net.send('finale:skip')}>{t('finale.skip')}</button>
      )}
      {room.phase === 'game' && room.finished && !olympiaRunning(room) && !revealing && (
        isVip ? (
          <div style={{ display: 'flex', gap: 10 }} className="anim-up">
            <button className="up-btn full" onClick={() => net.request('start')}>{t('game.again')}</button>
            <button className="up-btn ghost full" onClick={() => net.send('lobby')}>{t('game.otherGame')}</button>
          </div>
        ) : (
          <p className="muted" style={{ textAlign: 'center' }}>{t('game.vipDecides', { name: player(room.vipId ?? '')?.name ?? 'VIP' })}</p>
        )
      )}
      {room.phase === 'game' && room.finished && !secret && !revealing && <ReportButton corner t={t} onOpen={() => setReportOpen(true)} />}
      {reportOpen && <ReportSheet room={room} games={listGames(true)} t={t} onClose={() => setReportOpen(false)} />}
    </div>
  );
}

/** VIP: kleiner Knopf oben links über dem Spiel – öffnet das Spielmenü: Pause/Weiter oder Spiel beenden (mit Rückfrage) */
function EndGameButton({ t, paused, onReport }: { onReport: () => void; t: (k: string, v?: Record<string, string | number>) => string; paused: boolean }) {
  const [ask, setAsk] = useState<false | 'menu' | 'end'>(false);
  return (
    <>
      <button type="button" aria-label={t('game.menu')} title={t('game.menu')} onClick={() => setAsk('menu')} style={{
        position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 6px)', left: 'calc(env(safe-area-inset-left, 0px) + 6px)', zIndex: 93,
        width: 36, height: 36, padding: 0, border: 0, borderRadius: '50%', background: 'rgba(17,13,36,.72)', color: '#fff',
        boxShadow: '0 0 0 1.5px rgba(255,255,255,.25)', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.85,
      }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      {ask && (
        <div onClick={() => setAsk(false)} style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'rgba(10,7,22,.78)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div role="alertdialog" aria-modal="true" aria-label={t('game.menu')} className="up-card anim-pop" onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: 12, padding: 20 }}>
            {ask === 'menu' ? (
              <>
                <p style={{ fontSize: 18, fontWeight: 700 }}>{t('game.menu')}</p>
                <button className="up-btn full" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }} onClick={() => { setAsk(false); net.send('pause', { paused: !paused }); }}>
                  {paused ? <PlayIcon size={22} /> : <PauseIcon size={22} />} {paused ? t('game.resume') : t('game.pause')}
                </button>
                <button className="up-btn full" style={{ background: 'var(--red)', boxShadow: '0 5px 0 #A81B2B', color: '#fff' }} onClick={() => setAsk('end')}>{t('game.end')}</button>
                <button className="up-btn ghost full" onClick={() => { setAsk(false); onReport(); }}>{t('report.button')}</button>
                <button className="up-btn ghost full" onClick={() => setAsk(false)}>{t('common.cancel')}</button>
              </>
            ) : (
              <>
                <p style={{ fontSize: 18, fontWeight: 700 }}>{t('game.endConfirm')}</p>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button className="up-btn ghost full" onClick={() => setAsk(false)}>{t('common.cancel')}</button>
                  <button className="up-btn full" style={{ background: 'var(--red)', boxShadow: '0 5px 0 #A81B2B', color: '#fff' }} onClick={() => { setAsk(false); net.send('lobby'); }}>{t('game.end')}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/* ---------------- Avatar wählen ---------------- */

async function resizeImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const size = 320;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const s = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function AvatarPicker({ onDone }: { onDone: () => void }) {
  const s = useNet();
  const room = s.room!;
  const me = s.me!;
  const t = useT(room.lang);
  const [error, setError] = useState<string | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const current = me.avatar;

  const pick = (animal: Animal) => {
    net.send('profile', { avatar: { kind: 'animal', animal } });
    saveLook({ animal });
  };
  // Name ändern: Entwurf lokal, gesendet beim Verlassen des Felds, mit Enter oder „Fertig“
  const [nameDraft, setNameDraft] = useState(me.name);
  const [nameFocus, setNameFocus] = useState(false);
  useEffect(() => { if (!nameFocus) setNameDraft(me.name); }, [me.name, nameFocus]);
  const saveName = () => {
    const name = nameDraft.replace(/\s+/g, ' ').trim();
    if (!name) { setNameDraft(me.name); return; }
    if (name === me.name) return;
    net.send('profile', { name });
    try { localStorage.setItem('up:name', name); } catch { /* egal */ }
  };
  const onFile = async (file?: File) => {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeImage(file);
      const res = await net.request('photo', { dataUrl });
      if (res.ok) saveLook({ ...loadLook(), photo: dataUrl });
      else setError(t(`error.${res.error}`));
    } catch {
      setError(t('error.invalid_image'));
    }
  };

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h1 style={{ fontSize: 28, fontWeight: 800 }}>{t('avatar.title')}</h1>
        <p className="muted" style={{ fontSize: 14 }}>{t('avatar.subtitle')}</p>
      </div>
      <section className="up-card" style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '16px 20px' }}>
        <span className="anim-pop" key={JSON.stringify(current)}><Avatar player={me} size={96} /></span>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label className="up-label" htmlFor="rename" style={{ fontSize: 13 }}>{t('avatar.name')}</label>
          <input id="rename" className="up-input display" value={nameDraft} maxLength={16} autoComplete="nickname" enterKeyHint="done"
            style={{ fontSize: 22, fontWeight: 800, padding: '8px 12px', minHeight: 48, width: '100%' }}
            onFocus={() => setNameFocus(true)} onBlur={() => { setNameFocus(false); saveName(); }}
            onChange={(e) => setNameDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
          <span className="muted" style={{ fontSize: 15 }}>{current.kind === 'animal' ? t(`animal.${current.animal}`) : t('animal.photo')}</span>
        </div>
      </section>
      <div role="radiogroup" aria-label={t('avatar.title')} style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px 10px' }}>
        {ANIMALS.map((a) => {
          const sel = current.kind === 'animal' && current.animal === a;
          return (
            <button key={a} type="button" role="radio" aria-checked={sel} onClick={() => pick(a)}
              style={{ minHeight: 96, padding: '8px 2px', borderRadius: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, background: sel ? 'var(--surface-2)' : 'transparent', border: `3px solid ${sel ? '#fff' : 'transparent'}` }}>
              <Avatar avatar={{ kind: 'animal', animal: a }} color={me.color} size={58} />
              <span style={{ fontSize: 12, fontWeight: 700, lineHeight: 1.2, textAlign: 'center', hyphens: 'auto' }} lang={room.lang}>{t(`animal.${a}`)}</span>
            </button>
          );
        })}
      </div>
      {room.settings.allowPhotos && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--faint)', fontSize: 14 }}>
            <span style={{ flex: 1, height: 2, background: 'var(--surface-2)' }} />{t('avatar.orPhoto')}<span style={{ flex: 1, height: 2, background: 'var(--surface-2)' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button type="button" className="up-btn ghost" onClick={() => cameraRef.current?.click()}>{t('avatar.take')}</button>
            <button type="button" className="up-btn ghost" onClick={() => uploadRef.current?.click()}>{t('avatar.upload')}</button>
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <input ref={uploadRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <p className="faint" style={{ fontSize: 13, textAlign: 'center', marginTop: -6 }}>{t('avatar.photoNote')}</p>
        </>
      )}
      {error && <p className="up-error">{error}</p>}
      <div style={{ flex: 1 }} />
      <button className="up-btn big full" onClick={() => { saveName(); onDone(); }}>{t('avatar.done')}</button>
    </>
  );
}
