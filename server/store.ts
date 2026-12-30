/**
 * Spielspeicher: kleine JSON-Daten, die ein Spiel über Neustarts hinweg behält
 * (z. B. ein gespeicherter Run). Pro Spiel eine Datei in .up-data/store/<spiel>.json.
 * Daneben liegt der vorige Stand (<spiel>.json.vorher). Ist die Datei beschädigt, geht es mit ihm weiter,
 * und die beschädigte Datei bleibt als <spiel>.json.defekt liegen.
 */

import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './config';

const DIR = path.join(ROOT, '.up-data', 'store');
const TEST = !!process.env.UP_TIME_SCALE && process.env.UP_TIME_SCALE !== '1';
const cache = new Map<string, Record<string, unknown>>();

type Data = Record<string, unknown>;

/** undefined = gibt es nicht, null = da, aber nicht lesbar */
function read(file: string): Data | null | undefined {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : null;
  }
  try {
    const data = JSON.parse(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function load(game: string): Data {
  let data = cache.get(game);
  if (data) return data;
  const file = path.join(DIR, `${game}.json`);
  const now = read(file);
  data = now ?? {};
  if (now === null) {
    data = read(`${file}.vorher`) ?? {};
    console.error(`Spielstand von „${game}“ war beschädigt, es geht mit dem vorigen Stand weiter.`);
    if (!TEST) {
      try {
        fs.renameSync(file, `${file}.defekt`);
      } catch { /* dann ersetzt ihn das nächste Speichern */ }
    }
  }
  cache.set(game, data);
  return data;
}

/** Erst vollständig daneben schreiben, dann austauschen: Ein Absturz hinterlässt nie eine halbe Datei. */
function write(file: string, text: string) {
  fs.mkdirSync(DIR, { recursive: true });
  const fresh = `${file}.neu`;
  const fd = fs.openSync(fresh, 'w');
  try {
    fs.writeFileSync(fd, text);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.vorher`);
  fs.renameSync(fresh, file);
}

export function storeGet<T>(game: string, key: string): T | undefined {
  return load(game)[key] as T | undefined;
}

/** false = steht nicht auf der Festplatte und gilt nur für diese Sitzung */
export function storeSet(game: string, key: string, value: unknown): boolean {
  const data = load(game);
  if (value === undefined || value === null) delete data[key];
  else data[key] = value;
  if (TEST) return true; // Tests überschreiben keine echten Spielstände
  try {
    write(path.join(DIR, `${game}.json`), JSON.stringify(data));
    return true;
  } catch (e) {
    console.error(`Spielstand von „${game}“ ließ sich nicht speichern:`, e);
    return false;
  }
}
