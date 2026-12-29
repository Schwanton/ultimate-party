/** Eigene Fragenpakete: gemeinsame Regeln für Handy, Fernseher und Server */

import type { ContentItem, GameManifest } from './types';

export const OWN_NAME_MIN = 2;
export const OWN_NAME_MAX = 24;
/** So steht der Platzhalter für jemanden aus der Runde in den Daten … */
export const NAME_TAG = '{name}';

/** Ein Fragenpaket, wie es Handy und Fernseher anzeigen (nie mit Inhalt) */
export interface PackChoice {
  key: string;
  game: string;
  /** normal = mitgeliefert, katalog = heruntergeladen, eigen = selbst geschrieben */
  kind: 'normal' | 'katalog' | 'eigen';
  name: string;
  count: number;
  /** noch nicht gespielt */
  left: number;
  /** heute dabei */
  on: boolean;
  /** Spieler-IDs, die gerade hineinschreiben */
  writing?: string[];
}

/** Prüft und säubert eine selbst geschriebene Frage. stored = kommt aus einer Datei (Platzhalter bleibt, wie er ist). */
export function cleanOwnItem(m: GameManifest, raw: unknown, stored = false): { item?: ContentItem; error?: string } {
  const w = m.write;
  const r = raw as Record<string, unknown> | null;
  if (!w || !r || typeof r !== 'object') return { error: 'invalid' };
  const clean = (x: unknown) => (typeof x === 'string' ? x.replace(/[\p{Cc}\s]+/gu, ' ').trim() : '');
  let text = clean(r[w.field]);
  if (!stored) {
    if (!w.name) text = text.split(NAME_TAG).join('');
    if (text.length > w.max) return { error: 'text_long' };
  }
  if (text.length < 2 || text === NAME_TAG) return { error: 'text_short' };
  const item: ContentItem = { [w.field]: text };
  if (w.answers) {
    const answers = Array.isArray(r.answers) ? r.answers.map(clean).filter(Boolean) : [];
    if (answers.length < 2 || answers.length > 4) return { error: 'answers_few' };
    if (!stored && answers.some((a) => a.length > w.answers!.max)) return { error: 'text_long' };
    if (new Set(answers.map((a) => a.toLowerCase())).size < answers.length) return { error: 'answers_same' };
    item.answers = answers;
  }
  if (w.category) {
    if (!w.category.choices.some((c) => c.value === r[w.category!.field])) return { error: 'invalid' };
    item[w.category.field] = r[w.category.field];
  }
  return { item };
}
