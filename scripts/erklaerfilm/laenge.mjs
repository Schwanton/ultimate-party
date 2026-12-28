/**
 * Schätzt, wie lang ein Erklär-Film wird, und warnt bei zu langen Sätzen und Untertiteln.
 *   node scripts/erklaerfilm/laenge.mjs <spiel>            Sätze aus games/<spiel>/erzaehler.json
 *   node scripts/erklaerfilm/laenge.mjs --text drehbuch.txt   Entwurf: ein Satz pro Zeile, Leerzeile = neue Szene
 * Grundlage: Die Stimme „Marin“ spricht im Schnitt 15,6 Zeichen pro Sekunde (34 Hochstapler-Sätze).
 */
import fs from 'node:fs';

const RATE = 15.6, GAP = 0.3, OUTRO = 1.9;
const args = process.argv.slice(2);
const draft = args[0] === '--text';
if (!args[draft ? 1 : 0]) throw new Error('Aufruf: laenge.mjs <spiel> oder laenge.mjs --text <datei>');
const scenes = draft
  ? fs.readFileSync(args[1], 'utf8').trim().split(/\n\s*\n/).map((s) => s.split('\n').filter(Boolean).map((de) => ({ de })))
  : [Object.entries(JSON.parse(fs.readFileSync(`games/${args[0]}/erzaehler.json`, 'utf8'))).map(([key, t]) => ({ key, ...t }))];

let total = 0, words = 0;
scenes.forEach((lines, i) => {
  let scene = 0;
  for (const { key, de, sec } of lines) {
    const s = sec ?? de.length / RATE;
    scene += s + GAP;
    words += de.split(/\s+/).filter((w) => w !== '|').length;
    const warn = [s > 6 && 'über 6 s, besser teilen', de.split('|').some((p) => p.trim().length > 90) && 'Untertitel über 90 Zeichen, mit | trennen'].filter(Boolean);
    console.log(`${s.toFixed(1).padStart(5)} s  ${key ? `${key}: ` : ''}${de}${warn.length ? `   <- ${warn.join('; ')}` : ''}`);
  }
  if (draft) console.log(`        Szene ${i + 1}: ${scene.toFixed(1)} s\n`);
  total += scene;
});
console.log(draft ? `Film: rund ${Math.round(total + OUTRO)} s, ${words} Wörter, ${scenes.length} Szenen` : `Alle Sätze samt Varianten: ${Math.round(total)} s (der Film nutzt je nach Einstellung nur einen Teil)`);
