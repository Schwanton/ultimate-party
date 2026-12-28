/** Zeichnungen: Farben, Strichstärken und Umwandlung in Bilder (für Handy, Fernseher und Rückblick). */

/** Ein Strich: Farbe, Stärke und Punkte (x,y abwechselnd, 0–1000). */
export interface Stroke {
  c: number;
  w: number;
  p: number[];
}

/** Farben (die Reihenfolge nicht ändern – gespeicherte Zeichnungen nutzen die Nummer). Letzte = Radierer. */
export const DRAW_COLORS = [
  '#110D24', '#E8336F', '#1A97B0', '#E8A400', '#FF3B4E', '#FF9F43', '#2EB872', '#5B8CFF',
  '#9B7BFF', '#8A5A2B', '#F2B48A', '#8F88B8', '#FFFDF7',
];
/** Papier der Zeichenfläche (= Radierer) */
export const DRAW_PAPER = '#FFFDF7';
/** Strichstärken (Index im Strich). Kritzelei nutzt 0–1, Montagsmaler 0–2. */
export const DRAW_WIDTHS = [7, 18, 38];

export function strokePath(s: Stroke): string {
  const p = s.p;
  if (p.length < 2) return '';
  if (p.length === 2) return `M${p[0]} ${p[1]}l0.1 0`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
  return d;
}

/** Zeichnung als eigenständige SVG-Datei. Alle Werte werden zu Zahlen gemacht, fremder Text kommt nicht hinein. */
export function strokesToSvg(strokes: Stroke[]): string {
  const paths = strokes.map((s) => {
    const d = strokePath({ c: 0, w: 0, p: s.p.map((n) => Math.round(Number(n)) || 0) });
    return `<path d="${d}" stroke="${DRAW_COLORS[s.c] ?? DRAW_COLORS[0]}" stroke-width="${DRAW_WIDTHS[s.w] ?? DRAW_WIDTHS[0]}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="${DRAW_PAPER}"/><g fill="none" stroke-linecap="round" stroke-linejoin="round">${paths.join('')}</g></svg>`;
}
