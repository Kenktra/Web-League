import * as THREE from 'three';
import type { CarConfig, CarModelId, CarState, QualityTier } from '../game/types';
import { CAR } from '../game/config';
import { createCarbonTexture, createGlowTexture, lightMaterial } from './materials';

/** A car body station: z, half width, floor y, belt y, top y, top half-width. */
type Station = [number, number, number, number, number, number];

interface Profile {
  stations: Station[];
  cabin: [number, number];
  wing: 'duck' | 'swan' | 'none' | 'big';
  splitter: number;
  wheelZ: [number, number];
  exhaust: number;
  glassColor: string;
}

const PROFILES: Record<CarModelId, Profile> = {
  vortex: {
    stations: [
      [-1.95, 0.58, 0.26, 0.44, 0.56, 0.3],
      [-1.78, 0.82, 0.2, 0.54, 0.66, 0.58],
      [-1.45, 0.93, 0.17, 0.6, 0.74, 0.72],
      [-1.0, 0.97, 0.16, 0.62, 0.82, 0.78],
      [-0.45, 0.95, 0.15, 0.64, 1.04, 0.62],
      [0.1, 0.93, 0.15, 0.64, 1.16, 0.52],
      [0.62, 0.92, 0.16, 0.62, 1.08, 0.52],
      [1.02, 0.92, 0.17, 0.6, 0.84, 0.66],
      [1.42, 0.92, 0.18, 0.56, 0.7, 0.72],
      [1.72, 0.82, 0.2, 0.5, 0.6, 0.62],
      [1.9, 0.62, 0.24, 0.42, 0.5, 0.4],
      [1.96, 0.36, 0.28, 0.36, 0.4, 0.2],
    ],
    cabin: [-0.78, 1.0],
    wing: 'duck',
    splitter: 0.32,
    wheelZ: [1.28, -1.3],
    exhaust: 0.78,
    glassColor: '#071019',
  },
  specter: {
    stations: [
      [-1.95, 0.5, 0.3, 0.48, 0.6, 0.24],
      [-1.8, 0.78, 0.22, 0.56, 0.7, 0.56],
      [-1.5, 0.9, 0.18, 0.6, 0.78, 0.7],
      [-0.95, 0.98, 0.16, 0.62, 0.86, 0.8],
      [-0.4, 0.97, 0.15, 0.66, 1.02, 0.7],
      [0.15, 0.95, 0.15, 0.66, 1.1, 0.6],
      [0.7, 0.93, 0.16, 0.62, 1.02, 0.6],
      [1.15, 0.94, 0.18, 0.58, 0.78, 0.74],
      [1.55, 0.9, 0.2, 0.52, 0.66, 0.7],
      [1.82, 0.74, 0.22, 0.46, 0.56, 0.5],
      [1.94, 0.46, 0.26, 0.38, 0.44, 0.24],
    ],
    cabin: [-0.72, 1.05],
    wing: 'swan',
    splitter: 0.34,
    wheelZ: [1.3, -1.32],
    exhaust: 0.74,
    glassColor: '#0a0710',
  },
  titan: {
    stations: [
      [-1.96, 0.66, 0.3, 0.66, 0.9, 0.4],
      [-1.82, 0.9, 0.24, 0.72, 0.96, 0.72],
      [-1.5, 1.0, 0.2, 0.78, 1.0, 0.84],
      [-0.95, 1.04, 0.18, 0.8, 1.02, 0.9],
      [-0.3, 1.02, 0.18, 0.82, 1.28, 0.7],
      [0.3, 1.0, 0.18, 0.82, 1.36, 0.62],
      [0.85, 0.99, 0.2, 0.8, 1.28, 0.62],
      [1.28, 1.0, 0.21, 0.76, 1.0, 0.82],
      [1.62, 0.96, 0.24, 0.7, 0.92, 0.8],
      [1.85, 0.8, 0.28, 0.6, 0.78, 0.6],
      [1.96, 0.5, 0.32, 0.5, 0.62, 0.3],
    ],
    cabin: [-0.55, 1.1],
    wing: 'none',
    splitter: 0.3,
    wheelZ: [1.32, -1.34],
    exhaust: 0.86,
    glassColor: '#0b0a08',
  },
  nova: {
    stations: [
      [-1.94, 0.52, 0.28, 0.56, 0.74, 0.28],
      [-1.78, 0.8, 0.2, 0.62, 0.86, 0.6],
      [-1.42, 0.95, 0.17, 0.66, 0.92, 0.78],
      [-0.95, 1.0, 0.16, 0.68, 0.96, 0.86],
      [-0.35, 0.98, 0.15, 0.7, 1.12, 0.66],
      [0.2, 0.95, 0.15, 0.7, 1.2, 0.54],
      [0.78, 0.94, 0.16, 0.66, 1.12, 0.56],
      [1.22, 0.94, 0.18, 0.62, 0.9, 0.72],
      [1.58, 0.9, 0.2, 0.56, 0.74, 0.68],
      [1.84, 0.72, 0.24, 0.48, 0.6, 0.46],
      [1.96, 0.4, 0.28, 0.4, 0.46, 0.22],
    ],
    cabin: [-0.68, 1.08],
    wing: 'big',
    splitter: 0.36,
    wheelZ: [1.3, -1.32],
    exhaust: 0.8,
    glassColor: '#071218',
  },
};

const RING_SAMPLES = 4; // Catmull-Rom samples per control segment
const HALF_POINTS = 8;

function catmull(p0: THREE.Vector2, p1: THREE.Vector2, p2: THREE.Vector2, p3: THREE.Vector2, t: number, out: THREE.Vector2) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
  const y =
    0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
  return out.set(x, y);
}

function buildRing(station: Station): THREE.Vector2[] {
  const [, w, y0, yb, yt, tw] = station;
  const mid = y0 + (yb - y0) * 0.55;
  const controls: THREE.Vector2[] = [
    new THREE.Vector2(0, y0),
    new THREE.Vector2(w * 0.55, y0 + 0.01),
    new THREE.Vector2(w * 0.88, y0 + 0.09),
    new THREE.Vector2(w, mid),
    new THREE.Vector2(w * 0.995, yb),
    new THREE.Vector2(w * 0.92, yb + (yt - yb) * 0.38),
    new THREE.Vector2(tw, yt - 0.035),
    new THREE.Vector2(Math.max(0.02, tw * 0.45), yt - 0.005),
    new THREE.Vector2(0, yt),
  ];
  // right side bottom->top, then mirror top->bottom for a closed loop
  const loop: THREE.Vector2[] = [...controls];
  for (let i = controls.length - 2; i >= 0; i--) {
    loop.push(new THREE.Vector2(-controls[i].x, controls[i].y));
  }
  loop.push(controls[0].clone()); // close
  const ring: THREE.Vector2[] = [];
  for (let i = 0; i < loop.length - 1; i++) {
    const p0 = loop[(i - 1 + loop.length) % loop.length];
    const p1 = loop[i];
    const p2 = loop[i + 1];
    const p3 = loop[(i + 2) % loop.length];
    for (let s = 0; s < RING_SAMPLES; s++) {
      const v = new THREE.Vector2();
      catmull(p0, p1, p2, p3, s / RING_SAMPLES, v);
      ring.push(v);
    }
  }
  return ring;
}

/** Continuous lofted hull with material groups for paint, glass, carbon and livery. */
function buildHull(profile: Profile): THREE.BufferGeometry {
  const rings: THREE.Vector2[][] = profile.stations.map(buildRing);
  const ringLen = rings[0].length;
  const stations = profile.stations.length;
  const positions: number[] = [];
  const indices: Record<number, number[]> = { 0: [], 1: [], 2: [], 3: [] };

  for (let s = 0; s < stations; s++) {
    const z = profile.stations[s][0];
    for (const p of rings[s]) positions.push(p.x, p.y, z);
  }

  const [cabinStart, cabinEnd] = profile.cabin;
  const stationOf = (i: number) => profile.stations[i];

  for (let s = 0; s < stations - 1; s++) {
    const a = stationOf(s);
    const b = stationOf(s + 1);
    for (let j = 0; j < ringLen; j++) {
      const j2 = (j + 1) % ringLen;
      const i0 = s * ringLen + j;
      const i1 = s * ringLen + j2;
      const i2 = (s + 1) * ringLen + j2;
      const i3 = (s + 1) * ringLen + j;
      const yAvg = (rings[s][j].y + rings[s][j2].y + rings[s + 1][j2].y + rings[s + 1][j].y) * 0.25;
      const xAvg = Math.abs(rings[s][j].x + rings[s][j2].x + rings[s + 1][j2].x + rings[s + 1][j].x) * 0.25;
      const zAvg = (a[0] + b[0]) * 0.5;
      const belt = (a[3] + b[3]) * 0.5;
      const top = (a[4] + b[4]) * 0.5;
      const floor = (a[2] + b[2]) * 0.5;
      let mat = 0;
      if (zAvg > cabinStart && zAvg < cabinEnd && yAvg > belt + 0.05 && yAvg < top - 0.11) {
        mat = 3; // glass
      } else if (yAvg < floor + 0.14) {
        mat = 2; // underbody carbon
      } else if (yAvg > belt + 0.02 && xAvg < 0.26 && (zAvg < cabinStart - 0.05 || zAvg > cabinEnd + 0.05)) {
        mat = 1; // livery stripe over hood / deck
      }
      indices[mat].push(i0, i1, i2, i0, i2, i3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

  // Nose + tail caps
  const capStart = positions.length / 3;
  const firstZ = profile.stations[0][0];
  const lastZ = profile.stations[stations - 1][0];
  const firstRing = rings[0];
  const lastRing = rings[stations - 1];
  let cy0 = 0;
  let cy1 = 0;
  for (const p of firstRing) cy0 += p.y;
  for (const p of lastRing) cy1 += p.y;
  positions.push(0, cy0 / ringLen, firstZ, 0, cy1 / ringLen, lastZ);
  for (let j = 0; j < ringLen; j++) {
    const j2 = (j + 1) % ringLen;
    indices[0].push(capStart, j, j2);
    const base = (stations - 1) * ringLen;
    indices[0].push(capStart + 1, base + j2, base + j);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  // index groups in material order
  const all: number[] = [];
  let offset = 0;
  const groups: Array<[number, number]> = [];
  for (let m = 0; m < 4; m++) {
    const list = indices[m];
    groups.push([offset, list.length]);
    for (const idx of list) all.push(idx);
    offset += list.length;
  }
  geometry.setIndex(all);
  groups.forEach(([start, count], m) => {
    if (count > 0) geometry.addGroup(start, count, m);
  });
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function makeWheel(radius: number, width: number, rimColor: string, accent: string, segments: number): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: '#0a0c10', roughness: 0.92, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, roughness: 0.22, metalness: 0.95 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0c1014', roughness: 0.55, metalness: 0.7 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#080a0e',
    emissive: new THREE.Color(accent),
    emissiveIntensity: 2.2,
    roughness: 0.3,
    toneMapped: false,
  });

  const halfW = width * 0.5;
  const profile = [
    new THREE.Vector2(radius * 0.62, -halfW),
    new THREE.Vector2(radius * 0.9, -halfW * 0.96),
    new THREE.Vector2(radius * 0.99, -halfW * 0.7),
    new THREE.Vector2(radius, -halfW * 0.2),
    new THREE.Vector2(radius, halfW * 0.2),
    new THREE.Vector2(radius * 0.99, halfW * 0.7),
    new THREE.Vector2(radius * 0.9, halfW * 0.96),
    new THREE.Vector2(radius * 0.62, halfW),
  ];
  const tireGeo = new THREE.LatheGeometry(profile, segments);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  g.add(tire);

  // Rim barrel + face
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.63, radius * 0.63, width * 0.72, segments), rimMat);
  barrel.rotation.z = Math.PI / 2;
  barrel.castShadow = true;
  g.add(barrel);

  const faceZ = halfW * 0.78;
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width * 0.1, radius * 0.5, radius * 0.17), rimMat);
    spoke.position.set(faceZ * 0.55, 0, 0);
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    spoke.position.y = Math.cos((i / 5) * Math.PI * 2) * radius * 0.28;
    spoke.position.z = Math.sin((i / 5) * Math.PI * 2) * radius * 0.28;
    spoke.rotation.x = (i / 5) * Math.PI * 2 + Math.PI / 2;
    spoke.scale.set(1, 1, 1);
    g.add(spoke);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.2, width * 0.78, 16), darkMat);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.66, radius * 0.022, 6, 28), accentMat);
  ring.rotation.y = Math.PI / 2;
  ring.position.x = halfW * 0.8;
  g.add(ring);

  // brake disc + caliper
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, 0.03, 20), darkMat);
  disc.rotation.z = Math.PI / 2;
  disc.position.x = -halfW * 0.1;
  g.add(disc);
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.2, radius * 0.32, radius * 0.16), accentMat);
  caliper.position.set(-halfW * 0.1, radius * 0.52, 0.02);
  g.add(caliper);

  return g;
}

export interface CarVisual {
  root: THREE.Group;
  chassis: THREE.Group;
  boostEmitters: THREE.Object3D[];
  setConfig(config: CarConfig): void;
  update(state: CarState, boostOn: boolean, time: number, dt: number): void;
  dispose(): void;
}

export function createCarVisual(config: CarConfig, quality: QualityTier): CarVisual {
  const profile = PROFILES[config.model];
  const low = quality === 'low';
  const segments = low ? 8 : quality === 'medium' ? 12 : 18;

  const root = new THREE.Group();
  const chassis = new THREE.Group();
  chassis.position.y = -CAR.rideHeight;
  root.add(chassis);

  const carbonTex = createCarbonTexture();
  const paint = new THREE.MeshPhysicalMaterial({
    color: config.primary,
    metalness: config.finish === 'matte' ? 0.25 : 0.65,
    roughness: config.finish === 'gloss' ? 0.18 : config.finish === 'metal' ? 0.3 : 0.62,
    clearcoat: config.finish === 'matte' ? 0.15 : 1,
    clearcoatRoughness: config.finish === 'gloss' ? 0.04 : 0.25,
    envMapIntensity: 1.35,
  });
  const livery = new THREE.MeshPhysicalMaterial({
    color: config.accent,
    metalness: 0.55,
    roughness: 0.26,
    clearcoat: 0.8,
    envMapIntensity: 1.1,
  });
  const carbon = new THREE.MeshStandardMaterial({
    color: '#1a2029',
    map: carbonTex,
    metalness: 0.6,
    roughness: 0.45,
    envMapIntensity: 0.9,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: profile.glassColor,
    metalness: 0.85,
    roughness: 0.06,
    clearcoat: 1,
    transparent: true,
    opacity: 0.92,
    envMapIntensity: 1.9,
    side: THREE.DoubleSide,
  });

  const hull = new THREE.Mesh(buildHull(profile), [paint, livery, carbon, glass]);
  hull.castShadow = true;
  hull.receiveShadow = true;
  chassis.add(hull);

  const accents: THREE.Mesh[] = [];
  const addAccent = (geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], rot?: [number, number, number]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    m.castShadow = true;
    chassis.add(m);
    accents.push(m);
    return m;
  };

  const blackTrim = new THREE.MeshStandardMaterial({ color: '#070a0d', roughness: 0.6, metalness: 0.4 });
  const metal = new THREE.MeshStandardMaterial({ color: '#9aa7b4', roughness: 0.28, metalness: 1 });
  const headlight = lightMaterial('#dff6ff', 5);
  const taillight = lightMaterial(config.accent, 4.2);

  const rearZ = profile.stations[0][0];
  const frontZ = profile.stations[profile.stations.length - 1][0];

  // Splitter + side skirts + diffuser
  addAccent(new THREE.BoxGeometry(1.62, 0.05, profile.splitter), carbon, [0, 0.2, frontZ - 0.16], [0.06, 0, 0]);
  addAccent(new THREE.BoxGeometry(0.1, 0.08, 2.1), carbon, [-0.96, 0.24, 0], [0, 0, 0.03]);
  addAccent(new THREE.BoxGeometry(0.1, 0.08, 2.1), carbon, [0.96, 0.24, 0], [0, 0, -0.03]);
  for (let i = 0; i < 5; i++) {
    addAccent(new THREE.BoxGeometry(0.06, 0.12, 0.34), carbon, [-0.5 + i * 0.25, 0.24, rearZ + 0.18], [0.35, 0, 0]);
  }
  addAccent(new THREE.BoxGeometry(1.5, 0.16, 0.22), blackTrim, [0, 0.3, rearZ + 0.06]);

  // Wing
  if (profile.wing !== 'none') {
    const isBig = profile.wing === 'big';
    const isSwan = profile.wing === 'swan';
    const wingY = isBig ? 1.38 : isSwan ? 1.24 : 0.94;
    const wingZ = rearZ + 0.34;
    addAccent(new THREE.BoxGeometry(1.66, 0.055, 0.42), carbon, [0, wingY, wingZ], [-0.16, 0, 0]);
    addAccent(new THREE.BoxGeometry(0.05, 0.24, 0.44), livery, [-0.83, wingY - 0.02, wingZ], [-0.16, 0, 0]);
    addAccent(new THREE.BoxGeometry(0.05, 0.24, 0.44), livery, [0.83, wingY - 0.02, wingZ], [-0.16, 0, 0]);
    if (isSwan) {
      addAccent(new THREE.BoxGeometry(0.07, 0.44, 0.1), metal, [-0.42, wingY - 0.24, wingZ - 0.02]);
      addAccent(new THREE.BoxGeometry(0.07, 0.44, 0.1), metal, [0.42, wingY - 0.24, wingZ - 0.02]);
    } else {
      addAccent(new THREE.BoxGeometry(0.09, 0.34, 0.16), carbon, [-0.5, wingY - 0.17, wingZ - 0.02]);
      addAccent(new THREE.BoxGeometry(0.09, 0.34, 0.16), carbon, [0.5, wingY - 0.17, wingZ - 0.02]);
    }
  }

  // Headlights: angled strips on both front corners
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.1), headlight);
    lamp.position.set(side * 0.62, 0.56, frontZ - 0.2);
    lamp.rotation.y = side * 0.35;
    chassis.add(lamp);
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.06), headlight);
    drl.position.set(side * 0.78, 0.43, frontZ - 0.16);
    drl.rotation.z = side * -0.22;
    chassis.add(drl);
  }
  // Tail light bar
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.075, 0.07), taillight);
  tail.position.set(0, 0.84, rearZ + 0.02);
  chassis.add(tail);
  const tailHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.7),
    new THREE.MeshBasicMaterial({
      map: createGlowTexture('rgba(255,255,255,0.8)', 'rgba(0,0,0,0)'),
      color: new THREE.Color(config.accent),
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  tailHalo.position.set(0, 0.84, rearZ - 0.06);
  tailHalo.rotation.y = Math.PI;
  chassis.add(tailHalo);

  // Mirrors
  for (const side of [-1, 1]) {
    addAccent(new THREE.BoxGeometry(0.05, 0.03, 0.16), blackTrim, [side * 0.82, 0.76, 0.62], [0, 0, side * 0.2]);
    addAccent(new THREE.BoxGeometry(0.16, 0.08, 0.1), livery, [side * 0.94, 0.78, 0.6], [0, 0, side * 0.2]);
    // intake
    addAccent(new THREE.BoxGeometry(0.06, 0.16, 0.42), blackTrim, [side * 0.9, 0.56, 0.05], [0, 0, side * 0.12]);
  }

  // Boost nozzles
  const emitters: THREE.Object3D[] = [];
  const flameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(config.boost),
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flames: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.16, 0.26, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: '#aab6c2', metalness: 1, roughness: 0.25 })
    );
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 0.42, profile.exhaust, rearZ + 0.1);
    chassis.add(nozzle);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.115, 14), new THREE.MeshBasicMaterial({ color: config.boost, toneMapped: false }));
    inner.position.set(side * 0.42, profile.exhaust, rearZ - 0.02);
    inner.rotation.y = Math.PI;
    chassis.add(inner);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.1, 10, 1, true), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * 0.42, profile.exhaust, rearZ - 0.5);
    flame.visible = false;
    chassis.add(flame);
    flames.push(flame);
    const emitter = new THREE.Object3D();
    emitter.position.set(side * 0.42, profile.exhaust, rearZ - 0.16);
    chassis.add(emitter);
    emitters.push(emitter);
  }

  // Underglow
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(1.9, 32),
    new THREE.MeshBasicMaterial({
      map: createGlowTexture('rgba(255,255,255,0.75)', 'rgba(0,0,0,0)'),
      color: new THREE.Color(config.accent),
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -CAR.rideHeight + 0.045;
  root.add(glow);

  // Wheels
  const wheelPivots: THREE.Group[] = [];
  const wheelGeoGroups: THREE.Group[] = [];
  const wheelRadius = 0.46;
  const wheelWidth = 0.34;
  const xWheel = 0.9;
  for (let i = 0; i < 4; i++) {
    const front = i < 2;
    const side = i % 2 === 0 ? -1 : 1;
    const pivot = new THREE.Group();
    pivot.position.set(side * xWheel, -CAR.rideHeight + wheelRadius, front ? profile.wheelZ[0] : profile.wheelZ[1]);
    const spin = makeWheel(wheelRadius, wheelWidth, config.wheel, config.accent, segments);
    pivot.add(spin);
    root.add(pivot);
    if (front) wheelPivots.push(pivot);
    wheelGeoGroups.push(spin);
    // fender flare
    const flare = new THREE.Mesh(
      new THREE.TorusGeometry(wheelRadius + 0.07, 0.045, 6, 20, Math.PI),
      blackTrim
    );
    flare.rotation.y = Math.PI / 2;
    flare.position.set(side * (xWheel + 0.02), -CAR.rideHeight + wheelRadius, front ? profile.wheelZ[0] : profile.wheelZ[1]);
    root.add(flare);
  }

  const flameColor = new THREE.Color(config.boost);
  let wheelSpinValue = 0;
  let steerVisual = 0;
  let glowBase = 0.45;

  return {
    root,
    chassis,
    boostEmitters: emitters,
    setConfig(cfg: CarConfig) {
      paint.color.set(cfg.primary);
      paint.metalness = cfg.finish === 'matte' ? 0.25 : 0.65;
      paint.roughness = cfg.finish === 'gloss' ? 0.18 : cfg.finish === 'metal' ? 0.3 : 0.62;
      livery.color.set(cfg.accent);
      taillight.emissive.set(cfg.accent);
      flameMat.color.set(cfg.boost);
      flameColor.set(cfg.boost);
      glow.material.color.set(cfg.accent);
      (tailHalo.material as THREE.MeshBasicMaterial).color.set(cfg.accent);
    },
    update(state: CarState, boostOn: boolean, time: number, dt: number) {
      wheelSpinValue += (state.wheelSpin - wheelSpinValue) * Math.min(1, 24 * dt);
      steerVisual += (state.steerVisual - steerVisual) * Math.min(1, 12 * dt);
      for (let i = 0; i < wheelGeoGroups.length; i++) {
        wheelGeoGroups[i].rotation.x = -wheelSpinValue;
      }
      for (const p of wheelPivots) p.rotation.y = -steerVisual * 0.5;

      const compression = Math.max(0, Math.min(1, state.suspension));
      const bob = Math.sin(time * 11) * 0.004 * (state.speed / 30);
      chassis.position.y = -CAR.rideHeight - compression * 0.085 + bob;
      chassis.rotation.z = -steerVisual * 0.045 * Math.min(1, state.speed / 18);
      chassis.rotation.x = THREE.MathUtils.clamp((state.onGround ? 0 : 0.03) + compression * 0.04, -0.1, 0.1);

      const targetGlow = boostOn ? 1.5 : 0.42;
      glowBase += (targetGlow - glowBase) * Math.min(1, 8 * dt);
      (glow.material as THREE.MeshBasicMaterial).opacity = glowBase * (state.onGround ? 0.55 : 0.3);

      for (const f of flames) {
        f.visible = boostOn;
        if (boostOn) {
          const s = 0.8 + Math.sin(time * 42 + f.position.x * 10) * 0.12 + Math.random() * 0.1;
          f.scale.set(s, 1.1 * s, s);
        }
      }
      flameMat.color.copy(flameColor).offsetHSL(0, 0, Math.sin(time * 20) * 0.04);
    },
    dispose() {
      carbonTex.dispose();
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => m.dispose());
        }
      });
    },
  };
}
