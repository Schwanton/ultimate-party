import { useEffect, useMemo, useState } from 'react';
import type { ControllerViewProps, GameClientModule, HostViewProps, PlayerInfo, Translate } from '@up/sdk';
import { Avatar, Confetti, Crown, HostHeader, HostTimer, PhoneTimer, PhoneWait, Podium, Scoreboard, sfx, useDraft, useServerNow, vibrate } from '@up/ui';
import { Strahl } from './strahl';

const GREEN = '#4BE3A1';
const GREEN_D = '#1E9E6A';

function fmt(n: number, lang: string) {
  return new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-US').format(n);
}

/** „1,2 Mio.“ / „1.2M“ */
function short(n: number, lang: string, t: Translate) {
  const nf = (x: number) => new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: 1 }).format(x);
  if (n >= 1e12) return `${nf(n / 1e12)} ${t('unit.t')}`;
  if (n >= 1e9) return `${nf(n / 1e9)} ${t('unit.b')}`;
  if (n >= 1e6) return `${nf(n / 1e6)} ${t('unit.m')}`;
  if (n >= 1e4) return `${nf(n / 1e3)} ${t('unit.k')}`;
  return fmt(n, lang);
}

/** große Antwort: ab 1 Million in Worten („23,25 Millionen“), sonst mit Tausenderpunkten */
function big(n: number, lang: string, t: Translate) {
  const nf = (x: number) => new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-US', { maximumFractionDigits: 2 }).format(x);
  if (n >= 1e12) return `${nf(n / 1e12)} ${t('word.t')}`;
  if (n >= 1e9) return `${nf(n / 1e9)} ${t('word.b')}`;
  if (n >= 1e6) return `${nf(n / 1e6)} ${t('word.m')}`;
  return fmt(n, lang);
}

function info(view: any, t: Translate) {
  return `${t('question', { n: view.n, total: view.total })}${view.mult > 1 ? ' · ' + t('mult', { n: view.mult }) : ''}`;
}

/* ================= TV ================= */

function Host(props: HostViewProps) {
  const { view, t, player } = props;
  switch (view.screen) {
    case 'intro':
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, textAlign: 'center' }}>
          <span className="up-tag anim-pop" style={{ background: GREEN, color: '#110D24', boxShadow: `0 8px 0 ${GREEN_D}`, fontSize: 80, padding: '12px 40px', borderRadius: 26, transform: 'rotate(-3deg)' }}>{t('title')}</span>
          <p className="anim-up" style={{ fontSize: 28, maxWidth: 900, lineHeight: 1.35, animationDelay: '.4s' }}>{t('intro.text')}</p>
          <p className="anim-up up-chip" style={{ fontSize: 22, maxWidth: 1000, lineHeight: 1.35, animationDelay: '.8s', padding: '10px 20px' }}>
            {t(`mode.${view.mode ?? 'podium'}.intro`)}{view.loose && (view.mode === 'distance' || view.mode === 'bonus') ? ` ${t('mode.loose')}` : ''} {t('intro.last')}
          </p>
        </div>
      );
    case 'guess': {
      const done = new Set<string>(view.done);
      const ps = (view.players as string[]).map((id) => player(id)).filter(Boolean) as PlayerInfo[];
      const many = ps.length > 24;
      return (
        <>
          <HostHeader title={t('title')} color={GREEN} info={info(view, t)} right={<HostTimer deadline={view.deadline} duration={view.duration} />} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 26, textAlign: 'center' }}>
            <h1 key={view.n} className="anim-up" style={{ fontSize: 56, fontWeight: 800, maxWidth: 1080, lineHeight: 1.15 }}>{view.question}</h1>
            {view.unit && <span className="up-tag" style={{ background: GREEN, color: '#110D24', boxShadow: `0 5px 0 ${GREEN_D}`, fontSize: 24 }}>{t('guess.unit', { unit: view.unit })}</span>}
          </div>
          {many ? (
            <div style={{ display: 'flex', justifyContent: 'center', paddingBottom: 10 }}>
              <span className="up-chip" style={{ fontSize: 18 }}>{t('guess.count', { n: done.size, total: ps.length })}</span>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap', paddingBottom: 10 }}>
              {ps.map((p) => (
                <div key={p.id} style={{ position: 'relative', animation: done.has(p.id) ? 'upPop .4s ease-out' : undefined }}>
                  <Avatar player={p} size={ps.length > 12 ? 48 : 60} dim={!done.has(p.id)} />
                  {done.has(p.id) && <span style={{ position: 'absolute', right: -6, bottom: -4, width: 24, height: 24, borderRadius: '50%', background: 'var(--green)', color: '#110D24', fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓</span>}
                </div>
              ))}
            </div>
          )}
        </>
      );
    }
    case 'bet': {
      const done = new Set<string>(view.done);
      const opts = view.options as { v: number; by: string[] }[];
      const lang = props.room.lang;
      return (
        <>
          <HostHeader title={t('title')} color={GREEN} info={info(view, t)} right={<HostTimer deadline={view.deadline} duration={view.duration} />} />
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h1 style={{ fontSize: 44 }}>{t('bet.title')}</h1>
            <p className="muted" style={{ fontSize: 22, maxWidth: 1000, margin: '0 auto' }}>{view.question}</p>
          </div>
          <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', gap: 14, alignContent: 'center', justifyContent: 'center' }}>
            {opts.map((o, i) => (
              <div key={o.v} className="up-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, minWidth: 150, padding: '12px 18px', animation: `upPop .4s ease-out ${(i * 0.06).toFixed(2)}s both` }}>
                <span className="display" style={{ fontSize: opts.length > 8 ? 24 : 32, fontWeight: 800 }}>{short(o.v, lang, t)}</span>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center', maxWidth: 200 }}>
                  {o.by.map((id) => player(id)).filter(Boolean).map((p) => <Avatar key={p!.id} player={p!} size={28} flat />)}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', paddingBottom: 8 }}>
            <span className="up-chip" style={{ fontSize: 18 }}>{t('bet.count', { n: done.size, total: (view.players as string[]).length })}</span>
          </div>
        </>
      );
    }
    case 'reveal':
      return <HostReveal {...props} />;
    case 'scores': {
      const rows = Object.keys(view.after).map((id) => ({ player: player(id)!, before: view.before[id] ?? 0, after: view.after[id] })).filter((r) => r.player);
      return (
        <>
          <HostHeader title={t('title')} color={GREEN} info={t('scores.title')} />
          <h1 style={{ fontSize: 36 }}>{t('scores.title')}</h1>
          <Scoreboard rows={rows} />
        </>
      );
    }
    case 'final':
      return (
        <>
          <HostHeader title={t('title')} color={GREEN} info={t('final.title')} />
          <Podium t={t} ranking={view.ranking} player={player} pointsLabel={t('common.points')} />
        </>
      );
  }
  return null;
}

interface Entry { playerId: string; guess: number; place: number; points: number; exact: boolean }

/**
 * Zahlenstrahl: Die Säule fährt hoch, Tipps erscheinen beim Erreichen, an der echten Zahl wird kurz angehalten,
 * danach geht es weiter bis zum höchsten Tipp. Die Skala wächst mit.
 */
function HostReveal({ view, t, player, room }: HostViewProps) {
  const lang = room.lang;
  const entries = (view.entries as Entry[]).filter((e) => player(e.playerId));
  const mode: string = view.mode ?? 'podium';
  /** „Genau!“ nur bei exaktem Treffer; bei „Entfernung + Bonus“ zählt schon „fast genau“ (höchstens 5 % daneben) */
  const hit = (guess: number, exact: boolean) => (guess === view.answer ? t('reveal.exact') : mode === 'bonus' && exact ? t('reveal.almost') : '');
  const podium = entries.filter((e) => e.place <= (mode === 'best' ? 1 : 3)).sort((a, b) => a.place - b.place);
  const medal = ['🥇', '🥈', '🥉'];
  return (
    <>
      <HostHeader title={t('title')} color={GREEN} info={info(view, t)} />
      <Strahl
        answer={view.answer} startAt={view.startAt} player={player} color={GREEN} planOptions={view.plan}
        entries={entries.map((e) => ({ playerId: e.playerId, guess: e.guess, win: e.place === 1, badge: e.points ? `+${e.points}` : undefined }))}
        short={(n) => short(n, lang, t)}
        answerText={`${big(view.answer, lang, t)}${view.unit ? ` ${view.unit}` : ''}`}
        answerNote={view.note ?? undefined}
        labels={{ placing: t('reveal.placing'), zoom: t('reveal.zoom'), out: (names) => t('reveal.out', { names }), drum: t('reveal.drum'), answer: t('reveal.answer'), all: t(`mode.${mode}.all`) }}
      >
        {(phase) => (
          <div style={{ width: 600, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="display" style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.2 }}>{view.question}</p>
            {(phase === 'done' || phase === 'all') && (
              <div className="anim-pop" style={{ display: 'flex', gap: 8, flexWrap: 'nowrap', alignItems: 'center', minWidth: 0 }}>
                {podium.length === 0 && <b style={{ fontSize: 18 }}>{t('reveal.noGuess')}</b>}
                {podium.slice(0, 4).map((e) => {
                  const p = player(e.playerId)!;
                  return (
                    <span key={e.playerId} style={{ flex: e.place === 1 ? '0 0 auto' : '0 1 auto', maxWidth: e.place === 1 ? 330 : 220, minWidth: 0, display: 'inline-flex', alignItems: 'center', gap: 8, background: e.place === 1 ? GREEN : 'var(--surface)', color: e.place === 1 ? '#110D24' : '#fff', borderRadius: 14, padding: '5px 12px 5px 6px' }}>
                      <span style={{ fontSize: 20, flex: 'none' }}>{medal[e.place - 1]}</span>
                      <span style={{ flex: 'none', display: 'inline-flex' }}><Avatar player={p} size={28} flat={e.place === 1} /></span>
                      <b style={{ fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{p.name}{e.place === 1 && hit(e.guess, e.exact) ? ` · ${hit(e.guess, e.exact)}` : ''}</b>
                      <b className="display" style={{ fontSize: 16, flex: 'none' }}>+{e.points}</b>
                    </span>
                  );
                })}
              </div>
            )}
            {(phase === 'done' || phase === 'all') && view.bets && (
              <div className="anim-up" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 16, fontWeight: 700 }}>🪙 {view.bets.winners.length ? t('bet.winners', { n: view.bets.points }) : t('bet.none')}</span>
                {(view.bets.winners as string[]).slice(0, 12).map((id) => player(id)).filter(Boolean).map((p) => <Avatar key={p!.id} player={p!} size={26} flat />)}
              </div>
            )}
            {(phase === 'done' || phase === 'all') && view.source && (
              <span className="faint" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t('reveal.source', { source: view.source })}</span>
            )}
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

function Keypad({ lang, t, initial, unit, onSubmit, onDraft, deadline }: { lang: string; t: Translate; initial: number | null; unit: string; onSubmit: (n: number) => void; onDraft?: (n: number | null) => void; deadline?: number }) {
  const [digits, setDigits] = useState(initial != null ? String(initial) : '');
  const value = digits ? Number(digits) : 0;
  // Eingetippte Zahl automatisch übertragen – zählt bei Zeitablauf, auch ohne „Abschicken“
  useDraft(digits ? value : null, onDraft, deadline);
  const press = (d: string) => {
    vibrate(8);
    setDigits((cur) => {
      const next = (cur === '0' ? '' : cur) + d;
      return next.length > 15 ? cur : next.replace(/^0+(?=\d)/, '');
    });
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="up-card" style={{ textAlign: 'center', padding: '12px 16px' }}>
        <div className="display" style={{ fontSize: digits.length > 12 ? 28 : digits.length > 9 ? 34 : 42, fontWeight: 800, fontVariantNumeric: 'tabular-nums', minHeight: 50 }}>{digits ? fmt(value, lang) : '0'}{unit ? <span style={{ fontSize: 20, opacity: 0.7 }}> {unit}</span> : null}</div>
        <div className="muted" style={{ fontSize: 15, minHeight: 20 }}>{value >= 1e4 ? short(value, lang, t) : ' '}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
        {keys.map((k) => (
          <button key={k} type="button" className="up-btn ghost" style={{ minHeight: 52, fontSize: 24 }} aria-label={k === '⌫' ? t('guess.delete') : k}
            onClick={() => (k === '⌫' ? setDigits((c) => c.slice(0, -1)) : press(k))}>{k}</button>
        ))}
      </div>
      <button type="button" className="up-btn big full" disabled={!digits} onClick={() => onSubmit(value)}>{t('guess.send')}</button>
    </div>
  );
}

function Controller({ view, t, send, me, room }: ControllerViewProps) {
  const now = useServerNow(250);
  const [editing, setEditing] = useState(false);
  useEffect(() => setEditing(false), [view.n, view.guess]);
  const lang = room.lang;
  switch (view.screen) {
    case 'intro':
      return <PhoneWait title={t('title')} text={t('lookAtTv')} emoji={<Avatar player={me} size={96} />} />;
    case 'guess':
      if (view.guess != null && !editing) {
        return (
          <>
            <PhoneTimer deadline={view.deadline} duration={view.duration} />
            <PhoneWait title={t('guess.saved')} text={`${fmt(view.guess, lang)}${view.unit ? ' ' + view.unit : ''}`} emoji={<Avatar player={me} size={96} />} />
            <button className="up-btn ghost full" onClick={() => setEditing(true)}>{t('guess.change')}</button>
          </>
        );
      }
      return (
        <>
          <PhoneTimer deadline={view.deadline} duration={view.duration} hurryText={t('timer.hurry')} />
          <h1 style={{ fontSize: 21, lineHeight: 1.25 }}>{view.question}</h1>
          <Keypad key={`${view.n}`} lang={lang} t={t} initial={view.guess} unit={view.unit} onSubmit={(n) => send({ type: 'guess', value: n })}
            onDraft={(n) => send({ type: 'guessDraft', draft: true, value: n })} deadline={view.deadline} />
        </>
      );
    case 'bet': {
      const opts = view.options as { v: number; by: string[] }[];
      return (
        <>
          <PhoneTimer deadline={view.deadline} duration={view.duration} hurryText={view.selected == null ? t('timer.hurry') : undefined} />
          <h1 style={{ fontSize: 22 }}>{t('bet.phone')}</h1>
          <p className="muted" style={{ fontSize: 15 }}>{t('bet.hint', { n: view.points })}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto' }}>
            {opts.map((o) => {
              const on = view.selected === o.v;
              return (
                <button key={o.v} type="button" className={`up-choice${on ? ' selected' : ''}${view.selected != null && !on ? ' dim' : ''}`} onClick={() => send({ type: 'bet', value: o.v })}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span>{fmt(o.v, lang)}{view.unit ? ` ${view.unit}` : ''}</span>
                  {o.by.includes(me.id) && <span style={{ fontSize: 13, fontWeight: 700, opacity: 0.7 }}>{t('bet.mine')}</span>}
                </button>
              );
            })}
          </div>
        </>
      );
    }
    case 'result':
      if (now < view.doneAt) return <PhoneWait title={t('lookAtTv')} emoji={<Avatar player={me} size={96} />} />;
      return (
        <div className="anim-fade" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center' }}>
          {view.place === 1 && <Confetti pieces={14} />}
          <Avatar player={me} size={100} />
          <p className="muted" style={{ fontSize: 16 }}>{t('reveal.answer')}</p>
          <h1 style={{ fontSize: 34 }}>{big(view.answer, lang, t)} {view.unit}</h1>
          {view.note && <p className="muted" style={{ fontSize: 15, lineHeight: 1.35, maxWidth: 340, marginTop: -6 }}>{view.note}</p>}
          <p style={{ fontSize: 18 }}>{view.guess != null ? t('result.yours', { n: `${fmt(view.guess, lang)} ${view.unit}`.trim() }) : t('result.none')}</p>
          {view.place != null && <p style={{ fontSize: 18, fontWeight: 700 }}>{view.guess === view.answer ? t('reveal.exact') + ' · ' : view.mode === 'bonus' && view.exact ? t('reveal.almost') + ' · ' : ''}{view.of ? t('result.placeOf', { n: view.place, of: view.of }) : t('result.place', { n: view.place })}</p>}
          {view.guess != null && view.guess !== view.answer && (
            <p className="muted" style={{ fontSize: 16 }}>
              {view.year
                ? t(view.high ? 'result.later' : 'result.earlier', { n: Math.abs(view.guess - view.answer) })
                : view.factor != null ? t(view.high ? 'result.high' : 'result.low', { f: factorText(view.factor, lang) }) : null}
            </p>
          )}
          {view.bet && <p style={{ fontSize: 17, fontWeight: 700, color: view.bet.won ? 'var(--green)' : 'var(--muted)' }}>🪙 {view.bet.won ? t('bet.won', { n: view.bet.points }) : t('bet.lost')}</p>}
          <span className="display" style={{ fontSize: 56, fontWeight: 800, color: 'var(--yellow)', textShadow: '0 6px 0 var(--yellow-d)', animation: 'upPop .6s ease-out both' }}>+{view.points + (view.bet?.won ? view.bet.points : 0)}</span>
        </div>
      );
    case 'scoresMe':
    case 'finalMe':
      return <PhoneWait title={t('me.place', { place: view.place, of: view.of })} text={t('me.score', { n: view.score })} emoji={<Avatar player={me} size={110} />} />;
    default:
      return <PhoneWait title={t('lookAtTv')} emoji={<Avatar player={me} size={96} />} />;
  }
}

export default { Host, Controller } satisfies GameClientModule;
