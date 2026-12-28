/**
 * Baut das Aufnahme-Programm für einen Erklär-Film (Doppelklick auf dem Mac, nutzt dort .up-data/openai-key.txt).
 *   node scripts/erklaerfilm/aufnahme.mjs <spiel> <ausgabe.command>
 * Die Sätze stehen fest im Programm, der Mac braucht also nicht den neuesten Stand des Spiels.
 */
import fs from 'node:fs';

const [game, out] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(game ?? '') || !out) throw new Error('Aufruf: aufnahme.mjs <spiel> <ausgabe.command>');
const texts = JSON.parse(fs.readFileSync(`games/${game}/erzaehler.json`, 'utf8'));
const lines = Object.fromEntries(Object.entries(texts).map(([k, t]) => [k, t.de.replace(/\s*\|\s*/g, ' ')]));
// Das Programm steckt in der Shell zwischen einfachen Anführungszeichen
const json = JSON.stringify(lines, null, 2).replaceAll("'", '\\u0027');
const template = fs.readFileSync(new URL('./aufnahme.vorlage.sh', import.meta.url), 'utf8');
fs.writeFileSync(out, template.replaceAll('__SPIEL__', game).replace('__SAETZE__', () => json), { mode: 0o755 });
console.log(`${Object.keys(lines).length} Sätze: ${out}`);
