/**
 * Umbenannte Spiele: Nach einem Update liegt der alte Spielordner noch auf dem Rechner
 * (der Updater löscht keine Ordner, die es im Update nicht mehr gibt). Beim Start räumt UP! auf:
 *
 * - eigene Content-Packs aus dem alten Ordner wandern in den neuen
 * - der alte, mitgelieferte Ordner wird gelöscht (nur wenn er von UP! stammt und der neue da ist)
 * - das frühere Zusatz-Paket „Extra“ wird entfernt, weil seine Fragen jetzt im Basis-Paket stehen
 * - Gespeichertes in .up-data (Kartenstapel, Raum-Einstellungen, Spielstände, Schlüssel) zieht mit um
 */

import fs from 'node:fs';
import path from 'node:path';
import { GAMES_DIR, INSTALLED_DIR, ROOT } from './config';

/** alter Ordnername → neuer Ordnername */
export const RENAMED_GAMES: Record<string, string> = {
  bluff: 'flunkerfakt',
  crash: 'cash-out',
  kartoffel: 'heisse-kartoffel',
  verraeter: 'maulwurf',
  kritzelei: 'vernissage',
  mehrheit: 'mainstream',
  schlagfertig: 'mic-drop',
};

/**
 * Mitgelieferte Spiele, die in ein eigenes Repository umgezogen sind (Ordnername → Repository).
 * Liegt der alte Ordner nach einem ZIP-Update noch in games/, wird er zu einem installierten Spiel
 * (spiele/<id>/) – so bleibt er spielbar und bekommt Updates aus dem neuen Repository.
 */
export const MOVED_GAMES: Record<string, string> = {
  abgrund: 'Schwanton/up-abgrund',
};

/** Spiele, bei denen das Paket „Extra“ im Basis-Paket aufgegangen ist (Eintrag „5“ aus Extra heißt dort „x5“) */
const MERGED_EXTRA = ['flunkerfakt', 'mic-drop', 'vernissage', 'wer-wars'];

const DATA = path.join(ROOT, '.up-data');

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

function writeJson(file: string, value: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

function listFiles(dir: string, base = dir, out: string[] = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listFiles(p, base, out);
    else out.push(path.relative(base, p));
  }
  return out;
}

/** Ordner auf dem Rechner aufräumen */
function migrateFolders(games: string, log: (s: string) => void) {
  for (const [from, to] of Object.entries(RENAMED_GAMES)) {
    const oldDir = path.join(games, from);
    const newDir = path.join(games, to);
    if (!fs.existsSync(oldDir) || !fs.existsSync(path.join(newDir, 'manifest.json'))) continue;
    const manifest = readJson(path.join(oldDir, 'manifest.json')) as { id?: string; author?: string } | undefined;
    // Ein eigenes Spiel, das zufällig so heißt, bleibt unangetastet
    if (manifest && (manifest.id !== from || manifest.author !== 'UP!')) continue;
    // eigene Content-Packs mitnehmen
    const oldContent = path.join(oldDir, 'content');
    for (const f of listFiles(oldContent)) {
      const target = path.join(newDir, 'content', f);
      if (fs.existsSync(target)) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(oldContent, f), target);
      log(`Eigenes Content-Pack übernommen: ${from}/content/${f} → ${to}`);
    }
    fs.rmSync(oldDir, { recursive: true, force: true });
    log(`Alter Spielordner „${from}“ entfernt (heißt jetzt „${to}“)`);
  }
}

function renameKey(key: string): string {
  const [first, ...rest] = key.split('/');
  const to = RENAMED_GAMES[first];
  return to ? [to, ...rest].join('/') : key;
}

/** Gespeichertes in .up-data auf die neuen Namen umstellen */
function migrateData(data: string) {
  // Kartenstapel: "<spiel>/<sprache>"
  const decksFile = path.join(data, 'decks.json');
  const decks = readJson(decksFile) as Record<string, string[]> | undefined;
  if (decks && typeof decks === 'object') {
    let changed = false;
    for (const key of Object.keys(decks)) {
      const next = renameKey(key);
      if (next === key) continue;
      if (!decks[next]) decks[next] = decks[key];
      delete decks[key];
      changed = true;
    }
    if (changed) writeJson(decksFile, decks);
  }

  // Räume: Spiel-Einstellungen und abgeschaltete Packs
  const roomsFile = path.join(data, 'rooms.json');
  const rooms = readJson(roomsFile) as Record<string, { settings?: { gameOptions?: Record<string, unknown>; disabledPacks?: string[] } }> | undefined;
  if (rooms && typeof rooms === 'object') {
    let changed = false;
    for (const room of Object.values(rooms)) {
      const s = room?.settings;
      if (!s) continue;
      if (s.gameOptions && typeof s.gameOptions === 'object') {
        for (const key of Object.keys(s.gameOptions)) {
          const to = RENAMED_GAMES[key];
          if (!to) continue;
          if (!(to in s.gameOptions)) s.gameOptions[to] = s.gameOptions[key];
          delete s.gameOptions[key];
          changed = true;
        }
      }
      if (Array.isArray(s.disabledPacks)) {
        const next = s.disabledPacks.map((k) => (typeof k === 'string' ? renameKey(k) : k));
        if (next.some((k, i) => k !== s.disabledPacks![i])) {
          s.disabledPacks = next;
          changed = true;
        }
      }
    }
    if (changed) writeJson(roomsFile, rooms);
  }

  // Schlüssel: "<spiel>.<id>"
  const secretsFile = path.join(data, 'secrets.json');
  const secrets = readJson(secretsFile) as Record<string, string> | undefined;
  if (secrets && typeof secrets === 'object') {
    let changed = false;
    for (const key of Object.keys(secrets)) {
      const dot = key.indexOf('.');
      const to = dot > 0 ? RENAMED_GAMES[key.slice(0, dot)] : undefined;
      if (!to) continue;
      const next = to + key.slice(dot);
      if (!(next in secrets)) secrets[next] = secrets[key];
      delete secrets[key];
      changed = true;
    }
    if (changed) writeJson(secretsFile, secrets);
  }

  // Spielstände: .up-data/store/<spiel>.json
  const storeDir = path.join(data, 'store');
  for (const [from, to] of Object.entries(RENAMED_GAMES)) {
    const oldFile = path.join(storeDir, `${from}.json`);
    const newFile = path.join(storeDir, `${to}.json`);
    if (!fs.existsSync(oldFile)) continue;
    if (!fs.existsSync(newFile)) fs.renameSync(oldFile, newFile);
    else fs.rmSync(oldFile, { force: true });
  }
}

/** Altes Paket „Extra“ entfernen und schon gespielte Fragen daraus im Kartenstapel weiter als gespielt führen */
function migrateExtraPacks(games: string, data: string, log: (s: string) => void) {
  const merged: string[] = []; // "<spiel>/<sprache>"
  for (const game of MERGED_EXTRA) {
    for (const lang of ['de', 'en']) {
      const dir = path.join(games, game, 'content', lang);
      const file = path.join(dir, 'extra.json');
      if (!fs.existsSync(path.join(dir, 'basis.json'))) continue;
      if (fs.existsSync(file)) {
        // Ein eigenes Paket, das zufällig extra.json heißt, bleibt unangetastet
        const pack = readJson(file) as { name?: string; author?: string } | undefined;
        if (pack?.name !== 'Extra' || pack.author !== 'UP!') continue;
        fs.rmSync(file, { force: true });
        log(`Paket „Extra“ von ${game} (${lang}) entfernt, die Fragen stehen jetzt im Basis-Paket`);
      }
      merged.push(`${game}/${lang}`);
    }
  }

  const decksFile = path.join(data, 'decks.json');
  const decks = readJson(decksFile) as Record<string, string[]> | undefined;
  if (decks && typeof decks === 'object') {
    let changed = false;
    for (const id of merged) {
      const old = `${id}/extra#`;
      if (!Array.isArray(decks[id]) || !decks[id].some((k) => k.startsWith(old))) continue;
      decks[id] = [...new Set(decks[id].map((k) => (k.startsWith(old) ? `${id}/basis#x${k.slice(old.length)}` : k)))];
      changed = true;
    }
    if (changed) writeJson(decksFile, decks);
  }

  const roomsFile = path.join(data, 'rooms.json');
  const rooms = readJson(roomsFile) as Record<string, { settings?: { disabledPacks?: string[] } }> | undefined;
  if (rooms && typeof rooms === 'object') {
    const gone = new Set(merged.map((id) => `${id}/extra`));
    let changed = false;
    for (const room of Object.values(rooms)) {
      const list = room?.settings?.disabledPacks;
      if (!Array.isArray(list) || !list.some((k) => gone.has(k))) continue;
      room.settings!.disabledPacks = list.filter((k) => !gone.has(k));
      changed = true;
    }
    if (changed) writeJson(roomsFile, rooms);
  }
}

/** Umgezogene Spiele aus games/ nach spiele/ verschieben und als installiert eintragen */
function migrateMoved(games: string, installed: string, data: string, log: (s: string) => void) {
  for (const [id, repo] of Object.entries(MOVED_GAMES)) {
    const oldDir = path.join(games, id);
    const manifest = readJson(path.join(oldDir, 'manifest.json')) as { id?: string; author?: string; version?: string } | undefined;
    // nur der unveränderte, mitgelieferte Ordner (ein eigenes Spiel gleichen Namens bleibt unangetastet)
    if (!manifest || manifest.id !== id || manifest.author !== 'UP!') continue;
    const target = path.join(installed, id);
    if (fs.existsSync(path.join(target, 'manifest.json'))) {
      fs.rmSync(oldDir, { recursive: true, force: true });
      log(`Alter Spielordner „${id}“ entfernt (ist schon aus ${repo} installiert)`);
      continue;
    }
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(installed, { recursive: true });
    try {
      fs.renameSync(oldDir, target);
    } catch {
      fs.cpSync(oldDir, target, { recursive: true });
      fs.rmSync(oldDir, { recursive: true, force: true });
    }
    const file = path.join(data, 'spiele.json');
    const records = (readJson(file) as { games?: Record<string, unknown> } | undefined) ?? {};
    records.games = { ...(records.games ?? {}), [id]: { from: 'repo', repo, path: '', ref: 'HEAD', version: manifest.version ?? '0.0.0', installedAt: Date.now() } };
    fs.mkdirSync(data, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(records, null, 2));
    log(`„${id}“ ist jetzt ein installiertes Spiel (Updates aus ${repo})`);
  }
}

/** Beim Start aufrufen, bevor die Spiele geladen werden. Fehler halten UP! nicht auf. */
export function migrateRenamedGames(log: (s: string) => void = (s) => console.log(`[UP!] ${s}`), dirs: { games: string; data: string; installed?: string } = { games: GAMES_DIR, data: DATA, installed: INSTALLED_DIR }) {
  try {
    migrateMoved(dirs.games, dirs.installed ?? INSTALLED_DIR, dirs.data, log);
  } catch (e) {
    console.error('[UP!] Umgezogene Spiele konnten nicht verschoben werden:', (e as Error).message);
  }
  try {
    migrateFolders(dirs.games, log);
  } catch (e) {
    console.error('[UP!] Alte Spielordner konnten nicht aufgeräumt werden:', (e as Error).message);
  }
  try {
    migrateData(dirs.data);
  } catch (e) {
    console.error('[UP!] Gespeicherte Daten konnten nicht umgestellt werden:', (e as Error).message);
  }
  try {
    migrateExtraPacks(dirs.games, dirs.data, log);
  } catch (e) {
    console.error('[UP!] Zusammengelegte Fragenpakete konnten nicht aufgeräumt werden:', (e as Error).message);
  }
}
