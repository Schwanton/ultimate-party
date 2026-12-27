/**
 * Trödelturm: Schafrennen mit Stapeln und Wetten, reihum gespielt.
 * Pro Zug genau eine Aktion: Glocke läuten, Etappentipp nehmen, Klee/Matsch legen oder Rennwette abgeben.
 */

import type { GameContext, GameServerModule } from '@up/sdk';
import { applyTile, createState, fieldOf, finished, person, placeBet, placeTile, ranking, scoreBets, scoreLeg, SHEEP, takeTip, tileFields, TIP_VALUES, waiting, walk } from './rules';

const rand = (n: number) => Math.floor(Math.random() * n);

export default {
  create(ctx: GameContext) {
    const ids = ctx.players.map((p) => p.id);
    const s = createState(ids);
    let turn = rand(ids.length);
    let leg = 1;
    let acting = false; // true = Spieler am Zug darf handeln
    let timer: { cancel(): void } | null = null;

    /** Alles, was offen auf dem Tisch liegt */
    function table() {
      return {
        leg,
        sheep: Array.from({ length: SHEEP }, (_, i) => {
          const field = fieldOf(s, i);
          return { field, level: s.stacks[field].indexOf(i) };
        }),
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

    function startTurn() {
      const id = ids[turn];
      acting = true;
      const away = ctx.player(id)?.connected === false;
      const t = ctx.timer(away ? 6 : Number(ctx.options.turnTime) || 45, () => ring(id));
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

    function ring(id: string) {
      endAction();
      const left = waiting(s);
      const sheep = left[rand(left.length)];
      const steps = 1 + rand(3);
      person(s, id).bells++;
      show({ kind: 'ring', by: id });
      ctx.after(1.1, () => {
        show({ kind: 'roll', by: id, sheep, steps });
        ctx.after(1.5, () => {
          const tile = walk(s, sheep, steps);
          show({ kind: 'roll', by: id, sheep, steps });
          ctx.after(1.7, () => {
            if (!tile) return afterRing();
            applyTile(s, tile);
            show({ kind: 'tile', owner: tile.owner, tile: tile.kind, sheep });
            ctx.after(2.2, afterRing);
          });
        });
      });
    }

    function afterRing() {
      const over = finished(s);
      if (!over && waiting(s).length) return next();
      const t = table();
      const result = scoreLeg(s);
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
      ctx.finish(list);
    }

    return {
      start() {
        ctx.setHostView({ screen: 'intro', table: table() });
        phones(() => ({ screen: 'intro' }));
        ctx.after(12, startTurn);
      },
      onAudienceJoin(id) {
        ctx.setPlayerView(id, { screen: 'audience' });
      },
      onAction(id, action) {
        if (!acting || id !== ids[turn] || !action) return;
        const sheep = Number(action.sheep);
        const valid = Number.isInteger(sheep) && sheep >= 0 && sheep < SHEEP;
        let note: object | null = null;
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
        show(note);
        ctx.after(2, next);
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
