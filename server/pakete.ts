/**
 * Zusätzliche Fragenpakete – liegen in .up-data/pakete/ und gehören nie zu UP! selbst (Updates fassen sie nicht an):
 *
 * - eigene/<id>.json                      am Handy geschriebene Pakete, frei benannt, beliebig viele je Spiel
 * - katalog/<spiel>/<sprache>/<id>.json   aus dem Katalog „Mehr Fragen“ heruntergeladen
 *
 * Der Katalog ist fragen.json im Katalog-Repository (siehe docs/INHALTE.md). Es werden nur Texte geladen, nie Code.
 */

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cleanOwnItem, OWN_NAME_MAX, OWN_NAME_MIN } from '../sdk/pakete';
import { LANGS, type ContentItem, type ContentPack, type GameManifest, type Lang } from '../sdk/types';
import { DATA_DIR, ROOT, TIME_SCALE } from './config';
import { allGames, getGame, validatePack, type PackInfo } from './registry';
import { fetchText, newer } from './update';

const DIR = path.join(DATA_DIR, 'pakete');
const OWN_DIR = path.join(DIR, 'eigene');
const CAT_DIR = path.join(DIR, 'katalog');
const TEST = TIME_SCALE !== 1; // Tests schreiben nichts
const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

const MAX_PACKS = 60; // je Spiel und Sprache
const MAX_ITEMS = 500; // je Paket
const MAX_PER_EVENING = 100; // je Person und Abend
/** So viele Einträge braucht ein Paket im Katalog mindestens */
export const CATALOG_MIN = 30;
const CATALOG_MAX = 2000;

export interface ExtraPack {
  kind: 'katalog' | 'eigen';
  info: PackInfo;
  pack: ContentPack;
}

let onChange = () => {};
export function onPaketeChange(fn: () => void) {
  onChange = fn;
}

function writeFile(file: string, data: unknown) {
  if (TEST) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // erst daneben schreiben, dann umbenennen: Bei einem Absturz bleibt der alte Stand heil
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(data));
  fs.renameSync(`${file}.tmp`, file);
}

function dropFile(file: string) {
  if (!TEST) fs.rmSync(file, { force: true });
}

const list = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);

/* ---------------- Eigene Pakete ---------------- */

interface OwnItem {
  id: string;
  /** Kennung des Handys (geht nie an andere Geräte) */
  by: string;
  /** Abend, an dem die Frage entstand: Nur dann darf man sie am Handy ändern */
  evening: string;
  data: ContentItem;
}

interface OwnPack {
  id: string;
  game: string;
  lang: Lang;
  name: string;
  by: string;
  at: number;
  items: OwnItem[];
}

export interface Author {
  by: string;
  evening: string;
}

let own: Map<string, OwnPack> | null = null;

export const ownKey = (p: { game: string; lang: Lang; id: string }) => `${p.game}/${p.lang}/eigen-${p.id}`;

function ownPacks(): Map<string, OwnPack> {
  if (own) return own;
  own = new Map();
  for (const file of list(OWN_DIR)) {
    if (!/^[a-f0-9]{8}\.json$/.test(file)) continue;
    try {
      const p = JSON.parse(fs.readFileSync(path.join(OWN_DIR, file), 'utf8')) as OwnPack;
      if (p.id !== file.slice(0, 8) || typeof p.name !== 'string' || !LANGS.includes(p.lang) || !Array.isArray(p.items)) continue;
      // angelegt, aber nie etwas hineingeschrieben
      if (!p.items.length && Date.now() - p.at > 12 * 3600_000) dropFile(path.join(OWN_DIR, file));
      else own.set(ownKey(p), p);
    } catch (e) {
      console.warn(`[UP!] Fragenpaket ${file} ist nicht lesbar:`, (e as Error).message);
    }
  }
  return own;
}

const saveOwn = (p: OwnPack) => writeFile(path.join(OWN_DIR, `${p.id}.json`), p);

const cleanName = (x: unknown) => [...String(x ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, OWN_NAME_MAX).join('').trim();

function nameError(name: string, game: string, lang: Lang, except?: OwnPack) {
  if (name.length < OWN_NAME_MIN) return 'pack_name';
  const same = [...ownPacks().values()].some((p) => p !== except && p.game === game && p.lang === lang && p.name.toLowerCase() === name.toLowerCase());
  return same ? 'pack_exists' : undefined;
}

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

export function createOwn(game: string, lang: Lang, rawName: unknown, who: Author): Result<{ key: string }> {
  if (!getGame(game)?.manifest.write) return fail('invalid');
  const name = cleanName(rawName);
  const error = nameError(name, game, lang);
  if (error) return fail(error);
  if ([...ownPacks().values()].filter((p) => p.game === game && p.lang === lang).length >= MAX_PACKS) return fail('pack_full');
  const p: OwnPack = { id: randomUUID().slice(0, 8), game, lang, name, by: who.by, at: Date.now(), items: [] };
  ownPacks().set(ownKey(p), p);
  saveOwn(p);
  return { ok: true, key: ownKey(p) };
}

/** Frage hineinlegen oder (mit id) eine eigene von heute ändern */
export function writeOwn(key: string, raw: unknown, who: Author, id?: string): Result<{ id: string }> {
  const p = ownPacks().get(key);
  const m = p && getGame(p.game)?.manifest;
  if (!p || !m) return fail('pack_gone');
  const { item, error } = cleanOwnItem(m, raw);
  if (!item) return fail(error ?? 'invalid');
  if (id !== undefined) {
    const old = p.items.find((x) => x.id === id);
    if (!old) return fail('pack_gone');
    if (!mayEdit(old, who)) return fail('not_yours');
    old.data = item;
    saveOwn(p);
    return { ok: true, id };
  }
  if (p.items.length >= MAX_ITEMS || p.items.filter((x) => mayEdit(x, who)).length >= MAX_PER_EVENING) return fail('pack_full');
  const field = m.write!.field;
  const text = (x: ContentItem) => String(x[field]).toLowerCase();
  // Doppelt getippt? Nur bei den eigenen verraten, sonst wüsste man, was andere geschrieben haben
  if (p.items.some((x) => x.by === who.by && text(x.data) === text(item))) return fail('duplicate');
  const entry: OwnItem = { id: randomUUID().slice(0, 8), by: who.by, evening: who.evening, data: item };
  p.items.push(entry);
  saveOwn(p);
  return { ok: true, id: entry.id };
}

const mayEdit = (x: OwnItem, who: Author) => x.by === who.by && x.evening === who.evening;

/** who = null: am UP!-Rechner, dort lässt sich jede Frage löschen */
export function removeOwnItem(key: string, id: string, who: Author | null): Result {
  const p = ownPacks().get(key);
  const x = p?.items.find((i) => i.id === id);
  if (!p || !x) return fail('pack_gone');
  if (who && !mayEdit(x, who)) return fail('not_yours');
  p.items.splice(p.items.indexOf(x), 1);
  saveOwn(p);
  return { ok: true };
}

/** Fragen eines Pakets: am Handy nur die eigenen von heute, am UP!-Rechner (who = null) alle */
export function ownItems(key: string, who: Author | null): (ContentItem & { id: string })[] {
  const items = ownPacks().get(key)?.items ?? [];
  return items.filter((x) => !who || mayEdit(x, who)).map((x) => ({ ...x.data, id: x.id }));
}

/** Hat diese Person das Paket angelegt oder schon einmal hineingeschrieben? */
export function wroteIn(key: string, by: string) {
  const p = ownPacks().get(key);
  return !!p && (p.by === by || p.items.some((x) => x.by === by));
}

export function ownExists(key: string) {
  return ownPacks().has(key);
}

export function renameOwn(key: string, rawName: unknown): Result {
  const p = ownPacks().get(key);
  if (!p) return fail('pack_gone');
  const name = cleanName(rawName);
  const error = nameError(name, p.game, p.lang, p);
  if (error) return fail(error);
  p.name = name;
  saveOwn(p);
  return { ok: true };
}

export function deleteOwn(key: string): Result {
  const p = ownPacks().get(key);
  if (!p) return fail('pack_gone');
  ownPacks().delete(key);
  dropFile(path.join(OWN_DIR, `${p.id}.json`));
  return { ok: true };
}

/* ---------------- Heruntergeladene Pakete ---------------- */

let installed: Map<string, ExtraPack> | null = null;
const catKey = (game: string, lang: Lang, id: string) => `${game}/${lang}/katalog-${id}`;

/** Prüft Aufbau und Größe. Übernommen werden nur Texte, Zahlen und Listen davon. */
export function cleanCatalogPack(raw: unknown, m: GameManifest, lang: Lang, id: string): { pack?: ContentPack; error?: string } {
  const { pack, error } = validatePack(raw, m, { lang, id });
  if (!pack) return { error };
  if (pack.items.length < CATALOG_MIN || pack.items.length > CATALOG_MAX) return { error: `braucht ${CATALOG_MIN} bis ${CATALOG_MAX} Einträge` };
  const plain = (v: unknown) => (typeof v === 'string' && v.length <= 400) || (typeof v === 'number' && Number.isFinite(v));
  const seen = new Set<string>();
  const items: ContentItem[] = [];
  for (const [i, it] of pack.items.entries()) {
    if (typeof it.id !== 'string' || !/^[\w-]{1,40}$/.test(it.id) || seen.has(it.id)) return { error: `Eintrag ${i + 1}: "id" fehlt oder ist doppelt` };
    seen.add(it.id);
    for (const v of Object.values(it)) {
      if (!plain(v) && !(Array.isArray(v) && v.length <= 20 && v.every(plain))) return { error: `Eintrag ${i + 1}: unerlaubter Inhalt` };
    }
    if (m.write && !cleanOwnItem(m, it, true).item) return { error: `Eintrag ${i + 1}: passt nicht zum Spiel` };
    items.push({ ...it });
  }
  return { pack: { ...pack, name: pack.name.slice(0, 40), items } };
}

function installedPacks(): Map<string, ExtraPack> {
  if (installed) return installed;
  installed = new Map();
  for (const { manifest: m } of allGames()) {
    for (const lang of LANGS) {
      const dir = path.join(CAT_DIR, m.id, lang);
      for (const file of list(dir)) {
        const id = file.replace(/\.json$/, '');
        if (!file.endsWith('.json') || !ID_RE.test(id)) continue;
        try {
          const { pack, error } = cleanCatalogPack(JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')), m, lang, id);
          if (!pack) throw new Error(error);
          addInstalled(m.id, lang, id, pack);
        } catch (e) {
          console.warn(`[UP!] Fragenpaket ${m.id}/${lang}/${file} wird übersprungen:`, (e as Error).message);
        }
      }
    }
  }
  return installed;
}

function addInstalled(game: string, lang: Lang, id: string, pack: ContentPack) {
  const key = catKey(game, lang, id);
  installed!.set(key, { kind: 'katalog', info: { key, game, lang, id, name: pack.name, count: pack.items.length }, pack });
}

/** Spiele wurden neu eingelesen (Spiel installiert oder entfernt) */
export function forgetInstalled() {
  installed = null;
}

/** Alle zusätzlichen Pakete eines Spiels in einer Sprache: heruntergeladene und eigene */
export function extraPacks(game: string, lang: Lang): ExtraPack[] {
  const cat = [...installedPacks().values()].filter((x) => x.info.game === game && x.info.lang === lang);
  const mine = [...ownPacks().values()].filter((p) => p.game === game && p.lang === lang).sort((a, b) => a.at - b.at).map((p): ExtraPack => ({
    kind: 'eigen',
    info: { key: ownKey(p), game, lang, id: p.id, name: p.name, count: p.items.length },
    pack: { id: p.id, name: p.name, game, lang, items: p.items.map((x) => ({ ...x.data, id: x.id })) },
  }));
  return [...cat, ...mine];
}

/* ---------------- Katalog „Mehr Fragen“ ---------------- */

interface CatalogEntry {
  id: string;
  game: string;
  name: Record<string, string>;
  description?: Record<string, string>;
  version: string;
  /** Sprachen mit Anzahl der Einträge */
  langs: Partial<Record<Lang, number>>;
}

export interface FragenStatus {
  list: (CatalogEntry & { installed?: string; update?: boolean })[];
  busy?: string;
  error?: string;
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const CATALOG_URL: string = process.env.UP_FRAGEN_URL
  ?? `https://raw.githubusercontent.com/${pkg.upUpdate?.catalog ?? 'Schwanton/up-spiele'}/main/fragen.json`;
const fileUrl = (e: CatalogEntry, lang: Lang) => new URL(`fragen/${e.game}/${e.id}.${lang}.json`, CATALOG_URL).href;

let catalog: CatalogEntry[] = [];
let busy: string | undefined;
let lastError: string | undefined;

function validEntry(e: unknown): e is CatalogEntry {
  const x = e as CatalogEntry;
  const texts = (o: unknown) => !!o && typeof o === 'object' && Object.values(o).every((v) => typeof v === 'string' && v.length <= 200);
  return !!x && typeof x === 'object' && typeof x.id === 'string' && ID_RE.test(x.id) && typeof x.game === 'string' && !!getGame(x.game)
    && texts(x.name) && Object.keys(x.name).length > 0 && (x.description === undefined || texts(x.description))
    && typeof x.version === 'string' && /^\d+\.\d+\.\d+$/.test(x.version)
    && !!x.langs && LANGS.some((l) => (x.langs[l] ?? 0) > 0) && LANGS.every((l) => x.langs[l] === undefined || Number.isInteger(x.langs[l]));
}

export async function loadFragenKatalog() {
  try {
    const raw = JSON.parse(await fetchText(CATALOG_URL));
    catalog = (Array.isArray(raw?.pakete) ? raw.pakete : []).filter(validEntry).slice(0, 200);
  } catch (e) {
    // Gibt es (noch) keinen Katalog, bleibt „Mehr Fragen“ versteckt; ohne Internet gilt der letzte Stand
    if ((e as Error).message === 'HTTP 404') catalog = [];
  }
  onChange();
}

const versionOf = (e: CatalogEntry) => LANGS.map((l) => installedPacks().get(catKey(e.game, l, e.id))?.pack.version).find((v) => v);

export function fragenStatus(): FragenStatus {
  return {
    list: catalog.map(({ id, game, name, description, version, langs }) => {
      const v = versionOf({ id, game } as CatalogEntry);
      return { id, game, name, description, version, langs, installed: v, update: !!v && newer(version, v) };
    }),
    busy,
    error: lastError,
  };
}

/** Installieren oder aktualisieren: erst alle Sprachen laden und prüfen, dann speichern. Sofort spielbar. */
export async function installFragen(game: string, id: string): Promise<Result> {
  const e = catalog.find((x) => x.id === id && x.game === game);
  const m = getGame(game)?.manifest;
  if (!e || !m) return fail('invalid');
  if (busy) return fail('busy');
  busy = `${game}/${id}`;
  lastError = undefined;
  onChange();
  try {
    const packs: [Lang, ContentPack][] = [];
    for (const lang of LANGS.filter((l) => (e.langs[l] ?? 0) > 0)) {
      const text = await fetchText(fileUrl(e, lang));
      if (text.length > 1_000_000) throw new Error('too_large');
      const { pack, error } = cleanCatalogPack(JSON.parse(text), m, lang, id);
      if (!pack) throw new Error(error);
      packs.push([lang, { ...pack, version: e.version }]);
    }
    installedPacks();
    for (const [lang, pack] of packs) {
      writeFile(path.join(CAT_DIR, game, lang, `${id}.json`), pack);
      addInstalled(game, lang, id, pack);
    }
    return { ok: true };
  } catch (err) {
    console.warn(`[UP!] Fragenpaket ${game}/${id}:`, (err as Error).message);
    lastError = busy;
    return fail('pack_download');
  } finally {
    busy = undefined;
    onChange();
  }
}

export function uninstallFragen(game: string, id: string): Result {
  if (!ID_RE.test(id) || !getGame(game)) return fail('invalid');
  for (const lang of LANGS) {
    if (installedPacks().delete(catKey(game, lang, id))) dropFile(path.join(CAT_DIR, game, lang, `${id}.json`));
  }
  onChange();
  return { ok: true };
}

export function startFragenChecks() {
  if (process.env.UP_NO_UPDATE === '1') return;
  void loadFragenKatalog();
  setInterval(() => void loadFragenKatalog(), 30 * 60_000).unref();
}
