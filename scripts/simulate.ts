/**
 * Automatischer Test: spielt jedes Spiel mit Bots in verschiedenen Gruppengrößen komplett durch.
 * Aufruf: npm test
 */

import fs from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3271;

const scenarios: { game: string; players: number; options?: Record<string, number | string> }[] = [
  { game: '_vorlage', players: 2 },
  { game: 'mic-drop', players: 3 },
  { game: 'mic-drop', players: 8 },
  { game: 'mic-drop', players: 12 },
  { game: 'mic-drop', players: 13 },
  { game: 'mic-drop', players: 40 },
  { game: 'mic-drop', players: 100 },
  { game: 'flunkerfakt', players: 3 },
  { game: 'flunkerfakt', players: 12 },
  { game: 'flunkerfakt', players: 20 }, // 8 davon Publikum
  { game: 'vernissage', players: 3 },
  { game: 'vernissage', players: 6 },
  { game: 'vernissage', players: 10 },
  { game: 'guess-the-clicks', players: 2 },
  { game: 'guess-the-clicks', players: 30 },
  { game: 'guess-the-clicks', players: 100 },
  { game: 'hochstapler', players: 3 },
  { game: 'hochstapler', players: 6 },
  { game: 'hochstapler', players: 10 },
  { game: 'mainstream', players: 3 },
  { game: 'mainstream', players: 12 },
  { game: 'mainstream', players: 100 },
  { game: 'wer-wars', players: 3 },
  { game: 'wer-wars', players: 10 },
  { game: 'schaetzmeister', players: 2 },
  { game: 'schaetzmeister', players: 15 },
  { game: 'schaetzmeister', players: 100 },
  { game: 'maulwurf', players: 5 },
  { game: 'maulwurf', players: 12 },
  { game: 'maulwurf', players: 30 },
  { game: 'werwolf', players: 6 },
  { game: 'werwolf', players: 10 },
  { game: 'werwolf', players: 16 },
  { game: 'schwarmsinn', players: 1 },
  { game: 'schwarmsinn', players: 4 },
  { game: 'schwarmsinn', players: 12 },
  { game: 'cash-out', players: 2 },
  { game: 'cash-out', players: 100 },
  { game: 'heisse-kartoffel', players: 3 },
  { game: 'heisse-kartoffel', players: 20 },
  { game: 'minigolf', players: 1, options: { loecher: 3 } },
  { game: 'minigolf', players: 4 },
  { game: 'minigolf', players: 16, options: { loecher: 3, set: 'bonbon' } },
  { game: 'minigolf', players: 3, options: { loecher: 18 } },
  { game: 'minigolf', players: 4, options: { modus: 'runden', loecher: 3 } },
  { game: 'sumo', players: 2 },
  { game: 'sumo', players: 12 },
  { game: 'sumo', players: 60 },
  { game: 'bonk', players: 2 },
  { game: 'bonk', players: 5 },
  { game: 'bonk', players: 12 },
  { game: 'montagsmaler', players: 2 },
  { game: 'montagsmaler', players: 7 },
  { game: 'montagsmaler', players: 30 },
  { game: 'abgrund', players: 1 },
  { game: 'abgrund', players: 4 },
  { game: 'abgrund', players: 12 },
  { game: 'abgrund', players: 14 }, // 2 davon Publikum
  { game: 'kronenduell', players: 2 },
  { game: 'kronenduell', players: 4 }, // 2 davon Publikum
  { game: 'wollkenkratzer', players: 2 },
  { game: 'wollkenkratzer', players: 5 },
  { game: 'wollkenkratzer', players: 8 },
  { game: 'wollkenkratzer', players: 10 }, // 2 davon Publikum
  { game: 'sternenpakt', players: 1 },
  { game: 'sternenpakt', players: 4 },
  { game: 'sternenpakt', players: 12 },
  { game: 'sternenpakt', players: 14 }, // 2 davon Publikum
  { game: 'murmel-mayhem', players: 2 },
  { game: 'murmel-mayhem', players: 5 },
  { game: 'murmel-mayhem', players: 12 },
  { game: 'murmel-mayhem', players: 14 }, // 2 davon Publikum
  { game: 'figurendle', players: 1 },
  { game: 'figurendle', players: 4 },
  { game: 'figurendle', players: 12 },
  { game: 'figurendle', players: 14 }, // 2 davon Publikum
  { game: 'tank-trouble', players: 1 },
  { game: 'tank-trouble', players: 4 },
  { game: 'tank-trouble', players: 8 },
  { game: 'tank-trouble', players: 2, options: { mode: 'duell', rounds: 3 } },
  { game: 'tank-trouble', players: 8, options: { mode: 'duell', rounds: 3 } },
  { game: 'tank-trouble', players: 1, options: { mode: 'duell', rounds: 3, cpu: 2 } },
  { game: 'tick-tack-boom', players: 2 },
  { game: 'tick-tack-boom', players: 4 },
  { game: 'tick-tack-boom', players: 8 },
  { game: 'tick-tack-boom', players: 10 }, // 2 davon Publikum
  { game: 'tick-tack-boom', players: 2, options: { mode: 'b', bombs: 5 } },
  { game: 'tick-tack-boom', players: 5, options: { mode: 'b', bombs: 5, mix: 'on' } },
  { game: 'tick-tack-boom', players: 8, options: { mode: 'b', bombs: 3 } },
  { game: 'tick-tack-boom', players: 3, options: { bombs: 5, mix: 'on' } },
  { game: 'chaotic-td', players: 2 },
  { game: 'chaotic-td', players: 5 },
  { game: 'chaotic-td', players: 16 },
  // mit Spiel-Einstellungen
  { game: 'mic-drop', players: 4, options: { rounds: 5, answerTime: 0.75 } },
  { game: 'flunkerfakt', players: 4, options: { questions: 3 } },
  { game: 'vernissage', players: 4, options: { rounds: 1, drawTime: 45 } },
  { game: 'guess-the-clicks', players: 3, options: { videos: 3, guessTime: 20 } },
  { game: 'guess-the-clicks', players: 12, options: { videos: 3, scoring: 'best' } },
  { game: 'guess-the-clicks', players: 12, options: { videos: 3, scoring: 'distance', strictness: 'loose' } },
  { game: 'guess-the-clicks', players: 20, options: { videos: 3, scoring: 'bonus' } },
  { game: 'schaetzmeister', players: 5, options: { rounds: 3, scoring: 'podium' } },
  { game: 'schaetzmeister', players: 12, options: { rounds: 3, scoring: 'best' } },
  { game: 'schaetzmeister', players: 12, options: { rounds: 3, scoring: 'distance', strictness: 'loose' } },
  { game: 'schaetzmeister', players: 20, options: { rounds: 3, scoring: 'bonus' } },
  { game: 'hochstapler', players: 4, options: { mode: 'point', rounds: 3 } },
  { game: 'hochstapler', players: 4, options: { mode: 'random', rounds: 7 } },
  { game: 'mainstream', players: 5, options: { rounds: 4, voteTime: 0.7 } },
  { game: 'wer-wars', players: 4, options: { rounds: 1 } },
  { game: 'schwarmsinn', players: 3, options: { level: 18, time: 2 } },
  { game: 'cash-out', players: 4, options: { rounds: 4 } },
  { game: 'cash-out', players: 6, options: { rounds: 4, mode: 'half' } },
  { game: 'cash-out', players: 3, options: { rounds: 4, mode: 'secret' } },
  { game: 'cash-out', players: 1, options: { rounds: 4 } },
  { game: 'cash-out', players: 5, options: { rounds: 5, allIn: 'limit3' } },
  { game: 'cash-out', players: 3, options: { rounds: 4, risk: 'off' } },
  { game: 'heisse-kartoffel', players: 5, options: { lives: 2 } },
  { game: 'sumo', players: 4, options: { rounds: 1 } },
  { game: 'bonk', players: 3, options: { rounds: 3, controls: 'gesten' } },
  { game: 'montagsmaler', players: 5, options: { mode: 'team', turns: 0, rounds: 4 } },
  { game: 'montagsmaler', players: 3, options: { turns: 2 } },
  { game: 'montagsmaler', players: 3, options: { turns: 0, rounds: 3 } },
  { game: 'montagsmaler', players: 3, options: { mode: 'team' } },
  { game: 'sternenpakt', players: 3, options: { takt: 'rounds', years: 10 } },
  { game: 'sternenpakt', players: 2, options: { ai: 4, ships: 'rough', years: 20 } },
  { game: 'sternenpakt', players: 5, options: { missions: 'announce', years: 30, takt: 'rounds' } },
  { game: 'sternenpakt', players: 4, options: { breaks: 5, years: 15 } },
  { game: 'murmel-mayhem', players: 3, options: { rounds: 3 } },
  { game: 'murmel-mayhem', players: 4, options: { rounds: 8 } },
  { game: 'figurendle', players: 3, options: { variante: 'brett', rounds: 3 } },
  { game: 'figurendle', players: 10, options: { variante: 'brett', rounds: 5, schwierigkeit: 'profi' } },
  { game: 'figurendle', players: 2, options: { rounds: 10, schwierigkeit: 'leicht' } },
  { game: 'figurendle', players: 4, options: { thema: 'one-piece', rounds: 3 } },
  { game: 'figurendle', players: 4, options: { thema: 'pokemon', rounds: 5 } },
  { game: 'figurendle', players: 3, options: { thema: 'pokemon', variante: 'brett', gen2: 'aus', gen3: 'aus', rounds: 3 } },
  { game: 'figurendle', players: 2, options: { thema: 'pokemon', gen1: 'aus', gen2: 'aus', rounds: 10, schwierigkeit: 'leicht' } },
  { game: 'figurendle', players: 2, options: { thema: 'pokemon', gen1: 'aus', gen2: 'aus', gen3: 'aus', rounds: 3, schwierigkeit: 'profi' } },
  { game: 'bonk', players: 4, options: { rounds: 3, lives: 1 } },
  { game: 'bonk', players: 3, options: { rounds: 3, lives: 5 } },
  { game: 'sternenpakt', players: 3, options: { instantWin: 'half', years: 10, ai: 2 } },
  { game: 'sternenpakt', players: 2, options: { instantWin: 'twothirds', years: 10 } },
  { game: 'tank-trouble', players: 2, options: { difficulty: 'leicht' } },
  { game: 'tank-trouble', players: 2, options: { difficulty: 'schwer' } },
  { game: 'murmel-mayhem', players: 3, options: { rounds: 3, track: 'turm' } },
  { game: 'guess-the-clicks', players: 3, options: { theme: 'music', views: 'known', videos: 3 } },
  { game: 'mainstream', players: 4, options: { rounds: 4, stufe: 'familie' } },
  { game: 'mainstream', players: 4, options: { rounds: 6, stufe: 'frech' } },
  { game: 'wer-wars', players: 4, options: { rounds: 2, stufe: 'frech', ownQuestions: 'on' } },
  { game: 'wer-wars', players: 3, options: { rounds: 2, stufe: 'familie' } },
  { game: 'mic-drop', players: 5, options: { rounds: 2, stufe: 'familie', ownQuestions: 'on' } },
  { game: 'mic-drop', players: 14, options: { rounds: 2, stufe: 'frech', ownQuestions: 'on' } },
  { game: 'mic-drop', players: 6, options: { rounds: 3, names: 'off' } },
  { game: 'heisse-kartoffel', players: 10, options: { potatoes: 'two' } },
  { game: 'heisse-kartoffel', players: 12, options: { potatoes: 'two', lives: 2 } },
  { game: 'hochstapler', players: 8, options: { fakers: 'two', rounds: 7 } },
  { game: 'hochstapler', players: 5, options: { fakers: 'two', rounds: 3 } },
  { game: 'hochstapler', players: 4, options: { games: 3, rounds: 2 } },
  { game: 'hochstapler', players: 9, options: { games: 4, rounds: 8, fakers: 'two' } },
  { game: 'hochstapler', players: 3, options: { games: 10, rounds: 15 } },
  { game: 'maulwurf', players: 7, options: { teamVote: 'on', discussTime: 60 } },
  { game: 'maulwurf', players: 12, options: { teamVote: 'on' } },
  { game: 'sumo', players: 6, options: { rounds: 4, arena: 'zufall' } },
  { game: 'sumo', players: 4, options: { rounds: 2, arena: 'ring' } },
  { game: 'tank-trouble', players: 4, options: { mode: 'duell', rounds: 3, teams: 'on' } },
  { game: 'tank-trouble', players: 5, options: { mode: 'duell', rounds: 3, teams: 'on', cpu: 1 } },
  { game: 'bonk', players: 5, options: { rounds: 3, teams: 'on' } },
  { game: 'guess-the-clicks', players: 4, options: { game: 'higherlower', videos: 4 } },
  { game: 'mainstream', players: 4, options: { rounds: 5, playerQuestions: 'on' } },
  { game: 'murmel-mayhem', players: 4, options: { rounds: 3, bets: 'off' } },
  { game: 'schaetzmeister', players: 5, options: { rounds: 4, bets: 'on' } },
];
// Olympia-Modus: mehrere Spiele hintereinander mit Medaillen (npm test -- olympia)
const olympiaScenarios: { players: number; settings: Record<string, unknown>; list?: string[] }[] = [
  { players: 4, settings: { pick: 'vip', scoring: 'medals', teams: 0, count: 3 }, list: ['sumo', 'mainstream', 'cash-out'] },
  { players: 6, settings: { pick: 'random', scoring: 'points', teams: 2, teamMode: 'switch', count: 3 } },
  { players: 5, settings: { pick: 'open', scoring: 'medalpoints', teams: 0, count: 3 } },
  { players: 7, settings: { pick: 'secret', scoring: 'medals', teams: 3, teamMode: 'free', count: 3 } },
  { players: 4, settings: { pick: 'vip', scoring: 'medals', teams: 2, teamMode: 'vip', count: 3 }, list: ['bonk', 'schaetzmeister', 'murmel-mayhem'] },
  { players: 3, settings: { pick: 'random', scoring: 'medals', teams: 0, count: 8 } },
];

// Nur bestimmte Spiele testen:  npm test -- mehrheit wer-wars
const only = process.argv.slice(2);
const testOlympia = !only.length || only.includes('olympia');
if (only.length) scenarios.splice(0, scenarios.length, ...scenarios.filter((s) => only.includes(s.game)));
// Spiele aus eigenen Repositories (z. B. Der Abgrund) nur testen, wenn sie installiert sind (spiele/<id>/)
const present = (g: string) => ['games', 'spiele'].some((d) => fs.existsSync(path.join(ROOT, d, g, 'manifest.json')));
const missing = [...new Set(scenarios.filter((s) => !present(s.game)).map((s) => s.game))];
if (missing.length) console.log(`Nicht installiert, wird übersprungen: ${missing.join(', ')}`);
scenarios.splice(0, scenarios.length, ...scenarios.filter((s) => present(s.game)));

const server = spawn(process.execPath, ['--import', 'tsx', path.join(ROOT, 'server/index.ts')], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), UP_DEV: '1', UP_NO_CLIENT: '1', UP_TIME_SCALE: '0.02', UP_QUIET: '1', UP_FAKE_YOUTUBE: '1', UP_NO_UPDATE: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverErrors = '';
server.stderr.on('data', (d) => (serverErrors += String(d)));
server.stdout.on('data', () => {});
server.on('exit', (code) => {
  if (code !== null && code !== 0) console.log(`\nServer abgestürzt (Code ${code}):\n${serverErrors.slice(-3000)}`);
});

function connect(): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    ws.on('open', () => resolve(ws));
    ws.on('error', reject);
  });
}

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      const ws = await connect();
      ws.close();
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error('Server startet nicht');
}

async function run({ game, players, options }: { game: string; players: number; options?: Record<string, number | string> }) {
  const ws = await connect();
  let id = 1;
  const pending = new Map<number, (m: any) => void>();
  let state: any = null;
  const screens = new Set<string>();
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    if (m.t === 'reply') pending.get(m.re)?.(m);
    if (m.t === 'state') {
      state = m;
      if (m.host?.view?.screen) screens.add(m.host.view.screen);
    }
  });
  const req = (t: string, p: object = {}) => new Promise<any>((res) => {
    const rid = id++;
    pending.set(rid, res);
    ws.send(JSON.stringify({ t, id: rid, ...p }));
  });
  const send = (t: string, p: object = {}) => ws.send(JSON.stringify({ t, ...p }));

  await req('host:create', { lang: Math.random() < 0.5 ? 'de' : 'en' });
  for (let left = players; left > 0; left -= 20) send('bots:add', { count: Math.min(20, left) });
  await new Promise((r) => setTimeout(r, 300));
  send('select', { gameId: game });
  for (const [id, value] of Object.entries(options ?? {})) send('gameOption', { gameId: game, id, value });
  await new Promise((r) => setTimeout(r, 150));
  for (const [id, value] of Object.entries(options ?? {})) {
    if (state?.room?.settings?.gameOptions?.[game]?.[id] !== value) throw new Error(`Einstellung ${id} wurde nicht übernommen`);
  }
  const started = await req('start');
  if (!started.ok) throw new Error(`Start fehlgeschlagen: ${started.error}`);
  const t0 = Date.now();
  while (Date.now() - t0 < 120_000) {
    await new Promise((r) => setTimeout(r, 200));
    if (state?.host?.notice) throw new Error(`Spiel abgebrochen: ${state.host.notice}`);
    if (state?.room?.finished) break;
  }
  ws.close();
  if (!state?.room?.finished) throw new Error(`nicht fertig geworden (zuletzt: ${state?.host?.view?.screen})`);
  const ranking = state.host.results.at(-1)?.ranking ?? [];
  return { seconds: ((Date.now() - t0) / 1000).toFixed(1), ranked: ranking.length, top: ranking[0]?.score ?? 0, screens: [...screens].join(',') };
}

async function runOlympia({ players, settings, list }: (typeof olympiaScenarios)[number]) {
  const ws = await connect();
  let id = 1;
  const pending = new Map<number, (m: any) => void>();
  let state: any = null;
  const phases: string[] = [];
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    if (m.t === 'reply') pending.get(m.re)?.(m);
    if (m.t === 'state') {
      state = m;
      const ph = m.room?.olympia?.phase;
      if (ph && phases.at(-1) !== ph) phases.push(ph);
    }
  });
  const req = (t: string, p: object = {}) => new Promise<any>((res) => {
    const rid = id++;
    pending.set(rid, res);
    ws.send(JSON.stringify({ t, id: rid, ...p }));
  });
  const send = (t: string, p: object = {}) => ws.send(JSON.stringify({ t, ...p }));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  await req('host:create', { lang: 'de' });
  send('bots:add', { count: players });
  await wait(300);
  send('olympia:open');
  await wait(100);
  send('olympia:set', { patch: settings });
  await wait(100);
  if (list) {
    for (const g of [...state.room.settings.olympia.list]) send('olympia:remove', { gameId: g });
    for (const g of list) send('olympia:add', { gameId: g });
    await wait(150);
    if (JSON.stringify(state.room.settings.olympia.list) !== JSON.stringify(list)) throw new Error('Disziplinen nicht übernommen');
  }
  const started = await req('olympia:start');
  if (!started.ok) throw new Error(`Start fehlgeschlagen: ${started.error}`);
  const t0 = Date.now();
  let skipped = false;
  while (Date.now() - t0 < 240_000) {
    await wait(150);
    const o = state?.room?.olympia;
    if (state?.host?.notice) throw new Error(`Spiel abgebrochen: ${state.host.notice}`);
    if (!o) throw new Error('Olympia ist verschwunden');
    // VIP teilt ein: einfach „Fertig“
    if (o.phase === 'teams' && o.teamMode === 'vip') send('olympia:next');
    // Einmal eine Disziplin abbrechen (Spiel beenden), wenn es mehr als 3 gibt
    if (o.phase === 'playing' && o.disciplines.length > 3 && !skipped && o.current === 1) {
      skipped = true;
      send('lobby');
    }
    if (o.phase === 'ceremony') break;
  }
  const o = state?.room?.olympia;
  ws.close();
  if (o?.phase !== 'ceremony') throw new Error(`nicht fertig geworden (zuletzt: ${o?.phase})`);
  const done = o.disciplines.filter((d: any) => d.status === 'done');
  if (!done.length) throw new Error('keine Disziplin gewertet');
  for (const d of done) if (!d.results.length) throw new Error(`${d.gameId}: keine Ergebnisse`);
  const medals = o.standings.reduce((a: number, s: any) => a + s.gold + s.silver + s.bronze, 0);
  if (medals < done.length) throw new Error('zu wenige Medaillen');
  if (settings.teams && o.teams.reduce((a: number, t: any) => a + t.members.length, 0) !== players) throw new Error('nicht alle in Teams');
  const top = o.standings[0];
  return {
    seconds: ((Date.now() - t0) / 1000).toFixed(1),
    summary: `${done.length}/${o.disciplines.length} Disziplinen (${o.disciplines.map((d: any) => d.gameId + (d.status === 'done' ? '' : '×')).join(', ')}), Sieger ${top.id}: ${top.gold}G ${top.silver}S ${top.bronze}B ${top.points}P`,
    phases: phases.join('>'),
  };
}

let failed = 0;
try {
  await waitForServer();
  if (testOlympia) {
    for (const s of olympiaScenarios) {
      const label = `olympia       ${String(s.players).padStart(3)} Spieler ${JSON.stringify(s.settings)}`;
      try {
        const r = await runOlympia(s);
        console.log(`✔ ${label}  ${r.seconds}s  ${r.summary}  [${r.phases}]`);
      } catch (e) {
        failed++;
        console.log(`✘ ${label}  ${(e as Error).message}`);
      }
      if (serverErrors.includes('Fehler im Spiel')) {
        console.log(serverErrors);
        serverErrors = '';
        failed++;
      }
    }
  }
  for (const s of scenarios) {
    const label = `${s.game.padEnd(13)} ${String(s.players).padStart(3)} Spieler${s.options ? ' ' + JSON.stringify(s.options) : ''}`;
    try {
      const r = await run(s);
      console.log(`✔ ${label}  ${r.seconds}s  Rangliste: ${r.ranked}  Bester: ${r.top}  [${r.screens}]`);
    } catch (e) {
      failed++;
      console.log(`✘ ${label}  ${(e as Error).message}`);
    }
    if (serverErrors.includes('Fehler im Spiel')) {
      console.log(serverErrors);
      serverErrors = '';
      failed++;
    }
  }
} finally {
  server.kill();
}
console.log(failed ? `\n${failed} Test(s) fehlgeschlagen` : '\nAlle Tests bestanden');
process.exit(failed ? 1 : 0);
