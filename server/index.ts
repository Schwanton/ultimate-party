/** UP! Server: liefert die App aus, verwaltet Räume und spricht per WebSocket mit TV und Handys. */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { BOOT_ID, BUILD_DIR, DATA_DIR, DEV, PORT, QUIET } from './config';
import { initNetwork, joinBaseUrl, watchJoinBaseUrl } from './network';
import { getGame, loadGames } from './registry';
import { setSecret } from './secrets';
import { checkForUpdate, installUpdate, onUpdateChange, startUpdateChecks, updateStatus } from './update';
import { checkAllGames, checkGame, dismissMessage, installGame, onSpieleChange, setGithubToken, setSpieleHooks, startSpieleChecks, uninstallGame, updatableGames, updateGames, verifyAfterStart } from './spiele';
import { allRooms, createRoom, getRoom, restoreRoom, type Room } from './room';
import { deleteOwn, forgetInstalled, installFragen, loadFragenKatalog, onPaketeChange, ownItems, removeOwnItem, renameOwn, startFragenChecks, uninstallFragen } from './pakete';
import { removeData, setCollecting, shareData, sharedFile } from './spieldaten';
import { deviceName, listReports, noteError, removeReports } from './meldungen';
import { buildClient, watchClient } from './build';

const MIME: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.map': 'application/json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};


function log(...args: unknown[]) {
  if (!QUIET) console.log('[UP!]', ...args);
}

/* ---------------- HTTP ---------------- */

/* ---------------- Schutz ---------------- */

const LOOPBACK_ADDR = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/**
 * Sitzt dieser Browser direkt an dem Rechner, auf dem UP! läuft (und ruft ihn über „localhost“ auf)?
 * Nur dann darf er Updates und Spiele installieren – also fremden Code auf diesem Rechner ausführen.
 * Ein Handy im WLAN oder eine fremde Webseite (DNS-Rebinding) kommt so nicht an diese Knöpfe.
 */
function isLocal(req: http.IncomingMessage) {
  return LOOPBACK_ADDR.has(req.socket.remoteAddress ?? '') && LOOPBACK_HOST.test(req.headers.host ?? '');
}

/**
 * Browser dürfen sich nur von UP!s eigener Seite aus verbinden. Sonst könnte jede beliebige Webseite,
 * die man nebenbei öffnet, im Hintergrund mit UP! sprechen (WebSockets kennen keine Herkunfts-Sperre).
 * Programme ohne Origin (automatische Tests) sind erlaubt.
 */
function sameOrigin(req: http.IncomingMessage) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host.toLowerCase() === String(req.headers.host ?? '').toLowerCase();
  } catch {
    return false;
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  // Hochgeladene Dateien nie als etwas anderes deuten (z. B. ein „Foto“ als Webseite)
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // Profilfotos: /photo/<raum>/<spieler>
  const photo = /^\/photo\/([A-Z]{4})\/([\w-]+)$/.exec(url.pathname);
  if (photo) {
    const p = getRoom(photo[1])?.photo(photo[2]);
    if (!p) return void res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': p.type, 'Cache-Control': 'private, max-age=86400' });
    return void res.end(p.buf);
  }

  // Gemalte Bilder im Rückblick: /party-bild/<raum>/<bild>.svg
  const pic = /^\/party-bild\/([A-Z]{4})\/([\w-]+)\.svg$/.exec(url.pathname);
  if (pic) {
    const svg = getRoom(pic[1])?.party?.pic(pic[2]);
    if (!svg) return void res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, max-age=86400' });
    return void res.end(svg);
  }

  // Spieldaten aufs Handy holen: /daten/<Schlüssel aus dem QR-Code>
  if (url.pathname.startsWith('/daten/')) {
    const file = sharedFile(url.pathname.slice('/daten/'.length));
    if (!file) return void res.writeHead(410, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Dieser QR-Code gilt nicht mehr. Öffne ihn am Fernseher neu.\nThis QR code has expired. Open it again on the TV.');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename="${file.name}"`, 'Cache-Control': 'no-store' });
    return void res.end(file.text);
  }

  if (url.pathname === '/api/info') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return void res.end(JSON.stringify({ baseUrl: joinBaseUrl(), dev: DEV, version: updateStatus().current, boot: BOOT_ID }));
  }

  // Dateien eines Spiels (Bilder, Schriften, Klänge): /game/<spiel>/<ordner>/<datei>
  const gameFile = /^\/game\/([a-z0-9-]+)\/(bilder|schriften|klaenge)\/([\w.-]+\.(?:webp|png|jpg|woff2|mp3|ogg|svg))$/.exec(url.pathname);
  if (gameFile) {
    const dir = getGame(gameFile[1])?.dir;
    const file = dir ? path.join(dir, gameFile[2], gameFile[3]) : '';
    if (!file || !fs.existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': DEV ? 'no-cache' : 'public, max-age=86400',
    });
    return void fs.createReadStream(file).pipe(res);
  }

  // Eigene Bilder des Hosts (nicht im Git): /eigene-bilder/<spiel>/<datei> aus .up-data/bilder/<spiel>/
  const ownFile = /^\/eigene-bilder\/([a-z0-9-]+)\/([\w.%-]+\.(?:webp|png|jpg))$/i.exec(url.pathname);
  if (ownFile) {
    const dir = path.join(DATA_DIR, 'bilder', ownFile[1]);
    const file = path.join(dir, path.basename(decodeURIComponent(ownFile[2])));
    if (!file.startsWith(dir + path.sep) || !fs.existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    return void fs.createReadStream(file).pipe(res);
  }

  if (url.pathname.startsWith('/assets/')) {
    const file = path.join(BUILD_DIR, path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, ''));
    if (file.startsWith(BUILD_DIR) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream',
        'Cache-Control': DEV ? 'no-cache' : 'public, max-age=31536000, immutable',
      });
      return void fs.createReadStream(file).pipe(res);
    }
    return void res.writeHead(404).end();
  }

  // Alles andere: die App (sie entscheidet anhand des Pfads, ob TV, Handy oder Entwicklermodus)
  const index = path.join(BUILD_DIR, 'index.html');
  if (!fs.existsSync(index)) return void res.writeHead(503).end('Wird gebaut …');
  res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
  fs.createReadStream(index).pipe(res);
});

/* ---------------- WebSocket ---------------- */

interface Session {
  /** Browser am UP!-Rechner selbst (darf installieren) */
  local?: boolean;
  room?: Room;
  role?: 'host' | 'player';
  playerId?: string;
  /** Gerät und Browser, für Meldungen */
  device?: string;
}

const sockets = new Map<WebSocket, Session>();
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1_000_000, verifyClient: ({ req }: { req: http.IncomingMessage }) => sameOrigin(req) });
wss.on('error', () => { /* Fehler des HTTP-Servers werden unten behandelt */ });

wss.on('connection', (ws, req) => {
  sockets.set(ws, { local: isLocal(req), device: deviceName(req.headers['user-agent']) });
  (ws as any).isAlive = true;
  ws.on('pong', () => ((ws as any).isAlive = true));
  ws.on('message', (data) => {
    let msg: any;
    try {
      msg = JSON.parse(String(data));
    } catch {
      return;
    }
    try {
      handle(ws, msg);
    } catch (e) {
      console.error('[UP!] Fehler bei Nachricht', msg?.t, e);
      noteError(`Nachricht ${msg?.t}`, e);
    }
  });
  ws.on('close', () => {
    sockets.get(ws)?.room?.detach(ws);
    sockets.delete(ws);
  });
});

// Tote Verbindungen erkennen (z. B. Handy im Standby)
setInterval(() => {
  for (const ws of wss.clients) {
    if ((ws as any).isAlive === false) {
      ws.terminate();
      continue;
    }
    (ws as any).isAlive = false;
    ws.ping();
  }
}, 15_000).unref();

function reply(ws: WebSocket, msg: any, payload: object) {
  const re = msg.rid ?? msg.id;
  if (re !== undefined && ws.readyState === 1) ws.send(JSON.stringify({ t: 'reply', re, ...payload }));
}

function handle(ws: WebSocket, msg: any) {
  const s = sockets.get(ws)!;
  const room = s.room;
  const isHost = s.role === 'host';
  const isVip = s.role === 'player' && room?.vipId === s.playerId;
  /** Darf Code auf diesem Rechner installieren: TV-Ansicht direkt am UP!-Rechner */
  const isAdmin = isHost && !!s.local;

  // Während Olympia läuft, bestimmt Olympia das Spiel
  const olympiaBusy = !!room?.olympia && room.olympia.phase !== 'setup';
  if (olympiaBusy && ['select', 'start', 'pickMode', 'vote:options', 'vote:start', 'vote:end', 'random', 'gamevote', 'gameOption'].includes(msg.t)) {
    return reply(ws, msg, { ok: false, error: 'olympia_running' });
  }

  // Während des Startmoments ändert niemand mehr das Spiel
  if (room?.intro && ['select', 'start', 'pickMode', 'vote:options', 'vote:start', 'vote:end', 'random', 'gamevote', 'gameOption', 'olympia:open'].includes(msg.t)) {
    return reply(ws, msg, { ok: true });
  }

  if (room && s.role && msg.t !== 'ping') room.beat();

  switch (msg.t) {
    case 'ping':
      return reply(ws, msg, { now: Date.now() });

    /* ---- Host ---- */
    case 'host:create': {
      const r = createRoom(msg.lang === 'en' ? 'en' : 'de');
      r.hosts.add(ws);
      Object.assign(s, { room: r, role: 'host' });
      log(`Raum ${r.code} erstellt`);
      reply(ws, msg, { ok: true, code: r.code, token: r.hostToken });
      return r.touch();
    }
    case 'host:resume': {
      const r = getRoom(msg.code) ?? restoreRoom(msg.code, msg.token);
      if (!r || r.hostToken !== msg.token) return reply(ws, msg, { ok: false, error: 'room_not_found' });
      r.hosts.add(ws);
      Object.assign(s, { room: r, role: 'host' });
      reply(ws, msg, { ok: true, code: r.code, token: r.hostToken });
      return r.flush();
    }

    /* ---- Spieler ---- */
    case 'join': {
      const r = getRoom(msg.code);
      if (!r) return reply(ws, msg, { ok: false, error: 'room_not_found' });
      const { player, error } = r.join(msg.name, msg.avatar, ws, false, msg.device);
      if (!player) return reply(ws, msg, { ok: false, error });
      // Handy bringt sein gemerktes Foto mit; sind Fotos aus, bleibt das Tier
      if (msg.photo) r.setPhoto(player.info.id, msg.photo);
      Object.assign(s, { room: r, role: 'player', playerId: player.info.id });
      log(`${player.info.name} ist Raum ${r.code} beigetreten`);
      return reply(ws, msg, { ok: true, code: r.code, token: player.token, playerId: player.info.id });
    }
    case 'resume': {
      const r = getRoom(msg.code);
      const p = r?.resume(String(msg.token ?? ''), ws);
      if (!r) return reply(ws, msg, { ok: false, error: 'room_not_found' });
      if (!p && r.kickedTokens.has(String(msg.token ?? ''))) return reply(ws, msg, { ok: false, error: 'kicked' });
      // Raum wurde nach einem Neustart wiederhergestellt: Handy darf automatisch neu beitreten
      if (!p) return reply(ws, msg, { ok: false, error: r.restored ? 'room_restarted' : 'session_expired' });
      Object.assign(s, { room: r, role: 'player', playerId: p.info.id });
      return reply(ws, msg, { ok: true, code: r.code, token: p.token, playerId: p.info.id });
    }
    case 'profile':
      if (room && s.playerId) room.setProfile(s.playerId, msg);
      return reply(ws, msg, { ok: true });
    case 'heart':
      if (room && s.playerId) room.setHeart(s.playerId, String(msg.gameId), !!msg.on);
      return;
    case 'hearts:clear':
      if (room && s.playerId) room.clearHearts(s.playerId);
      return;
    case 'hearts:sync':
      if (room && s.playerId) room.syncHearts(s.playerId, msg.list);
      return;
    case 'photo': {
      if (!room || !s.playerId) return;
      const error = room.setPhoto(s.playerId, msg.dataUrl);
      return reply(ws, msg, { ok: !error, error });
    }
    case 'action':
      if (room && s.playerId) room.action(s.playerId, msg.action);
      return;

    case 'report': {
      if (!room || !s.playerId) return reply(ws, msg, { ok: false, error: 'invalid' });
      const error = room.report(s.playerId, msg, s.device ?? '');
      return reply(ws, msg, { ok: !error, error });
    }

    /* ---- Eigene Fragenpakete: schreiben dürfen alle, was genau, prüft der Raum ---- */
    case 'pakete:create':
    case 'pakete:write':
    case 'pakete:remove':
    case 'pakete:mine':
    case 'pakete:at':
      if (!room || !s.playerId) return reply(ws, msg, { ok: false, error: 'invalid' });
      return reply(ws, msg, room.ownPack(s.playerId, msg));

    case 'feedback':
      if (room && s.playerId) room.giveFeedback(s.playerId, msg.value);
      return;

    /* ---- Host oder VIP ---- */
    case 'select':
      if (room && (isHost || isVip)) room.selectGame(String(msg.gameId));
      return;
    case 'start': {
      if (!room || !(isHost || isVip)) return;
      const error = room.requestStart();
      return reply(ws, msg, { ok: !error, error });
    }
    case 'gameOption':
      if (room && (isHost || isVip)) room.setGameOption(String(msg.gameId), String(msg.id), msg.value);
      return;
    case 'pakete:tick':
      if (room && (isHost || isVip)) room.tickPack(String(msg.key), msg.on === true);
      return;
    case 'lobby':
      if (room && (isHost || isVip)) room.backToLobby();
      return;
    case 'film:skip':
    case 'film:restart':
      if (room && (isHost || isVip)) room.controlFilm(msg.t === 'film:restart');
      return;
    case 'finale:skip':
      if (room && (isHost || isVip)) room.skipFinale();
      return;
    case 'pause':
      if (room && (isHost || isVip)) room.setPaused(!!msg.paused, isHost ? 'tv' : String(s.playerId));
      return;

    /* ---- Rückblick auf die Party (Host oder VIP) ---- */
    case 'party:tv':
      if (room && (isHost || isVip)) room.showParty(msg, isHost ? null : String(s.playerId));
      return;
    case 'party:heart':
      if (room && s.playerId) room.partyHeart(s.playerId, String(msg.item), !!msg.on);
      return;
    case 'party:remove':
      if (room && (isHost || isVip)) room.partyRemove(String(msg.item));
      return;
    case 'party:skip':
      if (room && (isHost || isVip)) room.skipPartyShow();
      return;
    case 'party:end':
      if (room && (isHost || isVip)) room.endParty();
      return;
    case 'party:delete':
      if (room && (isHost || isVip)) room.deleteParty();
      return;

    /* ---- Olympia (Host oder VIP, Teamwahl und Spielewahl: alle) ---- */
    case 'olympia:open':
      if (room && (isHost || isVip)) room.openOlympia();
      return;
    case 'olympia:close':
      if (room && (isHost || isVip)) room.closeOlympia();
      return;
    case 'olympia:set':
      if (room && (isHost || isVip) && msg.patch && typeof msg.patch === 'object') room.setOlympia(msg.patch);
      return;
    case 'olympia:add':
      if (room && (isHost || isVip)) room.olympiaAdd(String(msg.gameId));
      return;
    case 'olympia:remove':
      if (room && (isHost || isVip)) room.olympiaRemove(String(msg.gameId));
      return;
    case 'olympia:move':
      if (room && (isHost || isVip)) room.olympiaMove(String(msg.gameId), Number(msg.dir));
      return;
    case 'olympia:reroll':
      if (room && (isHost || isVip)) room.olympiaReroll();
      return;
    case 'olympia:option':
      if (room && (isHost || isVip)) room.olympiaOption(String(msg.gameId), String(msg.id), msg.value);
      return;
    case 'olympia:optionReset':
      if (room && (isHost || isVip)) room.olympiaOptionReset(String(msg.gameId));
      return;
    case 'olympia:start': {
      if (!room || !(isHost || isVip)) return;
      const error = room.startOlympia();
      return reply(ws, msg, { ok: !error, error });
    }
    case 'olympia:next':
      if (room && (isHost || isVip)) room.olympiaNext();
      return;
    case 'olympia:end':
      if (room && (isHost || isVip)) room.endOlympia();
      return;
    case 'olympia:assign':
      if (room && (isHost || isVip)) room.olympiaAssign(String(msg.playerId), String(msg.teamId));
      return;
    case 'olympia:team':
      if (room && s.playerId) room.olympiaJoinTeam(s.playerId, String(msg.teamId));
      return;
    case 'olympia:pick':
      if (room && s.playerId) room.olympiaPickGame(s.playerId, String(msg.gameId));
      return;
    case 'pickMode':
      if (room && (isHost || isVip)) room.setPickMode(String(msg.mode));
      return;
    case 'vote:options':
      if (room && (isHost || isVip)) room.setVoteOptions(msg);
      return;
    case 'vote:start':
      if (room && (isHost || isVip)) room.startVote();
      return;
    case 'vote:end':
      if (room && (isHost || isVip)) room.finishVote();
      return;
    case 'random':
      if (room && (isHost || isVip)) room.rollGame();
      return;
    case 'gamevote':
      if (room && s.playerId) room.castVote(s.playerId, String(msg.gameId));
      return;

    /* ---- Nur Host ---- */
    case 'settings': {
      if (!room || !(isHost || isVip) || !msg.patch || typeof msg.patch !== 'object') return;
      // Am Handy darf der VIP nur, was dort auch angeboten wird
      const { lang, allowPhotos, timeFactor, films, stufe } = msg.patch;
      room.updateSettings(isHost ? msg.patch : { lang, allowPhotos, timeFactor, films, stufe });
      return;
    }
    case 'settings:reset':
      if (room && isHost) room.resetSettings();
      return;
    case 'game:hide':
      if (room && isHost) room.setGameHidden(String(msg.gameId), !!msg.hide);
      return;
    case 'sound':
      if (room && (isHost || isVip)) room.setSound(msg.sound, !isHost);
      return;
    case 'secret': {
      const game = getGame(String(msg.gameId));
      if (!room || !isHost || !game?.manifest.secrets?.some((x) => x.id === msg.id)) return;
      // Schlüssel ändern nur am UP!-Rechner selbst (sonst könnten Gäste im WLAN ihn löschen oder austauschen)
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      setSecret(game.manifest.id, String(msg.id), String(msg.value ?? ''));
      for (const r of allRooms().values()) r.secretChanged(game.manifest.id, String(msg.id));
      return reply(ws, msg, { ok: true });
    }
    case 'update:check':
      // Nach Updates suchen: UP! und alle installierten Spiele
      if (isHost) {
        void checkForUpdate();
        void checkAllGames();
        void loadFragenKatalog();
      }
      return;
    case 'update:install':
      if (room && isAdmin && room.phase === 'lobby') void installUpdate(shutdown);
      return;
    case 'update:all':
      // Alles auf einmal: erst Spiele (ohne Neustart), dann UP! (startet neu); ohne UP!-Update starten die Spiele neu
      if (room && isAdmin && room.phase === 'lobby') void installEverything();
      return;

    /* ---- Meldungen „Hier hakt was“: lesen und löschen nur am UP!-Rechner selbst ---- */
    case 'reports:list':
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      return reply(ws, msg, { ok: true, reports: listReports() });
    case 'reports:done':
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      removeReports(Array.isArray(msg.ids) ? msg.ids.map(String) : []);
      for (const r of allRooms().values()) r.touch();
      return reply(ws, msg, { ok: true });

    /* ---- Spieldaten: einschalten, löschen und aufs Handy holen nur am UP!-Rechner selbst ---- */
    case 'daten:set':
    case 'daten:delete':
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      if (msg.t === 'daten:set') setCollecting(msg.on === true);
      else removeData();
      for (const r of allRooms().values()) {
        if (msg.t === 'daten:delete' || msg.on !== true) r.dropRecording();
        else r.touch();
      }
      return reply(ws, msg, { ok: true });
    case 'daten:share': {
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      const link = shareData();
      return reply(ws, msg, link ? { ok: true, url: `${joinBaseUrl()}/daten/${link.token}`, minutes: link.minutes } : { ok: false, error: 'empty' });
    }
    case 'daten:stutter':
      if (room && isHost) room.game?.daten?.stuttered(msg.n, msg.worst);
      return;

    /* ---- Fragenpakete verwalten: nur am UP!-Rechner selbst, dort sind auch die Fragen lesbar ---- */
    case 'pakete:list':
    case 'pakete:rename':
    case 'pakete:delete':
    case 'pakete:drop':
    case 'fragen:install':
    case 'fragen:uninstall': {
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      const key = String(msg.key);
      if (msg.t === 'pakete:list') return reply(ws, msg, { ok: true, items: ownItems(key, null) });
      // Während eines Spiels bleiben die Stapel, wie sie sind
      if ([...allRooms().values()].some((r) => r.phase === 'game')) return reply(ws, msg, { ok: false, error: 'busy' });
      const changed = () => {
        for (const r of allRooms().values()) {
          r.wakeNormalPacks();
          r.touch();
        }
      };
      if (msg.t === 'fragen:install') {
        void installFragen(String(msg.gameId), String(msg.packId)).then((r) => reply(ws, msg, r));
        return;
      }
      const res = msg.t === 'pakete:rename' ? renameOwn(key, msg.name)
        : msg.t === 'pakete:delete' ? deleteOwn(key)
          : msg.t === 'pakete:drop' ? removeOwnItem(key, String(msg.itemId), null)
            : uninstallFragen(String(msg.gameId), String(msg.packId));
      changed();
      return reply(ws, msg, res);
    }

    /* ---- Installierte Spiele (nur Host) ---- */
    case 'spiele:check':
      if (isHost) void (msg.gameId ? checkGame(String(msg.gameId)) : checkAllGames());
      return;
    case 'spiele:install':
      if (!room || !isHost || room.phase !== 'lobby') return reply(ws, msg, { ok: false, error: 'busy' });
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      void installGame({ catalogId: msg.catalogId ? String(msg.catalogId) : undefined, repo: msg.repo ? String(msg.repo) : undefined }).then((r) => reply(ws, msg, r));
      return;
    case 'spiele:update':
      if (!room || !isHost || room.phase !== 'lobby') return reply(ws, msg, { ok: false, error: 'busy' });
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      void updateGames(msg.gameId ? [String(msg.gameId)] : undefined).then((r) => reply(ws, msg, r));
      return;
    case 'spiele:uninstall':
      if (!room || !isHost || room.phase !== 'lobby') return reply(ws, msg, { ok: false, error: 'busy' });
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      void uninstallGame(String(msg.gameId)).then((r) => reply(ws, msg, r));
      return;
    case 'spiele:token':
      // GitHub-Schlüssel für private Repositories: nur am UP!-Rechner selbst (der Wert geht nie zurück an Geräte)
      if (!isHost) return;
      if (!isAdmin) return reply(ws, msg, { ok: false, error: 'local_only' });
      setGithubToken(String(msg.value ?? ''));
      return reply(ws, msg, { ok: true });
    case 'spiele:dismiss':
      if (isHost) dismissMessage();
      return;
    case 'kick':
      // Der VIP darf andere entfernen, nicht sich selbst
      if (room && (isHost || (isVip && msg.playerId !== s.playerId))) room.kick(String(msg.playerId));
      return;
    case 'vip':
      // TV oder der/die aktuelle VIP selbst (Weitergeben am Handy)
      if (room && (isHost || isVip)) room.setVip(String(msg.playerId));
      return;
    case 'deck:reset':
      if (room && isHost) room.shuffleDeck(String(msg.gameId));
      return;
    case 'bots:add':
      if (room && isHost && (DEV || room.settings.bots)) room.addBots(Math.max(1, Math.min(20, Number(msg.count) || 1)));
      return;
    case 'bots:remove':
      if (room && isHost) room.removeBots();
      return;
  }
}

/* ---------------- Start ---------------- */

/** Alle Browser neu laden lassen (neue App-Version) */
function reloadBrowsers() {
  for (const ws of wss.clients) if (ws.readyState === 1) ws.send('{"t":"reload"}');
}

/** Spiele neu einlesen und App neu bauen – nach Installieren oder Entfernen, ohne Neustart */
async function reloadGames() {
  const games = await loadGames();
  forgetInstalled();
  log(`${games.size} Spiel(e) geladen: ${[...games.keys()].join(', ')}`);
  // Im Entwicklermodus baut watchClient von selbst neu
  if (!DEV && process.env.UP_NO_CLIENT !== '1') {
    await buildClient();
    reloadBrowsers();
  }
  for (const r of allRooms().values()) {
    r.applyStufe(); // neue Spiele übernehmen die gewählte Fragen-Stufe
    r.touch();
  }
}

/** „Alles aktualisieren“ in der Lobby */
async function installEverything() {
  const upAvailable = updateStatus().state === 'available';
  if (updatableGames().length) await updateGames(undefined, { restart: !upAvailable });
  if (upAvailable) await installUpdate(shutdown);
}

async function main() {
  const games = await loadGames();
  const touchAll = () => {
    for (const r of allRooms().values()) r.touch();
  };
  onUpdateChange(touchAll);
  onSpieleChange(touchAll);
  onPaketeChange(touchAll);
  setSpieleHooks({ reload: reloadGames, shutdown });
  log(`${games.size} Spiel(e) geladen: ${[...games.keys()].join(', ')}`);
  if (process.env.UP_NO_CLIENT === '1') {
    // nur Server (für automatische Tests)
  } else if (DEV) {
    await watchClient(() => {
      log('App neu gebaut – Browser laden neu');
      reloadBrowsers();
    });
  } else {
    await buildClient();
  }
  // Frisch aktualisierte Spiele prüfen; lädt eines nicht, kommt die alte Version zurück (Neustart über das Startskript)
  if (await verifyAfterStart()) {
    log('Ein Spiel-Update ließ sich nicht laden – alte Version wiederhergestellt, UP! startet neu');
    process.exit(0);
  }
  startUpdateChecks();
  startSpieleChecks();
  startFragenChecks();
  await initNetwork();
  // Anderes WLAN? Neue Adresse sofort im QR-Code anzeigen
  watchJoinBaseUrl((url) => {
    console.log(`[UP!] Netzwerk gewechselt – Handys jetzt über: ${url}`);
    for (const r of allRooms().values()) r.flush();
  });
  server.listen(PORT, () => {
    console.log('');
    console.log('  ╭──────────────────────────────────────────────╮');
    console.log('  │  UP! – Ultimate Party läuft                   │');
    console.log('  ╰──────────────────────────────────────────────╯');
    console.log(`  Fernseher / Laptop:  http://localhost:${PORT}/host`);
    console.log(`  Handys:              ${joinBaseUrl()}`);
    if (DEV) console.log(`  Entwicklermodus:     http://localhost:${PORT}/dev`);
    console.log('');
    console.log('  Beenden: dieses Fenster schließen oder Strg+C drücken.');
    console.log('');
    if (!DEV && process.env.UP_NO_OPEN !== '1' && process.env.UP_NO_CLIENT !== '1') openBrowser(`http://localhost:${PORT}/host`);
    if (!DEV) keepComputerAwake();
  });
}

/**
 * Rechner nicht einschlafen lassen, solange UP! läuft (wie beim Filmschauen).
 * macOS: caffeinate (Bildschirm und Ruhezustand), endet automatisch mit UP!.
 * Windows: PowerShell setzt „System und Bildschirm benötigt“, solange UP! läuft.
 * Den Bildschirm hält zusätzlich die TV-Seite im Browser wach (Wake Lock).
 */
function keepComputerAwake() {
  try {
    if (process.platform === 'darwin') {
      spawn('caffeinate', ['-di', '-w', String(process.pid)], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
    } else if (process.platform === 'win32') {
      const ps = [
        "Add-Type -Namespace UP -Name Power -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);'",
        // ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
        '[UP.Power]::SetThreadExecutionState(0x80000003) | Out-Null',
        `while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { Start-Sleep -Seconds 30 }`,
      ].join('; ');
      spawn('powershell', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref();
    }
  } catch { /* nicht schlimm – dann greift nur die Browser-Sperre */ }
}

/** TV-Ansicht automatisch im Standardbrowser öffnen */
function openBrowser(url: string) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  } catch { /* kein Browser – egal */ }
}

/** Server sauber beenden (für Updates) */
function shutdown(): Promise<void> {
  return new Promise((resolve) => {
    for (const ws of wss.clients) ws.close();
    server.close(() => resolve());
    setTimeout(resolve, 1500);
  });
}

server.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`[UP!] Port ${PORT} ist schon belegt. Läuft UP! bereits? Sonst: PORT=3001 npm start`);
    process.exit(1);
  }
  throw e;
});

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

export { server };
