/**
 * Erklär-Film vor dem Spiel: Szenen mit Erzähler am TV, der VIP kann überspringen.
 *
 * Das Spiel beschreibt seine Szenen mit einer Szenen-Uhr (Sekunden in der Szene) und sagt, wann welcher Satz kommt.
 * planFilm() streckt oder staucht die Szenen so, dass jede Aufnahme genau hineinpasst.
 */

/** Ein Satz des Erzählers. Aufnahme: klaenge/film-<key>.mp3. „|“ im Text trennt die Untertitel. */
export interface FilmText {
  de: string;
  en: string;
  /** Länge der Aufnahme in Sekunden (fehlt sie, wird geschätzt) */
  sec?: number;
}

export interface FilmScene {
  /** Nummer der Szene für die Zeichnung des Spiels */
  scene: number;
  /** Ausschnitt der Szenen-Uhr, der gespielt wird */
  from: number;
  to: number;
  /** Sätze mit ihrem Beginn auf der Szenen-Uhr; der erste beginnt bei `from` */
  cues: { key: string; at: number }[];
}

export interface FilmPlan {
  lines: { key: string; start: number; sec: number }[];
  /** Stützpunkte: Filmzeit → Szene und Szenen-Uhr */
  marks: { t: number; scene: number; at: number }[];
  /** Ende der letzten Szene, danach kommt noch der Abschluss */
  body: number;
  total: number;
}

/** Laufender Film (im Raum-Zustand) */
export interface FilmState {
  startAt: number;
  plan: FilmPlan;
  data: any;
}

/** Wann Erklär-Filme laufen: immer oder nur beim ersten Mal pro Party */
export type FilmMode = 'always' | 'first';

const GAP = 0.3;
const OUTRO = 1.9;

export function planFilm(scenes: FilmScene[], texts: Record<string, FilmText>): FilmPlan {
  const lines: FilmPlan['lines'] = [];
  const marks: FilmPlan['marks'] = [];
  let clock = 0;
  for (const s of scenes) {
    s.cues.forEach((cue, i) => {
      const next = s.cues[i + 1]?.at ?? s.to;
      const text = texts[cue.key];
      const sec = text?.sec ?? Math.max(1, (text?.de.length ?? 0) / 15);
      const at = i === 0 ? s.from : cue.at;
      lines.push({ key: cue.key, start: clock, sec });
      marks.push({ t: clock, scene: s.scene, at });
      // Die Bewegung darf etwas schneller laufen als gezeichnet, aber nie so, dass man nicht mehr mitkommt
      clock += Math.max(sec + GAP, (next - at) * 0.85);
    });
    marks.push({ t: clock, scene: s.scene, at: s.to });
  }
  return { lines, marks, body: clock, total: clock + OUTRO };
}

/** Szene, Szenen-Uhr und Satz zu einer Filmzeit. `outro` = Sekunden seit dem Ende der letzten Szene */
export function filmAt(plan: FilmPlan, t: number) {
  const x = Math.min(Math.max(0, t), plan.body - 0.001);
  let i = plan.marks.length - 1;
  while (i > 0 && plan.marks[i].t > x) i--;
  const a = plan.marks[i];
  const b = plan.marks[i + 1];
  const at = b && b.scene === a.scene && b.t > a.t ? a.at + ((b.at - a.at) * (x - a.t)) / (b.t - a.t) : a.at;
  let line = plan.lines.length - 1;
  while (line > 0 && plan.lines[line].start > x) line--;
  return { scene: a.scene, at, line, outro: Math.max(0, t - plan.body) };
}
