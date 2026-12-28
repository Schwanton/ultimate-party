/**
 * Wollkenkratzer: Schafrennen mit Stapeln und Wetten, reihum gespielt.
 * Pro Zug genau eine Aktion: Glocke läuten, Etappentipp nehmen, Klee/Matsch legen oder Rennwette abgeben.
 */

import { CardStats, pickCards, type GameContext, type GameServerModule } from '@up/sdk';
import { applyTile, createState, fieldOf, FIELDS, finished, groupOf, person, placeBet, placeTile, ranking, scoreBets, scoreLeg, BET_VALUES, SHEEP, takeTip, tileFields, TIP_VALUES, waiting, walk, type TileKind } from './rules';
import { wollkenkratzerFilm } from './film';

type Move =
  | { kind: 'roll'; by: string; sheep: number; steps: number; from: number; to: number; tile?: TileKind }
  | { kind: 'tip'; by: string; sheep: number; value: number }
  | { kind: 'place'; by: string; tile: TileKind; field: number }
  | { kind: 'bet'; by: string; on: 'win' | 'lose' };

const rand = (n: number) => Math.floor(Math.random() * n);

export default {
  create(ctx: GameContext) {
    const ids = ctx.players.map((p) => p.id);
    const s = createState(ids);
    let turn = rand(ids.length);
    let leg = 1;
    const stats = new CardStats();
    /** für die Spieldaten: Beginn des Zugs, Zahl der Züge */
    let turnAt = 0;
    let turns = 0;
    let acting = false; // true = Spieler am Zug darf handeln
    let timer: { cancel(): void } | null = null;
    /** Schafe, die beim Aufbau schon auf der Strecke stehen */
    const placed = new Set<number>();
    /** Gruppe, die gerade Feld für Feld hüpft (Feld 0 = Startbogen) */
    let moving: { group: number[]; field: number } | null = null;
    /** Letzte Züge, älteste zuerst: einer pro Person */
    let log: Move[] = [];

    function remember(move: Move) {
      log = [...log.filter((m) => m.by !== move.by), move];
    }

    /** Wo ein Schaf gerade zu sehen ist. Hüpfende Gruppen landen auf allem, was auf dem Feld steht. */
    function spot(i: number) {
      if (moving?.group.includes(i)) {
        const { group, field } = moving;
        const below = (s.stacks[field] ?? []).filter((x) => placed.has(x) && !group.includes(x)).length;
        return { field, level: below + group.indexOf(i) };
      }
      if (!placed.has(i)) return { field: -1, level: 0 };
      const field = fieldOf(s, i);
      return { field, level: s.stacks[field].indexOf(i) };
    }

    /** Alles, was offen auf dem Tisch liegt */
    function table() {
      return {
        leg, log,
        sheep: Array.from({ length: SHEEP }, (_, i) => spot(i)),
        tiles: s.tiles,
        rolled: [...s.rolled],
        tipsLeft: s.taken.map((n) => TIP_VALUES.slice(n)),
        win: s.win.length,
        lose: s.lose.length,
        people: s.people.map((p) => ({ id: p.id, money: p.money, tips: [...p.tips], bells: p.bells, cards: p.hand.length })),
      };
    }

    function phones(extra: (id: string) => object) {
      ctx.setAllPlayerViews((p) => {
        const me = person(s, p.id);
        return {
          screen: 'watch', table: table(), hand: me.hand,
          bets: { win: s.win.filter((c) => c.owner === p.id).map((c) => c.sheep), lose: s.lose.filter((c) => c.owner === p.id).map((c) => c.sheep) },
          active: ids[turn], ...extra(p.id),
        };
      });
      ctx.setAudienceView({ screen: 'audience' });
    }

    function show(note: object | null) {
      ctx.setHostView({ screen: 'race', table: table(), active: ids[turn], note });
      phones(() => ({}));
    }

    /** Zug für die Spieldaten: was, wie schnell, von selbst (Zeit abgelaufen)? */
    function trackTurn(wer: string, aktion: string, more: object = {}) {
      ctx.track('zug', { n: ++turns, etappe: leg, wer, aktion, sekunden: (Date.now() - turnAt) / 1000, ...more });
    }

    function startTurn() {
      const id = ids[turn];
      acting = true;
      turnAt = Date.now();
      const away = ctx.player(id)?.connected === false;
      const t = ctx.timer(away ? 6 : Number(ctx.options.turnTime) || 45, () => ring(id, true));
      timer = t;
      const time = { deadline: t.deadline, duration: t.duration };
      ctx.setHostView({ screen: 'race', table: table(), active: id, note: null, ...time });
      phones((pid) => (pid === id ? { screen: 'turn', input: true, fields: tileFields(s, id), ...time } : {}));
    }

    function endAction() {
      acting = false;
      timer?.cancel();
    }

    function next() {
      turn = (turn + 1) % ids.length;
      startTurn();
    }

    /** Gruppe hüpft Feld für Feld, danach geht es mit done weiter */
    function hop(group: number[], from: number, to: number, note: object, done: () => void) {
      const field = moving ? moving.field + 1 : from + 1;
      const home = field > FIELDS;
      moving = { group, field };
      show({ ...note, slow: home });
      ctx.after(home ? 1.4 : 0.5, () => {
        if (field < to) return hop(group, from, to, note, done);
        moving = null;
        done();
      });
    }

    /** Spielaufbau: Die Schafe laufen eins nach dem anderen durch den Startbogen ein */
    function enter(k: number) {
      if (k >= SHEEP) {
        show({ kind: 'ready' });
        return void ctx.after(2, startTurn);
      }
      const sheep = s.order[k];
      const steps = fieldOf(s, sheep);
      moving = { group: [sheep], field: 0 };
      show({ kind: 'enter', sheep, steps });
      ctx.after(1.9, () => hop([sheep], 0, steps, { kind: 'enter', sheep, steps }, () => {
        placed.add(sheep);
        enter(k + 1);
      }));
    }

    /** Glocke läuten: Glocke schwingt, die Laterne wählt einen Würfel, der Würfel fällt, das Schaf hüpft */
    function ring(id: string, auto = false) {
      endAction();
      trackTurn(id, 'glocke', { automatisch: auto, abwesend: ctx.player(id)?.connected === false });
      const dice = waiting(s);
      const sheep = dice[rand(dice.length)];
      const steps = 1 + rand(3);
      const from = fieldOf(s, sheep);
      person(s, id).bells++;
      stats.add('gloeckner', id);
      show({ kind: 'ring', by: id });
      ctx.after(1.4, () => {
        show({ kind: 'draw', by: id, dice, sheep });
        ctx.after(dice.length > 1 ? 3.4 : 1.6, () => {
          show({ kind: 'throw', by: id, sheep, steps });
          ctx.after(3.2, () => hop(groupOf(s, sheep), from, from + steps, { kind: 'roll', by: id, sheep, steps }, () => land(id, sheep, steps, from)));
        });
      });
    }

    function land(id: string, sheep: number, steps: number, from: number) {
      const tile = walk(s, sheep, steps);
      const move = { kind: 'roll' as const, by: id, sheep, steps, from };
      if (!tile) {
        remember({ ...move, to: from + steps });
        show({ kind: 'roll', by: id, sheep, steps });
        return void ctx.after(finished(s) ? 2.2 : 1.1, afterRing);
      }
      show({ kind: 'tile', owner: tile.owner, tile: tile.kind, sheep });
      ctx.after(1, () => {
        applyTile(s, tile);
        ctx.track('plaettchen', { etappe: leg, von: tile.owner, art: tile.kind });
        remember({ ...move, to: fieldOf(s, sheep), tile: tile.kind });
        show({ kind: 'tile', owner: tile.owner, tile: tile.kind, sheep, paid: true });
        ctx.after(2.4, afterRing);
      });
    }

    function afterRing() {
      const over = finished(s);
      if (!over && waiting(s).length) return next();
      const t = table();
      const result = scoreLeg(s);
      ctx.track('etappe', {
        n: leg, zuege: turns, ziel: over, erster: result.first, zweiter: result.second,
        spieler: Object.fromEntries(result.rows.map((r) => [r.id, { vorher: r.before, nachher: r.after, glocken: r.bells, tipps: r.tips.map((x) => x.gain) }])),
      });
      for (const row of result.rows) for (const tip of row.tips) {
        if (tip.sheep === result.first) stats.add('fluesterer', row.id);
        else if (tip.gain < 0) stats.add('falsch', row.id);
      }
      ctx.setHostView({ screen: 'leg', table: t, over, ...result });
      phones((id) => ({ screen: 'leg', row: result.rows.find((r) => r.id === id), first: result.first, second: result.second }));
      ctx.after(over ? 8 : 9, () => {
        if (over) return bets('win');
        leg++;
        next(); // links von der Person, die zuletzt geläutet hat
      });
    }

    function bets(on: 'win' | 'lose') {
      const result = scoreBets(s, on);
      ctx.track('rennwetten', { auf: on === 'win' ? 'sieger' : 'letzter', wetten: result.rows.map((r) => ({ wer: r.owner, punkte: r.gain })) });
      const early = on === 'win' ? result.rows.find((r) => r.gain === BET_VALUES[0]) : null;
      if (early) stats.best('vogel', early.owner, early.gain, { n: early.gain });
      const money = s.people.map((p) => ({ id: p.id, money: p.money }));
      ctx.setHostView({ screen: 'bets', on, ...result, money });
      phones((id) => ({ screen: 'bets', on, sheep: result.sheep, rows: result.rows.filter((r) => r.owner === id) }));
      ctx.after(5 + Math.min(12, result.rows.length * 0.7), () => (on === 'win' ? bets('lose') : finish()));
    }

    function finish() {
      const list = s.people.map((p) => ({ playerId: p.id, score: p.money })).sort((a, b) => b.score - a.score);
      const winners = list.filter((r) => r.score === list[0].score).map((r) => r.playerId);
      ctx.setHostView({ screen: 'final', ranking: list, winners });
      phones((id) => ({ screen: 'final', money: person(s, id).money, won: winners.includes(id), shared: winners.length > 1 }));
      ctx.finish(list, { kind: 'podium', cards: pickCards(['vogel', 'fluesterer', 'gloeckner', 'falsch'].map((k) => stats.card(k)), list) });
    }

    return {
      start() {
        const begin = () => enter(0);
        if (ctx.film(wollkenkratzerFilm(), {}, begin)) return;
        // Kurze Textseite, wenn laut Einstellung kein Erklär-Film läuft
        ctx.setHostView({ screen: 'intro', table: table() });
        phones(() => ({ screen: 'intro' }));
        ctx.after(12, begin);
      },
      onAudienceJoin(id) {
        ctx.setPlayerView(id, { screen: 'audience' });
      },
      onAction(id, action) {
        if (!acting || id !== ids[turn] || !action) return;
        const sheep = Number(action.sheep);
        const valid = Number.isInteger(sheep) && sheep >= 0 && sheep < SHEEP;
        const before = ranking(s);
        let note: Move | null = null;
        if (action.type === 'ring') return ring(id);
        if (action.type === 'tip' && valid) {
          const tip = takeTip(s, id, sheep);
          if (tip) note = { kind: 'tip', by: id, ...tip };
        } else if (action.type === 'tile') {
          if (placeTile(s, id, Number(action.field), action.kind)) note = { kind: 'place', by: id, tile: action.kind, field: Number(action.field) };
        } else if (action.type === 'bet' && valid) {
          if (placeBet(s, id, sheep, action.on)) note = { kind: 'bet', by: id, on: action.on };
        }
        if (!note) return;
        endAction();
        if (note.kind === 'tip') trackTurn(id, 'tipp', { wert: note.value, platz: before.indexOf(note.sheep) + 1 });
        else if (note.kind === 'place') trackTurn(id, note.tile, { feld: note.field });
        else if (note.kind === 'bet') trackTurn(id, note.on === 'win' ? 'sieger' : 'letzter', { platz: before.indexOf(sheep) + 1 });
        remember(note);
        show(note);
        // so lange wie die Animation am Fernseher
        ctx.after({ tip: 3.3, place: 2.6, bet: 2.9, roll: 0 }[note.kind], next);
      },
      bot(id, view) {
        if (view.screen !== 'turn') return null;
        const order = ranking(s);
        const r = Math.random();
        if (r < 0.25 && s.taken[order[0]] < TIP_VALUES.length) return { type: 'tip', sheep: order[0] };
        if (r < 0.35 && view.fields.length) return { type: 'tile', field: view.fields[rand(view.fields.length)], kind: Math.random() < 0.5 ? 'klee' : 'matsch' };
        const hand = person(s, id).hand;
        if (r < 0.45 && hand.length) {
          const on = Math.random() < 0.5 ? 'win' : 'lose';
          const list = (on === 'win' ? order : [...order].reverse()).filter((x) => hand.includes(x));
          return { type: 'bet', sheep: list[0], on };
        }
        return { type: 'ring' };
      },
    };
  },
} satisfies GameServerModule;
