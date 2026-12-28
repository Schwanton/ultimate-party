/** Die Show am Ende der Party: Zahlen, Bilder, Bild der Party, Titel und Treppchen. Den Ablauf plant sdk/party.ts. */

import { useEffect, useMemo, useRef, useState } from 'react';
import { CARD_SEC, paradeSec, partyBestPic, partyLeaders, partyShowPlan, type GameManifest, type PartyState, type RoomSnapshot, type Translate } from '@up/sdk';
import { net } from '../net';
import { Confetti, Crown, sfx, useServerNow } from '../ui';
import { gameNow } from '../ui/Timer';
import { BigCard, CARD_COLORS, STEP_COLORS } from '../ui/finale';
import { GameCover } from './GameLibrary';
import { INK, Hearts, PersonAvatar, asPlayer, clip, personOf, picUrl, shownCards, titleCard, titleText } from './RueckblickTeile';

/** Läuft die Show gerade? Zeichnet nur bei Beginn und Ende neu, nicht im Takt der Uhr. */
export function useShowRunning(party: PartyState | null | undefined): boolean {
  const showAt = party?.showAt ?? null;
  const total = showAt === null ? 0 : partyShowPlan(party!).total;
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => {
    if (showAt === null) return;
    const id = setTimeout(() => setOver(showAt), Math.max(0, showAt + total * 1000 - gameNow()));
    return () => clearTimeout(id);
  }, [showAt, total]);
  return showAt !== null && over !== showAt && gameNow() < showAt + total * 1000;
}

export function PartyShow({ room, party, games, lead, t }: { room: RoomSnapshot; party: PartyState; games: GameManifest[]; lead: string; t: Translate }) {
  const sec = Math.max(0, (useServerNow(100) - party.showAt!) / 1000);
  const plan = useMemo(() => partyShowPlan(party), [party]);
  const from = (at: number | null) => at !== null && sec >= at;

  // Klänge zum Ablauf
  const last = useRef(sec);
  useEffect(() => {
    const before = last.current;
    last.current = sec;
    const passed = (at: number | null) => at !== null && before < at && sec >= at;
    if (passed(plan.winner)) sfx.play('fanfare');
    else if (passed(plan.winner === null ? null : plan.winner - 1.7)) sfx.play('drumroll');
    else if (passed(plan.best) || plan.titles.some((_, i) => passed(plan.titlesAt! + i * CARD_SEC))) sfx.play('reveal');
    else if (plan.parade !== null && plan.pics.some((_, i) => passed(plan.parade! + paradeSec(i)))) sfx.play('pop');
  }, [sec]);

  let scene;
  if (from(plan.podium)) scene = <PodiumScene party={party} won={from(plan.winner)} sec={sec - plan.podium!} lead={lead} t={t} />;
  else if (from(plan.titlesAt)) {
    const i = Math.min(plan.titles.length - 1, Math.floor((sec - plan.titlesAt!) / CARD_SEC));
    scene = (
      <div style={{ position: 'relative', flex: 1 }}>
        <BigCard key={i} card={titleCard(plan.titles[i], party, room.lang)} color={CARD_COLORS[i % CARD_COLORS.length]} x="50%" y="50%" t={titleText(t)}
          player={(id) => { const p = personOf(party, id); return p && asPlayer(p); }} />
      </div>
    );
  } else if (from(plan.best)) scene = <BestScene room={room} party={party} t={t} />;
  else if (from(plan.parade)) {
    scene = (
      <div style={{ position: 'relative', flex: 1 }}>
        {plan.pics.map((item, i) => sec >= plan.parade! + paradeSec(i) && (
          // Die Bilder landen wie auf einem Tisch, das neueste liegt oben
          <div key={item.id} className="fin-anim" style={{ position: 'absolute', left: 330 + ((i * 197) % 420) - 180, top: 20 + ((i * 83) % 90), rotate: `${((i * 47) % 17) - 8}deg`, animation: 'finSlot .5s ease-out both' }}>
            <div style={{ width: 430, padding: 14, borderRadius: 20, background: '#FFFDF7', color: INK, boxShadow: '0 10px 30px rgba(0,0,0,.5)' }}>
              <img src={picUrl(room, item.id)} alt={item.text} style={{ display: 'block', width: 402, height: 402 }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 8 }}>
                <PersonAvatar p={personOf(party, item.by)} size={44} />
                <span className="display" style={{ fontSize: 26, fontWeight: 800, ...clip }}>{item.text}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  } else scene = <NumbersScene party={party} games={games} lang={room.lang} t={t} />;

  return (
    <>
      {scene}
      <button type="button" className="up-btn ghost small" style={{ position: 'absolute', right: 40, bottom: 28, zIndex: 50 }} onClick={() => net.send('party:skip')}>{t('finale.skip')}</button>
    </>
  );
}

function NumbersScene({ party, games, lang, t }: { party: PartyState; games: GameManifest[]; lang: string; t: Translate }) {
  const covers = [...new Set(party.games.map((g) => g.gameId))].flatMap((id) => games.find((g) => g.id === id) ?? []).slice(0, 8);
  const cols = Math.min(4, covers.length);
  const numbers = ([['games', party.games.length], ['people', party.people.length], ['pics', party.items.filter((i) => i.kind === 'pic').length], ['cards', shownCards(party).length]] as const).filter(([, n]) => n > 0);
  return (
    <>
      <div style={{ margin: '-32px -56px 0', flex: 'none', display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {covers.map((g, i) => <div key={g.id} className="fin-anim" style={{ position: 'relative', height: covers.length > 4 ? 170 : 300, overflow: 'hidden', animation: `upFade .4s ease-out ${i * 0.15}s both` }}><GameCover g={g} lang={lang} showName letterSize={150} /></div>)}
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22 }}>
        <h1 style={{ fontSize: 64, fontWeight: 800, lineHeight: 1 }}>{t('party.yours')}</h1>
        <div style={{ width: 1000, display: 'flex' }}>
          {numbers.map(([k, n], i) => (
            <div key={k} className="fin-anim" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', animation: `finSlot .5s ease-out ${1.2 + i * 0.5}s both` }}>
              <span className="display" style={{ fontSize: 96, fontWeight: 800, lineHeight: 1, color: 'var(--yellow)' }}>{n}</span>
              <span style={{ fontSize: 26, fontWeight: 700 }}>{t(n === 1 ? `party.count1.${k}` : `party.count.${k}`)}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function BestScene({ room, party, t }: { room: RoomSnapshot; party: PartyState; t: Translate }) {
  const item = partyBestPic(party)!;
  const p = personOf(party, item.by);
  return (
    <main className="anim-pop" style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', gap: 64, padding: '0 20px' }}>
      <div style={{ flex: 'none', padding: 24, borderRadius: 28, background: '#FFFDF7', transform: 'rotate(-3deg)' }}><img src={picUrl(room, item.id)} alt={item.text} style={{ display: 'block', width: 520, height: 520 }} /></div>
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <p className="muted" style={{ fontSize: 28, fontWeight: 700 }}>{t('party.best')}</p>
        <h1 style={{ fontSize: item.text.length > 12 ? 48 : 70, fontWeight: 800, lineHeight: 1.02, color: 'var(--yellow)', overflowWrap: 'anywhere' }}>{item.text}</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <PersonAvatar p={p} size={96} />
          <div style={{ minWidth: 0 }}>
            <div className="display" style={{ fontSize: 36, fontWeight: 800, ...clip }}>{p?.name}</div>
            <Hearts item={item} size={30} t={t} light />
          </div>
        </div>
      </div>
    </main>
  );
}

/** Treppchen: 3., 2., Trommelwirbel, Sieger. Teilen sich viele einen Platz, stehen höchstens vier auf einer Stufe. */
function PodiumScene({ party, won, sec, lead, t }: { party: PartyState; won: boolean; sec: number; lead: string; t: Translate }) {
  const step = (place: number, height: number, at: number) => {
    const list = party.people.filter((p) => p.place === place);
    if (!list.length) return null;
    const shown = place === 1 ? won : sec >= at;
    const size = list.length === 1 ? (place === 1 ? 128 : 100) : list.length === 2 ? 84 : 58;
    return (
      <div key={place} style={{ width: 270, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, visibility: shown ? 'visible' : 'hidden' }}>
        <div className={shown ? 'anim-pop' : undefined} style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          {place === 1 && <Crown size={64} />}
          <div style={{ display: 'flex', gap: 6 }}>{list.slice(0, 4).map((p) => <PersonAvatar key={p.id} p={p} size={size} flat={false} />)}</div>
          <span className="display" style={{ maxWidth: '100%', fontSize: list.length > 1 ? 20 : 28, fontWeight: 800, lineHeight: 1.1, textAlign: 'center', ...clip }}>{list.slice(0, 4).map((p) => p.name).join(', ')}{list.length > 4 && ` +${list.length - 4}`}</span>
        </div>
        <div className={shown ? 'fin-anim' : undefined} style={{ width: '100%', height, borderRadius: '18px 18px 0 0', background: STEP_COLORS[place], color: INK, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', animation: shown ? 'finStep .6s ease-out both' : undefined }}>
          <span className="display" style={{ fontSize: 56, fontWeight: 800, lineHeight: 1 }}>{place}</span>
          <span style={{ fontSize: 20, fontWeight: 700 }}>{t(list[0].wins === 1 ? 'party.win1' : 'party.wins', { n: list[0].wins })}</span>
        </div>
      </div>
    );
  };
  return (
    <>
      {won && <Confetti pieces={36} loop />}
      <h1 key={won ? 'won' : 'wait'} className="fin-anim" style={{ flex: 'none', minHeight: 62, textAlign: 'center', fontSize: lead.length > 32 ? 40 : 54, fontWeight: 800, lineHeight: 1.1, animation: 'finTitle .7s ease-out both' }}>{won ? lead : t(partyLeaders(party).length > 1 ? 'party.whoMany' : 'party.who')}</h1>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 14, marginBottom: -32 }}>
        {step(2, 190, 2)}
        {step(1, 260, 0)}
        {step(3, 130, 0.6)}
      </div>
    </>
  );
}
