/** Zeichnen auf Canvas: Bahn (Schachbrett mit Hügel/Hang), Elemente, Bälle. Gleich für TV und Handy. */
import { BALL_R, CUP_R, PORTAL_R, bandDir, bandT, gateAt, hangOffset, millBlades, type Band, type Hole, type Pt } from './engine';

export interface Theme {
  bg: string; dot: string; dot2: string; light: string; dark: string; wood: string; wood2: string; candy: boolean;
  sand: string; water: string; water2: string; ice: string; bumper: string; shade: string; ink: string; panel: string; accent: string; soft: string;
}
export const THEMES: Record<string, Theme> = {
  freizeitpark: { bg: '#1F4D2B', dot: '#24572F', dot2: '#1B4627', light: '#4CAF57', dark: '#3C9748', wood: '#7A4A22', wood2: '#B57A3E', candy: false, sand: '#E8C98A', water: '#2F8FC2', water2: '#7FD0F0', ice: 'rgba(225,245,255,0.6)', bumper: '#E8364F', shade: '#0B2A12', ink: '#FFF8E7', panel: 'rgba(16,24,15,0.82)', accent: '#FFD66B', soft: '#CFE3C9' },
  bonbon: { bg: '#FFE3EE', dot: '#8E5BD9', dot2: '#3FC1A8', light: '#FFC6DD', dark: '#FFA3C8', wood: '#E8364F', wood2: '#FFFFFF', candy: true, sand: '#B8F2E6', water: '#6B3E26', water2: '#8C5636', ice: 'rgba(255,255,255,0.65)', bumper: '#8E5BD9', shade: '#7A1F4F', ink: '#5A2342', panel: '#FFFFFF', accent: '#E8364F', soft: '#8A5A75' },
};
export const C2 = ['#FFF8E7', '#10180F', '#FFD66B', '#3B7BE8', '#3FC1A8', '#9B5DE5', '#F28C28', '#E8364F'];

const ss = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** Bildschirm-Punkt (mit Hang-Versatz) */
export function scr(h: Hole, x: number, y: number): Pt { return [x, y + hangOffset(h, x, y)]; }
/** Für das Schachbrett zusätzlich Hügel wölben */
function warp(h: Hole, x: number, y: number): Pt {
  let X = x, Y = y;
  for (const hl of h.hills ?? []) {
    const dx = x - hl.x, dy = y - hl.y, d = Math.hypot(dx, dy);
    if (d >= hl.r || d === 0) continue;
    const s = (d / hl.r) ** (0.62 - 1);
    X = hl.x + dx * s; Y = hl.y + dy * s;
  }
  return [X, Y + hangOffset(h, x, y)];
}
/** Schanze im Muster: Felder werden zur Kante hin gestaucht (steiler), dahinter liegt das Muster etwas versetzt */
const RAMP_C = 0.12;
function rampSquash(h: Hole, x: number, y: number): Pt {
  for (const rp of h.ramps ?? []) {
    const [dx, dy] = bandDir(rp);
    const inCross = dx ? y >= rp.y && y <= rp.y + rp.h : x >= rp.x && x <= rp.x + rp.w;
    if (!inCross) continue;
    const L = dx ? rp.w : rp.h;
    // Abstand ab Steigungsbeginn in Sprungrichtung
    const d = dx > 0 ? x - rp.x : dx < 0 ? rp.x + rp.w - x : dy > 0 ? y - rp.y : rp.y + rp.h - y;
    if (d <= 0) continue;
    const u = Math.min(1, d / L);
    const shift = d >= L ? RAMP_C * L : RAMP_C * L * u * u * u;
    x -= dx * shift; y -= dy * shift;
  }
  return [x, y];
}
const warpPat = (h: Hole, x: number, y: number): Pt => { const [a, b] = rampSquash(h, x, y); return warp(h, a, b); };
function pathPoly(g: CanvasRenderingContext2D, h: Hole, pts: Pt[], f: (h: Hole, x: number, y: number) => Pt, n = 10) {
  g.beginPath();
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    for (let k = 0; k < n; k++) {
      const [x, y] = f(h, a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n);
      if (i === 0 && k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
  });
  g.closePath();
}
const rectPts = (b: { x: number; y: number; w: number; h: number }): Pt[] => [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
function shape(g: CanvasRenderingContext2D, h: Hole, s: any) {
  if (s.r !== undefined) { const [x, y] = scr(h, s.x, s.y); g.beginPath(); g.ellipse(x, y, s.r, s.r, 0, 0, Math.PI * 2); }
  else pathPoly(g, h, rectPts(s), scr, 4);
}
function chevrons(g: CanvasRenderingContext2D, h: Hole, b: Band, color: string, alpha: number, at = 0.5) {
  const [dx, dy] = bandDir(b);
  const cx = b.x + b.w * (dx ? (dx > 0 ? at : 1 - at) : 0.5), cy = b.y + b.h * (dy ? (dy > 0 ? at : 1 - at) : 0.5);
  const span = dx ? b.h : b.w;
  g.save(); g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let k = -1; k <= 1; k++) {
    const ox = dx ? 0 : (k * span) / 4, oy = dx ? (k * span) / 4 : 0;
    const [x, y] = scr(h, cx + ox, cy + oy);
    g.beginPath();
    g.moveTo(x - dx * 6 - dy * 9, y - dy * 6 - dx * 9); g.lineTo(x + dx * 6, y + dy * 6); g.lineTo(x - dx * 6 + dy * 9, y - dy * 6 + dx * 9);
    g.stroke();
  }
  g.restore();
}
function bandGradient(g: CanvasRenderingContext2D, h: Hole, b: Band, stops: [number, string][]) {
  const [dx, dy] = bandDir(b);
  const [x0, y0] = scr(h, dx > 0 ? b.x : dx < 0 ? b.x + b.w : b.x, dy > 0 ? b.y : dy < 0 ? b.y + b.h : b.y);
  const [x1, y1] = scr(h, dx > 0 ? b.x + b.w : dx < 0 ? b.x : b.x, dy > 0 ? b.y + b.h : dy < 0 ? b.y : b.y);
  const gr = g.createLinearGradient(x0, y0, dx ? x1 : x0, dy ? y1 : y0);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  return gr;
}
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

/** Feste Teile der Bahn in ein Bild zeichnen (Weltkoordinaten × scale) */
export function renderStatic(h: Hole, th: Theme, scale = 2): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = h.w * scale; cv.height = h.h * scale;
  const g = cv.getContext('2d')!;
  g.scale(scale, scale);
  g.fillStyle = th.bg; g.fillRect(0, 0, h.w, h.h);
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = i % 2 ? th.dot : th.dot2;
    const x = rnd() * h.w, y = rnd() * h.h;
    if (th.candy) { g.save(); g.translate(x, y); g.rotate(rnd() * 3); g.globalAlpha = 0.8; g.fillRect(-5, -1.5, 10, 3); g.restore(); }
    else { g.beginPath(); g.arc(x, y, 6 + rnd() * 6, 0, Math.PI * 2); g.fill(); }
  }
  // Schachbrett
  g.save();
  pathPoly(g, h, h.poly, warp, 24);
  g.fillStyle = th.light; g.fill(); g.clip();
  g.fillStyle = th.dark;
  const c = 20;
  for (let j = -2; j < h.h / c + 2; j++) for (let i = -1; i < h.w / c + 1; i++) {
    if ((i + j) % 2) continue;
    pathPoly(g, h, [[i * c, j * c], [i * c + c, j * c], [i * c + c, j * c + c], [i * c, j * c + c]], warpPat, 3);
    g.fill();
  }
  // Hügel-Licht
  for (const hl of h.hills ?? []) {
    const [x, y] = scr(h, hl.x, hl.y);
    let gr = g.createRadialGradient(x - hl.r * 0.35, y - hl.r * 0.35, 0, x - hl.r * 0.35, y - hl.r * 0.35, hl.r * 0.8);
    gr.addColorStop(0, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, hl.r, 0, Math.PI * 2); g.fill();
    gr = g.createRadialGradient(x + hl.r * 0.45, y + hl.r * 0.45, 0, x + hl.r * 0.45, y + hl.r * 0.45, hl.r * 0.75);
    gr.addColorStop(0, rgba(th.shade, 0.35)); gr.addColorStop(1, rgba(th.shade, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, hl.r, 0, Math.PI * 2); g.fill();
  }
  for (const hg of h.hangs ?? []) {
    g.fillStyle = bandGradient(g, h, hg, [0, 0.25, 0.5, 0.75, 1].map((o) => [o, rgba(th.shade, 0.28 * Math.sin(Math.PI * o) ** 2)] as [number, string]));
    pathPoly(g, h, rectPts(hg), scr, 12); g.fill();
  }
  for (const rp of h.ramps ?? []) {
    g.fillStyle = bandGradient(g, h, rp, [[0, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0.32)']]);
    pathPoly(g, h, rectPts(rp), scr, 4); g.fill();
    chevrons(g, h, rp, '#FFFFFF', 0.6);
    const [dx, dy] = bandDir(rp);
    // Startlinie gestrichelt, harte Kante + Schatten am Ende
    const a0: Pt = dx > 0 ? [rp.x, rp.y] : dx < 0 ? [rp.x + rp.w, rp.y] : dy > 0 ? [rp.x, rp.y] : [rp.x, rp.y + rp.h];
    const a1: Pt = dx ? [a0[0], rp.y + rp.h] : [rp.x + rp.w, a0[1]];
    const e0: Pt = dx > 0 ? [rp.x + rp.w, rp.y] : dx < 0 ? [rp.x, rp.y] : dy > 0 ? [rp.x, rp.y + rp.h] : [rp.x, rp.y];
    const e1: Pt = dx ? [e0[0], rp.y + rp.h] : [rp.x + rp.w, e0[1]];
    g.save(); g.setLineDash([6, 5]); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(...scr(h, ...a0)); g.lineTo(...scr(h, ...a1)); g.stroke(); g.restore();
    const sh = { x: dx > 0 ? e0[0] : dx < 0 ? e0[0] - 12 : rp.x, y: dy > 0 ? e0[1] : dy < 0 ? e0[1] - 12 : rp.y, w: dx ? 12 : rp.w, h: dx ? rp.h : 12 };
    const sb: Band = { ...sh, dir: rp.dir };
    g.fillStyle = bandGradient(g, h, sb, [[0, rgba(th.shade, 0.42)], [1, rgba(th.shade, 0)]]);
    pathPoly(g, h, rectPts(sh), scr, 2); g.fill();
    g.strokeStyle = rgba(th.shade, 0.5); g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(...scr(h, ...e0)); g.lineTo(...scr(h, ...e1)); g.stroke();
  }
  for (const st of h.steps ?? []) {
    const lower = { x: st.nx > 0 ? st.x1 : st.nx < 0 ? 0 : 0, y: 0, w: 0, h: 0 };
    void lower;
    const len = Math.hypot(st.x2 - st.x1, st.y2 - st.y1);
    g.save();
    const [x1, y1] = scr(h, st.x1, st.y1);
    g.translate(x1, y1); g.rotate(Math.atan2(st.y2 - st.y1, st.x2 - st.x1));
    const side = st.nx * -(st.y2 - st.y1) / len + st.ny * (st.x2 - st.x1) / len > 0 ? 1 : -1; // Normale zeigt im gedrehten System nach +y oder -y
    const gr = g.createLinearGradient(0, 0, 0, 16 * side);
    gr.addColorStop(0, rgba(th.shade, 0.45)); gr.addColorStop(1, rgba(th.shade, 0));
    g.fillStyle = rgba(th.shade, 0.1); g.fillRect(0, side > 0 ? 0 : -1200, len, 1200);
    g.fillStyle = gr; g.fillRect(0, side > 0 ? 0 : -16, len, 16);
    g.fillStyle = th.candy ? '#FFFFFF' : '#8B5A2B'; g.fillRect(0, side > 0 ? -8 : 0, len, 8);
    g.fillStyle = th.candy ? '#E8364F' : '#C99A62'; g.fillRect(0, side > 0 ? -8 : 5, len, 3);
    g.restore();
  }
  for (const s of h.sand ?? []) { g.fillStyle = th.sand; shape(g, h, s); g.fill(); g.strokeStyle = rgba(th.shade, 0.18); g.lineWidth = 3; g.stroke(); }
  for (const s of h.ice ?? []) { g.fillStyle = th.ice; shape(g, h, s); g.fill(); }
  for (const s of h.water ?? []) {
    g.fillStyle = th.water; shape(g, h, s); g.fill(); g.strokeStyle = th.water2; g.lineWidth = 4; g.stroke();
    const [x, y] = scr(h, (s as any).r !== undefined ? s.x : s.x + (s as any).w / 2, (s as any).r !== undefined ? s.y : s.y + (s as any).h / 2);
    g.strokeStyle = th.water2; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 24, y); g.quadraticCurveTo(x - 12, y - 8, x, y); g.quadraticCurveTo(x + 12, y + 8, x + 24, y); g.stroke();
  }
  for (const tb of h.turbos ?? []) chevrons(g, h, tb, '#FFD66B', 0.95);
  // Förderbänder: Gummiband mit Rollen an beiden Enden (Streifen bewegen sich in drawMills)
  for (const bl of h.belts ?? []) {
    const [dx] = bandDir(bl);
    g.fillStyle = th.candy ? '#6B3E26' : '#3A3F44'; pathPoly(g, h, rectPts(bl), scr, 6); g.fill();
    g.strokeStyle = th.candy ? '#FFFFFF' : '#C9CED3'; g.lineWidth = 3; g.stroke();
    g.fillStyle = th.candy ? '#E8364F' : '#8A939B';
    const rollers: Pt[][] = dx ? [[[bl.x, bl.y], [bl.x, bl.y + bl.h]], [[bl.x + bl.w, bl.y], [bl.x + bl.w, bl.y + bl.h]]] : [[[bl.x, bl.y], [bl.x + bl.w, bl.y]], [[bl.x, bl.y + bl.h], [bl.x + bl.w, bl.y + bl.h]]];
    for (const [a, b] of rollers) {
      g.save(); g.lineCap = 'round'; g.strokeStyle = g.fillStyle as string; g.lineWidth = 9;
      g.beginPath(); g.moveTo(...scr(h, ...a)); g.lineTo(...scr(h, ...b)); g.stroke(); g.restore();
    }
  }
  // Teleporter: Eingang als Strudel-Mulde, Ausgang als Ring (Wirbel bewegt sich in drawMills)
  for (const pt of h.portals ?? []) {
    const [ax, ay] = scr(h, ...pt.a), [bx, by] = scr(h, ...pt.b);
    let gr = g.createRadialGradient(ax, ay, 2, ax, ay, PORTAL_R + 6);
    gr.addColorStop(0, '#1A0B33'); gr.addColorStop(0.7, '#6A2FD6'); gr.addColorStop(1, 'rgba(155,93,229,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(ax, ay, PORTAL_R + 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#C9A8FF'; g.lineWidth = 3; g.beginPath(); g.arc(ax, ay, PORTAL_R, 0, Math.PI * 2); g.stroke();
    gr = g.createRadialGradient(bx, by, 2, bx, by, PORTAL_R + 6);
    gr.addColorStop(0, 'rgba(155,93,229,0.15)'); gr.addColorStop(0.75, 'rgba(155,93,229,0.45)'); gr.addColorStop(1, 'rgba(155,93,229,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(bx, by, PORTAL_R + 6, 0, Math.PI * 2); g.fill();
    g.save(); g.setLineDash([7, 6]); g.strokeStyle = th.candy ? '#7B3FE4' : '#C9A8FF'; g.lineWidth = 4; g.beginPath(); g.arc(bx, by, PORTAL_R, 0, Math.PI * 2); g.stroke(); g.restore();
    if (pt.out !== undefined) { // kleiner Pfeil: hier geht es raus
      const c = Math.cos(pt.out), sn = Math.sin(pt.out), ex = bx + c * (PORTAL_R + 14), ey = by + sn * (PORTAL_R + 14);
      g.fillStyle = th.candy ? '#7B3FE4' : '#C9A8FF'; g.beginPath(); g.moveTo(ex + c * 8, ey + sn * 8); g.lineTo(ex - sn * 7, ey + c * 7); g.lineTo(ex + sn * 7, ey - c * 7); g.closePath(); g.fill();
    }
  }
  g.restore();
  // Banden
  const walls = (h.walls ?? []);
  const strokeBanden = (w: number, color: string, dash?: number[]) => {
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = color; if (dash) g.setLineDash(dash);
    pathPoly(g, h, h.poly, scr, 12); g.stroke();
    for (const [x1, y1, x2, y2] of walls) { g.beginPath(); g.moveTo(...scr(h, x1, y1)); g.lineTo(...scr(h, x2, y2)); g.stroke(); }
    g.restore();
  };
  if (th.candy) { strokeBanden(18, '#FFFFFF'); strokeBanden(18, '#E8364F', [22, 22]); }
  else { strokeBanden(18, th.wood); strokeBanden(5, th.wood2); }
  for (const [x1, y1, x2, y2] of h.rubber ?? []) { g.strokeStyle = '#F28C28'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(...scr(h, x1, y1)); g.lineTo(...scr(h, x2, y2)); g.stroke(); }
  for (const bp of h.bumpers ?? []) {
    const [x, y] = scr(h, bp.x, bp.y);
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x, y, bp.r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = th.bumper; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.arc(x, y, bp.r * 0.45, 0, Math.PI * 2); g.stroke();
  }
  // Abschlag
  const [tx, ty] = scr(h, ...h.tee);
  g.fillStyle = rgba(th.shade, 0.25); g.fillRect(tx - 22, ty - 28, 44, 56);
  // Loch mit Fahne
  const [cx, cy] = scr(h, ...h.cup);
  g.fillStyle = '#10180F'; g.beginPath(); g.arc(cx, cy, CUP_R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#F4F1E8'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, cy - 46); g.stroke();
  g.fillStyle = th.candy ? '#8E5BD9' : '#E8364F'; g.beginPath(); g.moveTo(cx, cy - 46); g.lineTo(cx + 32, cy - 36); g.lineTo(cx, cy - 26); g.fill();
  return cv;
}

/** Bewegte Teile: Mühlen und Schiebetore (zeitgenau wie die Physik), dazu Förderband-Streifen und Teleporter-Wirbel (anim = laufende Uhr in s) */
export function drawMills(g: CanvasRenderingContext2D, h: Hole, th: Theme, t: number, turn: number, ghostT?: number, anim = t) {
  for (const bl of h.belts ?? []) {
    const [dx, dy] = bandDir(bl);
    const L = dx ? bl.w : bl.h, span = dx ? bl.h : bl.w, gap = 26;
    const off = ((anim * 210) % gap + gap) % gap;
    g.save(); g.beginPath();
    const [x0, y0] = scr(h, bl.x, bl.y), [x1, y1] = scr(h, bl.x + bl.w, bl.y + bl.h);
    g.rect(x0 + 3, y0 + 3, x1 - x0 - 6, y1 - y0 - 6); g.clip();
    g.strokeStyle = th.candy ? 'rgba(255,214,107,0.9)' : 'rgba(255,214,107,0.75)'; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let d = -gap + off; d < L + gap; d += gap) {
      // Winkel in Laufrichtung, quer über das ganze Band
      const fwd = (dx > 0 || dy > 0) ? d : L - d;
      const cx = dx ? bl.x + fwd : bl.x + span / 2, cy = dx ? bl.y + span / 2 : bl.y + fwd;
      const [sx, sy] = scr(h, cx, cy);
      const half = span / 2 - 8;
      g.beginPath();
      g.moveTo(sx - dx * 9 - dy * half, sy - dy * 9 - dx * half); g.lineTo(sx, sy); g.lineTo(sx - dx * 9 + dy * half, sy - dy * 9 + dx * half);
      g.stroke();
    }
    g.restore();
  }
  for (const pt of h.portals ?? []) {
    for (const [p, dir] of [[pt.a, 1], [pt.b, -1]] as [Pt, number][]) {
      const [x, y] = scr(h, ...p);
      g.save(); g.translate(x, y); g.rotate(anim * 2.4 * dir);
      g.strokeStyle = dir > 0 ? 'rgba(230,214,255,0.85)' : 'rgba(230,214,255,0.55)'; g.lineWidth = 2.5; g.lineCap = 'round';
      for (let k = 0; k < 3; k++) { g.rotate((Math.PI * 2) / 3); g.beginPath(); g.arc(0, 0, PORTAL_R * 0.62, 0, 1.6); g.stroke(); g.beginPath(); g.arc(0, 0, PORTAL_R * 0.3, 0.6, 2); g.stroke(); }
      g.restore();
    }
  }
  for (const gt of h.gates ?? []) {
    const bar = (seg: [number, number, number, number]) => {
      const [x1, y1, x2, y2] = seg;
      g.save(); g.lineCap = 'round';
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 18; g.beginPath(); g.moveTo(...scr(h, x1 + 3, y1 + 4)); g.lineTo(...scr(h, x2 + 3, y2 + 4)); g.stroke();
      g.strokeStyle = th.candy ? '#3FC1A8' : '#5C6770'; g.lineWidth = 18; g.beginPath(); g.moveTo(...scr(h, x1, y1)); g.lineTo(...scr(h, x2, y2)); g.stroke();
      g.strokeStyle = th.candy ? '#FFFFFF' : '#FFD66B'; g.lineWidth = 6; g.setLineDash([8, 8]); g.beginPath(); g.moveTo(...scr(h, x1, y1)); g.lineTo(...scr(h, x2, y2)); g.stroke();
      g.restore();
    };
    // Schiene, auf der das Tor gleitet
    const mx = (gt.x1 + gt.x2) / 2, my = (gt.y1 + gt.y2) / 2;
    g.save(); g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(...scr(h, mx, my)); g.lineTo(...scr(h, mx + gt.dx, my + gt.dy)); g.stroke(); g.restore();
    bar(gateAt(gt, t, turn).seg);
  }
  for (const m of h.mills ?? []) {
    if (ghostT !== undefined) {
      g.save(); g.setLineDash([8, 6]); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3;
      for (const [x1, y1, x2, y2] of millBlades(m, ghostT, turn)) { g.beginPath(); g.moveTo(...scr(h, x1, y1)); g.lineTo(...scr(h, x2, y2)); g.stroke(); }
      g.restore();
    }
    for (const [x1, y1, x2, y2] of millBlades(m, t, turn)) {
      g.lineCap = 'round';
      g.strokeStyle = th.candy ? '#8E5BD9' : '#7A4A22'; g.lineWidth = 22; g.beginPath(); g.moveTo(...scr(h, x1, y1)); g.lineTo(...scr(h, x2, y2)); g.stroke();
      g.strokeStyle = th.candy ? '#FFFFFF' : '#E6DCC8'; g.lineWidth = 15; g.beginPath(); g.moveTo(...scr(h, x1, y1)); g.lineTo(...scr(h, x2, y2)); g.stroke();
    }
    const [x, y] = scr(h, m.x, m.y);
    g.fillStyle = th.candy ? '#E8364F' : '#B5462E'; g.fillRect(x - 22, y - 22, 44, 44);
    g.fillStyle = '#6B2A1B'; g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
  }
}

export interface DesignLike { c: number; p: number; c2: number; f: number; s: number; j: number }
export function drawBall(g: CanvasRenderingContext2D, x: number, y: number, r: number, d: DesignLike, colors: string[], rot = 0, air = false) {
  const col = colors[d.c] ?? '#FFFFFF', c2 = C2[d.c2] ?? '#FFF8E7';
  if (air) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(x + r * 0.6, y + r * 1.6, r * 1.2, r * 0.5, 0, 0, Math.PI * 2); g.fill(); r *= 1.35; y -= r * 0.5; }
  else { g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(x + r * 0.25, y + r * 0.4, r, r * 0.7, 0, 0, Math.PI * 2); g.fill(); }
  g.save();
  g.translate(x, y);
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = col; g.fill();
  g.clip();
  g.rotate(rot);
  const u = r / 44;
  g.fillStyle = c2; g.strokeStyle = c2;
  switch (d.p) {
    case 0: for (const [a, b] of [[-16, -18], [6, -24], [22, -6], [-24, 6], [14, 18], [-6, 26], [-2, 0]]) { g.globalAlpha = 0.45; g.beginPath(); g.arc(a * u, b * u, 4.5 * u, 0, Math.PI * 2); g.fill(); } g.globalAlpha = 1; break;
    case 1: g.save(); g.rotate(-0.3); g.fillRect(-r, -16 * u, 2 * r, 11 * u); g.fillRect(-r, 10 * u, 2 * r, 11 * u); g.restore(); break;
    case 2: g.fillRect(-r, 0, 2 * r, r); break;
    case 3: for (const [a, b] of [[-20, -20], [18, -24], [-26, 14], [24, 18], [0, 30], [0, -2]]) { g.beginPath(); g.arc(a * u, b * u, 6 * u, 0, Math.PI * 2); g.fill(); } break;
    case 4: for (const [a, b] of [[-16, -20], [18, 6], [-14, 22]]) star(g, a * u, b * u, 9 * u); break;
    case 5: for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) if ((i + j) % 2 === 0) g.fillRect(i * 22 * u, j * 22 * u, 22 * u, 22 * u); break;
    case 6: g.lineWidth = 6 * u; for (const yy of [-14, 18]) { g.beginPath(); for (let i = -3; i <= 3; i++) g.lineTo(i * 14 * u, (yy + (i % 2 ? -12 : 0)) * u); g.stroke(); } break;
    case 7: g.beginPath(); g.moveTo(-r, 20 * u); g.quadraticCurveTo(-30 * u, -6 * u, -20 * u, 14 * u); g.quadraticCurveTo(-8 * u, -20 * u, 4 * u, 14 * u); g.quadraticCurveTo(16 * u, -10 * u, 26 * u, 14 * u); g.quadraticCurveTo(36 * u, 0, r, 18 * u); g.lineTo(r, r); g.lineTo(-r, r); g.fill(); break;
  }
  // Gesicht
  g.fillStyle = '#10180F'; g.strokeStyle = '#10180F'; g.lineWidth = 4 * u; g.lineCap = 'round';
  const eye = (ex: number, ey: number, er = 3.5) => { g.beginPath(); g.arc(ex * u, ey * u, er * u, 0, Math.PI * 2); g.fill(); };
  const mouth = (a: number, b: number, c: number) => { g.beginPath(); g.moveTo(-a * u, b * u); g.quadraticCurveTo(0, c * u, a * u, b * u); g.stroke(); };
  switch (d.f) {
    case 1: eye(-10, -4); eye(10, -4); mouth(12, 10, 22); break;
    case 2: g.fillStyle = '#FFFFFF'; eye(-10, -2, 8); eye(10, -2, 8); g.fillStyle = '#10180F'; eye(-9, -1, 4); eye(11, -1, 4); break;
    case 3: g.fillRect(-26 * u, -16 * u, 22 * u, 14 * u); g.fillRect(4 * u, -16 * u, 22 * u, 14 * u); g.fillRect(-6 * u, -12 * u, 12 * u, 3 * u); mouth(12, 13, 22); break;
    case 4: eye(-9, -6); eye(9, -6); g.beginPath(); g.moveTo(-16 * u, 10 * u); g.quadraticCurveTo(-6 * u, 2 * u, 0, 8 * u); g.quadraticCurveTo(6 * u, 2 * u, 16 * u, 10 * u); g.stroke(); break;
    case 5: eye(-10, -4); eye(10, -4); mouth(14, 8, 24); g.fillStyle = '#FFFFFF'; g.fillRect(-6 * u, 9 * u, 5 * u, 6 * u); g.fillRect(2 * u, 9 * u, 5 * u, 6 * u); break;
    case 6: g.beginPath(); g.moveTo(-18 * u, -14 * u); g.lineTo(-4 * u, -8 * u); g.moveTo(18 * u, -14 * u); g.lineTo(4 * u, -8 * u); g.stroke(); eye(-10, -2); eye(10, -2); g.beginPath(); g.moveTo(-10 * u, 14 * u); g.lineTo(10 * u, 14 * u); g.stroke(); break;
    case 7: g.beginPath(); g.moveTo(-16 * u, -4 * u); g.quadraticCurveTo(-10 * u, -10 * u, -4 * u, -4 * u); g.moveTo(4 * u, -4 * u); g.quadraticCurveTo(10 * u, -10 * u, 16 * u, -4 * u); g.stroke(); mouth(8, 12, 18); break;
  }
  g.restore();
  g.lineWidth = Math.max(1.5, r * 0.09); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.ellipse(x - r * 0.38, y - r * 0.45, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2); g.fill();
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}

const RAINBOW = ['#E8364F', '#F28C28', '#FFD66B', '#8BE37A', '#3B7BE8', '#9B5DE5'];
/** Spur aus dem Designer */
export function drawTrail(g: CanvasRenderingContext2D, pts: Pt[], d: DesignLike, colors: string[]) {
  if (pts.length < 2) return;
  const col = colors[d.c] ?? '#FFFFFF';
  const n = pts.length;
  g.save(); g.lineCap = 'round';
  for (let i = 1; i < n; i++) {
    const a = i / n, [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    g.globalAlpha = a * 0.7;
    switch (d.s) {
      case 0: g.strokeStyle = col; g.lineWidth = 7 * a; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); break;
      case 1: if (i % 2) { g.fillStyle = i % 4 === 1 ? '#FFD66B' : '#FFFFFF'; g.fillRect(x1 + ((i * 7) % 9) - 4, y1 + ((i * 5) % 9) - 4, 3, 3); } break;
      case 2: g.strokeStyle = RAINBOW[i % RAINBOW.length]; g.lineWidth = 8 * a; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); break;
      case 3: if (i % 3 === 0) { g.fillStyle = i % 6 ? '#3E9A3E' : '#8BC34A'; g.beginPath(); g.ellipse(x1, y1, 5, 2.5, i, 0, Math.PI * 2); g.fill(); } break;
      case 4: if (i % 3 === 0) { g.strokeStyle = '#FFFFFF'; g.lineWidth = 1.5; g.beginPath(); g.arc(x1 + ((i * 3) % 7) - 3, y1 - 3, 3 + (i % 3), 0, Math.PI * 2); g.stroke(); } break;
      case 5: if (i % 2 === 0) { g.fillStyle = RAINBOW[(i / 2) % RAINBOW.length]; g.fillRect(x1 - 2, y1 - 2, 4, 4); } break;
    }
  }
  g.restore();
}

/** Einloch-Jubel als Partikel (TV) */
export interface Burst { x: number; y: number; t0: number; j: number; col: string }
export function drawBurst(g: CanvasRenderingContext2D, b: Burst, now: number) {
  const t = (now - b.t0) / 1000;
  if (t > 1.6) return false;
  const a = 1 - t / 1.6;
  g.save(); g.globalAlpha = a;
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2, dist = 20 + t * (b.j === 1 ? 140 : 90);
    const x = b.x + Math.cos(ang) * dist, y = b.y + Math.sin(ang) * dist - (b.j === 0 ? 0 : t * 20);
    g.fillStyle = b.j === 4 ? '#FF7AB8' : b.j === 3 ? '#FFD66B' : RAINBOW[i % RAINBOW.length];
    if (b.j === 3) star(g, x, y, 7);
    else if (b.j === 4) { g.beginPath(); g.arc(x - 3, y, 4, 0, Math.PI * 2); g.arc(x + 3, y, 4, 0, Math.PI * 2); g.moveTo(x - 7, y + 1); g.lineTo(x, y + 9); g.lineTo(x + 7, y + 1); g.fill(); }
    else if (b.j === 1) { g.strokeStyle = g.fillStyle as string; g.lineWidth = 3; g.beginPath(); g.moveTo(b.x + Math.cos(ang) * dist * 0.6, b.y + Math.sin(ang) * dist * 0.6); g.lineTo(x, y); g.stroke(); }
    else if (b.j === 2 || b.j === 5) { g.strokeStyle = b.j === 2 ? '#FFD66B' : '#FFFFFF'; g.lineWidth = 3; g.beginPath(); g.arc(b.x, b.y, dist * 0.8, 0, Math.PI * 2); g.stroke(); break; }
    else { g.save(); g.translate(x, y); g.rotate(i + t * 6); g.fillRect(-4, -2, 8, 4); g.restore(); }
  }
  g.restore();
  return true;
}

export { BALL_R, bandT };
