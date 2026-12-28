/** Erklär-Film: welche Szenen und Sätze bei welchen Einstellungen kommen. Die Bilder zeichnet filmbild.ts. */

import { planFilm, type FilmPlan, type FilmScene } from '@up/sdk';
import texts from './erzaehler.json';

export interface FilmData {
  rounds: number;
  /** sieht man, wer aussteigt? */
  mode: 'open' | 'half' | 'secret';
  /** Risiko-Farbe an */
  risk: boolean;
  /** „+100 %“ höchstens dreimal */
  limit: boolean;
}

/**
 * Der Film läuft bewusst ruhig: Bewegungen 5 % langsamer als gezeichnet, nach jeder Szene steht das Bild kurz.
 * planFilm() staucht freie Zeit auf 85 %, STRETCH gleicht das aus. Die Zeichnung rechnet die Uhr damit zurück.
 */
export const STRETCH = 1.05 / 0.85;
const PAUSE = 0.6 / 0.85;
/** Zweite Hälfte der Einsatz-Szene als eigene Szene, damit der Zusatz zu „+100 %“ dazwischen passt */
export const SPLIT = 7;
export const SPLIT_AT = 4.28;

/** Szenen: 0 Kurs, 1 Topf, 2 Aussteigen, 3 Einsatz wählen, 6 nur dreimal +100 %, 7 Einsatz verlieren, 4 Auf und ab, 5 letzte Runde und Schluss */
export function cashOutFilm(d: FilmData): FilmPlan {
  const scene = (n: number, from: number, to: number, pause: boolean, cues: [string, number][]): FilmScene =>
    ({ scene: n, from: from * STRETCH, to: to * STRETCH + (pause ? PAUSE : 0), cues: cues.map(([key, at]) => ({ key, at: at * STRETCH })) });
  return planFilm([
    scene(0, 0, 7.2, true, [['steigt', 0], ['kracht', 2.2], ['raus', 5]]),
    scene(1, 0, 7.9, true, [['gratis', 0], ['doppelt', 3.4]]),
    scene(2, 0, 7.6, true, [['aussteigen', 0], ['weg', 3.7]]),
    scene(3, 0, SPLIT_AT, false, [['dazulegen', 0]]),
    ...(d.limit ? [scene(6, 0, 6.2, false, [['dreimal', 0], ['immer', 3.3]])] : []),
    scene(SPLIT, SPLIT_AT, 11.2, true, [['einsatz', SPLIT_AT], ['sicher', 8.1]]),
    scene(4, 0, 8.2, true, [['fallen', 0], [d.risk ? 'farbe' : 'zufall', 3]]),
    scene(5, 0, 12.8, false, [['letzte', 0], ['geheim', 2.4], ['gewinnt', 6], ['schluss', 8.6]]),
  ], texts);
}
