/**
 * Erzeugt die Bilder von Wollkenkratzer (games/wollkenkratzer/bilder/*.webp) aus den Zeichnungen in diesem Ordner.
 * Nur für die Entwicklung. Braucht Playwright mit Chromium,
 * das die Bilder auch gleich als WebP speichert.
 *
 *   node scripts/wollkenkratzer/erzeugen.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as A from './figuren.mjs';
import { barn, bg } from './szene.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, '../../games/wollkenkratzer');
const FONT = fs.readFileSync(path.join(GAME, 'schriften/lilita-one.woff2')).toString('base64');
const { INK } = A;

const svg = (w, h, inner, box = `0 0 ${w} ${h}`) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w}" height="${h}" style="display:block">${A.defs()}${inner}</svg>`;
const vignette = '<rect width="1280" height="720" fill="url(#vig)"/>';
const jobs = [];

/* Figuren: Ausschnitt 260×235, Füße bei (118, 215) */
const POSES = {
  steh: { mood: undefined }, last: { mood: 'strain' }, staun: { mood: 'wow' },
  sitz: { sit: 1 }, sitzlast: { sit: 1, mood: 'strain' }, sitzstaun: { sit: 1, mood: 'wow' },
  lauf: { run: 1, mood: 'happy' },
};
for (const k of ['rosi', 'bert', 'gerti', 'goldie', 'wolke']) {
  for (const [pose, o] of Object.entries(POSES)) {
    jobs.push({ id: `${k}-${pose}`, w: 260, h: 235, clear: true, html: svg(260, 235, A.sheep(k, { ...o, noShadow: 1 }), '-118 -215 260 235') });
  }
}

/* Hintergründe */
const meadow = `<g transform="translate(-140 -190) scale(1.22)">${bg({ nonum: 1 }).split('<path d="M60 602')[0]}</g><path d="M0 684H1280V720H0Z" fill="#17483F"/>`;
jobs.push({ id: 'fest', w: 1280, h: 720, html: svg(1280, 720, bg({ bell: false }) + vignette) });
jobs.push({ id: 'etappe', w: 1280, h: 720, html: svg(1280, 720, `<g transform="translate(-880 -545) scale(1.9)">${bg({ nonum: 1 })}</g><rect width="1280" height="720" fill="#120733" opacity=".6"/><path d="M250-20L60 640Q330 700 600 640L410-20Z" fill="#FFE9A6" opacity=".22" filter="url(#b9)"/><ellipse cx="330" cy="640" rx="262" ry="46" fill="#FFE9A6" opacity=".5" filter="url(#b9)"/><ellipse cx="330" cy="646" rx="205" ry="42" fill="#D8CBE6" stroke="${INK}" stroke-width="7"/><path d="M150 640Q300 600 460 616" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".8"/>${vignette}`) });
let rays = '';
for (let i = 0; i < 14; i++) {
  const a = (i / 14) * 6.283 + 0.13;
  rays += `<path d="M330 380L${330 + Math.cos(a) * 1400} ${380 + Math.sin(a) * 1400}L${330 + Math.cos(a + 0.2) * 1400} ${380 + Math.sin(a + 0.2) * 1400}Z" fill="#FFE29A" opacity=".13"/>`;
}
jobs.push({ id: 'ziel', w: 1280, h: 720, html: svg(1280, 720, `${meadow}<rect width="1280" height="720" fill="#1B0B45" opacity=".45"/>${rays}${barn(330, 612, 2.1)}<circle cx="330" cy="470" r="300" fill="url(#glow)" opacity=".8"/><ellipse cx="330" cy="650" rx="300" ry="44" fill="#C08A66" stroke="${INK}" stroke-width="6"/>${vignette}`) });
const stage = Array.from({ length: 5 }, (_, i) => `<ellipse cx="${150 + i * 245}" cy="470" rx="150" ry="150" fill="url(#glow)" opacity=".55"/>`).join('');
jobs.push({ id: 'buehne', w: 1280, h: 720, html: svg(1280, 720, `${meadow}<rect width="1280" height="720" fill="#1B0B45" opacity=".28"/><path d="M0 505H1280V720H0Z" fill="#7A4829" stroke="${INK}" stroke-width="6"/><path d="M0 540H1280M0 585H1280M0 640H1280M0 700H1280" stroke="#4E2A1E" stroke-width="4"/>${A.lights(-10, 70, 640, 60, 40, 14)}${A.lights(640, 60, 1290, 70, 40, 14)}${stage}${vignette}`) });

/* Plättchen und Glocke */
jobs.push({ id: 'matsch', w: 124, h: 56, clear: true, html: svg(124, 56, `<path d="M-54 4Q-56-16-28-14Q-10-26 14-16Q48-22 54 0Q58 18 24 18Q-6 28-32 18Q-52 18-54 4Z" fill="#5C3524" stroke="${INK}" stroke-width="4"/><path d="M-32-2q14-8 28-2M4 8q14-6 28-1" stroke="#A87048" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="-6" cy="8" r="5" fill="#8A5638" stroke="${INK}" stroke-width="2.5"/><circle cx="28" cy="-8" r="4" fill="#8A5638" stroke="${INK}" stroke-width="2.5"/>`, '-62 -28 124 56') });
jobs.push({ id: 'klee', w: 124, h: 56, clear: true, html: svg(124, 56, `<ellipse rx="54" ry="20" fill="#1F7A44" stroke="${INK}" stroke-width="4"/>${[[-32, -6], [30, -6], [-10, 6], [15, 5], [0, -10]].map(([x, y]) => A.klee(x, y, 0.5)).join('')}`, '-62 -30 124 56') });
jobs.push({ id: 'glocke', w: 120, h: 130, clear: true, html: svg(120, 130, A.bell(0, 0), '-60 -72 120 130') });

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 2 });
fs.mkdirSync(path.join(GAME, 'bilder'), { recursive: true });
for (const j of jobs) {
  await page.setViewportSize({ width: j.w, height: j.h });
  await page.setContent(`<style>@font-face{font-family:'Lilita One';src:url(data:font/woff2;base64,${FONT})}body{margin:0;background:${j.clear ? 'transparent' : INK}}</style>${j.html}`);
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ omitBackground: !!j.clear });
  const webp = await page.evaluate(async ({ b64, q }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', q).split(',')[1];
  }, { b64: png.toString('base64'), q: j.clear ? 0.86 : 0.84 });
  fs.writeFileSync(path.join(GAME, 'bilder', `${j.id}.webp`), Buffer.from(webp, 'base64'));
}
await browser.close();
console.log(`${jobs.length} Bilder erzeugt`);
