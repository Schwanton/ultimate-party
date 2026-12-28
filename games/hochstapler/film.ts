/** Erklär-Film: welche Szenen und Sätze bei welchen Einstellungen kommen. Die Bilder zeichnet filmbild.ts. */

import { planFilm, type FilmPlan, type FilmScene } from '@up/sdk';
import texts from './erzaehler.json';

export interface FilmData {
  /** 'all' = alle drei Aufgabenarten */
  category: 'all' | 'hands' | 'number' | 'point';
  rounds: number;
  games: number;
  /** zwei Hochstapler */
  two: boolean;
  /** Bonus für die Runden 1 bis 3 */
  bonus: number[];
  escaped: number;
}

/** Szenen: 0 Dunkel, 1 Handys, 2 JETZT, 3 Diskutieren, 4 Abstimmen, 5 Punkte, 6 mehrere Spiele */
export function hochstaplerFilm(d: FilmData): FilmPlan {
  const two = d.two ? '2' : '';
  const last = d.rounds === 1;
  const scenes: FilmScene[] = [
    { scene: 0, from: 0, to: 5, cues: [{ key: `einer${two}`, at: 0 }, { key: `mitten${two}`, at: 2.5 }] },
    { scene: 1, from: 0, to: 10, cues: [{ key: 'aufgabe', at: 0 }, { key: `nicht${two}`, at: 3 }, { key: `weiss${two}${d.category === 'all' ? '' : `-${d.category}`}`, at: 4.9 }] },
    { scene: 2, from: 0, to: 7.5, cues: [{ key: 'jetzt', at: 0 }, { key: 'echt', at: 1.9 }, { key: `einfuegen${two}`, at: 4.6 }] },
    { scene: 3, from: 0, to: 7, cues: [{ key: 'danach', at: 0 }, { key: 'wer', at: 2.6 }, { key: 'diskutiert', at: 5.2 }] },
    {
      scene: 4, from: 0, to: last ? 10.8 : 12.5,
      cues: [{ key: 'stimmt', at: 0 }, { key: `haelfte${two}`, at: 1.6 }, ...(last ? [{ key: `verteilt-ende${two}`, at: 6.1 }] : [{ key: 'verteilt', at: 6.1 }, { key: 'runde', at: 11 }])],
    },
    { scene: 5, from: last ? 3 : 0, to: 6.5, cues: [...(last ? [] : [{ key: `frueher${two}`, at: 0 }]), { key: `entkommt${two}`, at: last ? 3 : 3.3 }] },
    ...(d.games > 1 ? [{ scene: 6, from: 0, to: 4.5, cues: [{ key: 'spiele', at: 0 }] }] : []),
  ];
  return planFilm(scenes, texts);
}
