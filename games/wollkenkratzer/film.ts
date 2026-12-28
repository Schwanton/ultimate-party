/** Erklär-Film: Szenen und Sätze. Die Bilder zeichnet filmbild.ts. Keine Einstellung ändert etwas am Inhalt. */

import { planFilm } from '@up/sdk';
import texts from './erzaehler.json';

/** Szenen: 0 Ziel, 1 Stapeln, 2 Glocke, 3 Etappentipp, 4 Klee und Matsch, 5 Rennwette, 6 Etappenende, 7 im Stall */
export const wollkenkratzerFilm = () => planFilm([
  { scene: 0, from: 0, to: 7.9, cues: [{ key: 'rennen', at: 0 }, { key: 'kleeblaetter', at: 4.5 }] },
  { scene: 1, from: 0, to: 9.9, cues: [{ key: 'klettert', at: 0 }, { key: 'traegt', at: 4.4 }, { key: 'oben', at: 7.3 }] },
  { scene: 2, from: 0, to: 8.8, cues: [{ key: 'vier', at: 0 }, { key: 'glocke', at: 2.9 }] },
  { scene: 3, from: 0, to: 7.1, cues: [{ key: 'tippen', at: 0 }, { key: 'frueh', at: 3.6 }] },
  { scene: 4, from: 0, to: 7.9, cues: [{ key: 'legen', at: 0 }, { key: 'schiebt', at: 2.4 }, { key: 'kassierst', at: 5.6 }] },
  { scene: 5, from: 0, to: 7.7, cues: [{ key: 'wetten', at: 0 }, { key: 'besser', at: 4.7 }] },
  { scene: 6, from: 0, to: 10.1, cues: [{ key: 'etappe', at: 0 }, { key: 'ausgezaehlt', at: 3.9 }, { key: 'zurueck', at: 5.5 }] },
  { scene: 7, from: 0, to: 5.9, cues: [{ key: 'stall', at: 0 }, { key: 'nichts', at: 2.9 }] },
], texts);
