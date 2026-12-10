import * as THREE from 'three';

/**
 * Procedural, deterministic textures for the PHONK LEAGUE arenas and ball.
 * Everything is drawn at load time on a 2D canvas: no external images, no network.
 * Every generator uses a fixed seed, so a given theme always looks the same.
 */

export interface FieldTextureOptions {
  accentA: string;
  accentB: string;
  base: string;
  line: string;
  style: 'neon' | 'sunset' | 'cryo';
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

const SIZE = 2048;
const BALL_W = 1024;
const BALL_H = 512;

/** Small deterministic PRNG (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function ctx2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('PHONK LEAGUE: 2D canvas context unavailable');
  return ctx;
}

/** '#00e5ff' | '#0af' -> 'rgba(r,g,b,a)' */
function rgba(hex: string, alpha: number): string {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = Number.parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return `rgba(255,255,255,${alpha})`;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Mix a hex colour with another, amount 0..1. */
function mix(a: string, b: string, amount: number): string {
  const parse = (v: string): [number, number, number] => {
    let h = v.trim().replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = Number.parseInt(h.slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const t = Math.max(0, Math.min(1, amount));
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/** Draw uppercase text with manual tracking (ctx.letterSpacing is not everywhere). */
function drawSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  tracking: number,
  mode: 'fill' | 'stroke' | 'both'
): void {
  const widths = [...text].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((s, w) => s + w, 0) + tracking * Math.max(0, widths.length - 1);
  let x = cx - total / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  [...text].forEach((ch, i) => {
    if (mode === 'fill' || mode === 'both') ctx.fillText(ch, x, cy);
    if (mode === 'stroke' || mode === 'both') ctx.strokeText(ch, x, cy);
    x += widths[i] + tracking;
  });
}

function finishTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function disposeTexture(t: THREE.Texture | null | undefined): void {
  if (t && typeof t.dispose === 'function') t.dispose();
}

/* ------------------------------------------------------------------ */
/* pitch                                                               */
/* ------------------------------------------------------------------ */

/**
 * Draws a hexagonal tech surface. Hexes are slightly irregular and two
 * families of lines are used so the pattern reads at grazing angles.
 */
function drawHexGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  radius: number,
  line: string,
  alpha: number,
  seed: number
): void {
  const rand = rng(seed);
  const stepX = radius * 1.5;
  const stepY = Math.sqrt(3) * radius;
  ctx.save();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = rgba(line, alpha);
  for (let col = -1; col * stepX < w + radius; col++) {
    const x = col * stepX;
    const yOff = col % 2 === 0 ? 0 : stepY * 0.5;
    for (let row = -1; row * stepY < h + stepY; row++) {
      const y = row * stepY + yOff;
      // deterministic, tiny brightness variation is handled by the fill pass
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = x + Math.cos(a) * radius * (0.97 + rand() * 0.05);
        const py = y + Math.sin(a) * radius * (0.97 + rand() * 0.05);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function createFieldTexture(o: FieldTextureOptions): THREE.CanvasTexture {
  const canvas = makeCanvas(SIZE, SIZE);
  const ctx = ctx2d(canvas);
  const rand = rng(0x9e3779b9);
  const glow = o.style === 'sunset' ? '#ffcf9b' : o.style === 'cryo' ? '#d8f6ff' : o.line;
  const accentDeep = mix(o.base, '#000000', 0.35);
  const pad = 64;
  const fieldW = SIZE - pad * 2;
  const fieldH = SIZE - pad * 2;

  // --- 1. asphalt base -------------------------------------------------
  ctx.fillStyle = o.base;
  ctx.fillRect(0, 0, SIZE, SIZE);

  const vignette = ctx.createRadialGradient(
    SIZE * 0.5,
    SIZE * 0.48,
    SIZE * 0.12,
    SIZE * 0.5,
    SIZE * 0.5,
    SIZE * 0.78
  );
  vignette.addColorStop(0, rgba(mix(o.base, '#ffffff', 0.07), 1));
  vignette.addColorStop(0.62, rgba(o.base, 1));
  vignette.addColorStop(1, rgba(accentDeep, 1));
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // --- 2. the two halves, tinted like a training grid -----------------
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, SIZE, SIZE / 2);
  ctx.clip();
  ctx.fillStyle = rgba(o.accentA, o.style === 'cryo' ? 0.05 : 0.075);
  ctx.fillRect(0, 0, SIZE, SIZE / 2);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, SIZE / 2, SIZE, SIZE / 2);
  ctx.clip();
  ctx.fillStyle = rgba(o.accentB, o.style === 'cryo' ? 0.04 : 0.075);
  ctx.fillRect(0, SIZE / 2, SIZE, SIZE / 2);
  ctx.restore();

  // diagonal hatch over each half (the "training grid" read)
  ctx.save();
  ctx.lineWidth = 2;
  for (let i = -SIZE; i < SIZE * 2; i += 30) {
    ctx.strokeStyle = rgba(o.accentA, 0.035);
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - SIZE / 2, SIZE / 2);
    ctx.stroke();
    ctx.strokeStyle = rgba(o.accentB, 0.035);
    ctx.beginPath();
    ctx.moveTo(i, SIZE / 2);
    ctx.lineTo(i - SIZE / 2, SIZE);
    ctx.stroke();
  }
  ctx.restore();

  // --- 3. concrete panels (irregular slabs) ---------------------------
  ctx.save();
  ctx.lineWidth = 2;
  const cols = 7;
  const rows = 9;
  for (let cx = 0; cx < cols; cx++) {
    for (let cy = 0; cy < rows; cy++) {
      const jx = (rand() - 0.5) * 10;
      const jy = (rand() - 0.5) * 10;
      const w = SIZE / cols;
      const h = SIZE / rows;
      const x = cx * w + jx;
      const y = cy * h + jy;
      ctx.fillStyle = `rgba(255,255,255,${(rand() - 0.5) * 0.012 + 0.006})`;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.strokeRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.03)';
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    }
  }
  ctx.restore();

  // --- 4. hex tech pattern + micro dots ------------------------------
  drawHexGrid(ctx, SIZE, SIZE, 34, o.line, 0.05, 20111);
  ctx.save();
  for (let i = 0; i < 5200; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.restore();

  // --- 5. faint league wordmark etched in the surface -----------------
  ctx.save();
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.font = 'italic 900 132px "Barlow Condensed", "Arial Narrow", Impact, sans-serif';
  ctx.fillStyle = rgba(o.line, 0.07);
  ctx.strokeStyle = rgba(o.line, 0.09);
  ctx.lineWidth = 2;
  drawSpaced(ctx, 'PHONK LEAGUE', 0, -18, 26, 'both');
  ctx.font = '600 26px "Chakra Petch", "Rajdhani", monospace';
  ctx.fillStyle = rgba(o.line, 0.08);
  drawSpaced(ctx, 'T U R B O   C A R   S O C C E R', 0, 76, 10, 'fill');
  ctx.restore();

  // --- 6. markings ----------------------------------------------------
  const lineW = 7;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  const strokeMark = (
    draw: () => void,
    color: string = o.line,
    alpha = 0.92,
    width = lineW
  ): void => {
    ctx.shadowColor = rgba(glow, 0.55);
    ctx.shadowBlur = 18;
    ctx.strokeStyle = rgba(color, alpha);
    ctx.lineWidth = width;
    draw();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba(mix(color, '#ffffff', 0.35), Math.min(1, alpha + 0.06));
    ctx.lineWidth = Math.max(1, width * 0.4);
    draw();
  };

  // boundary
  const bx = pad + 18;
  const by = pad + 18;
  const bw = SIZE - bx * 2;
  const bh = SIZE - by * 2;
  strokeMark(() => {
    roundRectPath(ctx, bx, by, bw, bh, 96);
    ctx.stroke();
  });

  // halfway line
  strokeMark(() => {
    ctx.beginPath();
    ctx.moveTo(bx, SIZE / 2);
    ctx.lineTo(bx + bw, SIZE / 2);
    ctx.stroke();
  });

  // centre circle: four arc segments
  const ccx = SIZE / 2;
  const ccy = SIZE / 2;
  ctx.save();
  for (let q = 0; q < 4; q++) {
    const start = (Math.PI / 2) * q + 0.1;
    const end = start + Math.PI / 2 - 0.2;
    ctx.beginPath();
    ctx.ellipse(ccx, ccy, 336, 236, 0, start, end);
    ctx.strokeStyle = rgba(o.line, 0.85);
    ctx.shadowColor = rgba(glow, 0.5);
    ctx.shadowBlur = 14;
    ctx.lineWidth = lineW;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.restore();

  // centre spot
  ctx.save();
  ctx.shadowColor = rgba(glow, 0.7);
  ctx.shadowBlur = 24;
  ctx.fillStyle = rgba(o.line, 0.95);
  ctx.beginPath();
  ctx.ellipse(ccx, ccy, 22, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(o.accentA, 0.8);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(ccx, ccy, 44, 31, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // goal areas / penalty boxes, top and bottom
  const goalHalf = 300;
  const areaHalf = 420;
  const areaDepth = 150;
  const boxHalf = 660;
  const boxDepth = 330;

  strokeMark(() => {
    // top goal area
    ctx.beginPath();
    ctx.moveTo(SIZE / 2 - areaHalf, by);
    ctx.lineTo(SIZE / 2 - areaHalf, by + areaDepth);
    ctx.lineTo(SIZE / 2 + areaHalf, by + areaDepth);
    ctx.lineTo(SIZE / 2 + areaHalf, by);
    ctx.stroke();
    // bottom goal area
    ctx.beginPath();
    ctx.moveTo(SIZE / 2 - areaHalf, by + bh);
    ctx.lineTo(SIZE / 2 - areaHalf, by + bh - areaDepth);
    ctx.lineTo(SIZE / 2 + areaHalf, by + bh - areaDepth);
    ctx.lineTo(SIZE / 2 + areaHalf, by + bh);
    ctx.stroke();
  });

  strokeMark(() => {
    // top penalty box
    ctx.beginPath();
    ctx.moveTo(SIZE / 2 - boxHalf, by);
    ctx.lineTo(SIZE / 2 - boxHalf, by + boxDepth);
    ctx.lineTo(SIZE / 2 + boxHalf, by + boxDepth);
    ctx.lineTo(SIZE / 2 + boxHalf, by);
    ctx.stroke();
    // bottom penalty box
    ctx.beginPath();
    ctx.moveTo(SIZE / 2 - boxHalf, by + bh);
    ctx.lineTo(SIZE / 2 - boxHalf, by + bh - boxDepth);
    ctx.lineTo(SIZE / 2 + boxHalf, by + bh - boxDepth);
    ctx.lineTo(SIZE / 2 + boxHalf, by + bh);
    ctx.stroke();
  });

  // penalty spots + arcs
  const spotY = by + boxDepth + 92;
  for (const top of [true, false]) {
    const sy = top ? spotY : by + bh - boxDepth - 92;
    ctx.save();
    ctx.fillStyle = rgba(o.line, 0.9);
    ctx.shadowColor = rgba(glow, 0.6);
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(SIZE / 2, sy, 13, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    if (top) ctx.ellipse(SIZE / 2, sy, 250, 176, 0, 0.25, Math.PI - 0.25);
    else ctx.ellipse(SIZE / 2, sy, 250, 176, 0, Math.PI + 0.25, Math.PI * 2 - 0.25);
    ctx.strokeStyle = rgba(o.line, 0.8);
    ctx.lineWidth = lineW;
    ctx.shadowColor = rgba(glow, 0.4);
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.restore();
  }

  // goal mouths: bright accent bars
  const drawGoalMouth = (y: number, accent: string, dir: number): void => {
    ctx.save();
    ctx.shadowColor = rgba(accent, 0.9);
    ctx.shadowBlur = 34;
    ctx.strokeStyle = rgba(accent, 0.95);
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(SIZE / 2 - goalHalf, y);
    ctx.lineTo(SIZE / 2 + goalHalf, y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = rgba('#ffffff', 0.75);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(SIZE / 2 - goalHalf, y - dir * 10);
    ctx.lineTo(SIZE / 2 + goalHalf, y - dir * 10);
    ctx.stroke();
    // goal net hatching
    ctx.strokeStyle = rgba(accent, 0.22);
    ctx.lineWidth = 2;
    for (let x = SIZE / 2 - goalHalf + 18; x < SIZE / 2 + goalHalf; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, y + dir * 4);
      ctx.lineTo(x + dir * 26, y + dir * 46);
      ctx.stroke();
    }
    ctx.restore();
  };
  drawGoalMouth(by + 18, o.accentA, 1);
  drawGoalMouth(by + bh - 18, o.accentB, -1);

  // corner arcs
  ctx.save();
  const corners: Array<[number, number, number, number]> = [
    [bx, by, 0, Math.PI / 2],
    [bx + bw, by, Math.PI / 2, Math.PI],
    [bx + bw, by + bh, Math.PI, Math.PI * 1.5],
    [bx, by + bh, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cxx, cyy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(cxx, cyy, 84, a0, a1);
    ctx.strokeStyle = rgba(o.line, 0.7);
    ctx.lineWidth = lineW;
    ctx.stroke();
  }
  ctx.restore();

  // hash marks on the halfway line
  ctx.save();
  ctx.strokeStyle = rgba(o.line, 0.45);
  ctx.lineWidth = 3;
  for (let x = bx + 60; x < bx + bw - 40; x += 52) {
    if (Math.abs(x - SIZE / 2) < 360) continue;
    ctx.beginPath();
    ctx.moveTo(x, SIZE / 2 - 12);
    ctx.lineTo(x, SIZE / 2 + 12);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // --- 7. attack chevrons + corner hatching --------------------------
  const chevron = (x: number, y: number, dir: number, accent: string): void => {
    ctx.save();
    ctx.strokeStyle = rgba(accent, 0.12);
    ctx.lineWidth = 18;
    ctx.lineJoin = 'miter';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x - 150 + i * 0, y - 60);
      ctx.lineTo(x, y);
      ctx.lineTo(x + 150, y - 60);
      ctx.stroke();
      y -= 26 * dir;
    }
    ctx.restore();
  };
  chevron(SIZE / 2, by + boxDepth + 190, 1, o.accentA);
  chevron(SIZE / 2, by + bh - boxDepth - 190, -1, o.accentB);

  const hatchCorner = (x: number, y: number, w: number, h: number, accent: string): void => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.strokeStyle = rgba(accent, 0.22);
    ctx.lineWidth = 6;
    for (let i = -h; i < w + h; i += 26) {
      ctx.beginPath();
      ctx.moveTo(x + i, y);
      ctx.lineTo(x + i - h, y + h);
      ctx.stroke();
    }
    ctx.restore();
  };
  hatchCorner(bx, by, 120, 120, o.accentA);
  hatchCorner(bx + bw - 120, by, 120, 120, o.accentA);
  hatchCorner(bx, by + bh - 120, 120, 120, o.accentB);
  hatchCorner(bx + bw - 120, by + bh - 120, 120, 120, o.accentB);

  // --- 8. tyre scuffs and surface wear -------------------------------
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const x = pad + rand() * (SIZE - pad * 2);
    const y = pad + rand() * (SIZE - pad * 2);
    const r = 120 + rand() * 420;
    const a0 = rand() * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x, y, r, a0, a0 + 0.35 + rand() * 0.7);
    ctx.strokeStyle = rand() > 0.45 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 5 + rand() * 9;
    ctx.stroke();
  }
  for (let i = 0; i < 420; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    ctx.fillStyle = rand() > 0.6 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.04)';
    const r = 1 + rand() * 3.5;
    ctx.fillRect(x, y, r, r);
  }
  ctx.restore();

  // --- 9. soft light sweep ------------------------------------------
  const sweep = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  sweep.addColorStop(0, 'rgba(255,255,255,0.035)');
  sweep.addColorStop(0.42, 'rgba(255,255,255,0)');
  sweep.addColorStop(0.62, 'rgba(255,255,255,0.02)');
  sweep.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = sweep;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // outer rim: darker edge so the pitch is framed by the ramp
  ctx.save();
  const rim = ctx.createLinearGradient(0, 0, 0, SIZE);
  rim.addColorStop(0, 'rgba(0,0,0,0.35)');
  rim.addColorStop(0.04, 'rgba(0,0,0,0)');
  rim.addColorStop(0.96, 'rgba(0,0,0,0)');
  rim.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.restore();

  return finishTexture(canvas);
}

/* ------------------------------------------------------------------ */
/* ball                                                                */
/* ------------------------------------------------------------------ */

interface HexCell {
  cx: number;
  cy: number;
  r: number;
  accent: boolean;
}

function hexPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  flatTop: boolean
): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + (flatTop ? 0 : Math.PI / 6);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function createBallTexture(accent: string, base = '#11181f'): THREE.CanvasTexture {
  const canvas = makeCanvas(BALL_W, BALL_H);
  const ctx = ctx2d(canvas);
  const rand = rng(0x51ed270b);
  const W = BALL_W;
  const H = BALL_H;

  // --- base -----------------------------------------------------------
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, mix(base, '#000000', 0.62));
  baseGrad.addColorStop(0.24, base);
  baseGrad.addColorStop(0.52, mix(base, '#ffffff', 0.05));
  baseGrad.addColorStop(0.8, base);
  baseGrad.addColorStop(1, mix(base, '#000000', 0.66));
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // --- panels ---------------------------------------------------------
  const cells: HexCell[] = [];
  const R = 63;
  const stepX = R * 1.5;
  const stepY = Math.sqrt(3) * R;
  for (let col = -1; col * stepX < W + stepX; col++) {
    const cx = col * stepX;
    const offset = col % 2 === 0 ? 0 : stepY * 0.5;
    for (let row = -1; row * stepY < H + stepY; row++) {
      const cy = row * stepY + offset;
      cells.push({ cx, cy, r: R, accent: false });
    }
  }

  // accent cells: diagonal stripe of panels so the ball reads team-coloured
  for (const cell of cells) {
    const band = Math.abs(cell.cy - H * 0.52) < 150;
    const diagonal = ((cell.cx / W + cell.cy / H) % 1 + 1) % 1;
    if (band && diagonal > 0.34 && diagonal < 0.6) cell.accent = true;
  }

  // shadow pass under seams
  ctx.save();
  ctx.translate(2, 3);
  for (const cell of cells) {
    hexPath(ctx, cell.cx, cell.cy, cell.r - 3, true);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fill();
  }
  ctx.restore();

  // panel bodies
  for (const cell of cells) {
    hexPath(ctx, cell.cx, cell.cy, cell.r - 5, true);
    const tone = rand();
    if (cell.accent) {
      ctx.fillStyle = mix(accent, '#000000', 0.08 + tone * 0.18);
    } else {
      ctx.fillStyle = mix(base, '#ffffff', 0.04 + tone * 0.1);
    }
    ctx.fill();

    // inner bevel
    ctx.strokeStyle = cell.accent
      ? rgba(mix(accent, '#ffffff', 0.35), 0.5)
      : 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // seam network: thick dark lines along every panel edge
  ctx.save();
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(3,6,9,0.95)';
  for (const cell of cells) {
    hexPath(ctx, cell.cx, cell.cy, cell.r - 3, true);
    ctx.stroke();
  }
  ctx.restore();

  // seam highlight
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  for (const cell of cells) {
    hexPath(ctx, cell.cx, cell.cy, cell.r - 10, true);
    ctx.stroke();
  }
  ctx.restore();

  // --- accent equator band -------------------------------------------
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, H * 0.5 - 26, W, 52);
  ctx.clip();
  ctx.fillStyle = rgba(accent, 0.92);
  ctx.fillRect(0, H * 0.5 - 26, W, 52);
  // band edge lines and dashes
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(0, H * 0.5 - 30, W, 5);
  ctx.fillRect(0, H * 0.5 + 26, W, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let x = 0; x < W; x += 46) ctx.fillRect(x, H * 0.5 - 2, 22, 4);
  ctx.restore();

  // --- league marks ---------------------------------------------------
  // league marks sit inside panels so they do not straddle a seam
  ctx.save();
  const markTargets: Array<[number, number]> = [
    [W * 0.23, H * 0.24],
    [W * 0.77, H * 0.26],
    [W * 0.27, H * 0.78],
    [W * 0.73, H * 0.76],
  ];
  for (const [tx, ty] of markTargets) {
    let best: HexCell | null = null;
    let bestDist = Infinity;
    for (const cell of cells) {
      if (cell.accent) continue;
      const d = (cell.cx - tx) * (cell.cx - tx) + (cell.cy - ty) * (cell.cy - ty);
      if (d < bestDist) {
        bestDist = d;
        best = cell;
      }
    }
    if (!best) continue;
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(best.cx, best.cy, R * 0.44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = `700 ${Math.round(R * 0.5)}px "Chakra Petch", "Rajdhani", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PL', best.cx, best.cy + 1);
  }
  ctx.restore();

  // --- wear: scuffs, small scratches, dirt ---------------------------
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const len = 4 + rand() * 26;
    const ang = rand() * Math.PI;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1 + rand() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  for (let i = 0; i < 55; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 6 + rand() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // polar darkening (helps the sphere read with a top light)
  const pole = ctx.createLinearGradient(0, 0, 0, H);
  pole.addColorStop(0, 'rgba(0,0,0,0.55)');
  pole.addColorStop(0.16, 'rgba(0,0,0,0)');
  pole.addColorStop(0.84, 'rgba(0,0,0,0)');
  pole.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = pole;
  ctx.fillRect(0, 0, W, H);

  return finishTexture(canvas);
}
