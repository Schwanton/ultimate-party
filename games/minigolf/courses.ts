/** Bahnen: Sets zu je 9 Löchern. Welt 1000 × 600, Ball rollt auf der flachen Karte. */
import type { Hole, Pt } from './engine';

const R = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

export interface CourseSet { id: 'freizeitpark' | 'bonbon'; name: { de: string; en: string }; holes: Hole[] }

const FREIZEITPARK: Hole[] = [
  { name: { de: 'Aufwärmen', en: 'Warm-up' }, par: 2, w: 1000, h: 600, poly: R(80, 230, 840, 140), tee: [150, 300], cup: [840, 300] },
  { name: { de: 'Der Knick', en: 'The Bend' }, par: 3, w: 1000, h: 600,
    poly: [[80, 380], [700, 380], [700, 80], [900, 80], [900, 520], [80, 520]], tee: [150, 450], cup: [800, 150], sand: [{ x: 800, y: 340, r: 45 }],
    belts: [{ x: 330, y: 380, w: 200, h: 80, dir: 'x-' }] },
  { name: { de: 'Teichblick', en: 'Pond View' }, par: 3, w: 1000, h: 600, poly: R(80, 120, 840, 360), tee: [150, 300], cup: [850, 300], water: [{ x: 500, y: 300, r: 115 }],
    portals: [{ a: [330, 170], b: [690, 430], out: -0.35 }] },
  { name: { de: 'Windmühlen-Weg', en: 'Windmill Lane' }, par: 3, w: 1000, h: 600, poly: R(80, 210, 840, 180), tee: [150, 300], cup: [850, 300],
    mills: [{ x: 560, y: 300, len: 125, speed: 1.4, phase: 0.3 }] },
  { name: { de: 'Hügelland', en: 'Hill Country' }, par: 3, w: 1000, h: 600, poly: R(80, 130, 840, 340), tee: [150, 390], cup: [850, 210],
    hills: [{ x: 360, y: 300, r: 115, h: 1 }, { x: 650, y: 240, r: 90, h: 0.8 }] },
  { name: { de: 'Schanze am Teich', en: 'Jump the Pond' }, par: 3, w: 1000, h: 600, poly: R(80, 220, 840, 160), tee: [150, 300], cup: [850, 300],
    ramps: [{ x: 400, y: 220, w: 90, h: 160, dir: 'x+' }], water: [{ x: 510, y: 220, w: 80, h: 160 }] },
  { name: { de: 'Zickzack', en: 'Zigzag' }, par: 4, w: 1000, h: 600, poly: R(80, 90, 840, 420), tee: [150, 150], cup: [850, 450],
    walls: [[330, 90, 330, 380], [630, 220, 630, 510]], sand: [{ x: 480, y: 450, r: 40 }],
    gates: [{ x1: 630, y1: 90, x2: 630, y2: 150, dx: 0, dy: 70, period: 2.6, phase: 0 }] },
  { name: { de: 'Hang hinab', en: 'Downhill' }, par: 3, w: 1000, h: 600, poly: R(80, 190, 840, 170), tee: [150, 275], cup: [860, 275],
    hangs: [{ x: 380, y: 190, w: 150, h: 170, dir: 'x+' }], bumpers: [{ x: 700, y: 275, r: 18 }], sand: [{ x: 790, y: 330, r: 30 }] },
  { name: { de: 'Großes Finale', en: 'Grand Finale' }, par: 4, w: 1000, h: 600, poly: R(80, 80, 840, 440), tee: [150, 300], cup: [860, 300],
    mills: [{ x: 320, y: 300, len: 115, speed: 1.2, phase: 1 }], steps: [{ x1: 620, y1: 80, x2: 620, y2: 520, nx: 1, ny: 0 }],
    water: [{ x: 760, y: 160, r: 55 }], bumpers: [{ x: 760, y: 430, r: 22 }] },
];

const BONBON: Hole[] = [
  { name: { de: 'Zuckerstange', en: 'Candy Cane' }, par: 2, w: 1000, h: 600, poly: R(80, 240, 840, 120), tee: [150, 300], cup: [850, 300], ice: [{ x: 400, y: 240, w: 220, h: 120 }] },
  { name: { de: 'Lutscher-Allee', en: 'Lollipop Lane' }, par: 3, w: 1000, h: 600, poly: R(80, 150, 840, 300), tee: [150, 300], cup: [860, 300],
    bumpers: [{ x: 350, y: 225, r: 24 }, { x: 350, y: 375, r: 24 }, { x: 550, y: 300, r: 24 }, { x: 720, y: 220, r: 24 }, { x: 720, y: 380, r: 24 }] },
  { name: { de: 'Schoko-Fluss', en: 'Chocolate River' }, par: 3, w: 1000, h: 600, poly: R(80, 120, 840, 360), tee: [150, 200], cup: [850, 400],
    water: [{ x: 450, y: 120, w: 100, h: 150 }, { x: 450, y: 335, w: 100, h: 145 }],
    gates: [{ x1: 500, y1: 270, x2: 500, y2: 290, dx: 0, dy: 45, period: 2.2, phase: 1.2 }] },
  { name: { de: 'Kaugummi-Kurve', en: 'Bubblegum Bend' }, par: 3, w: 1000, h: 600,
    poly: [[80, 360], [700, 360], [700, 90], [900, 90], [900, 510], [80, 510]], tee: [150, 435], cup: [800, 160], sand: [{ x: 800, y: 430, r: 50 }],
    belts: [{ x: 755, y: 200, w: 90, h: 130, dir: 'y+' }] },
  { name: { de: 'Gummibärchen-Hügel', en: 'Gummy Hills' }, par: 3, w: 1000, h: 600, poly: R(80, 120, 840, 360), tee: [150, 300], cup: [860, 300],
    hills: [{ x: 330, y: 300, r: 100, h: 1 }, { x: 570, y: 220, r: 80, h: 0.9 }, { x: 600, y: 400, r: 80, h: 0.9 }] },
  { name: { de: 'Schoko-Schlucht', en: 'Chocolate Canyon' }, par: 4, w: 1000, h: 600,
    poly: [[80, 60], [920, 60], [920, 240], [380, 240], [380, 360], [920, 360], [920, 540], [80, 540]], tee: [850, 450], cup: [850, 150],
    ramps: [{ x: 700, y: 60, w: 80, h: 180, dir: 'x+' }], water: [{ x: 90, y: 280, w: 90, h: 40 }, { x: 280, y: 280, w: 90, h: 40 }],
    portals: [{ a: [470, 500], b: [200, 150], out: 0 }] },
  { name: { de: 'Turbo-Toffee', en: 'Turbo Toffee' }, par: 3, w: 1000, h: 600, poly: R(80, 220, 840, 160), tee: [150, 300], cup: [860, 300],
    turbos: [{ x: 300, y: 260, w: 80, h: 80, dir: 'x+' }], ice: [{ x: 500, y: 220, w: 200, h: 160 }], water: [{ x: 600, y: 222, r: 32 }, { x: 600, y: 378, r: 32 }] },
  { name: { de: 'Zuckerwatte-Hang', en: 'Candyfloss Slope' }, par: 3, w: 1000, h: 600, poly: R(380, 50, 240, 470), tee: [500, 100], cup: [500, 470],
    hangs: [{ x: 380, y: 200, w: 240, h: 130, dir: 'y+' }], sand: [{ x: 440, y: 400, r: 35 }], bumpers: [{ x: 540, y: 380, r: 18 }] },
  { name: { de: 'Bonbon-Finale', en: 'Candy Finale' }, par: 4, w: 1000, h: 600, poly: R(80, 80, 840, 440), tee: [150, 300], cup: [870, 300],
    mills: [{ x: 500, y: 300, len: 150, speed: 1.1, phase: 0.5 }], bumpers: [{ x: 300, y: 180, r: 22 }, { x: 300, y: 420, r: 22 }, { x: 700, y: 180, r: 22 }, { x: 700, y: 420, r: 22 }],
    steps: [{ x1: 800, y1: 80, x2: 800, y2: 520, nx: 1, ny: 0 }] },
];

export const SETS: CourseSet[] = [
  { id: 'freizeitpark', name: { de: 'Freizeitpark', en: 'Fun Park' }, holes: FREIZEITPARK },
  { id: 'bonbon', name: { de: 'Bonbonland', en: 'Candyland' }, holes: BONBON },
];
