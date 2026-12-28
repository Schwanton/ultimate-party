/**
 * Crash – ein Kurs schwankt wie eine Aktie (meist aufwärts), bis er zufällig abstürzt.
 * Pro Runde liegen 100 × Rundennummer gratis im Topf; dazu kann jeder vor dem Start 0/10/25/100 % seines Geldes setzen.
 * Option „+100 %“: unbegrenzt oder höchstens 3× pro Partie (die letzte Runde zählt nicht mit, da geht es immer).
 * Steigt man aus, bekommt man den Topf × Kurs. Kracht es, ist der Topf weg (und damit der eigene Einsatz).
 * Letzte Runde doppelt. Geldstände bleiben bis zur Auszählung am Ende geheim.
 *
 * Risiko-Farbe (Standard an): Die Absturz-Chance hängt von der „Hitze“ der Kurve ab (rot 3× so hoch wie grün),
 * die TV und Handys im Hintergrund anzeigen. Aus: Absturz rein zufällig wie früher.
 * Modi: open (man sieht, wer aussteigt), half (nur, dass jemand aussteigt), secret (nichts).
 */

import { localNumber, pickCards, Scores, type GameContext, type GameServerModule } from '@up/sdk';
import { cashOutFilm, type FilmData } from './film';
import { crashTime as rollCrashTime, crashTimeRisk, floor2, heatAt, multAt, newSeed } from './curve';
import { tallyDuration, type TallyData } from './tally';

const T = { intro: 8, ready: 5, afterCrash: 6, afterAllBusted: 2, allOutReveal: 1.5, brokeMin: 1, brokeMax: 4.2 };
const BASE = 100;
const BETS = [0, 10, 25, 100];
const ALL_IN_LIMIT = 3;

export default {
  create(ctx: GameContext) {
    const ids = ctx.players.map((p) => p.id);
    const money = new Scores(ids);
    const total = Number(ctx.options.rounds) || 8;
    const mode = (['open', 'half', 'secret'].includes(String(ctx.options.mode)) ? String(ctx.options.mode) : 'open') as 'open' | 'half' | 'secret';
    // frühester Absturz: einmal pro Partie zwischen 2 und 6 Sekunden
    const minCrash = 2 + Math.random() * 4;
    const limited = String(ctx.options.allIn) === 'limit3';
    const risk = String(ctx.options.risk ?? 'on') !== 'off';
    const allInLeft = new Map<string, number>(ids.map((id) => [id, limited ? ALL_IN_LIMIT : Infinity]));
    let round = 0;
    let phase: 'intro' | 'ready' | 'run' | 'crash' | 'tally' = 'intro';
    let seed = 1;
    let startAt = 0;
    let crashTime = 0;
    let bets = new Map<string, number>(); // gewählter Prozentsatz
    let picked = new Set<string>(); // hat in dieser Runde schon einen Einsatz angetippt
    let stakes = new Map<string, number>(); // eingesetztes Geld (fest ab Start)
    let cashed = new Map<string, number>();
    let cashedT = new Map<string, number>();
    let crashTimer: { cancel(): void } | null = null;
    const tally: TallyData = { rounds: [] };
    const extraSum = new Map<string, number>(ids.map((id) => [id, 0]));

    const mult = () => (round === total ? 2 : 1);
    const free = () => BASE * round;
    const base = () => ({ round, total, mult: mult(), seed, mode, free: free(), risk });
    // +100 % gesperrt? (letzte Runde immer frei)
    const allInLocked = (id: string) => round !== total && (allInLeft.get(id) ?? 0) <= 0;

    /** Erklär-Film, sonst (laut Einstellung) die kurze Textseite */
    function intro() {
      const film: FilmData = { rounds: total, mode, risk, limit: limited };
      if (ctx.film(cashOutFilm(film), film, nextRound)) return;
      ctx.setHostView({ screen: 'intro', mode, risk });
      ctx.setAllPlayerViews(() => ({ screen: 'intro' }));
      ctx.after(T.intro, nextRound);
    }

    function nextRound() {
      if (round + 1 > total) return showTally();
      round++;
      phase = 'ready';
      cashed = new Map();
      cashedT = new Map();
      bets = new Map();
      // Runde 1: noch niemand hat Geld, also gibt es nichts zu wählen
      picked = new Set(round === 1 ? ids : []);
      stakes = new Map();
      seed = newSeed();
      crashTime = risk ? crashTimeRisk(seed, Math.random(), minCrash) : rollCrashTime(Math.random(), minCrash);
      startAt = Date.now() + T.ready * 1000;
      hostReady();
      ids.forEach(phoneReady);
      // Ohne Geld gibt es nichts zu wählen. Damit das niemand am Fernseher ablesen kann,
      // gelten diese Spieler erst nach einer zufälligen Zeit als bereit – wie alle, die gerade überlegen.
      if (round > 1) {
        const r = round;
        for (const id of ids) {
          if (money.get(id) > 0) continue;
          ctx.after(T.brokeMin + Math.random() * (T.brokeMax - T.brokeMin), () => phase === 'ready' && round === r && setPicked(id));
        }
      }
      ctx.timer(T.ready, run);
    }

    /** Hat gewählt (oder gilt als bereit): Handy und Fernseher auffrischen */
    function setPicked(id: string) {
      const first = !picked.has(id);
      picked.add(id);
      phoneReady(id);
      if (first) hostReady();
    }

    function hostReady() {
      // wer noch keinen Einsatz angetippt hat – Namen nur im sichtbaren Modus, sonst nur die Anzahl
      const waiting = ids.filter((id) => !picked.has(id));
      ctx.setHostView({ screen: 'ready', ...base(), startAt, players: ids, waiting: mode === 'open' ? waiting : [], waitingCount: waiting.length, canBet: round > 1 });
    }

    function phoneReady(id: string) {
      const m = money.get(id);
      ctx.setPlayerView(id, {
        screen: 'ready', ...base(), startAt, input: true, money: m, bet: bets.get(id) ?? 0, picked: picked.has(id),
        options: BETS.map((pct) => ({ pct, amount: Math.floor((m * pct) / 100), locked: pct === 100 && allInLocked(id) })),
        allInLeft: limited && round !== total ? allInLeft.get(id) : null,
      });
    }

    function run() {
      phase = 'run';
      startAt = Date.now();
      for (const id of ids) {
        stakes.set(id, Math.floor((money.get(id) * (bets.get(id) ?? 0)) / 100));
        if (limited && round !== total && bets.get(id) === 100 && (stakes.get(id) ?? 0) > 0) allInLeft.set(id, (allInLeft.get(id) ?? 0) - 1);
      }
      hostRun();
      ids.forEach(phoneRun);
      crashTimer?.cancel();
      crashTimer = ctx.timer(crashTime, () => crash());
      // Testspieler setzen zufällig und steigen irgendwann aus (manche zu spät)
      for (const id of ids) {
        if (!ctx.player(id)?.isBot) continue;
        const r = round;
        ctx.after(0.8 + Math.random() * 16, () => phase === 'run' && round === r && cashOut(id));
      }
    }

    const pot = (id: string) => free() + (stakes.get(id) ?? 0);

    function hostRun() {
      const inCount = ids.length - cashed.size;
      ctx.setHostView({
        screen: 'run', ...base(), startAt, players: ids, inCount, outCount: cashed.size,
        cashed: mode === 'open' ? [...cashed].map(([id, m]) => ({ id, m, t: cashedT.get(id) ?? 0 })) : [],
      });
    }

    function phoneRun(id: string) {
      ctx.setPlayerView(id, { screen: 'run', ...base(), startAt, input: !cashed.has(id), cashed: cashed.get(id) ?? null, pot: pot(id), stake: stakes.get(id) ?? 0 });
    }

    function crash(allOut = false) {
      if (phase !== 'run') return;
      crashTimer?.cancel();
      phase = 'crash';
      if (!allOut) crashTime = Math.max(0, (Date.now() - startAt) / 1000);
      const crashAt = floor2(multAt(seed, crashTime));
      const m = mult();
      const roundBase: Record<string, number> = {};
      const roundExtra: Record<string, number> = {};
      const results = new Map<string, { base: number; extra: number }>();
      for (const id of ids) {
        const x = cashed.get(id);
        const stake = stakes.get(id) ?? 0;
        const b = x != null ? Math.round(free() * x * m) : 0;
        const e = x != null ? Math.round(stake * x * m) - stake : -stake;
        roundBase[id] = b;
        roundExtra[id] = e;
        extraSum.set(id, (extraSum.get(id) ?? 0) + e);
        money.add(id, b + e);
        results.set(id, { base: b, extra: e });
      }
      tally.rounds.push({
        crashAt, mult: m, free: free(), base: roundBase, extra: roundExtra,
        pct: Object.fromEntries(ids.map((id) => [id, bets.get(id) ?? 0])),
        cm: Object.fromEntries([...cashed]),
      });
      ctx.track('runde', {
        n: round, mult: m, kurs: crashAt, sekunden: crashTime, alleRaus: allOut,
        spieler: Object.fromEntries(ids.map((id) => [id, {
          vorher: money.get(id) - roundBase[id] - roundExtra[id], einsatz: bets.get(id) ?? 0,
          raus: cashed.get(id) ?? null, farbe: cashedT.has(id) ? heatAt(seed, cashedT.get(id)!) : null, nachher: money.get(id),
        }])),
      });
      const busted = ids.filter((id) => !cashed.has(id));
      ctx.setHostView({
        screen: 'crash', ...base(), startAt, crashTime, crashAt, allOut, players: ids, lastT: Math.max(0, ...cashedT.values()),
        bustedCount: busted.length, outCount: cashed.size,
        cashed: mode === 'open' ? [...cashed].map(([id, x]) => ({ id, m: x, t: cashedT.get(id) ?? 0 })).sort((a, b) => b.m - a.m) : [],
        busted: mode === 'open' ? busted : [],
      });
      ctx.setAllPlayerViews((p) => {
        const r = results.get(p.id)!;
        return { screen: 'crashed', crashAt, m: cashed.get(p.id) ?? null, pot: pot(p.id), stake: stakes.get(p.id) ?? 0, gain: r.base + r.extra, total: money.get(p.id) };
      });
      // Alle erwischt: schnell weiter
      ctx.after(cashed.size === 0 ? T.afterAllBusted : T.afterCrash, nextRound);
    }

    function showTally() {
      phase = 'tally';
      const startTally = Date.now() + 500;
      const ranking = money.ranking();
      ctx.setHostView({ screen: 'tally', startAt: startTally, tally, players: ids });
      ctx.setAllPlayerViews(() => ({ screen: 'tallyWait' }));
      ctx.after(tallyDuration(tally) + 0.5, () => {
        ctx.setAllPlayerViews((p) => ({
          screen: 'finalMe', score: money.get(p.id), place: ranking.filter((r) => r.score > money.get(p.id)).length + 1, of: ranking.length,
          extra: extraSum.get(p.id) ?? 0,
        }));
        // Der Sieger steht nach der Auszählung schon fest: jetzt kommen nur noch die Statistik-Karten
        ctx.finish(ranking, { kind: 'cards', known: true, cards: statCards(ranking) });
      });
    }

    /** Statistik-Karten für den Endbildschirm */
    function statCards(ranking: ReturnType<Scores['ranking']>) {
      const x = (n: number) => `${localNumber(n, ctx.lang, 2)}×`;
      const stats = ids.map((id) => {
        const outs = tally.rounds.filter((r) => r.cm?.[id] != null).map((r) => ({ m: r.cm![id], crash: r.crashAt, gap: Math.max(0, r.crashAt - r.cm![id]) }));
        return {
          id, outs, best: Math.max(0, ...outs.map((o) => o.m)), close: [...outs].sort((a, b) => a.gap - b.gap)[0],
          allIn: tally.rounds.filter((r) => r.pct?.[id] === 100).length, crashed: tally.rounds.length - outs.length,
        };
      });
      const total = tally.rounds.length;
      return pickCards([
        { id: 'haarscharf', list: stats.filter((s) => s.close).map((s) => ({ playerId: s.id, value: 1 / (s.close.gap + 0.01), vars: { gap: s.close.gap < 0.01 ? `< ${x(0.01)}` : x(s.close.gap) } })) },
        { id: 'nerven', list: stats.filter((s) => s.best > 0).map((s) => ({ playerId: s.id, value: s.best, vars: { m: x(s.best) } })) },
        { id: 'risiko', list: stats.filter((s) => s.allIn > 0).map((s) => ({ playerId: s.id, value: s.allIn, vars: { n: s.allIn } })) },
        { id: 'bruchpilot', list: stats.filter((s) => s.crashed > 0).map((s) => ({ playerId: s.id, value: s.crashed, vars: { n: s.crashed, total } })) },
      ], ranking);
    }

    function cashOut(id: string) {
      if (phase !== 'run' || cashed.has(id) || !ids.includes(id)) return;
      const t = (Date.now() - startAt) / 1000;
      if (t >= crashTime) return crash();
      cashed.set(id, floor2(multAt(seed, t)));
      cashedT.set(id, t);
      phoneRun(id);
      hostRun();
      // Alle ausgestiegen: kurz danach zeigen, wann es gecrasht wäre
      // (im Geheim-Modus nicht – sonst wüssten alle, dass alle raus sind)
      if (cashed.size === ids.length && mode !== 'secret') ctx.after(T.allOutReveal, () => crash(true));
    }

    return {
      start: intro,
      onAction(id, action) {
        if (action?.type === 'cash') return cashOut(id);
        if (action?.type === 'bet' && phase === 'ready' && ids.includes(id) && BETS.includes(Number(action.pct)) && !(Number(action.pct) === 100 && allInLocked(id))) {
          bets.set(id, Number(action.pct));
          setPicked(id);
        }
      },
      bot(_id, view) {
        if (view.screen === 'ready' && view.bet === 0 && view.money > 0 && Math.random() < 0.6) {
          const ok = (view.options as { pct: number; locked: boolean }[]).filter((o) => o.pct > 0 && !o.locked);
          return { type: 'bet', pct: ok[Math.floor(Math.random() * ok.length)].pct };
        }
        return null;
      },
    };
  },
} satisfies GameServerModule;
