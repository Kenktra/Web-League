import * as THREE from 'three';
import { ARENA } from '../game/config';
import type { ArenaTheme, QualityTier, Team } from '../game/types';
import { createFieldTexture } from './textures';
import { lightMaterial } from './materials';

export interface Stadium {
  root: THREE.Group;
  update(time: number, dt: number, focus: THREE.Vector3): void;
  setScore(blue: number, orange: number, clock: string): void;
  setGoalFlash(team: Team | null, intensity: number): void;
  goalLights: Record<Team, THREE.PointLight>;
  dispose(): void;
}

interface PathPoint {
  x: number;
  z: number;
  nx: number;
  nz: number;
  u: number;
}

/** Rounded rectangle perimeter with outward normals and u coordinates. */
function perimeter(halfW: number, halfD: number, radius: number, stepsPerCorner = 8): PathPoint[] {
  const pts: { x: number; z: number; nx: number; nz: number }[] = [];
  const corners: Array<[number, number, number]> = [
    [halfW - radius, -halfD + radius, -Math.PI / 2],
    [halfW - radius, halfD - radius, 0],
    [-halfW + radius, halfD - radius, Math.PI / 2],
    [-halfW + radius, -halfD + radius, Math.PI],
  ];
  void pts;
  void corners;
  const ordered: typeof pts = [];
  const straight = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / 6));
    for (let i = 1; i <= n; i++) ordered.push({ x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n, nx, nz });
  };
  // corners array order: (+x,-z) -> (+x,+z) -> (-x,+z) -> (-x,-z)
  // build explicitly: start at (+x, -z) corner
  const r = radius;
  const c1x = halfW - r;
  const c1z = -halfD + r;
  for (let i = 0; i <= stepsPerCorner; i++) {
    const a = -Math.PI / 2 + (i / stepsPerCorner) * (Math.PI / 2);
    ordered.push({ x: c1x + Math.cos(a) * r, z: c1z + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) });
  }
  straight(halfW, c1z, halfW, halfD - r, 1, 0);
  const c2x = halfW - r;
  const c2z = halfD - r;
  for (let i = 0; i <= stepsPerCorner; i++) {
    const a = 0 + (i / stepsPerCorner) * (Math.PI / 2);
    ordered.push({ x: c2x + Math.cos(a) * r, z: c2z + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) });
  }
  straight(halfW - r, halfD, -halfW + r, halfD, 0, 1);
  const c3x = -halfW + r;
  const c3z = halfD - r;
  for (let i = 0; i <= stepsPerCorner; i++) {
    const a = Math.PI / 2 + (i / stepsPerCorner) * (Math.PI / 2);
    ordered.push({ x: c3x + Math.cos(a) * r, z: c3z + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) });
  }
  straight(-halfW, halfD - r, -halfW, -halfD + r, -1, 0);
  const c4x = -halfW + r;
  const c4z = -halfD + r;
  for (let i = 0; i <= stepsPerCorner; i++) {
    const a = Math.PI + (i / stepsPerCorner) * (Math.PI / 2);
    ordered.push({ x: c4x + Math.cos(a) * r, z: c4z + Math.sin(a) * r, nx: Math.cos(a), nz: Math.sin(a) });
  }
  straight(-halfW + r, -halfD, halfW - r, -halfD, 0, -1);
  // dedupe consecutive duplicates and compute u
  const out: PathPoint[] = [];
  let total = 0;
  const clean = ordered.filter((p, i) => {
    const prev = ordered[(i - 1 + ordered.length) % ordered.length];
    return Math.hypot(p.x - prev.x, p.z - prev.z) > 0.01;
  });
  for (let i = 0; i < clean.length; i++) {
    const a = clean[i];
    const b = clean[(i + 1) % clean.length];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  let acc = 0;
  for (let i = 0; i < clean.length; i++) {
    const a = clean[i];
    const b = clean[(i + 1) % clean.length];
    out.push({ ...a, u: acc / total });
    acc += Math.hypot(b.x - a.x, b.z - a.z);
  }
  out.push({ ...out[0], u: 1 });
  return out;
}

function sweepProfile(
  path: PathPoint[],
  profile: Array<[number, number]>, // [outward offset, y]
  uScale = 1,
  skip?: (p: PathPoint, y: number) => boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rows = profile.length;
  const cols = path.length;
  for (let j = 0; j < cols; j++) {
    const p = path[j];
    for (let i = 0; i < rows; i++) {
      const [outward, y] = profile[i];
      positions.push(p.x + p.nx * outward, y, p.z + p.nz * outward);
      uvs.push(p.u * uScale, i / (rows - 1));
    }
  }
  for (let j = 0; j < cols - 1; j++) {
    const p = path[j];
    const midY = profile[Math.floor(rows / 2)][1];
    if (skip && skip(p, midY)) continue;
    for (let i = 0; i < rows - 1; i++) {
      const a = j * rows + i;
      const b = (j + 1) * rows + i;
      const c = (j + 1) * rows + i + 1;
      const d = j * rows + i + 1;
      indices.push(a, b, c, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function panelTexture(theme: ArenaTheme): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const base = new THREE.Color(theme.wallBase).lerp(new THREE.Color('#2a465c'), 0.55);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `#${base.getHexString()}`);
  g.addColorStop(1, '#0a1620');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // panel seams
  ctx.strokeStyle = 'rgba(140,190,220,0.14)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // vents
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  for (let y = 20; y < h; y += 64) {
    for (let x = 10; x < w; x += 64) {
      ctx.fillRect(x, y, 40, 5);
    }
  }
  // accent scan lines
  ctx.fillStyle = theme.wallAccent;
  ctx.globalAlpha = 0.15;
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  ctx.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function netTexture(color: string): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  for (let i = 0; i <= s; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(s, i);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function boardTexture(theme: ArenaTheme): THREE.CanvasTexture {
  const w = 2048;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#05080c';
  ctx.fillRect(0, 0, w, h);
  const words = ['PHONK LEAGUE', 'NITRO', 'TURBO', 'BOOST 100', 'DRIFT KING', 'NEON DOCKS'];
  // The board band is swept inward: mirror the art so it reads correctly.
  ctx.save();
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.font = 'italic 900 62px "Barlow Condensed", sans-serif';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) {
    const x = i * (w / 8);
    ctx.fillStyle = i % 2 === 0 ? theme.accentA : theme.accentB;
    ctx.globalAlpha = 0.9;
    ctx.fillText(words[i % words.length], x + 18, h / 2 + 2);
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = i % 2 === 0 ? theme.accentB : theme.accentA;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 6, 8, w / 8 - 12, h - 16);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function crowdMesh(count: number, theme: ArenaTheme): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(0.42, 1.0, 0.34);
  // Unlit crowd: readable silhouettes and colour even in the dark bowl.
  const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const colors = [theme.accentA, theme.accentB, '#dfefff', '#233240', '#7d8ea0', '#ff2bd6'];
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const side = i % 4;
    const tier = Math.floor(i / 4) % 4;
    const seed = ((i * 9301 + 49297) % 233280) / 233280;
    const seed2 = ((i * 7919 + 104729) % 233280) / 233280;
    const along = (seed - 0.5) * 2;
    if (side < 2) {
      const z = (side === 0 ? 1 : -1) * (ARENA.halfLength + 2.6 + tier * 5.0);
      dummy.position.set(along * (ARENA.halfWidth + 4), 27.9 + tier * 2.1, z + (seed2 - 0.5) * 2.6);
      dummy.rotation.y = side === 0 ? Math.PI : 0;
    } else {
      const x = (side === 2 ? 1 : -1) * (ARENA.halfWidth + 2.6 + tier * 5.0);
      dummy.position.set(x + (seed2 - 0.5) * 2.6, 27.9 + tier * 2.1, along * (ARENA.halfLength - 2));
      dummy.rotation.y = side === 2 ? -Math.PI / 2 : Math.PI / 2;
    }
    dummy.scale.setScalar(0.85 + ((i * 37) % 10) / 26);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.set(colors[(i * 7) % colors.length]);
    color.multiplyScalar(0.5 + ((i * 13) % 7) / 16);
    mesh.setColorAt(i, color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

export function createStadium(theme: ArenaTheme, quality: QualityTier): Stadium {
  const root = new THREE.Group();
  const perf = quality === 'low' ? 0.5 : quality === 'medium' ? 0.8 : 1;
  const accentA = new THREE.Color(theme.accentA);
  const accentB = new THREE.Color(theme.accentB);

  // ---------------------------------------------------------------- floor
  const floorShape = new THREE.Shape();
  const hw = ARENA.halfWidth - ARENA.corner;
  const hl = ARENA.halfLength - ARENA.corner;
  const r = 6;
  floorShape.moveTo(-hw + r, -hl);
  floorShape.lineTo(hw - r, -hl);
  floorShape.quadraticCurveTo(hw, -hl, hw, -hl + r);
  floorShape.lineTo(hw, hl - r);
  floorShape.quadraticCurveTo(hw, hl, hw - r, hl);
  floorShape.lineTo(-hw + r, hl);
  floorShape.quadraticCurveTo(-hw, hl, -hw, hl - r);
  floorShape.lineTo(-hw, -hl + r);
  floorShape.quadraticCurveTo(-hw, -hl, -hw + r, -hl);
  const floorGeo = new THREE.ShapeGeometry(floorShape, 8);
  floorGeo.rotateX(-Math.PI / 2);
  const pos = floorGeo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / (hw * 2) + 0.5;
    uv[i * 2 + 1] = pos.getZ(i) / (hl * 2) + 0.5;
  }
  floorGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const fieldTex = createFieldTexture({
    accentA: theme.accentA,
    accentB: theme.accentB,
    base: theme.fieldBase,
    line: theme.line,
    style: theme.style,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: fieldTex,
    roughness: 0.48,
    metalness: 0.32,
    color: '#ffffff',
    envMapIntensity: 0.9,
    emissive: new THREE.Color(theme.accentA),
    emissiveIntensity: 0.012,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  floor.position.y = 0.012;
  root.add(floor);

  // goal-mouth floor patches
  for (const side of [-1, 1] as const) {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.goalHalfWidth * 2, ARENA.goalDepth + 2), floorMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(0, 0.012, side * (ARENA.halfLength + ARENA.goalDepth * 0.5 - 0.5));
    root.add(patch);
  }

  // ------------------------------------------------------------- interior
  const path = perimeter(ARENA.halfWidth, ARENA.halfLength, 14, quality === 'low' ? 4 : 10);
  const panelMat = new THREE.MeshStandardMaterial({
    map: panelTexture(theme),
    roughness: 0.62,
    metalness: 0.5,
    color: '#b9cddd',
    envMapIntensity: 0.7,
    side: THREE.DoubleSide,
  });
  // base fillet: floor edge (inset 8) rises to the wall at y = 8
  const baseProfile: Array<[number, number]> = [];
  for (let i = 0; i <= 5; i++) {
    const t = (i / 5) * (Math.PI / 2);
    baseProfile.push([-ARENA.corner * Math.cos(t), ARENA.corner * Math.sin(t)]);
  }
  const baseGeo = sweepProfile(path, baseProfile, 10, (p) => {
    const end = Math.abs(p.z) > ARENA.halfLength - 3;
    return end && Math.abs(p.x) < ARENA.goalHalfWidth + 0.2;
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#101a22',
    roughness: 0.4,
    metalness: 0.6,
    envMapIntensity: 0.8,
    emissive: accentA,
    emissiveIntensity: 0.045,
  });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.receiveShadow = true;
  root.add(base);

  // vertical wall band 8 -> 18, with goal holes in the end walls
  const wallProfile: Array<[number, number]> = [
    [0, 8],
    [0, 12.5],
    [0, 18],
  ];
  const wallGeo = sweepProfile(path, wallProfile, 10, (p, y) => {
    const end = Math.abs(p.z) > ARENA.halfLength - 3;
    if (!end) return false;
    return Math.abs(p.x) < ARENA.goalHalfWidth + 0.2 && y < ARENA.goalHeight;
  });
  const wall = new THREE.Mesh(wallGeo, panelMat);
  wall.receiveShadow = true;
  root.add(wall);

  // ceiling fillet 18 -> 26
  const topProfile: Array<[number, number]> = [];
  for (let i = 0; i <= 5; i++) {
    const t = (i / 5) * (Math.PI / 2);
    topProfile.push([-ARENA.corner * Math.sin(t), 18 + ARENA.corner * (1 - Math.cos(t))]);
  }
  const topGeo = sweepProfile(path, topProfile, 10);
  const top = new THREE.Mesh(topGeo, panelMat);
  root.add(top);

  // Open roof: the collision ceiling stays at 26, but visually the bowl opens
  // to the sky through a truss frame, which gives the arena real depth.
  const roofBeamMat = new THREE.MeshStandardMaterial({ color: '#16222c', roughness: 0.5, metalness: 0.7 });
  for (let i = -2; i <= 2; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ARENA.halfWidth * 2 - 12, 0.7, 0.7), roofBeamMat);
    beam.position.set(0, ARENA.height + 1.4, i * 22);
    root.add(beam);
    const beam2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, ARENA.halfLength * 2 - 20), roofBeamMat);
    beam2.position.set(i * 17, ARENA.height + 2.1, 0);
    root.add(beam2);
  }
  const roofEdge = new THREE.Mesh(
    new THREE.BoxGeometry(ARENA.halfWidth * 2 + 10, 1.2, 0.8),
    new THREE.MeshStandardMaterial({ color: '#0c151d', roughness: 0.6, metalness: 0.5, emissive: accentA, emissiveIntensity: 0.12 })
  );
  roofEdge.position.set(0, ARENA.height + 0.6, -ARENA.halfLength - 0.4);
  root.add(roofEdge);
  const roofEdge2 = roofEdge.clone();
  roofEdge2.position.z = ARENA.halfLength + 0.4;
  root.add(roofEdge2);

  // neon trim ribbons at the wall base and top
  const trimGeo = (y: number, h: number, color: THREE.Color) => {
    const g = new THREE.BufferGeometry();
    const positions: number[] = [];
    const indices: number[] = [];
    const pts = path;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      positions.push(p.x, y, p.z, p.x, y + h, p.z);
      if (i < pts.length - 1) {
        const a = i * 2;
        indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 2;
    return mesh;
  };
  const trim = trimGeo(8.05, 0.12, accentA);
  root.add(trim);
  const trim2 = trimGeo(25.6, 0.1, accentB);
  root.add(trim2);

  // sponsor board ring
  const boardsTex = boardTexture(theme);
  const boardMat = new THREE.MeshBasicMaterial({ map: boardsTex, side: THREE.DoubleSide, toneMapped: false, color: '#c9d8e4' });
  const boardPts = perimeter(ARENA.halfWidth - 0.6, ARENA.halfLength - 0.6, 14, 8);
  const boardGeo = new THREE.BufferGeometry();
  const bp: number[] = [];
  const buv: number[] = [];
  const bidx: number[] = [];
  for (let i = 0; i < boardPts.length; i++) {
    const p = boardPts[i];
    bp.push(p.x, 10.2, p.z, p.x, 12.4, p.z);
    buv.push(p.u * 3, 0, p.u * 3, 1);
    if (i < boardPts.length - 1) {
      const a = i * 2;
      bidx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  boardGeo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  boardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2));
  boardGeo.setIndex(bidx);
  const boards = new THREE.Mesh(boardGeo, boardMat);
  root.add(boards);
  void boardGeo;

  // --------------------------------------------------------------- goals
  const goalLights: Record<Team, THREE.PointLight> = {
    blue: new THREE.PointLight(new THREE.Color(theme.accentA), 380, 70, 2),
    orange: new THREE.PointLight(new THREE.Color(theme.accentB), 380, 70, 2),
  };
  goalLights.blue.position.set(0, 5.5, -ARENA.halfLength + 3);
  goalLights.orange.position.set(0, 5.5, ARENA.halfLength - 3);
  root.add(goalLights.blue, goalLights.orange);

  const frameMatA = lightMaterial(theme.accentA, 3.2);
  const frameMatB = lightMaterial(theme.accentB, 3.2);
  const netA = netTexture(theme.accentA);
  const netB = netTexture(theme.accentB);

  for (const side of [-1, 1] as const) {
    const team: Team = side < 0 ? 'blue' : 'orange';
    const color = side < 0 ? accentA : accentB;
    const frameMat = side < 0 ? frameMatA : frameMatB;
    const z = side * ARENA.halfLength;
    const depth = ARENA.goalDepth;
    const gw = ARENA.goalHalfWidth;
    const gh = ARENA.goalHeight;
    const goalGroup = new THREE.Group();

    // posts + crossbar
    for (const x of [-gw, gw]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, gh, 12), frameMat);
      post.position.set(x, gh / 2, z - side * 0.1);
      goalGroup.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, gw * 2, 12), frameMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, gh, z - side * 0.1);
    goalGroup.add(bar);

    // glowing goal line + mouth
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(gw * 2 - 0.3, 0.45),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, toneMapped: false })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.05, z - side * 0.4);
    goalGroup.add(line);
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(gw * 2, depth + 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.04, z + side * (depth * 0.5));
    goalGroup.add(pool);
    const innerGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(gw * 2, gh),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    innerGlow.position.set(0, gh / 2, z + side * (depth - 0.2));
    goalGroup.add(innerGlow);

    // tunnel shell
    const tunnelMat = new THREE.MeshStandardMaterial({
      color: '#060b10',
      roughness: 0.8,
      metalness: 0.4,
      emissive: color,
      emissiveIntensity: 0.06,
      side: THREE.BackSide,
    });
    const tunnel = new THREE.Mesh(new THREE.BoxGeometry(gw * 2 + 0.4, gh + 0.2, depth), tunnelMat);
    tunnel.position.set(0, gh / 2, z + side * (depth / 2));
    goalGroup.add(tunnel);

    // net surfaces
    const netMat = new THREE.MeshBasicMaterial({
      map: side < 0 ? netA : netB,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
      color,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(gw * 2, gh), netMat);
    backNet.position.set(0, gh / 2, z + side * depth);
    if (side > 0) backNet.rotation.y = Math.PI;
    goalGroup.add(backNet);
    for (const x of [-gw, gw]) {
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(depth, gh), netMat);
      sideNet.rotation.y = Math.PI / 2;
      sideNet.position.set(x, gh / 2, z + side * (depth / 2));
      goalGroup.add(sideNet);
    }
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(gw * 2, depth), netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, gh, z + side * (depth / 2));
    goalGroup.add(topNet);

    // beam above the goal
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 12),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    beam.position.set(0, gh + 5, z - side * 1.2);
    goalGroup.add(beam);

    // goal screen
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 3.4),
      new THREE.MeshBasicMaterial({ color: '#04070b', toneMapped: false })
    );
    screen.position.set(0, 16.4, z - side * 1.1);
    if (side > 0) screen.rotation.y = Math.PI;
    goalGroup.add(screen);
    const boardLine = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 0.12),
      new THREE.MeshBasicMaterial({ color, toneMapped: false })
    );
    boardLine.position.set(0, 14.6, z - side * 1.12);
    if (side > 0) boardLine.rotation.y = Math.PI;
    goalGroup.add(boardLine);

    root.add(goalGroup);
    void team;
  }

  // --------------------------------------------------------------- stands
  const standMat = new THREE.MeshStandardMaterial({ color: '#1b2c39', roughness: 0.8, metalness: 0.3 });
  const tierMat = new THREE.MeshStandardMaterial({ color: '#203441', roughness: 0.7, metalness: 0.35 });
  for (const side of [-1, 1]) {
    for (let t = 0; t < 4; t++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(ARENA.halfWidth * 2 + 34, 1.5, 5.4), tierMat);
      tier.position.set(0, 26.6 + t * 2.1, side * (ARENA.halfLength + 2.6 + t * 5.0));
      tier.receiveShadow = true;
      root.add(tier);
      const riser = new THREE.Mesh(new THREE.BoxGeometry(ARENA.halfWidth * 2 + 34, 2.1, 0.5), standMat);
      riser.position.set(0, 26.6 + t * 2.1 + 0.4, side * (ARENA.halfLength + 0.1 + t * 5.0));
      root.add(riser);
    }
    for (let t = 0; t < 4; t++) {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.5, ARENA.halfLength * 2 + 12), tierMat);
      tier.position.set(side * (ARENA.halfWidth + 2.6 + t * 5.0), 26.6 + t * 2.1, 0);
      tier.receiveShadow = true;
      root.add(tier);
      const riser = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.1, ARENA.halfLength * 2 + 12), standMat);
      riser.position.set(side * (ARENA.halfWidth + 0.1 + t * 5.0), 26.6 + t * 2.1 + 0.4, 0);
      root.add(riser);
    }
  }

  // LED ribbon along the top of each wall, so the bowl reads clearly.
  const ribbonMat = new THREE.MeshBasicMaterial({
    color: accentA,
    toneMapped: false,
    transparent: true,
    opacity: 0.62,
  });
  for (const side of [-1, 1]) {
    const long = new THREE.Mesh(new THREE.BoxGeometry(ARENA.halfWidth * 2 + 0.3, 0.16, 0.16), ribbonMat);
    long.position.set(0, ARENA.height - 0.5, side * (ARENA.halfLength + 0.02));
    root.add(long);
    const short = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, ARENA.halfLength * 2 + 0.3), ribbonMat);
    short.position.set(side * (ARENA.halfWidth + 0.02), ARENA.height - 0.5, 0);
    root.add(short);
  }

  // Crowd: instanced blocky silhouettes on the four stands.
  const crowdCount = Math.round((quality === 'low' ? 900 : quality === 'medium' ? 1800 : 2800) * perf);
  const crowd = crowdMesh(crowdCount, theme);
  root.add(crowd);

  // light sticks in the crowd
  const stickGeo = new THREE.BoxGeometry(0.08, 0.34, 0.08);
  const stickMat = new THREE.MeshBasicMaterial({ color: accentA, toneMapped: false });
  const sticks = new THREE.InstancedMesh(stickGeo, stickMat, Math.round(crowdCount * 0.12));
  const dummy = new THREE.Object3D();
  const cCol = new THREE.Color();
  for (let i = 0; i < sticks.count; i++) {
    const side = i % 4;
    const tier = Math.floor(i / 4) % 4;
    const along = (((i * 37) % 100) / 100 - 0.5) * 2;
    if (side < 2) {
      const z = (side === 0 ? 1 : -1) * (ARENA.halfLength + 2.6 + tier * 5.0);
      dummy.position.set(along * (ARENA.halfWidth + 4), 29.2 + tier * 2.1, z - (side === 0 ? 1 : -1) * 1.2);
    } else {
      const x = (side === 2 ? 1 : -1) * (ARENA.halfWidth + 2.6 + tier * 5.0);
      dummy.position.set(x + (side === 2 ? -1.2 : 1.2), 29.2 + tier * 2.1, along * (ARENA.halfLength - 4));
    }
    dummy.rotation.y = 0;
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    sticks.setMatrixAt(i, dummy.matrix);
    sticks.setColorAt(i, cCol.copy(i % 3 === 0 ? accentB : accentA));
  }
  sticks.instanceMatrix.needsUpdate = true;
  if (sticks.instanceColor) sticks.instanceColor.needsUpdate = true;
  root.add(sticks);

  // ------------------------------------------------------------- roof rig
  const trussMat = new THREE.MeshStandardMaterial({ color: '#1b2a36', roughness: 0.5, metalness: 0.8 });
  const lightPanelMat = new THREE.MeshBasicMaterial({ color: '#eaffff', toneMapped: false });
  // Floodlight bars across the roof: they give the upper frame a light source.
  for (let i = 0; i < 6; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(11, 0.35, 1.1), lightPanelMat);
    bar.position.set(-32 + (i % 3) * 32, ARENA.height + 2.9, i < 3 ? -34 : 34);
    root.add(bar);
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 9),
      new THREE.MeshBasicMaterial({
        color: '#dff8ff',
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    halo.position.copy(bar.position);
    halo.position.y -= 4.4;
    root.add(halo);
  }
  const rigs: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const rig = new THREE.Group();
    const px = (i % 2 === 0 ? -1 : 1) * (ARENA.halfWidth - 10);
    const pz = (i < 2 ? -1 : 1) * (ARENA.halfLength - 22);
    rig.position.set(px, ARENA.height - 3.2, pz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 12), trussMat);
    arm.position.z = (pz > 0 ? -1 : 1) * 3;
    rig.add(arm);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.28, 2.2), lightPanelMat);
    panel.position.set(0, -0.55, (pz > 0 ? -1 : 1) * 5);
    panel.rotation.x = (pz > 0 ? -1 : 1) * 0.28;
    rig.add(panel);
    const glow = new THREE.Mesh(
      new THREE.ConeGeometry(7.5, 18, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(theme.sun),
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    glow.position.set(0, -9, (pz > 0 ? -1 : 1) * 5);
    rig.add(glow);
    const hang = new THREE.Mesh(new THREE.BoxGeometry(0.16, 8, 0.16), trussMat);
    hang.position.y = 4;
    rig.add(hang);
    root.add(rig);
    rigs.push(rig);
  }
  const roofRing = new THREE.Mesh(
    new THREE.TorusGeometry(62, 1.0, 4, 40),
    trussMat
  );
  roofRing.rotation.x = Math.PI / 2;
  roofRing.scale.set(1, 1.18, 1);
  roofRing.position.y = ARENA.height + 2.5;
  root.add(roofRing);

  // --------------------------------------------------------------- sky
  const skyGeo = new THREE.SphereGeometry(420, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(theme.sky[0]) },
      bottom: { value: new THREE.Color(theme.sky[1]) },
      glow: { value: new THREE.Color(theme.accentA) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      uniform vec3 top;
      uniform vec3 bottom;
      uniform vec3 glow;
      void main() {
        float h = normalize(vWorld).y;
        float t = smoothstep(-0.08, 0.55, h);
        vec3 col = mix(bottom, top, t);
        float horizon = pow(1.0 - abs(h), 7.0);
        col += glow * horizon * 0.28;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  root.add(sky);

  // stars
  const starCount = quality === 'low' ? 300 : 900;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const y = 0.15 + Math.random() * 0.85;
    const rr = Math.sqrt(1 - y * y);
    starPos[i * 3] = Math.cos(a) * rr * 380;
    starPos[i * 3 + 1] = y * 380;
    starPos[i * 3 + 2] = Math.sin(a) * rr * 380;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: '#cfeaff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.7 })
  );
  root.add(stars);

  // distant city / exterior silhouettes
  const cityMat = new THREE.MeshStandardMaterial({ color: '#050b12', roughness: 0.9, metalness: 0.2 });
  const city: THREE.InstancedMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), cityMat, 90);
  const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.accentA), toneMapped: false });
  const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.3, 0.1), winMat, 160);
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + 0.03;
    const dist = 150 + (i % 7) * 16;
    const h = 40 + ((i * 37) % 120);
    dummy.position.set(Math.cos(a) * dist, h / 2 + 10, Math.sin(a) * dist);
    dummy.rotation.y = a;
    dummy.scale.set(18 + (i % 5) * 8, h, 14 + (i % 3) * 8);
    dummy.updateMatrix();
    city.setMatrixAt(i, dummy.matrix);
  }
  city.instanceMatrix.needsUpdate = true;
  root.add(city);
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    const dist = 146 + (i % 9) * 15;
    dummy.position.set(Math.cos(a) * dist, 24 + ((i * 13) % 100), Math.sin(a) * dist);
    dummy.rotation.y = a;
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    windows.setMatrixAt(i, dummy.matrix);
  }
  windows.instanceMatrix.needsUpdate = true;
  root.add(windows);

  // --------------------------------------------------------------- score screens
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 128;
  const sctx = screenCanvas.getContext('2d')!;
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const scoreScreens: THREE.Mesh[] = [];
  for (const side of [-1, 1] as const) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 3.2),
      new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })
    );
    mesh.position.set(0, 16.4, side * (ARENA.halfLength - 0.9));
    if (side > 0) mesh.rotation.y = Math.PI;
    root.add(mesh);
    scoreScreens.push(mesh);
  }
  let lastScoreKey = '';
  const drawScore = (blue: number, orange: number, clock: string) => {
    const key = `${blue}|${orange}|${clock}`;
    if (key === lastScoreKey) return;
    lastScoreKey = key;
    sctx.fillStyle = '#04080d';
    sctx.fillRect(0, 0, 512, 128);
    sctx.fillStyle = '#0a121a';
    sctx.fillRect(0, 0, 512, 10);
    sctx.fillStyle = '#0a121a';
    sctx.fillRect(0, 118, 512, 10);
    sctx.fillStyle = theme.accentA;
    sctx.fillRect(8, 20, 6, 88);
    sctx.fillStyle = theme.accentB;
    sctx.fillRect(498, 20, 6, 88);
    sctx.font = 'italic 900 64px "Barlow Condensed", sans-serif';
    sctx.textBaseline = 'middle';
    sctx.textAlign = 'left';
    sctx.fillStyle = theme.accentA;
    sctx.fillText(String(blue).padStart(2, '0'), 30, 70);
    sctx.fillStyle = theme.accentB;
    sctx.textAlign = 'right';
    sctx.fillText(String(orange).padStart(2, '0'), 482, 70);
    sctx.fillStyle = '#e9f4ff';
    sctx.textAlign = 'center';
    sctx.font = '700 52px "JetBrains Mono", monospace';
    sctx.fillText(clock, 256, 70);
    sctx.font = '700 16px "Chakra Petch", sans-serif';
    sctx.fillStyle = '#8ea6b8';
    sctx.fillText('PHONK LEAGUE', 256, 110);
    screenTex.needsUpdate = true;
  };
  drawScore(0, 0, '5:00');

  let flashTimer = 0;
  let flashTeam: Team | null = null;
  let flashPower = 0;

  return {
    root,
    goalLights,
    setScore(blue, orange, clock) {
      drawScore(blue, orange, clock);
    },
    setGoalFlash(team, intensity) {
      flashTeam = team;
      flashPower = intensity;
      if (team) flashTimer = Math.max(flashTimer, 0.1);
    },
    update(time, dt, focus) {
      flashTimer = Math.max(0, flashTimer - dt);
      const pulse = 1 + Math.sin(time * 2.4) * 0.08;
      goalLights.blue.intensity = (flashTeam === 'blue' ? 1500 * flashPower : 380) * pulse;
      goalLights.orange.intensity = (flashTeam === 'orange' ? 1500 * flashPower : 380) * pulse;
      (trim.material as THREE.MeshBasicMaterial).color.copy(accentA).offsetHSL(0, 0, Math.sin(time * 1.7) * 0.08);
      (sticks.material as THREE.MeshBasicMaterial).color.copy(accentA);
      void focus;
    },
    dispose() {
      fieldTex.dispose();
      panelMat.map?.dispose();
      panelMat.dispose();
      boardMat.map?.dispose();
      boardMat.dispose();
      netA.dispose();
      netB.dispose();
      screenTex.dispose();
      skyMat.dispose();
      floorMat.dispose();
      root.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => m.dispose());
        }
      });
    },
  };
}
