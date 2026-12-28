import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { voterSchedule, votersSeconds } from './timing';
import type { ControllerViewProps, GameClientModule, HostViewProps, PlayerInfo } from '@up/sdk';
import {
  Avatar, ChoiceList, Confetti, Crown, HostHeader, HostPrompt, HostTimer, OwnQuestionsHost, OwnQuestionsPhone, PhoneTimer, PhoneWait, Podium, Scoreboard, TextAnswer, VoterChips, WallHead, sfx, useServerNow, useStream, useWallPages, vibrate,
} from '@up/ui';

const PINK = '#E8336F';

/** Schrittweise Enthüllung: liefert 0,1,2,… zu den angegebenen Zeitpunkten (Sekunden). */
function useSteps(times: number[], key: unknown) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    setStep(0);
    const ids = times.map((s, i) => setTimeout(() => setStep(i + 1), s * 1000));
    return () => ids.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return step;
}

/** Sekunden seit dem Wechsel von key (aktualisiert sich bis zu `until` Sekunden lang) */
function useElapsed(key: unknown, until: number) {
  const [start] = useState(() => ({ key, at: Date.now() }));
  const [, tick] = useState(0);
  if (start.key !== key) {
    start.key = key;
    start.at = Date.now();
  }
  const elapsed = (Date.now() - start.at) / 1000;
  useEffect(() => {
    if (elapsed > until) return;
    const id = setInterval(() => tick((n) => n + 1), 60);
    return () => clearInterval(id);
  }, [key, until, elapsed > until]); // eslint-disable-line react-hooks/exhaustive-deps
  return elapsed;
}

function roundInfo(view: any, t: HostViewProps['t']) {
  const r = view.round === view.totalRounds ? t('roundFinal') : t('round', { n: view.round, total: view.totalRounds });
  return view.mult > 1 ? `${r} · ${t('mult', { n: view.mult })}` : r;
}

/* ================= TV ================= */

function Host(props: HostViewProps) {
  const { view, t } = props;
  switch (view.screen) {
    case 'ownQuestions':
      return <OwnQuestionsHost view={view} t={t} player={props.player} title={t('title')} color={PINK} />;
    case 'intro':
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, textAlign: 'center' }}>
          <span className="up-tag anim-pop" style={{ background: PINK, color: '#fff', boxShadow: '0 8px 0 #A81B4B', fontSize: 72, padding: '12px 36px', borderRadius: 26, transform: 'rotate(-3deg)' }}>{t('intro.title')}</span>
          <p className="anim-up" style={{ fontSize: 28, maxWidth: 900, lineHeight: 1.35, animationDelay: '.4s' }}>{view.duelMode ? t('intro.duel') : t('intro.crowd')}</p>
          {view.duelMode && <p className="muted anim-up" style={{ fontSize: 22, animationDelay: '.8s' }}>{t('intro.final')}</p>}
        </div>
      );
    case 'answer':
      return <HostAnswer {...props} />;
    case 'duel':
      return <HostDuel {...props} />;
    case 'duelResult':
      return <HostDuelResult {...props} />;
    case 'multiVote':
      return <HostMultiVote {...props} />;
    case 'multiResult':
      return <HostMultiResult {...props} />;
    case 'heat':
      return (
        <>
          <HostHeader title={t('title')} color={PINK} info={roundInfo(view, t)} right={<HostTimer deadline={view.deadline} duration={view.duration} />} />
          <HostPrompt label={t('heat.title', { n: view.stage })}>{view.prompt}</HostPrompt>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24 }}>
            <p style={{ fontSize: 26 }}>{t('heat.text', { entries: view.entries, groups: view.groups })}</p>
            <Progress value={view.voted ?? 0} total={view.voters ?? 1} label={t('vote.count', { n: view.voted ?? 0, total: view.voters ?? 0 })} />
          </div>
        </>
      );
    case 'heatResult':
      return (
        <>
          <HostHeader title={t('title')} color={PINK} info={roundInfo(view, t)} />
          <HostPrompt label={view.prompt} size={38}>{t('heatResult.title')}</HostPrompt>
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${Math.min(4, view.winners.length)}, minmax(0, 1fr))`, gap: 16, alignContent: 'center' }}>
            {view.winners.map((w: any, i: number) => {
              const p = props.player(w.authorId);
              return (
                <div key={i} className="up-card" style={{ display: 'flex', flexDirection: 'column', gap: 12, animation: `upPop .5s ease-out ${(i * 0.15).toFixed(2)}s both` }}>
                  <p className="display" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>{w.text}</p>
                  {p && <span style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 'auto' }}><Avatar player={p} size={32} flat /><b>{p.name}</b></span>}
                </div>
              );
            })}
          </div>
        </>
      );
    case 'scores':
    case 'final':
      return <HostScores {...props} />;
  }
  return null;
}

function Progress({ value, total, label }: { value: number; total: number; label: string }) {
  return (
    <div style={{ width: 600, display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
      <div style={{ width: '100%', height: 18, background: 'var(--surface-2)', borderRadius: 999, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${(value / Math.max(1, total)) * 100}%`, background: 'var(--yellow)', borderRadius: 999, transition: 'width .4s' }} />
      </div>
      <span className="muted" style={{ fontSize: 18 }}>{label}</span>
    </div>
  );
}

function HostAnswer({ view, t, player }: HostViewProps) {
  const done = new Set<string>(view.done);
  const all: PlayerInfo[] = view.waiting.map((id: string) => player(id)).filter(Boolean);
  const many = all.length > 16;
  return (
    <>
      <HostHeader title={t('title')} color={PINK} info={roundInfo(view, t)} right={<HostTimer deadline={view.deadline} duration={view.duration} />} />
      <HostPrompt label={view.prompt ? t('answer.title') : undefined}>{view.prompt ?? t('answer.title')}</HostPrompt>
      {!view.prompt && <p className="muted" style={{ textAlign: 'center', fontSize: 22 }}>{t('answer.onPhone')}</p>}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {many ? (
          <Progress value={done.size} total={all.length} label={`${done.size} / ${all.length} ${t('answer.done')}`} />
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 22, justifyContent: 'center', maxWidth: 1000 }}>
            {all.map((p, i) => {
              const ok = done.has(p.id);
              return (
                <div key={p.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, width: 100, animation: ok ? 'upPop .4s ease-out' : `upFloat 3s ease-in-out ${(-0.4 * i).toFixed(1)}s infinite` }}>
                  <div style={{ position: 'relative' }}>
                    <Avatar player={p} size={76} dim={!ok} />
                    {ok && <span style={{ position: 'absolute', right: -6, bottom: -4, width: 30, height: 30, borderRadius: '50%', background: 'var(--green)', color: '#110D24', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓</span>}
                  </div>
                  <span style={{ fontWeight: 700, fontSize: 17, opacity: ok ? 1 : 0.6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 100 }}>{p.name}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

function AnswerCard({ side, text, children, style }: { side: 'a' | 'b'; text: string | null; children?: ReactNode; style?: CSSProperties }) {
  const a = side === 'a';
  return (
    <div style={{
      position: 'relative', flex: 1, minWidth: 0, boxSizing: 'border-box', borderRadius: 32, padding: '28px 32px', display: 'flex', flexDirection: 'column', gap: 16,
      background: a ? PINK : 'var(--cyan)', color: a ? '#fff' : '#110D24', boxShadow: `0 10px 0 ${a ? '#A81B4B' : '#1A97B0'}`,
      transition: 'transform .4s, opacity .4s', ...style,
    }}>
      <span className="display" style={{ width: 44, height: 44, flex: 'none', borderRadius: 12, background: a ? '#fff' : '#110D24', color: a ? '#A81B4B' : 'var(--cyan)', fontSize: 24, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{a ? 'A' : 'B'}</span>
      <p className="display" style={{ fontSize: text && text.length > 40 ? 32 : 38, fontWeight: 800, lineHeight: 1.15, opacity: text ? 1 : 0.6 }}>{text ?? '—'}</p>
      {children}
    </div>
  );
}

/** Erst nur die Frage, ab `showAt` (Serverzeit) dann die Antworten */
function useShown(showAt?: number) {
  const now = useServerNow(100);
  const shown = !showAt || now >= showAt;
  useEffect(() => {
    if (shown && showAt) sfx.play('whoosh');
  }, [shown, showAt]);
  return shown;
}

/** Große Frage in der Bildmitte, bevor die Antworten kommen */
function PromptStage({ label, prompt }: { label: string; prompt: string }) {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, textAlign: 'center', padding: '0 40px' }}>
      <span className="anim-fade" style={{ fontSize: 20, fontWeight: 700, letterSpacing: 2, color: 'var(--muted)', textTransform: 'uppercase' }}>{label}</span>
      <h1 className="anim-pop" style={{ fontSize: prompt.length > 60 ? 56 : 68, lineHeight: 1.12 }}>{prompt}</h1>
    </div>
  );
}

function HostDuel({ view, t }: HostViewProps) {
  const shown = useShown(view.showAt);
  if (!shown) {
    return (
      <>
        <HostHeader title={t('title')} color={PINK} info={`${roundInfo(view, t)} · ${t('vote.duel', { n: view.n, total: view.total })}`} />
        <PromptStage label={t('vote.duel', { n: view.n, total: view.total })} prompt={view.prompt} />
      </>
    );
  }
  return (
    <>
      <HostHeader title={t('title')} color={PINK} info={`${roundInfo(view, t)} · ${t('vote.duel', { n: view.n, total: view.total })}`} right={<HostTimer deadline={view.deadline} duration={view.deadline - (view.showAt ?? view.deadline - view.duration)} />} />
      <HostPrompt label={t('vote.label')}>{view.prompt}</HostPrompt>
      <section style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
        <AnswerCard side="a" text={view.a} style={{ animation: 'upSlideLeft .7s ease-out both', minHeight: 230 }} />
        <div style={{ width: 112, flex: 'none', display: 'flex', justifyContent: 'center', zIndex: 1, margin: '0 -28px' }}>
          <span className="display" style={{ width: 96, height: 96, borderRadius: '50%', background: 'var(--yellow)', color: '#110D24', fontSize: 36, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 0 var(--yellow-d), 0 0 0 8px var(--bg)', animation: 'upWobble 1.6s ease-in-out infinite' }}>VS</span>
        </div>
        <AnswerCard side="b" text={view.b} style={{ animation: 'upSlideRight .7s ease-out .15s both', minHeight: 230 }} />
      </section>
      <footer style={{ height: 40, display: 'flex', justifyContent: 'center' }}>
        <span className="up-chip" style={{ fontSize: 17 }}>{t('vote.count', { n: view.voted ?? 0, total: view.voters ?? 0 })}</span>
      </footer>
    </>
  );
}

const VOTES_FROM = 0.5;

function HostDuelResult({ view, t, player }: HostViewProps) {
  const key = `${view.round}-${view.n}`;
  // Die Abstimmenden erscheinen nacheinander, abwechselnd links und rechts – danach Autor und Gewinner
  const V = votersSeconds(view.a.voters.length + view.b.voters.length);
  const step = useSteps([VOTES_FROM, VOTES_FROM + V + 0.9, VOTES_FROM + V + 1.9], key);
  const elapsed = useElapsed(key, VOTES_FROM + V + 0.5) - VOTES_FROM;
  const sched = voterSchedule([view.a.voters.length, view.b.voters.length]);
  const allIn = elapsed >= V;
  const shownOf = (key: 'a' | 'b') => sched[key === 'a' ? 0 : 1].filter((at) => at <= elapsed).length;
  useEffect(() => {
    if (step === 2) sfx.play('reveal');
    if (step === 3) sfx.play(view.sweep ? 'fanfare' : view.winner ? 'stamp' : 'wrong');
  }, [step, view.sweep, view.winner]);
  const total = Math.max(1, view.a.voters.length + view.b.voters.length + view.a.audience + view.b.audience);
  const side = (key: 'a' | 'b') => {
    const s = view[key];
    const won = view.winner === key;
    const author = player(s.authorId);
    const n = step >= 1 ? shownOf(key) : 0;
    const voters: PlayerInfo[] = s.voters.slice(0, n).map((id: string) => player(id)).filter(Boolean);
    const audience = allIn ? s.audience : 0;
    const pctVal = Math.round(((n + audience) / total) * 100);
    const dark = key === 'a';
    const votesLabel = n === 1 ? t('result.vote1') : t('result.votes', { n });
    return (
      <AnswerCard side={key} text={s.text ?? t('result.noAnswer')} style={{
        transform: step >= 3 ? (won ? 'scale(1.02)' : view.winner ? 'scale(.97)' : undefined) : undefined,
        opacity: step >= 3 && view.winner && !won ? 0.8 : 1, boxShadow: `${step >= 3 && won ? '0 0 0 5px var(--yellow), ' : ''}0 ${step >= 3 && won ? 15 : 10}px 0 ${dark ? '#A81B4B' : '#1A97B0'}`,
      }}>
        {step >= 3 && won && <span className="up-tag" style={{ position: 'absolute', top: -18, right: 28, background: 'var(--yellow)', color: '#110D24', boxShadow: '0 5px 0 var(--yellow-d)', animation: 'upBadge .6s ease-out both' }}>{t('result.winner')}</span>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ height: 20, borderRadius: 999, background: 'rgba(17,13,36,.22)', overflow: 'hidden' }}>
            <div style={{ height: '100%', borderRadius: 999, background: dark ? '#fff' : '#110D24', width: `${pctVal}%`, transition: 'width .35s cubic-bezier(.2,.9,.3,1.2)' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 700 }}>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{step >= 1 ? `${votesLabel} · ${pctVal} %` : '…'}</span>
            <span>{audience > 0 ? t('result.audience', { n: audience }) : ''}</span>
          </div>
        </div>
        <div style={{ flex: 1, minHeight: 40 }}><VoterChips voters={voters} crowdSize={view.crowd} onDark={dark} stagger={0} /></div>
        <div style={{ height: 56, display: 'flex', alignItems: 'center', gap: 12 }}>
          {step >= 2 && author ? (
            <div className="anim-up" style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
              <span style={{ fontSize: 16 }}>{t('result.by')}</span>
              <Avatar player={author} size={52} />
              <span className="display" style={{ fontSize: 26, fontWeight: 800 }}>{author.name}</span>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
              <span className="display" style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(17,13,36,.22)', fontSize: 26, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>?</span>
              <span style={{ fontSize: 18, fontWeight: 700 }}>{t('result.who')}</span>
            </div>
          )}
          {step >= 3 && s.points > 0 && (
            <span className="display" style={{ fontSize: won ? 44 : 34, fontWeight: 800, color: dark ? 'var(--yellow)' : '#110D24', textShadow: dark ? '0 4px 0 #A81B4B' : undefined, animation: 'upPop .6s ease-out both' }}>+{s.points}</span>
          )}
        </div>
      </AnswerCard>
    );
  };
  return (
    <>
      {step >= 3 && view.winner && <Confetti />}
      <HostHeader title={t('title')} color={PINK} info={`${roundInfo(view, t)} · ${t('vote.duel', { n: view.n, total: view.total })}`}
        right={step >= 3 && (view.sweep || !view.winner) ? <span className="up-tag anim-pop" style={{ background: 'var(--surface)', color: 'var(--yellow)', fontSize: 20 }}>{view.sweep ? t('result.sweep') : t('result.tie')}</span> : null} />
      <p className="display muted" style={{ textAlign: 'center', fontSize: 28, fontWeight: 700 }}>{view.prompt}</p>
      <section style={{ flex: 1, display: 'flex', gap: 32, paddingBottom: 10 }}>
        {side('a')}
        {side('b')}
      </section>
    </>
  );
}

function HostMultiVote({ view, t }: HostViewProps) {
  const n = view.options.length;
  const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const shown = useShown(view.showAt);
  if (!shown) {
    return (
      <>
        <HostHeader title={t('title')} color={PINK} info={roundInfo(view, t)} />
        <PromptStage label={t('vote.multi')} prompt={view.prompt} />
      </>
    );
  }
  return (
    <>
      <HostHeader title={t('title')} color={PINK} info={roundInfo(view, t)} right={<HostTimer deadline={view.deadline} duration={view.deadline - (view.showAt ?? view.deadline - view.duration)} />} />
      <HostPrompt label={t('vote.multi')} size={38}>{view.prompt}</HostPrompt>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 14, alignContent: 'center' }}>
        {view.options.map((o: any, i: number) => (
          <div key={o.id} className="up-card" style={{ padding: '16px 20px', borderRadius: 22, animation: `upPop .45s ease-out ${(i * 0.08).toFixed(2)}s both` }}>
            <p className="display" style={{ fontSize: n > 9 ? 20 : 24, fontWeight: 800, lineHeight: 1.2 }}>{o.text}</p>
          </div>
        ))}
      </div>
      <footer style={{ display: 'flex', justifyContent: 'center' }}>
        <span className="up-chip" style={{ fontSize: 17 }}>{t('vote.count', { n: view.voted ?? 0, total: view.voters ?? 0 })}</span>
      </footer>
    </>
  );
}

function HostMultiResult({ view, t, player }: HostViewProps) {
  const key = `${view.round}-multi-${view.prompt}`;
  const shownRows = (view.rows as any[]).slice(0, 6);
  // Stimmen erscheinen nacheinander, reihum über die Antworten
  const sched = voterSchedule(shownRows.map((r) => r.voters.length));
  const V = votersSeconds(shownRows.reduce((n, r) => n + r.voters.length, 0));
  const step = useSteps([0.6, 0.6 + V + 0.8], key);
  const elapsed = useElapsed(key, 0.6 + V + 0.5) - 0.6;
  useEffect(() => {
    if (step === 2) sfx.play('stamp');
  }, [step]);
  const rows = view.rows as any[];
  const shown = rows.slice(0, 6);
  return (
    <>
      {step >= 2 && view.winnerId && <Confetti />}
      <HostHeader title={t('title')} color={PINK} info={roundInfo(view, t)} />
      <p className="display muted" style={{ textAlign: 'center', fontSize: 26, fontWeight: 700 }}>{view.prompt}</p>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {shown.map((r, i) => {
          const author = player(r.authorId);
          const first = i === 0 && r.points > 0;
          const voters: PlayerInfo[] = r.voters.slice(0, sched[i].filter((at) => at <= elapsed).length).map((id: string) => player(id)).filter(Boolean);
          return (
            <div key={r.id} style={{
              display: 'flex', alignItems: 'center', gap: 16, padding: '12px 20px', borderRadius: 22, minHeight: 70,
              background: first && step >= 2 ? PINK : 'var(--surface)', boxShadow: first && step >= 2 ? '0 0 0 4px var(--yellow)' : undefined,
              animation: `upSlideUp .45s ease-out ${(i * 0.1).toFixed(2)}s both`, transition: 'background .4s',
            }}>
              {first && step >= 2 && <Crown size={34} />}
              <p className="display" style={{ flex: 1, fontSize: 24, fontWeight: 800, lineHeight: 1.15 }}>{r.text}</p>
              <div style={{ maxWidth: 360 }}><VoterChips voters={voters} crowdSize={view.crowd > 10 ? 20 : view.crowd} stagger={0} /></div>
              {step >= 2 && author && (
                <span className="anim-up" style={{ display: 'flex', alignItems: 'center', gap: 8, width: 170 }}>
                  <Avatar player={author} size={40} /> <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{author.name}</b>
                </span>
              )}
              <span className="display" style={{ width: 90, textAlign: 'right', fontSize: 26, fontWeight: 800, color: 'var(--yellow)', visibility: step >= 2 ? 'visible' : 'hidden' }}>+{r.points}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

function HostScores({ view, t, player }: HostViewProps) {
  if (view.screen === 'final') {
    return (
      <>
        <HostHeader title={t('title')} color={PINK} info={t('final.title')} />
        <Podium ranking={view.ranking} player={player} pointsLabel={t('common.points')} t={t}
          wall={view.archive?.length ? <AnswerWall view={view} t={t} player={player} /> : undefined} />
      </>
    );
  }
  const rows = Object.keys(view.after).map((id) => ({ player: player(id)!, before: view.before[id] ?? 0, after: view.after[id] })).filter((r) => r.player);
  return (
    <>
      <HostHeader title={t('title')} color={PINK} info={t('scores.next')} />
      <h1 style={{ fontSize: 36, fontWeight: 800 }}>{t('scores.title', { n: view.round })}</h1>
      <Scoreboard rows={rows} max={rows.length > 10 ? 10 : 8} />
    </>
  );
}

/* ---------- Antworten des Abends: nachlesen und Herzen geben ---------- */

interface ArchiveQuestion { prompt: string; answers: { text: string; authorId: string }[] }
interface WallAnswer { text: string; authorId: string; i: number }

const HEART = 'M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.2 0 3.6 1.2 5.3 3.1 1.7-1.9 3.1-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z';

/** Antworten mit fortlaufender Nummer (so zählt der Server die Herzen) */
function numbered(archive: ArchiveQuestion[]): { prompt: string; answers: WallAnswer[] }[] {
  let i = 0;
  return archive.map((q) => ({ prompt: q.prompt, answers: q.answers.map((a) => ({ ...a, i: i++ })) }));
}

/** Herzen kommen live vom Server; bis dahin gilt der Stand aus der Ansicht */
function useHearts(start: number[]): number[] {
  const live = useStream<{ g?: string; h?: number[] }>();
  return live?.g === 'hearts' && live.h?.length === start.length ? live.h : start;
}

/** Meiste Herzen = „Antwort des Abends“ (bei Gleichstand bis zu drei) */
function favorites(hearts: number[]): Set<number> {
  const max = Math.max(0, ...hearts);
  const top = hearts.flatMap((h, i) => (h === max && max > 0 ? [i] : []));
  return new Set(top.length <= 3 ? top : []);
}

/** Seiten für den TV: zwei Duelle pro Seite, Fragen mit vielen Antworten bekommen eigene Seiten mit je vier */
function wallPages(questions: { prompt: string; answers: WallAnswer[] }[]) {
  const pages: { prompt: string; answers: WallAnswer[] }[][] = [];
  let half: { prompt: string; answers: WallAnswer[] } | null = null;
  for (const q of questions) {
    if (q.answers.length > 2) {
      for (let k = 0; k < q.answers.length; k += 4) pages.push([{ prompt: q.prompt, answers: q.answers.slice(k, k + 4) }]);
    } else if (half) {
      pages.push([half, q]);
      half = null;
    } else half = q;
  }
  if (half) pages.push([half]);
  return pages;
}

function AnswerWall({ view, t, player }: Pick<HostViewProps, 'view' | 't' | 'player'>) {
  const hearts = useHearts(view.hearts);
  const pages = wallPages(numbered(view.archive));
  const page = useWallPages(pages.length);
  const best = favorites(hearts);
  return (
    <>
      <WallHead title={t('wall.title')} hint={t('wall.hint')} page={page} pages={pages.length} />
      <div key={page} className="anim-fade" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 9 }}>
        {pages[page].map((q) => (
          <section key={q.answers[0].i} style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <h2 className="muted" style={{ flex: 'none', fontFamily: 'var(--body)', fontSize: 18, lineHeight: 1.2, fontWeight: 700, letterSpacing: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.prompt}</h2>
            <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoRows: 'minmax(0, 1fr)', gap: 12 }}>
              {q.answers.map((a) => {
                const p = player(a.authorId);
                const fav = best.has(a.i);
                return (
                  <div key={a.i} style={{ minWidth: 0, background: '#fff', color: '#110D24', borderRadius: 14, padding: '10px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 4, boxShadow: fav ? '0 0 0 5px var(--yellow)' : undefined, transition: 'box-shadow .3s' }}>
                    <span className="display" style={{ fontSize: a.text.length > 44 ? 18 : a.text.length > 26 ? 21 : 25, fontWeight: 800, lineHeight: 1.12, overflowWrap: 'anywhere' }}>{a.text}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 700 }}>
                      {p && <Avatar player={p} size={24} flat />}
                      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p?.name ?? '?'}</span>
                      {fav && <span className="anim-pop" style={{ flex: 'none', background: 'var(--yellow)', borderRadius: 7, padding: '2px 7px', fontSize: 14, fontWeight: 800 }}>{t('wall.best')}</span>}
                      <span style={{ flex: 1 }} />
                      <span key={hearts[a.i]} className="display anim-pop" style={{ flex: 'none', background: '#A81B4B', color: '#fff', borderRadius: 999, padding: '2px 10px', fontSize: 18, fontWeight: 800 }}>♥ {hearts[a.i] ?? 0}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

/* ================= Handy ================= */

/** Endstand am Handy: eigener Platz, darunter alle Antworten zum Nachlesen mit Herzen */
function PhoneAnswers({ view, t, player, me, send }: ControllerViewProps) {
  const [mine, setMine] = useState<boolean[]>(() => view.mine);
  const hearts = useHearts(view.hearts);
  const best = favorites(hearts);
  const toggle = (i: number) => {
    const on = !mine[i];
    setMine((m) => m.map((x, k) => (k === i ? on : x)));
    if (on) vibrate(15);
    send({ type: 'heart', i, on });
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {view.player && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ position: 'relative' }}><Avatar player={me} size={56} />{view.place === 1 && <Crown size={28} style={{ position: 'absolute', top: -15, left: 14 }} />}</div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="display" style={{ fontWeight: 800, fontSize: 24 }}>{t('me.place', { place: view.place, of: view.of })}</span>
            <span className="muted" style={{ fontWeight: 700 }}>{t('me.score', { n: view.score })}</span>
          </div>
        </div>
      )}
      <div>
        <h1 style={{ fontSize: 26, lineHeight: 1.1 }}>{t('wall.title')}</h1>
        <p className="muted" style={{ fontSize: 16, lineHeight: 1.35, marginTop: 6 }}>{t('wall.phoneText')}</p>
      </div>
      {numbered(view.archive).map((q) => (
        <section key={q.answers[0].i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 className="muted" style={{ fontFamily: 'var(--body)', fontSize: 16, lineHeight: 1.3, fontWeight: 700, letterSpacing: 0 }}>{q.prompt}</h2>
          {q.answers.map((a) => {
            const own = a.authorId === me.id;
            const on = !!mine[a.i];
            return (
              <div key={a.i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 10px 10px 16px', borderRadius: 16, background: '#fff', color: '#110D24', boxShadow: best.has(a.i) ? '0 0 0 4px var(--yellow)' : undefined }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="display" style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{a.text}</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#4A4378' }}>{player(a.authorId)?.name ?? '?'}{own ? ` (${t('wall.own')})` : ''}</div>
                </div>
                <button type="button" aria-label={t('wall.heart')} aria-pressed={on} disabled={own} onClick={() => toggle(a.i)} style={{
                  flex: 'none', minWidth: 72, height: 48, borderRadius: 14, border: own ? '2px solid transparent' : '2px solid #A81B4B', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                  background: on ? '#A81B4B' : '#fff', color: on ? '#fff' : '#A81B4B', fontWeight: 800, fontSize: 18,
                }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={HEART} /></svg>{hearts[a.i] ?? 0}
                </button>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function PhoneVote({ view, t, send }: ControllerViewProps) {
  const now = useServerNow(100);
  if (view.showAt && now < view.showAt) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 16, textAlign: 'center' }}>
        <span className="up-label">{t('vote.label')}</span>
        <h1 className="anim-pop" style={{ fontSize: 30, lineHeight: 1.2 }}>{view.prompt}</h1>
        <p className="muted">{t('vote.soon')}</p>
      </div>
    );
  }
  return (
        <>
          <PhoneTimer deadline={view.deadline} duration={view.showAt ? view.deadline - view.showAt : view.duration} hurryText={view.selected ? undefined : t('timer.hurry')} />
          <span className="up-label">{t('vote.label')}</span>
          <h1 style={{ fontSize: 22, lineHeight: 1.2 }}>{view.prompt}</h1>
          <ChoiceList
            options={view.options.map((o: any, i: number) => ({ id: o.id, text: o.text, color: view.options.length === 2 ? (i === 0 ? PINK : '#36D6F5') : undefined }))}
            selected={view.selected} onPick={(id) => send({ type: 'vote', choice: id })} />
          {view.selected ? (
            <div role="status" className="up-card anim-pop" style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 'auto' }}>
              <span style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--green)', color: '#110D24', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓</span>
              <span><b className="display" style={{ fontSize: 18 }}>{t('vote.done')}</b><br /><span className="muted" style={{ fontSize: 14 }}>{t('vote.change')}</span></span>
            </div>
          ) : (
            <p className="muted" style={{ textAlign: 'center', marginTop: 'auto' }}>{t('vote.pick')}</p>
          )}
        </>
      );
}

/** Alles abgeschickt: eigene Antworten ansehen und bei Bedarf noch ändern */
function PhoneAnswered({ view, t, send }: ControllerViewProps) {
  return (
    <>
      <PhoneTimer deadline={view.deadline} duration={view.duration} />
      <h1 className="anim-up" style={{ fontSize: 26, lineHeight: 1.2 }}>{t('answered.title')}</h1>
      <p className="muted" role="status">{t('answered.text')}</p>
      {view.answers.map((a: { promptId: string; prompt: string; text: string }) => (
        <div key={a.promptId} className="up-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="muted" style={{ fontSize: 15, lineHeight: 1.3 }}>{a.prompt}</span>
          <p className="display" style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{a.text}</p>
          <button type="button" className="up-btn ghost small full" onClick={() => send({ type: 'editAnswer', promptId: a.promptId })}>{t('answered.edit')}</button>
        </div>
      ))}
    </>
  );
}

function Controller(props: ControllerViewProps) {
  const { view, t, send, me } = props;
  switch (view.screen) {
    case 'ownQuestions':
    case 'ownQuestionsDone':
      return <OwnQuestionsPhone view={view} t={t} send={send} />;
    case 'intro':
      return <PhoneWait title={t('intro.title')} text={t('lookAtTv')} />;
    case 'answer':
      return (
        <>
          <PhoneTimer deadline={view.deadline} duration={view.duration} hurryText={t('timer.hurry')} />
          <span className="up-label">{view.count > 1 ? t('answer.of', { n: view.index, count: view.count }) : ''}</span>
          <h1 className="anim-up" key={view.promptId} style={{ fontSize: 26, lineHeight: 1.2 }}>{view.prompt}</h1>
          <TextAnswer key={`in-${view.promptId}-${view.editing ? 'edit' : 'new'}`} initial={view.initial} button={view.editing ? t('answer.save') : t('answer.send')} placeholder={t('answer.input')} maxLength={view.maxLength} onSubmit={(text) => send({ type: 'answer', promptId: view.promptId, text })}
            onDraft={(text) => send({ type: 'answerDraft', draft: true, promptId: view.promptId, text })} deadline={view.deadline} />
          {view.editing && <button type="button" className="up-btn ghost full" onClick={() => send({ type: 'editCancel' })}>{t('answer.keep')}</button>}
        </>
      );
    case 'answered':
      return <PhoneAnswered {...props} />;
    case 'audienceWait':
      return <PhoneWait title={t('game.audience')} text={t('audience.wait')} emoji={<Avatar player={me} size={96} />} />;
    case 'vote':
      return <PhoneVote {...props} />;
    case 'yourDuel':
      return <PhoneWait title={t('yourDuel.title')} text={t('yourDuel.text')} emoji={<span className="display" style={{ fontSize: 22, fontWeight: 800, color: 'var(--muted)', textAlign: 'center' }}>{view.prompt}</span>} />;
    case 'duelOutcome':
      return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, textAlign: 'center' }}>
          {view.won && <Confetti pieces={14} />}
          <div style={{ position: 'relative' }} className="anim-pop">
            <Avatar player={me} size={120} />
            {view.won && <Crown size={48} style={{ position: 'absolute', top: -26, left: 36 }} />}
          </div>
          <h1 style={{ fontSize: 30 }}>{view.won ? t('outcome.won') : t('outcome.lost')}</h1>
          {view.text && <div style={{ background: PINK, borderRadius: 20, padding: '14px 18px', boxShadow: '0 6px 0 #A81B4B', transform: 'rotate(-1.5deg)' }}><p className="display" style={{ fontSize: 20, fontWeight: 800 }}>{view.text}</p></div>}
          <span className="display" style={{ fontSize: 64, fontWeight: 800, color: 'var(--yellow)', textShadow: '0 6px 0 var(--yellow-d)', animation: 'upPop .7s ease-out .3s both' }}>+{view.points}</span>
          {view.sweep && <span className="up-chip">{t('result.sweep')}</span>}
          <span className="muted">{t('outcome.total', { n: view.total })}</span>
        </div>
      );
    case 'advanced':
      return <PhoneWait title={t('advanced.title')} text={t('advanced.text')} emoji={<Avatar player={me} size={110} />} />;
    case 'scoresMe':
      return (
        <PhoneWait title={t('me.place', { place: view.place, of: view.of })} text={t('me.score', { n: view.score })}
          emoji={<div style={{ position: 'relative' }}><Avatar player={me} size={110} />{view.place === 1 && <Crown size={44} style={{ position: 'absolute', top: -24, left: 33 }} />}</div>} />
      );
    case 'finalMe':
      return <PhoneAnswers {...props} />;
    default:
      return <PhoneWait title={t('lookAtTv')} emoji={<Avatar player={me} size={96} />} />;
  }
}

export default { Host, Controller } satisfies GameClientModule;
