/**
 * Fragen-Stufen (Einstellung „Stufe“): Familie / Normal / Frech.
 * Inhalte tragen optional "stufe": "familie" oder "frech" – ohne Angabe gelten sie als „normal“.
 *
 * - Familie: nur Karten mit "familie" (reicht das nicht, kommen normale dazu, nie freche)
 * - Normal: alles gemischt, auch freche (so oft, wie sie im Stapel vorkommen)
 * - Frech: etwa die Hälfte frech, der Rest normal oder familie
 */

import type { ContentItem, GameContext } from './types';
import { shuffle } from './util';

export type Stufe = 'familie' | 'normal' | 'frech';

export function stufeOf(value: unknown): Stufe {
  return value === 'familie' || value === 'frech' ? value : 'normal';
}

type WithStufe = ContentItem & { stufe?: string };

/** n Karten passend zur Stufe ziehen (filter = zusätzliche Bedingung des Spiels) */
export function drawByStufe<T extends WithStufe>(ctx: GameContext, stufe: Stufe, n: number, filter: (item: T) => boolean = () => true): T[] {
  if (stufe === 'normal') return ctx.deck<T>({ filter }).drawMany(n);
  const normal = ctx.deck<T>({ filter: (it) => filter(it) && it.stufe !== 'frech' });
  if (stufe === 'familie') {
    const fam = ctx.deck<T>({ filter: (it) => filter(it) && it.stufe === 'familie' }).drawMany(n);
    // zu wenige Familien-Karten: mit normalen auffüllen (gezogene Karten kommen nicht doppelt)
    return fam.length >= n ? fam : [...fam, ...normal.drawMany(n - fam.length)];
  }
  const cheeky = ctx.deck<T>({ filter: (it) => filter(it) && it.stufe === 'frech' }).drawMany(Math.ceil(n / 2));
  return shuffle([...cheeky, ...normal.drawMany(n - cheeky.length)]);
}

/** Eine Karte passend zur Stufe (für Spiele, die einzeln ziehen) */
export function deckByStufe<T extends WithStufe>(ctx: GameContext, stufe: Stufe, filter: (item: T) => boolean = () => true) {
  const all = ctx.deck<T>({ filter });
  const normal = ctx.deck<T>({ filter: (it) => filter(it) && it.stufe !== 'frech' });
  const fam = ctx.deck<T>({ filter: (it) => filter(it) && it.stufe === 'familie' });
  const cheeky = ctx.deck<T>({ filter: (it) => filter(it) && it.stufe === 'frech' });
  let flip = Math.random() < 0.5;
  return {
    draw(): T | undefined {
      if (stufe === 'familie') return fam.draw() ?? normal.draw();
      if (stufe === 'frech') {
        flip = !flip;
        return (flip ? cheeky.draw() : normal.draw()) ?? normal.draw() ?? cheeky.draw();
      }
      return all.draw();
    },
  };
}

/** Auswahlliste für das Manifest (zum Kopieren): Familie / Normal / Frech */
export const STUFE_OPTION_HELP = {
  de: 'Familie: nur harmlose Fragen, auch für Kinder. Normal: gemischt, auch mit frechen. Frech: viel mehr Fragen über Dates, Partys und Peinliches – nichts Derbes.',
  en: 'Family: only harmless questions, fine for kids. Normal: a mix, including cheeky ones. Cheeky: many more questions about dates, parties and embarrassing moments – nothing crude.',
};
