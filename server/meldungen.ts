/**
 * „Hier hakt was“: kurze Meldungen von den Handys, gespeichert in .up-data/meldungen.json.
 * Bleibt alles auf diesem Rechner. Geheime Spielinhalte (Karten, Antworten) kommen nie hinein.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { REPORT_KINDS, type Report, type ReportKind } from '../sdk/types';
import { DATA_DIR, TIME_SCALE } from './config';

const FILE = path.join(DATA_DIR, 'meldungen.json');
const KEEP = 200;
const TEXT_MAX = 300;
/** So lange zurück zählen Fehler zu einer Meldung */
const ERROR_WINDOW = 5 * 60_000;

let cache: Report[] | null = null;

function load(): Report[] {
  if (cache) return cache;
  try {
    const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    cache = Array.isArray(data) ? data : [];
  } catch {
    cache = [];
  }
  return cache;
}

function save() {
  if (TIME_SCALE !== 1) return; // Tests schreiben nichts
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(cache, null, 1));
  } catch (e) {
    console.error('[UP!] Meldung nicht gespeichert:', e);
  }
}

/* ---------------- Fehler, die UP! selbst bemerkt ---------------- */

const errors: { at: number; text: string }[] = [];

export function noteError(where: string, e: unknown) {
  const err = e instanceof Error ? e : new Error(String(e));
  const line = err.stack?.split('\n').find((l) => l.trim().startsWith('at '))?.trim() ?? '';
  errors.push({ at: Date.now(), text: `${where}: ${err.message} ${line}`.trim().slice(0, 400) });
  if (errors.length > 5) errors.shift();
}

const recentErrors = () => errors.filter((e) => Date.now() - e.at < ERROR_WINDOW).map((e) => e.text);

/* ---------------- Meldungen ---------------- */

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Aus der Browser-Kennung nur das Nötige: Gerät und Version des Systems */
export function deviceName(ua: string | undefined): string {
  const s = ua ?? '';
  const ios = /(iPhone|iPad).*? OS (\d+)/.exec(s);
  const android = /Android (\d+)/.exec(s);
  const device = ios ? `${ios[1]} (iOS ${ios[2]})` : android ? `Android ${android[1]}` : /Macintosh/.test(s) ? 'Mac' : /Windows/.test(s) ? 'Windows' : '';
  const browser = /SamsungBrowser/.test(s) ? 'Samsung-Browser' : /Firefox|FxiOS/.test(s) ? 'Firefox' : /Edg/.test(s) ? 'Edge' : /Chrome|CriOS/.test(s) ? 'Chrome' : /Safari/.test(s) ? 'Safari' : '';
  return [device, browser].filter(Boolean).join(', ');
}

type Known = Omit<Report, 'id' | 'at' | 'kind' | 'text' | 'screen' | 'lostAgo' | 'errors'>;

/** msg kommt vom Handy (also prüfen und kürzen), known weiß der Server selbst */
export function addReport(msg: any, known: Known): string | null {
  if (!REPORT_KINDS.includes(msg.kind)) return 'invalid';
  const all = load();
  const lost = Number(msg.lostAgo);
  const phone = (Array.isArray(msg.errors) ? msg.errors : []).slice(-3).map((x: unknown) => str(x, 300)).filter(Boolean).map((x: string) => `Handy: ${x}`);
  all.push({
    ...known,
    id: crypto.randomUUID(),
    at: Date.now(),
    kind: msg.kind as ReportKind,
    text: str(msg.text, TEXT_MAX),
    screen: /^\d{2,5}x\d{2,5}$/.test(msg.screen) ? msg.screen : undefined,
    lostAgo: msg.lostAgo != null && lost >= 0 && lost < 600 ? Math.round(lost) : undefined,
    errors: [...recentErrors(), ...phone],
  });
  if (all.length > KEEP) all.splice(0, all.length - KEEP);
  save();
  return null;
}

/** Neueste zuerst */
export const listReports = () => [...load()].reverse();
export const reportCount = () => load().length;

export function removeReports(ids: string[]) {
  const gone = new Set(ids);
  cache = load().filter((r) => !gone.has(r.id));
  save();
}
