/**
 * Hochstapler – alle kennen die Aufgabe, nur einer nicht. Er muss mitmachen, ohne aufzufliegen.
 *
 * Seit 0.18.0: Ein zufälliger Hochstapler für die ganze Partie. Jede Runde = eine Aufgabe + Abstimmung.
 * Mehr als die Hälfte auf dieselbe Person = Anklage. Trifft sie den Hochstapler, ist das Spiel aus;
 * trifft sie einen Unschuldigen (oder gibt es keine Mehrheit), geht es einfach weiter.
 * Punkte gibt es erst am Ende, in einer Auszählung über alle Runden.
 * Modi: Hand heben, Finger zeigen, auf jemanden zeigen (ein Modus, abwechselnd oder zufällig).
 * Seit 2.3.0: ein einziger Countdown (10 s, die letzten 3 groß) und mehrere Spiele hintereinander
 * (je Spiel ein neuer, zufälliger Hochstapler; Punkte über alle Spiele, Auszählung ganz am Ende).
 */

import { Scores, pick, pickCards, shuffle, type ContentItem, type GameContext, type GameServerModule } from '@up/sdk';
import { hochstaplerFilm, type FilmData } from './film';

type Category = 'hands' | 'number' | 'point';
type Outcome = 'caught' | 'wrong' | 'none';

interface Task extends ContentItem {
  id: string;
  category: Category;
  task: string;
}

interface RoundLog {
  game: number;
  round: number;
  category: Category;
  task: string;
  votes: Record<string, string>;
  outcome: Outcome;
  accused: string | null;
}

const CATEGORIES: Category[] = ['hands', 'number', 'point'];
const T = { read: 10, hold: 7, vote: 45, lastChance: 5, result: 7, gameEnd: 9, reveal: 6, tallyPerRow: 0.9, tallyRest: 9 };
/** Sekunden nach „JETZT!“, bis die Aufgabe auf dem TV erscheint */
const TASK_AFTER = 2.5;
export const POINTS = {
  /** pro Runde, in der man auf den Hochstapler getippt hat */
  correctVote: 300,
  /** für alle, die in der entscheidenden Runde richtig lagen: früh erwischt = mehr */
  caughtBonus: (round: number) => Math.max(400, 1100 - 150 * round),
  /** Hochstapler: pro Runde unentdeckt */
  survived: 300,
  /** Hochstapler: ein Unschuldiger wurde angeklagt */
  wrongAccusation: 500,
  /** Hochstapler: bis zum Schluss nicht erwischt */
  escaped: 1500,
};

export default {
  create(ctx: GameContext) {
    const ids = ctx.players.map((p) => p.id);
    const scores = new Scores(ids);
    const mode = String(ctx.options.mode ?? 'rotate');
    const totalRounds = Math.max(1, Math.round(Number(ctx.options.rounds) || 3));
    const totalGames = Math.max(1, Math.round(Number(ctx.options.games) || 1));
    const all = ctx.content<Task>().filter((t) => CATEGORIES.includes(t.category));
    const byCat = new Map<Category, Task[]>(CATEGORIES.map((c) => [c, all.filter((t) => t.category === c)]));
    const rotation = shuffle(CATEGORIES);
    // Pro Spiel ein Hochstapler – komplett zufällig (auch zweimal hintereinander dieselbe Person möglich).
    // Einstellung: ab 7 Spielern zwei, die nichts voneinander wissen.
    const twoFakers = ctx.options.fakers === 'two' && ids.length >= 7;
    const drawFakers = () => (twoFakers ? shuffle(ids).slice(0, 2) : [pick(ids)]);
    let fakers = drawFakers();
    const isFaker = (id: string) => fakers.includes(id);
    /** schon erwischte Hochstapler mit Runde (im laufenden Spiel) */
    let caughtIn = new Map<string, number>();

    let game = 1;
    let round = 0;
    /** Runden über alle Spiele, für den Wechsel der Modi */
    let roundsPlayed = 0;
    let category: Category = 'hands';
    let task: Task = { id: '', category: 'hands', task: '' };
    let phase: 'intro' | 'go' | 'vote' | 'result' | 'gameEnd' | 'end' = 'intro';
    let timer: { cancel(): void; deadline: number; duration: number } | null = null;
    let votes = new Map<string, string>();
    /** für die Spieldaten: Beginn der Abstimmung, Sekunden bis zur letzten Stimme */
    let voteStart = 0;
    let lastVoteAfter: number | null = null;
    let history: RoundLog[] = [];
    /** abgeschlossene Spiele */
    const games: { game: number; fakers: string[]; caughtIn: Record<string, number>; rounds: RoundLog[] }[] = [];

    const name = (id: string) => ctx.player(id)?.name ?? '?';
    const base = () => ({ round, totalRounds, game, totalGames, category });

    function start() {
      const one = (CATEGORIES as string[]).includes(mode);
      const film: FilmData = {
        category: one ? (mode as Category) : 'all', rounds: totalRounds, games: totalGames, two: fakers.length > 1,
        bonus: [1, 2, 3].map(POINTS.caughtBonus), escaped: POINTS.escaped,
      };
      if (!ctx.film(hochstaplerFilm(film), film, startRound)) intro();
    }

    /** Kurze Textseite, wenn laut Einstellung kein Erklär-Film läuft */
    function intro() {
      ctx.setHostView({ screen: 'intro', mode, totalRounds, totalGames, twoFakers: fakers.length > 1 });
      ctx.setAllPlayerViews(() => ({ screen: 'intro' }));
      ctx.after(12, startRound);
    }

    function pickCategory(): Category {
      if ((CATEGORIES as string[]).includes(mode)) return mode as Category;
      if (mode === 'random') return pick(CATEGORIES);
      return rotation[(roundsPlayed - 1) % rotation.length];
    }

    function startRound() {
      round++;
      roundsPlayed++;
      category = pickCategory();
      const deck = ctx.deck<Task>({ filter: (t) => t.category === category });
      task = deck.draw() ?? pick(byCat.get(category)!);
      startTask();
    }

    function playerTaskView(id: string, extra: object = {}) {
      return isFaker(id)
        ? { screen: 'faker', category, ...extra }
        : { screen: 'task', category, task: task.task, ...extra };
    }

    /* Ein einziger Countdown: Aufgabe lesen, die letzten 3 Sekunden groß, dann „JETZT!“ und alle machen gleichzeitig */
    function startTask() {
      votes = new Map();
      phase = 'go';
      const t = ctx.timer(T.read + T.hold, startVote);
      timer = t;
      const goAt = t.deadline - T.hold * 1000;
      // Kurz nach dem „JETZT!“ wird die Aufgabe für alle eingeblendet
      const taskAt = goAt + TASK_AFTER * 1000;
      ctx.setHostView({ screen: 'go', ...base(), startAt: t.deadline - t.duration, now: goAt, taskAt, task: task.task, deadline: t.deadline, duration: t.duration });
      ctx.setAllPlayerViews((p) => playerTaskView(p.id, { go: true, goAt, readFrom: t.deadline - t.duration }));
    }

    /* Abstimmen */
    function startVote() {
      phase = 'vote';
      voteStart = Date.now();
      lastVoteAfter = null;
      const t = ctx.timer(T.vote, resolveVote);
      timer = t;
      hostVote();
      ids.forEach(voteView);
    }

    function hostVote() {
      ctx.setHostView({ screen: 'vote', ...base(), task: task.task, voted: votes.size, voters: ids.length, deadline: timer!.deadline, duration: timer!.duration });
    }

    function voteView(id: string) {
      ctx.setPlayerView(id, {
        screen: 'vote', input: !votes.has(id), isFaker: isFaker(id), category, task: task.task, options: ids.filter((x) => x !== id),
        selected: votes.get(id) ?? null, deadline: timer!.deadline, duration: timer!.duration,
      });
    }

    function hurry() {
      if (!timer || timer.deadline - Date.now() <= T.lastChance * 1200) return;
      timer.cancel();
      timer = ctx.timer(T.lastChance, resolveVote);
      hostVote();
      ids.forEach(voteView);
    }

    function resolveVote() {
      timer?.cancel();
      phase = 'result';
      const counts = new Map<string, number>();
      for (const target of votes.values()) counts.set(target, (counts.get(target) ?? 0) + 1);
      const tally = ids.map((id) => ({ playerId: id, votes: counts.get(id) ?? 0, voters: [...votes].filter(([, t]) => t === id).map(([v]) => v) }))
        .sort((a, b) => b.votes - a.votes);
      const top = tally[0];
      const majority = !!top && top.votes > ids.length / 2;
      const hitFaker = majority && isFaker(top.playerId);
      // schon erwischter Hochstapler noch einmal angeklagt: zählt wie keine Mehrheit
      const outcome: Outcome = !majority || (hitFaker && caughtIn.has(top.playerId)) ? 'none' : hitFaker ? 'caught' : 'wrong';
      if (outcome === 'caught') caughtIn.set(top.playerId, round);
      history.push({ game, round, category, task: task.task, votes: Object.fromEntries(votes), outcome, accused: majority ? top.playerId : null });
      ctx.track('runde', {
        spiel: game, n: round, modus: category, aufgabe: task.id, hochstapler: fakers, stimmen: Object.fromEntries(votes), ergebnis: outcome,
        angeklagt: majority ? top.playerId : null, letzteStimme: lastVoteAfter,
      });
      const allCaught = caughtIn.size >= fakers.length;

      if ((outcome === 'caught' && allCaught) || round >= totalRounds) {
        // Spiel vorbei. Letztes Spiel: ab zur großen Auszählung, sonst kurze Auflösung und nächstes Spiel
        const final = game >= totalGames;
        ctx.setHostView({ screen: 'result', ...base(), outcome, tally: tally.filter((x) => x.votes > 0), accused: majority ? top.playerId : null, last: true, final });
        ctx.setAllPlayerViews(() => ({ screen: 'outcome', outcome, last: true, final }));
        ctx.after(outcome === 'caught' ? 3 : T.result, final ? finish : endGame);
        return;
      }
      // zwei Hochstapler: einer erwischt, die Jagd geht weiter
      const oneLeft = outcome === 'caught' && !allCaught;
      ctx.setHostView({ screen: 'result', ...base(), outcome, oneLeft, tally: tally.filter((x) => x.votes > 0), accused: majority ? top.playerId : null, last: false });
      ctx.setAllPlayerViews((p) => ({ screen: 'outcome', outcome, oneLeft, last: false, isFaker: isFaker(p.id), accusedName: majority ? name(top.playerId) : null, accusedMe: majority && top.playerId === p.id }));
      ctx.after(T.result, startRound);
    }

    function archiveGame() {
      games.push({ game, fakers, caughtIn: Object.fromEntries(caughtIn), rounds: history });
    }

    /** Zwischen zwei Spielen: Hochstapler enthüllen, dann neues Spiel mit neuem Hochstapler (Punkte erst ganz am Ende) */
    function endGame() {
      phase = 'gameEnd';
      archiveGame();
      const caught = caughtIn.size >= fakers.length;
      ctx.setHostView({ screen: 'gameEnd', game, totalGames, fakers, caughtIn: Object.fromEntries(caughtIn), caught, rounds: history.length });
      ctx.setAllPlayerViews((p) => ({ screen: 'gameEnd', game, totalGames, isFaker: isFaker(p.id), caught: isFaker(p.id) ? caughtIn.has(p.id) : caught, fakerName: fakers.map(name).join(' & '), twoFakers: fakers.length > 1 }));
      ctx.after(T.gameEnd, () => {
        game++;
        round = 0;
        fakers = drawFakers();
        caughtIn = new Map();
        history = [];
        startRound();
      });
    }

    /** Punkte für alle Runden aller Spiele auf einmal */
    function finish() {
      phase = 'end';
      archiveGame();
      const breakdown: Record<string, { label: string; points: number; n?: number }[]> = Object.fromEntries(ids.map((id) => [id, []]));
      const add = (id: string, label: string, points: number, n?: number) => {
        if (!points) return;
        scores.add(id, points);
        // gleiche Posten über mehrere Spiele zusammenfassen
        const row = breakdown[id].find((b) => b.label === label);
        if (row) { row.points += points; if (n != null) row.n = (row.n ?? 0) + n; }
        else breakdown[id].push({ label, points, n });
      };
      for (const g of games) {
        const fk = new Set(g.fakers);
        const caughtMap = new Map(Object.entries(g.caughtIn));
        for (const id of ids) {
          if (fk.has(id)) continue;
          const hits = g.rounds.filter((h) => fk.has(h.votes[id])).length;
          add(id, 'hits', hits * POINTS.correctVote, hits);
          // Bonus für jeden Hochstapler, den man in seiner entscheidenden Runde richtig angeklagt hat
          for (const [f, r] of caughtMap) if (g.rounds[r - 1].votes[id] === f) add(id, 'caught', POINTS.caughtBonus(r));
        }
        for (const f of g.fakers) {
          const r = caughtMap.get(f);
          add(f, 'survived', (r ? r - 1 : g.rounds.length) * POINTS.survived);
          add(f, 'wrongAccused', g.rounds.filter((h) => h.outcome === 'wrong').length * POINTS.wrongAccusation);
          if (!r) add(f, 'escaped_pts', POINTS.escaped);
        }
      }
      ctx.track('punkte', {
        spiele: games.map((g) => ({ hochstapler: g.fakers, erwischt: g.caughtIn, runden: g.rounds.length })),
        posten: Object.fromEntries(ids.map((id) => [id, Object.fromEntries(breakdown[id].map((b) => [b.label, b.points]))])),
      });
      // letztes Spiel (für die große Enthüllung, wenn nur ein Spiel gespielt wird)
      const caughtRound = caughtIn.size >= fakers.length ? Math.max(...caughtIn.values()) : null;
      const allRounds = games.flatMap((g) => g.rounds);
      const fakerGames = (id: string) => games.filter((g) => g.fakers.includes(id)).length;

      const ranking = scores.ranking();
      const tallyMs = (T.reveal + ids.length * T.tallyPerRow + T.tallyRest) * 1000;
      ctx.setHostView({
        screen: 'tally', faker: fakers[0], fakers, caughtIn: Object.fromEntries(caughtIn), caught: !!caughtRound, caughtRound, rounds: history,
        games, totalGames, totals: scores.snapshot(), breakdown,
        order: [...ranking].reverse().map((r) => r.playerId), ranking,
      });
      ctx.setAllPlayerViews((p) => {
        const votedRounds = allRounds.filter((h) => !games.find((g) => g.game === h.game)!.fakers.includes(p.id));
        return {
          screen: 'end', isFaker: isFaker(p.id), caught: isFaker(p.id) ? caughtIn.has(p.id) : !!caughtRound, fakerName: fakers.map(name).join(' & '), twoFakers: fakers.length > 1,
          totalGames, fakerGames: fakerGames(p.id),
          hits: votedRounds.filter((h) => games.find((g) => g.game === h.game)!.fakers.includes(h.votes[p.id])).length, rounds: votedRounds.length,
          score: scores.get(p.id), place: ranking.filter((r) => r.score > scores.get(p.id)).length + 1, of: ranking.length,
        };
      });
      ctx.after(tallyMs / 1000, () => {
        ctx.setHostView({ screen: 'final', ranking });
        // Plätze und Punkte standen schon in der Auszählung – die Handys müssen nichts mehr verheimlichen
        ctx.finish(ranking, { kind: 'podium', known: true, cards: statCards(ranking) });
      });
    }

    /** Statistik-Karten für den Endbildschirm */
    function statCards(ranking: ReturnType<Scores['ranking']>) {
      const stats = ids.map((id) => {
        let hidden = 0, hits = 0, tips = 0, blamed = 0;
        for (const g of games) {
          const faker = g.fakers.includes(id);
          if (faker) hidden = Math.max(hidden, id in g.caughtIn ? g.caughtIn[id] - 1 : g.rounds.length);
          for (const r of g.rounds) {
            if (!faker && r.votes[id]) {
              tips++;
              if (g.fakers.includes(r.votes[id])) hits++;
            }
            if (!faker) blamed += Object.values(r.votes).filter((v) => v === id).length;
          }
        }
        return { id, hidden, hits, tips, blamed };
      });
      return pickCards([
        { id: 'pokerface', list: stats.filter((s) => s.hidden > 0).map((s) => ({ playerId: s.id, value: s.hidden, vars: { n: s.hidden } })) },
        { id: 'spuernase', list: stats.filter((s) => s.hits > 0).map((s) => ({ playerId: s.id, value: s.hits, vars: { n: s.hits, total: s.tips } })) },
        { id: 'faehrte', list: stats.filter((s) => s.blamed > 0).map((s) => ({ playerId: s.id, value: s.blamed, vars: { n: s.blamed } })) },
        { id: 'holzweg', list: stats.filter((s) => s.tips > 0 && s.hits === 0).map((s) => ({ playerId: s.id, value: s.tips, vars: { total: s.tips } })) },
      ], ranking);
    }

    return {
      start,
      onAction(id, action) {
        if (action?.type !== 'vote' || phase !== 'vote') return;
        const target = String(action.target);
        if (target === id || !ids.includes(target)) return;
        votes.set(id, target);
        lastVoteAfter = (Date.now() - voteStart) / 1000;
        voteView(id);
        hostVote();
        if (ids.every((p) => votes.has(p) || !ctx.player(p)?.connected)) hurry();
      },
      bot(id, view) {
        if (view.screen === 'vote' && !view.selected) {
          // Bots tippen etwas besser als zufällig: 40 % auf den Hochstapler
          const target = !isFaker(id) && Math.random() < 0.4 ? pick(fakers) : pick(view.options as string[]);
          return { type: 'vote', target };
        }
        return null;
      },
    };
  },
} satisfies GameServerModule;
