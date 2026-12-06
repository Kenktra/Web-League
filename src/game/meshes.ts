import * as THREE from 'three';
import {
  ARENA_HALF_L,
  ARENA_HALF_W,
  ARENA_HEIGHT,
  BALL_RADIUS,
  CAR_HALF_H,
  CAR_HALF_L,
  CAR_HALF_W,
  CORNER_CHAMFER,
  GOAL_DEPTH,
  GOAL_HALF_W,
  GOAL_HEIGHT,
} from './physics';
import { ArenaThemeConfig, BoostPad, GarageConfig } from '../types/game';

export interface CarRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheels: THREE.Group[]; // [FL, FR, RL, RR]
  boostFlameLeft: THREE.Group;
  boostFlameRight: THREE.Group;
  supersonicTrailLeft: THREE.Mesh;
  supersonicTrailRight: THREE.Mesh;
  hitboxWireframe: THREE.LineSegments;
  contactShadow: THREE.Mesh;
}

export interface GoalExplosionRig {
  group: THREE.Group;
  coreSphere: THREE.Mesh;
  shockRing: THREE.Mesh;
}

export interface BallRig {
  root: THREE.Group;
  mesh: THREE.Mesh;
  equatorRing: THREE.Mesh;
  groundIndicator: THREE.Group;
  outerRing: THREE.Mesh;
  innerDisc: THREE.Mesh;
}

export interface BoostPadsRig {
  group: THREE.Group;
  padMeshes: Map<number, { base: THREE.Mesh; orb: THREE.Group }>;
}

// Create Utopia Colosseum mowed grass pitch texture with white penalty arcs & markings
function createColosseumPitchTexture(
  theme: ArenaThemeConfig,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;

  // Base lush stadium emerald grass
  ctx.fillStyle = '#1d6835';
  ctx.fillRect(0, 0, 2048, 2048);

  // Alternating horizontal mowed turf stripes (along Z length)
  const stripeCount = 24;
  const stripeH = 2048 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255, 255, 255, 0.045)' : 'rgba(0, 0, 0, 0.065)';
    ctx.fillRect(0, i * stripeH, 2048, stripeH);
  }

  // Subtle longitudinal cross-mowed bands
  const colCount = 16;
  const colW = 2048 / colCount;
  for (let j = 0; j < colCount; j++) {
    ctx.fillStyle =
      j % 2 === 0 ? 'rgba(255, 255, 255, 0.018)' : 'rgba(0, 0, 0, 0.025)';
    ctx.fillRect(j * colW, 0, colW, 2048);
  }

  // Organic grass blade micro-texture grain (deterministic pseudo-random)
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 18000; i++) {
    const gx = rand() * 2048;
    const gy = rand() * 2048;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(74, 222, 128, 0.12)' : 'rgba(15, 45, 22, 0.14)';
    ctx.fillRect(gx, gy, 3, 5);
  }

  // Crisp White Painted Stadium Pitch Markings
  ctx.strokeStyle = '#f8fafc';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Outer Touchline & Goal-Line Perimeter Box
  ctx.lineWidth = 14;
  ctx.strokeRect(44, 34, 2048 - 88, 2048 - 68);

  // 2. Center Midfield Line (z = 0 -> y = 1024)
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(44, 1024);
  ctx.lineTo(2048 - 44, 1024);
  ctx.stroke();

  // 3. Center Circle & Glowing Cyan Kickoff Ring
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(1024, 1024, 256, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(1024, 1024, 240, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(1024, 1024, 88, 0, Math.PI * 2);
  ctx.stroke();

  // 4. Blue Penalty Box (-Z, top of texture) & Kickoff Penalty Arc passing right through z = -32 (y = 478)!
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 16;
  ctx.strokeRect(512, 34, 1024, 310);

  // Bold white Penalty Arc at y = 478 (where the player car spawns at z = -32!)
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(1024, 238, 240, 0.16 * Math.PI, 0.84 * Math.PI);
  ctx.stroke();

  // 5. Orange Penalty Box (+Z, bottom of texture) & Penalty Arc at z = +32
  ctx.lineWidth = 16;
  ctx.strokeRect(512, 2048 - 344, 1024, 310);

  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(1024, 2048 - 238, 240, 1.16 * Math.PI, 1.84 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// Create Illuminated LED Perimeter Ribbon Banner ("PHONK LEAGUE") with Blue or Orange Chevrons
function createLedRibbonTexture(
  isOrange: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Dark LED matrix background
  ctx.fillStyle = '#090e1a';
  ctx.fillRect(0, 0, 1024, 128);

  const primary = isOrange ? '#f97316' : '#0ea5e9';
  const bright = isOrange ? '#fde047' : '#7dd3fc';

  // Top & bottom glowing LED border rails
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 116, 1024, 12);

  // Draw 2 repeating banner segments per tile
  for (let seg = 0; seg < 2; seg++) {
    const ox = seg * 512;

    // 3 glowing chevrons >>>
    for (let c = 0; c < 3; c++) {
      const cx = ox + 34 + c * 28;
      ctx.fillStyle = c === 2 ? bright : primary;
      ctx.beginPath();
      ctx.moveTo(cx, 32);
      ctx.lineTo(cx + 22, 64);
      ctx.lineTo(cx, 96);
      ctx.lineTo(cx + 12, 96);
      ctx.lineTo(cx + 34, 64);
      ctx.lineTo(cx + 12, 32);
      ctx.closePath();
      ctx.fill();
    }

    // Bold "PHONK LEAGUE" LED typography
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 900 40px "Barlow Condensed", sans-serif';
    ctx.fillText('PHONK LEAGUE', ox + 148, 78);

    // Accent badge emblem on right of segment
    ctx.strokeStyle = bright;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(ox + 455, 64, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(ox + 455, 64, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// Create Roman Colosseum Sandstone Ashlar Masonry Texture
function createSandstoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cbb088';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 4;
  const rowH = 512 / rows;
  const colW = 512 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const shade = ((r * 7 + c * 13) % 5) * 4 - 8;
      ctx.fillStyle = `rgb(${203 + shade}, ${176 + shade}, ${136 + shade})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);
    }
  }

  ctx.strokeStyle = '#9c825d';
  ctx.lineWidth = 3;
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * rowH);
    ctx.lineTo(512, r * rowH);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// Create Hexagonal Upper Cage Glass Pattern Texture
function createHexCageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 2;

  const r = 32;
  const w = r * Math.sqrt(3);
  const h = r * 1.5;
  for (let row = -1; row < 512 / h + 2; row++) {
    for (let col = -1; col < 512 / w + 2; col++) {
      const cx = col * w + (row % 2 === 0 ? 0 : w * 0.5);
      const cy = row * h;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// Create futuristic quantum-core soccer ball texture
function createFuturisticBallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Brushed titanium shell
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.5, '#cbd5e1');
  grad.addColorStop(1, '#f8fafc');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // glowing cyan circuit traces
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  for (let y = 32; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Dark carbon hexagonal armor plates with cyan/blue borders
  const spacing = 128;
  for (let y = 0; y <= 512; y += spacing) {
    for (let x = 0; x <= 512; x += spacing) {
      const offset = (y / spacing) % 2 === 0 ? 0 : spacing / 2;
      const cx = x + offset;
      const cy = y;

      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k;
        const px = cx + 38 * Math.cos(ang);
        const py = cy + 38 * Math.sin(ang);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner glowing node
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildArenaGroup(
  theme: ArenaThemeConfig,
  maxAnisotropy = 4
): THREE.Group {
  const group = new THREE.Group();
  const W = ARENA_HALF_W * 2;
  const L = ARENA_HALF_L * 2;
  const H = ARENA_HEIGHT;

  // 1. Main Utopia Colosseum Mowed Grass Pitch Floor
  const pitchTex = createColosseumPitchTexture(theme, maxAnisotropy);
  const floorGeo = new THREE.PlaneGeometry(W, L);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pitchTex,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Outer Stadium Grounds Grass Apron
  const apronGeo = new THREE.PlaneGeometry(W + 220, L + 220);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x1e562b,
    roughness: 0.9,
    metalness: 0.02,
  });
  const apronMesh = new THREE.Mesh(apronGeo, apronMat);
  apronMesh.rotation.x = -Math.PI / 2;
  apronMesh.position.y = -0.06;
  group.add(apronMesh);

  // 1b. 3D Instanced Grass Tufts across the turf (2,600 instances in 1 draw call — matches reference screenshot!)
  const bladeGeo = new THREE.BufferGeometry();
  // 3 angled grass blades per tuft
  const bladePositions = new Float32Array([
    // Blade 1 (center tall)
    -0.07, 0.0, 0.0,
     0.07, 0.0, 0.0,
     0.0,  0.42, 0.05,
    // Blade 2 (left flair)
    -0.14, 0.0, -0.04,
    -0.02, 0.0,  0.04,
    -0.19, 0.34, 0.08,
    // Blade 3 (right flair)
     0.02, 0.0, -0.04,
     0.14, 0.0,  0.04,
     0.19, 0.35, -0.06,
  ]);
  bladeGeo.setAttribute('position', new THREE.BufferAttribute(bladePositions, 3));
  bladeGeo.computeVertexNormals();

  const grassMat = new THREE.MeshLambertMaterial({
    color: 0x3ea851,
    side: THREE.DoubleSide,
  });
  const GRASS_COUNT = 2600;
  const grassInstanced = new THREE.InstancedMesh(bladeGeo, grassMat, GRASS_COUNT);
  const _gDummy = new THREE.Object3D();
  const _gColor = new THREE.Color();
  let gSeed = 4242;
  const gRand = () => {
    gSeed = (gSeed * 16807) % 2147483647;
    return (gSeed - 1) / 2147483646;
  };

  for (let i = 0; i < GRASS_COUNT; i++) {
    // Concentrate 40% of tufts in the kickoff/foreground camera corridor so the foreground looks super lush
    let gx: number;
    let gz: number;
    if (i < 1050) {
      gx = (gRand() - 0.5) * 34;
      gz = -46 + gRand() * 34;
    } else {
      gx = (gRand() - 0.5) * (W - 3.5);
      gz = (gRand() - 0.5) * (L - 3.5);
    }
    _gDummy.position.set(gx, 0.01, gz);
    _gDummy.rotation.set(0, gRand() * Math.PI * 2, 0);
    const s = 0.75 + gRand() * 0.65;
    _gDummy.scale.set(s, s * (0.85 + gRand() * 0.4), s);
    _gDummy.updateMatrix();
    grassInstanced.setMatrixAt(i, _gDummy.matrix);

    const greenShade = 0.22 + gRand() * 0.12;
    _gColor.setRGB(greenShade * 0.68, 0.55 + gRand() * 0.22, greenShade * 0.75);
    grassInstanced.setColorAt(i, _gColor);
  }
  grassInstanced.instanceMatrix.needsUpdate = true;
  if (grassInstanced.instanceColor) grassInstanced.instanceColor.needsUpdate = true;
  group.add(grassInstanced);

  // 2. Lower Wall Curb & Illuminated LED Perimeter Ribbon Boards ("PHONK LEAGUE")
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.4,
    metalness: 0.6,
  });
  const blueRibbonTex = createLedRibbonTexture(false, maxAnisotropy);
  const orangeRibbonTex = createLedRibbonTexture(true, maxAnisotropy);
  const blueRibbonMat = new THREE.MeshBasicMaterial({
    map: blueRibbonTex,
    side: THREE.DoubleSide,
  });
  const orangeRibbonMat = new THREE.MeshBasicMaterial({
    map: orangeRibbonTex,
    side: THREE.DoubleSide,
  });

  const blueNeonMat = new THREE.MeshStandardMaterial({
    color: theme.blueAccent,
    emissive: theme.blueAccent,
    emissiveIntensity: 1.35,
  });
  const orangeNeonMat = new THREE.MeshStandardMaterial({
    color: theme.orangeAccent,
    emissive: theme.orangeAccent,
    emissiveIntensity: 1.35,
  });

  // Left & Right side wall LED ribbons (split at midfield z = 0 into Blue half and Orange half)
  const halfSideRibbonGeo = new THREE.PlaneGeometry(ARENA_HALF_L - CORNER_CHAMFER, 1.25);
  const halfSideCurbGeo = new THREE.BoxGeometry(0.4, 2.0, ARENA_HALF_L - CORNER_CHAMFER);
  const halfNeonStripGeo = new THREE.BoxGeometry(0.28, 0.2, ARENA_HALF_L - CORNER_CHAMFER);

  [-1, 1].forEach((xSign) => {
    const xWall = xSign * ARENA_HALF_W;
    const rotY = xSign < 0 ? Math.PI / 2 : -Math.PI / 2;

    // Blue half (-Z)
    const zBlueCenter = -(ARENA_HALF_L - CORNER_CHAMFER) / 2;
    const curbB = new THREE.Mesh(halfSideCurbGeo, curbMat);
    curbB.position.set(xWall, 1.0, zBlueCenter);
    group.add(curbB);

    const neonB = new THREE.Mesh(halfNeonStripGeo, blueNeonMat);
    neonB.position.set(xWall - xSign * 0.15, 0.85, zBlueCenter);
    group.add(neonB);

    const ribB = new THREE.Mesh(halfSideRibbonGeo, blueRibbonMat);
    ribB.position.set(xWall - xSign * 0.12, 2.65, zBlueCenter);
    ribB.rotation.y = rotY;
    group.add(ribB);

    // Orange half (+Z)
    const zOrangeCenter = (ARENA_HALF_L - CORNER_CHAMFER) / 2;
    const curbO = new THREE.Mesh(halfSideCurbGeo, curbMat);
    curbO.position.set(xWall, 1.0, zOrangeCenter);
    group.add(curbO);

    const neonO = new THREE.Mesh(halfNeonStripGeo, orangeNeonMat);
    neonO.position.set(xWall - xSign * 0.15, 0.85, zOrangeCenter);
    group.add(neonO);

    const ribO = new THREE.Mesh(halfSideRibbonGeo, orangeRibbonMat);
    ribO.position.set(xWall - xSign * 0.12, 2.65, zOrangeCenter);
    ribO.rotation.y = rotY;
    group.add(ribO);
  });

  // 45-degree Chamfered Corner Walls, LED Ribbons & Translucent Hex Cage Panels
  const hexTex = createHexCageTexture(maxAnisotropy);
  const wallMat = new THREE.MeshBasicMaterial({
    map: hexTex,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const sideWallGeo = new THREE.PlaneGeometry(L - CORNER_CHAMFER * 2, H);
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-ARENA_HALF_W, H / 2, 0);
  leftWall.rotation.y = Math.PI / 2;
  group.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(ARENA_HALF_W, H / 2, 0);
  rightWall.rotation.y = -Math.PI / 2;
  group.add(rightWall);

  const ceilingPlane = new THREE.Mesh(new THREE.PlaneGeometry(W, L), wallMat);
  ceilingPlane.position.set(0, H, 0);
  ceilingPlane.rotation.x = Math.PI / 2;
  group.add(ceilingPlane);

  const cornerWidth = CORNER_CHAMFER * Math.SQRT2;
  const cornerWallGeo = new THREE.PlaneGeometry(cornerWidth, H);
  const cornerRibbonGeo = new THREE.PlaneGeometry(cornerWidth, 1.25);
  const cornerNeonGeo = new THREE.BoxGeometry(cornerWidth, 0.22, 0.28);
  const cornerSpecs: [number, number, number, boolean][] = [
    [-ARENA_HALF_W + CORNER_CHAMFER / 2, -ARENA_HALF_L + CORNER_CHAMFER / 2, Math.PI / 4, false],
    [ARENA_HALF_W - CORNER_CHAMFER / 2, -ARENA_HALF_L + CORNER_CHAMFER / 2, -Math.PI / 4, false],
    [-ARENA_HALF_W + CORNER_CHAMFER / 2, ARENA_HALF_L - CORNER_CHAMFER / 2, (3 * Math.PI) / 4, true],
    [ARENA_HALF_W - CORNER_CHAMFER / 2, ARENA_HALF_L - CORNER_CHAMFER / 2, -(3 * Math.PI) / 4, true],
  ];
  cornerSpecs.forEach(([cx, cz, rotY, isOrange]) => {
    const cWall = new THREE.Mesh(cornerWallGeo, wallMat);
    cWall.position.set(cx, H / 2, cz);
    cWall.rotation.y = rotY;
    group.add(cWall);

    const cRib = new THREE.Mesh(
      cornerRibbonGeo,
      isOrange ? orangeRibbonMat : blueRibbonMat
    );
    cRib.position.set(cx, 2.65, cz);
    cRib.rotation.y = rotY;
    group.add(cRib);

    const cNeon = new THREE.Mesh(cornerNeonGeo, isOrange ? orangeNeonMat : blueNeonMat);
    cNeon.position.set(cx, 0.85, cz);
    cNeon.rotation.y = rotY;
    group.add(cNeon);
  });

  // 3. Thick Black Rounded Cage Hoops (Signature Phonk League / Utopia Colosseum Arches!)
  const blackFrameMat = new THREE.MeshStandardMaterial({
    color: 0x070a10,
    roughness: 0.35,
    metalness: 0.75,
  });

  // Build a smooth rounded-corner arch path spanning from -ARENA_HALF_W up to H and across to +ARENA_HALF_W
  const archPts: THREE.Vector3[] = [];
  const rArch = 4.6;
  archPts.push(new THREE.Vector3(-ARENA_HALF_W, 0, 0));
  archPts.push(new THREE.Vector3(-ARENA_HALF_W + 1.8, 2.2, 0));
  archPts.push(new THREE.Vector3(-ARENA_HALF_W, 4.5, 0));
  archPts.push(new THREE.Vector3(-ARENA_HALF_W, H - rArch, 0));
  for (let s = 1; s <= 6; s++) {
    const a = Math.PI - (s / 6) * (Math.PI / 2);
    archPts.push(
      new THREE.Vector3(
        -ARENA_HALF_W + rArch + Math.cos(a) * rArch,
        H - rArch + Math.sin(a) * rArch,
        0
      )
    );
  }
  archPts.push(new THREE.Vector3(ARENA_HALF_W - rArch, H, 0));
  for (let s = 1; s <= 6; s++) {
    const a = Math.PI / 2 - (s / 6) * (Math.PI / 2);
    archPts.push(
      new THREE.Vector3(
        ARENA_HALF_W - rArch + Math.cos(a) * rArch,
        H - rArch + Math.sin(a) * rArch,
        0
      )
    );
  }
  archPts.push(new THREE.Vector3(ARENA_HALF_W, 4.5, 0));
  archPts.push(new THREE.Vector3(ARENA_HALF_W - 1.8, 2.2, 0));
  archPts.push(new THREE.Vector3(ARENA_HALF_W, 0, 0));

  const archCurve = new THREE.CatmullRomCurve3(archPts, false, 'centripetal', 0.2);
  const archTubeGeo = new THREE.TubeGeometry(archCurve, 44, 0.52, 10, false);

  [-42, -21, 0, 21, 42].forEach((zPos) => {
    const hoop = new THREE.Mesh(archTubeGeo, blackFrameMat);
    hoop.position.z = zPos;
    group.add(hoop);
  });

  // Longitudinal black ceiling beams connecting the hoops
  const longBeamGeo = new THREE.CylinderGeometry(0.42, 0.42, L - 16, 10);
  longBeamGeo.rotateX(Math.PI / 2);
  [-ARENA_HALF_W + 2.2, ARENA_HALF_W - 2.2].forEach((xPos) => {
    const lBeam = new THREE.Mesh(longBeamGeo, blackFrameMat);
    lBeam.position.set(xPos, H - 0.9, 0);
    group.add(lBeam);
  });

  // 4. Classical Monumental Colosseum Goal Structures & Honeycomb Energy Net
  const sandstoneTex = createSandstoneTexture(maxAnisotropy);
  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: sandstoneTex,
    roughness: 0.72,
    metalness: 0.08,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.15,
  });

  const buildGoalEnd = (isOrange: boolean) => {
    const zSign = isOrange ? 1 : -1;
    const zBase = zSign * ARENA_HALF_L;
    const accentColor = isOrange ? theme.orangeAccent : theme.blueAccent;

    // Classical Sandstone & Marble Pavilion Facade framing the Goal
    const postGeo = new THREE.BoxGeometry(1.6, GOAL_HEIGHT + 1.4, 2.2);
    const postL = new THREE.Mesh(postGeo, marbleMat);
    postL.position.set(-GOAL_HALF_W - 0.6, (GOAL_HEIGHT + 1.4) / 2, zBase + zSign * 0.6);
    group.add(postL);

    const postR = new THREE.Mesh(postGeo, marbleMat);
    postR.position.set(GOAL_HALF_W + 0.6, (GOAL_HEIGHT + 1.4) / 2, zBase + zSign * 0.6);
    group.add(postR);

    const lintelGeo = new THREE.BoxGeometry(GOAL_HALF_W * 2 + 3.6, 2.2, 2.4);
    const lintel = new THREE.Mesh(lintelGeo, marbleMat);
    lintel.position.set(0, GOAL_HEIGHT + 1.1, zBase + zSign * 0.6);
    group.add(lintel);

    // Classical Roman Arch Crown above the goal lintel
    const crownBase = new THREE.Mesh(
      new THREE.BoxGeometry(GOAL_HALF_W * 1.35, 3.2, 2.2),
      sandstoneMat
    );
    crownBase.position.set(0, GOAL_HEIGHT + 3.6, zBase + zSign * 0.9);
    group.add(crownBase);

    // Inner Glowing Goal Frame
    const frameMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.7,
    });
    const innerPostGeo = new THREE.BoxGeometry(0.65, GOAL_HEIGHT, 0.65);
    const iPostL = new THREE.Mesh(innerPostGeo, frameMat);
    iPostL.position.set(-GOAL_HALF_W, GOAL_HEIGHT / 2, zBase);
    group.add(iPostL);

    const iPostR = new THREE.Mesh(innerPostGeo, frameMat);
    iPostR.position.set(GOAL_HALF_W, GOAL_HEIGHT / 2, zBase);
    group.add(iPostR);

    const iCrossbar = new THREE.Mesh(
      new THREE.BoxGeometry(GOAL_HALF_W * 2 + 0.65, 0.65, 0.65),
      frameMat
    );
    iCrossbar.position.set(0, GOAL_HEIGHT, zBase);
    group.add(iCrossbar);

    // Glowing Team-Colored Goal Net Box
    const goalBoxMat = new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const goalBack = new THREE.Mesh(
      new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_HEIGHT),
      goalBoxMat
    );
    goalBack.position.set(0, GOAL_HEIGHT / 2, zBase + zSign * (GOAL_DEPTH * 0.45));
    group.add(goalBack);

    // Low sandstone wall flanking goal opening
    const flankW = ARENA_HALF_W - CORNER_CHAMFER - GOAL_HALF_W;
    if (flankW > 1) {
      const flankRibbonGeo = new THREE.PlaneGeometry(flankW, 1.25);
      [-1, 1].forEach((side) => {
        const fx = side * (GOAL_HALF_W + flankW / 2);
        const fRib = new THREE.Mesh(
          flankRibbonGeo,
          isOrange ? orangeRibbonMat : blueRibbonMat
        );
        fRib.position.set(fx, 2.65, zBase - zSign * 0.1);
        if (isOrange) fRib.rotation.y = Math.PI;
        group.add(fRib);
      });
    }
  };

  buildGoalEnd(false);
  buildGoalEnd(true);

  // 5. Utopia Colosseum Roman Exterior Architecture:
  // Triumphal Side Arch Pavilions, White Marble Columns, Blue/Orange Team Flags, Terracotta Domes & Cypress Trees!
  const blueFlagMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const orangeFlagMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });

  const buildRomanArchPavilion = (xPos: number, zPos: number, rotY: number) => {
    const pav = new THREE.Group();
    pav.position.set(xPos, 0, zPos);
    pav.rotation.y = rotY;

    // Left & Right Sandstone Piers
    const pierGeo = new THREE.BoxGeometry(6.5, 16.5, 5.2);
    const pierL = new THREE.Mesh(pierGeo, sandstoneMat);
    pierL.position.set(-7.2, 8.25, 0);
    pav.add(pierL);

    const pierR = new THREE.Mesh(pierGeo, sandstoneMat);
    pierR.position.set(7.2, 8.25, 0);
    pav.add(pierR);

    // Top Entablature & Cornice Header
    const header = new THREE.Mesh(new THREE.BoxGeometry(21.5, 4.2, 5.6), sandstoneMat);
    header.position.set(0, 18.2, 0);
    pav.add(header);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(22.6, 1.1, 6.2), marbleMat);
    cornice.position.set(0, 20.6, 0);
    pav.add(cornice);

    // White Marble Columns on the facade
    const colGeo = new THREE.CylinderGeometry(0.68, 0.74, 16.2, 12);
    [-9.2, -4.8, 4.8, 9.2].forEach((cx) => {
      const col = new THREE.Mesh(colGeo, marbleMat);
      col.position.set(cx, 8.1, 2.5);
      pav.add(col);
    });

    // Dark recessed arch interior + Hanging Blue & Orange Team Banners (exact match to screenshot!)
    const recess = new THREE.Mesh(
      new THREE.BoxGeometry(8.2, 16.0, 2.2),
      new THREE.MeshBasicMaterial({ color: 0x1e1b18 })
    );
    recess.position.set(0, 8.0, -1.2);
    pav.add(recess);

    const flagGeo = new THREE.PlaneGeometry(2.6, 10.5);
    const blueFlag = new THREE.Mesh(flagGeo, blueFlagMat);
    blueFlag.position.set(-1.9, 8.2, 0.2);
    pav.add(blueFlag);

    const orangeFlag = new THREE.Mesh(flagGeo, orangeFlagMat);
    orangeFlag.position.set(1.9, 8.2, 0.2);
    pav.add(orangeFlag);

    group.add(pav);
  };

  // Place the 4 iconic Roman Triumphal Arch Pavilions along the left & right sides
  buildRomanArchPavilion(-ARENA_HALF_W - 8.5, -24, Math.PI / 2);
  buildRomanArchPavilion(ARENA_HALF_W + 8.5, -24, -Math.PI / 2);
  buildRomanArchPavilion(-ARENA_HALF_W - 8.5, 24, Math.PI / 2);
  buildRomanArchPavilion(ARENA_HALF_W + 8.5, 24, -Math.PI / 2);

  // Terracotta / Copper Roman Domes & Cypress Trees at the 4 stadium corners
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0xc25e00,
    roughness: 0.35,
    metalness: 0.45,
  });
  const cypressMat = new THREE.MeshLambertMaterial({ color: 0x114224 });

  const buildRomanDomeLandmark = (dx: number, dz: number) => {
    const dGroup = new THREE.Group();
    dGroup.position.set(dx, 0, dz);

    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.5, 7.5, 16),
      marbleMat
    );
    drum.position.y = 3.75;
    dGroup.add(drum);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(5.3, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      domeMat
    );
    dome.position.y = 7.5;
    dGroup.add(dome);

    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.0, 2.2, 10),
      marbleMat
    );
    lantern.position.y = 13.0;
    dGroup.add(lantern);

    // Flanking Cypress Trees
    const treeGeo = new THREE.ConeGeometry(1.45, 7.5, 10);
    [-7.5, 7.5].forEach((tx) => {
      const tree = new THREE.Mesh(treeGeo, cypressMat);
      tree.position.set(tx, 3.75, -1.5);
      dGroup.add(tree);
    });

    group.add(dGroup);
  };

  buildRomanDomeLandmark(-24, ARENA_HALF_L + 8);
  buildRomanDomeLandmark(24, ARENA_HALF_L + 8);
  buildRomanDomeLandmark(-24, -ARENA_HALF_L - 8);
  buildRomanDomeLandmark(24, -ARENA_HALF_L - 8);

  // 6. Curved Colosseum Grandstand Tiers, Canopy Roof, Floodlights & 1,400-Spectator 3D Crowd (InstancedMesh)
  const standTierMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.8,
    metalness: 0.15,
  });
  const canopyRoofMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.35,
  });
  const floodlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Build Grandstand Decks around the perimeter outside the arena walls
  const buildSideGrandstand = (xSign: number) => {
    const sGroup = new THREE.Group();
    const baseX = xSign * (ARENA_HALF_W + 13);
    for (let tier = 0; tier < 4; tier++) {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 2.2, L + 16),
        tier % 2 === 0 ? standTierMat : sandstoneMat
      );
      deck.position.set(
        baseX + xSign * tier * 3.1,
        8.5 + tier * 2.8,
        0
      );
      sGroup.add(deck);
    }

    // Upper Colosseum Canopy Roof & Support Pillars
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(15.5, 0.9, L + 18),
      canopyRoofMat
    );
    roof.position.set(baseX + xSign * 5.0, 24.5, 0);
    roof.rotation.z = -xSign * 0.14;
    sGroup.add(roof);

    // Glowing Rectangular Floodlight Panels along the grandstand roof edge
    const lightGeo = new THREE.BoxGeometry(0.8, 1.4, 7.5);
    [-36, 0, 36].forEach((lz) => {
      const fl = new THREE.Mesh(lightGeo, floodlightMat);
      fl.position.set(baseX - xSign * 1.2, 22.8, lz);
      fl.rotation.z = -xSign * 0.35;
      sGroup.add(fl);
    });

    group.add(sGroup);
  };

  buildSideGrandstand(-1);
  buildSideGrandstand(1);

  // Far-End Colosseum Bowl Grandstands (behind Orange and Blue goals)
  [-1, 1].forEach((zSign) => {
    const baseZ = zSign * (ARENA_HALF_L + 13);
    for (let tier = 0; tier < 4; tier++) {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(W + 28, 2.2, 3.2),
        tier % 2 === 0 ? standTierMat : sandstoneMat
      );
      deck.position.set(0, 8.5 + tier * 2.8, baseZ + zSign * tier * 3.1);
      group.add(deck);
    }
    const endRoof = new THREE.Mesh(
      new THREE.BoxGeometry(W + 30, 0.9, 15.5),
      canopyRoofMat
    );
    endRoof.position.set(0, 24.2, baseZ + zSign * 5.0);
    endRoof.rotation.x = zSign * 0.14;
    group.add(endRoof);
  });

  // 1,400 Colorful 3D Crowd Spectators (Single InstancedMesh = 1 draw call!)
  const crowdGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const crowdMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const CROWD_COUNT = 1400;
  const crowdInstanced = new THREE.InstancedMesh(crowdGeo, crowdMat, CROWD_COUNT);
  const crowdPalette = [
    new THREE.Color(0x2563eb), // Royal Blue
    new THREE.Color(0xf97316), // Vibrant Orange
    new THREE.Color(0xf8fafc), // Crisp White
    new THREE.Color(0xef4444), // Crimson Red
    new THREE.Color(0xfacc15), // Gold Yellow
    new THREE.Color(0x38bdf8), // Sky Blue
  ];

  let cIdx = 0;
  // Populate Left & Right Grandstands
  [-1, 1].forEach((xSign) => {
    const baseX = xSign * (ARENA_HALF_W + 12.2);
    for (let tier = 0; tier < 4; tier++) {
      const rowX = baseX + xSign * tier * 3.1;
      const rowY = 10.1 + tier * 2.8;
      for (let z = -ARENA_HALF_L - 4; z <= ARENA_HALF_L + 4; z += 1.65) {
        if (cIdx >= CROWD_COUNT) break;
        _gDummy.position.set(
          rowX + (gRand() - 0.5) * 0.8,
          rowY + gRand() * 0.25,
          z + (gRand() - 0.5) * 0.5
        );
        _gDummy.rotation.set(0, 0, 0);
        const s = 0.85 + gRand() * 0.35;
        _gDummy.scale.set(s, s * 1.15, s);
        _gDummy.updateMatrix();
        crowdInstanced.setMatrixAt(cIdx, _gDummy.matrix);
        crowdInstanced.setColorAt(
          cIdx,
          crowdPalette[Math.floor(gRand() * crowdPalette.length)]
        );
        cIdx++;
      }
    }
  });

  // Populate End Bowl Grandstands (behind Orange & Blue goals)
  [-1, 1].forEach((zSign) => {
    const baseZ = zSign * (ARENA_HALF_L + 12.2);
    for (let tier = 0; tier < 4; tier++) {
      const rowZ = baseZ + zSign * tier * 3.1;
      const rowY = 10.1 + tier * 2.8;
      for (let x = -ARENA_HALF_W - 10; x <= ARENA_HALF_W + 10; x += 1.75) {
        if (cIdx >= CROWD_COUNT) break;
        _gDummy.position.set(
          x + (gRand() - 0.5) * 0.5,
          rowY + gRand() * 0.25,
          rowZ + (gRand() - 0.5) * 0.8
        );
        const s = 0.85 + gRand() * 0.35;
        _gDummy.scale.set(s, s * 1.15, s);
        _gDummy.updateMatrix();
        crowdInstanced.setMatrixAt(cIdx, _gDummy.matrix);
        crowdInstanced.setColorAt(
          cIdx,
          crowdPalette[Math.floor(gRand() * crowdPalette.length)]
        );
        cIdx++;
      }
    }
  });

  crowdInstanced.count = cIdx;
  crowdInstanced.instanceMatrix.needsUpdate = true;
  if (crowdInstanced.instanceColor) crowdInstanced.instanceColor.needsUpdate = true;
  group.add(crowdInstanced);

  // 7. Starry Night Sky Dome (visible when in Night themes, hidden in Day theme 'futuristic')
  if (theme.id !== 'futuristic') {
    const STAR_COUNT = 950;
    const starPositions = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = gRand() * Math.PI * 2;
      const phi = gRand() * Math.PI * 0.46; // Upper hemisphere
      const rad = 145 + gRand() * 45;
      starPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = Math.max(16, rad * Math.cos(phi));
      starPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.85,
      transparent: true,
      opacity: 0.88,
    });
    const stars = new THREE.Points(starGeo, starMat);
    group.add(stars);
  }

  return group;
}

// Holographic Top-Corner Goal Precision Targets ("Top Bins")
export function buildGoalTargetsGroup(): THREE.Group {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x00f0ff,
    emissive: 0x00f0ff,
    emissiveIntensity: 1.25,
    roughness: 0.15,
    metalness: 0.5,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  });

  const targetCoords: [number, number, number][] = [
    [-GOAL_HALF_W + 2.6, GOAL_HEIGHT - 2.2, ARENA_HALF_L + 0.3], // Top-Left Orange Goal
    [GOAL_HALF_W - 2.6, GOAL_HEIGHT - 2.2, ARENA_HALF_L + 0.3], // Top-Right Orange Goal
  ];

  targetCoords.forEach(([x, y, z]) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, y, z);

    const torus = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.12, 12, 28), ringMat);
    tGroup.add(torus);

    const innerTorus = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 10, 24), ringMat);
    tGroup.add(innerTorus);

    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24), coreMat);
    tGroup.add(disc);

    group.add(tGroup);
  });

  return group;
}

export function buildBattleCarMesh(garage: GarageConfig): CarRig {
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  let roughness = 0.16;
  let metalness = 0.82;
  let clearcoat = 0.95;

  if (garage.paintFinish === 'matte') {
    roughness = 0.78;
    metalness = 0.15;
    clearcoat = 0.0;
  } else if (garage.paintFinish === 'glossy') {
    roughness = 0.12;
    metalness = 0.25;
    clearcoat = 1.0;
  } else if (garage.paintFinish === 'metallic') {
    roughness = 0.22;
    metalness = 0.46;
    clearcoat = 0.85;
  } else if (garage.paintFinish === 'pearlescent') {
    roughness = 0.18;
    metalness = 0.52;
    clearcoat = 1.0;
  } else if (garage.paintFinish === 'carbon') {
    roughness = 0.45;
    metalness = 0.52;
    clearcoat = 0.35;
  }

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: garage.primaryColor,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness: 0.12,
    envMapIntensity: 0.45,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: garage.accentColor,
    roughness: 0.22,
    metalness: 0.78,
  });

  const neonAccentMat = new THREE.MeshStandardMaterial({
    color: garage.accentColor,
    emissive: garage.accentColor,
    emissiveIntensity: 0.65,
    roughness: 0.18,
    metalness: 0.5,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.72,
    metalness: 0.35,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x070a12,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
  });

  if (garage.bodyModel === 'vanguard') {
    // Authentic Fennec Rally GT Hatchback (Exact match to reference screenshot!)
    const shape = new THREE.Shape();
    shape.moveTo(-1.68, -0.24);
    shape.lineTo(1.66, -0.24);
    shape.lineTo(1.72, 0.08);
    shape.lineTo(0.86, 0.22);
    shape.lineTo(0.32, 0.58);
    shape.lineTo(-1.26, 0.58);
    shape.lineTo(-1.64, 0.14);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.56,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.1,
      bevelThickness: 0.1,
    });
    extrudeGeo.rotateY(-Math.PI / 2);
    extrudeGeo.center();

    const body = new THREE.Mesh(extrudeGeo, primaryMat);
    body.position.set(0, 0.07, 0);
    body.castShadow = true;
    chassisGroup.add(body);

    // Tinted cabin windows & angled dark rear hatchback window
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.36, 1.76), canopyMat);
    glass.position.set(0, 0.29, -0.22);
    chassisGroup.add(glass);

    const rearWindow = new THREE.Mesh(
      new THREE.BoxGeometry(1.38, 0.36, 0.14),
      canopyMat
    );
    rearWindow.position.set(0, 0.31, -1.52);
    rearWindow.rotation.x = 0.62;
    chassisGroup.add(rearWindow);

    // Wide muscular rally fender flares in matching body paint
    const flareGeo = new THREE.BoxGeometry(1.94, 0.28, 0.88);
    const fFlares = new THREE.Mesh(flareGeo, primaryMat);
    fFlares.position.set(0, -0.1, 1.06);
    chassisGroup.add(fFlares);

    const rFlares = new THREE.Mesh(flareGeo, primaryMat);
    rFlares.position.set(0, -0.08, -1.06);
    chassisGroup.add(rFlares);

    // Side skirt trim
    const skirtGeo = new THREE.BoxGeometry(1.86, 0.1, 1.4);
    const skirt = new THREE.Mesh(skirtGeo, darkTrimMat);
    skirt.position.set(0, -0.22, 0);
    chassisGroup.add(skirt);
  } else if (garage.bodyModel === 'apex') {
    // Sculpted Cyber-Octane Buggy Profile
    const shape = new THREE.Shape();
    shape.moveTo(-1.62, -0.22);
    shape.lineTo(1.58, -0.24);
    shape.lineTo(1.74, -0.06);
    shape.lineTo(0.82, 0.18);
    shape.lineTo(0.28, 0.52);
    shape.lineTo(-0.78, 0.52);
    shape.lineTo(-1.38, 0.22);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.24,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.12,
      bevelThickness: 0.12,
    });
    extrudeGeo.rotateY(-Math.PI / 2);
    extrudeGeo.center();

    const sculptedBody = new THREE.Mesh(extrudeGeo, primaryMat);
    sculptedBody.position.set(0, 0.04, 0);
    sculptedBody.castShadow = true;
    chassisGroup.add(sculptedBody);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 1.38), canopyMat);
    visor.position.set(0, 0.27, -0.05);
    visor.rotation.x = 0.12;
    chassisGroup.add(visor);

    const intakeL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 1.85), darkTrimMat);
    intakeL.position.set(0.8, -0.08, -0.1);
    chassisGroup.add(intakeL);

    const intakeR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 1.85), darkTrimMat);
    intakeR.position.set(-0.8, -0.08, -0.1);
    chassisGroup.add(intakeR);
  } else {
    // 'striker': Hyper-Blade Dominus Supercar
    const shape = new THREE.Shape();
    shape.moveTo(-1.74, -0.22);
    shape.lineTo(1.74, -0.22);
    shape.lineTo(1.62, 0.06);
    shape.lineTo(0.45, 0.42);
    shape.lineTo(-0.85, 0.42);
    shape.lineTo(-1.68, 0.12);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.66,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.08,
      bevelThickness: 0.08,
    });
    extrudeGeo.rotateY(-Math.PI / 2);
    extrudeGeo.center();

    const deck = new THREE.Mesh(extrudeGeo, primaryMat);
    deck.position.set(0, -0.02, 0);
    deck.castShadow = true;
    chassisGroup.add(deck);

    const lowCabin = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.32, 1.48), canopyMat);
    lowCabin.position.set(0, 0.21, -0.18);
    chassisGroup.add(lowCabin);
  }

  // 2. Glowing Decal Trim
  if (garage.decal !== 'none') {
    const decalMat = new THREE.MeshStandardMaterial({
      color: garage.accentColor,
      emissive: garage.accentColor,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    if (garage.decal === 'stripes') {
      const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 3.05), decalMat);
      stripeL.position.set(0.24, 0.38, 0.02);
      chassisGroup.add(stripeL);
      const stripeR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 3.05), decalMat);
      stripeR.position.set(-0.24, 0.38, 0.02);
      chassisGroup.add(stripeR);
    } else if (garage.decal === 'wings') {
      const wingDecal = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.85), decalMat);
      wingDecal.position.set(0, 0.24, 0.65);
      chassisGroup.add(wingDecal);
    } else if (garage.decal === 'tech') {
      const techCenter = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 2.85), decalMat);
      techCenter.position.set(0, 0.38, 0);
      chassisGroup.add(techCenter);
    }
  }

  // 3. Front Aero Splitter & Headlights + Iconic Fennec Rear Fascia with Dual Glowing Rectangular Tail Lights!
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.1, 0.36), darkTrimMat);
  splitter.position.set(0, -0.27, 1.64);
  chassisGroup.add(splitter);

  const laserHeadlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
  });
  const laserBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.08, 0.08),
    laserHeadlightMat
  );
  laserBar.position.set(0, -0.06, 1.73);
  chassisGroup.add(laserBar);

  // Dark Rear Fascia Panel & Rear Diffuser
  const rearFascia = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.34, 0.14),
    darkTrimMat
  );
  rearFascia.position.set(0, -0.02, -1.75);
  chassisGroup.add(rearFascia);

  // Twin Glowing Rectangular Red-Orange Tail Lights (exact match to reference screenshot!)
  const tailOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff3b2f,
  });
  const tailInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffb38a,
  });
  [-0.52, 0.52].forEach((tx) => {
    const tBox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.08), tailOuterMat);
    tBox.position.set(tx, 0.01, -1.8);
    chassisGroup.add(tBox);

    const tCore = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.09), tailInnerMat);
    tCore.position.set(tx, 0.01, -1.81);
    chassisGroup.add(tCore);
  });

  // 4. Roof-Mounted Rally Spoiler Wing in Primary Body Color
  const strutGeo = new THREE.BoxGeometry(0.1, 0.28, 0.24);
  const strutL = new THREE.Mesh(strutGeo, darkTrimMat);
  strutL.position.set(0.54, 0.44, -1.42);
  chassisGroup.add(strutL);

  const strutR = new THREE.Mesh(strutGeo, darkTrimMat);
  strutR.position.set(-0.54, 0.44, -1.42);
  chassisGroup.add(strutR);

  const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.07, 0.38), primaryMat);
  wingBlade.position.set(0, 0.56, -1.48);
  wingBlade.rotation.x = 0.14;
  chassisGroup.add(wingBlade);

  const wingEndGeo = new THREE.BoxGeometry(0.06, 0.2, 0.44);
  const wingEndL = new THREE.Mesh(wingEndGeo, primaryMat);
  wingEndL.position.set(0.83, 0.55, -1.48);
  chassisGroup.add(wingEndL);

  const wingEndR = new THREE.Mesh(wingEndGeo, primaryMat);
  wingEndR.position.set(-0.83, 0.55, -1.48);
  chassisGroup.add(wingEndR);

  // 5. Twin Black Cylindrical Exhaust Pipes & Multi-Layer Plasma Boost Flames
  const nozzleGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.46, 12);
  nozzleGeo.rotateX(Math.PI / 2);

  const nozzleL = new THREE.Mesh(nozzleGeo, darkTrimMat);
  nozzleL.position.set(0.32, -0.19, -1.78);
  chassisGroup.add(nozzleL);

  const nozzleR = new THREE.Mesh(nozzleGeo, darkTrimMat);
  nozzleR.position.set(-0.32, -0.19, -1.78);
  chassisGroup.add(nozzleR);

  const buildPlasmaFlame = (): THREE.Group => {
    const fGroup = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({
      color: garage.boostColor,
      transparent: true,
      opacity: 0.85,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
    });

    const outerConeGeo = new THREE.ConeGeometry(0.21, 1.55, 10);
    outerConeGeo.rotateX(-Math.PI / 2);
    outerConeGeo.translate(0, 0, -0.78);
    fGroup.add(new THREE.Mesh(outerConeGeo, outerMat));

    const innerConeGeo = new THREE.ConeGeometry(0.11, 1.05, 8);
    innerConeGeo.rotateX(-Math.PI / 2);
    innerConeGeo.translate(0, 0, -0.52);
    fGroup.add(new THREE.Mesh(innerConeGeo, innerMat));

    fGroup.visible = false;
    return fGroup;
  };

  const boostFlameLeft = buildPlasmaFlame();
  boostFlameLeft.position.set(0.32, -0.18, -1.82);
  chassisGroup.add(boostFlameLeft);

  const boostFlameRight = buildPlasmaFlame();
  boostFlameRight.position.set(-0.32, -0.18, -1.82);
  chassisGroup.add(boostFlameRight);

  // 6. 4 Wide Sport Rally Wheels
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x080b11,
    roughness: 0.85,
    metalness: 0.15,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: garage.wheelColor,
    roughness: 0.25,
    metalness: 0.85,
  });

  const wheels: THREE.Group[] = [];
  const wheelCoords: [number, number, number][] = [
    [0.88, -0.24, 1.08],
    [-0.88, -0.24, 1.08],
    [0.9, -0.22, -1.08],
    [-0.9, -0.22, -1.08],
  ];

  wheelCoords.forEach(([wx, wy, wz], idx) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);

    const isRear = idx >= 2;
    const radius = isRear ? 0.37 : 0.35;
    const width = isRear ? 0.36 : 0.31;

    const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
    tireGeo.rotateZ(Math.PI / 2);
    wGroup.add(new THREE.Mesh(tireGeo, tireMat));

    const rimGeo = new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.02, 12);
    rimGeo.rotateZ(Math.PI / 2);
    wGroup.add(new THREE.Mesh(rimGeo, rimMat));

    const blade1 = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.04, radius * 1.25, 0.07),
      darkTrimMat
    );
    wGroup.add(blade1);
    const blade2 = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.04, 0.07, radius * 1.25),
      darkTrimMat
    );
    wGroup.add(blade2);

    root.add(wGroup);
    wheels.push(wGroup);
  });

  // 7. Hitbox Wireframe
  const hitboxGeo = new THREE.BoxGeometry(
    CAR_HALF_W * 2,
    CAR_HALF_H * 2,
    CAR_HALF_L * 2
  );
  const edgesGeo = new THREE.EdgesGeometry(hitboxGeo);
  const hitboxWireframe = new THREE.LineSegments(
    edgesGeo,
    new THREE.LineBasicMaterial({ color: 0x00f0ff })
  );
  hitboxWireframe.visible = false;
  root.add(hitboxWireframe);

  // 8. Ground Contact Shadow Disc
  const shadowGeo = new THREE.CircleGeometry(1.9, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.set(0, -CAR_HALF_H + 0.02, 0);
  root.add(contactShadow);

  // 8b. Supersonic Rear Wheel Speed Trails
  const trailGeo = new THREE.PlaneGeometry(0.24, 3.6);
  trailGeo.rotateX(-Math.PI / 2);
  const trailMat = new THREE.MeshBasicMaterial({
    color: garage.boostColor === 'cyan' ? 0x38bdf8 : 0xf59e0b,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const supersonicTrailLeft = new THREE.Mesh(trailGeo, trailMat);
  supersonicTrailLeft.position.set(-0.92, -CAR_HALF_H + 0.06, -3.0);
  supersonicTrailLeft.visible = false;
  root.add(supersonicTrailLeft);

  const supersonicTrailRight = new THREE.Mesh(trailGeo, trailMat);
  supersonicTrailRight.position.set(0.92, -CAR_HALF_H + 0.06, -3.0);
  supersonicTrailRight.visible = false;
  root.add(supersonicTrailRight);

  return {
    root,
    chassisGroup,
    wheels,
    boostFlameLeft,
    boostFlameRight,
    supersonicTrailLeft,
    supersonicTrailRight,
    hitboxWireframe,
    contactShadow,
  };
}

// Authentic Rocket League Floating White/Cyan Ball Arrow above Car Roof in Free/Car Cam
export function buildBallDirectionArrow(): THREE.Group {
  const group = new THREE.Group();
  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.2,
  });
  const coneGeo = new THREE.ConeGeometry(0.32, 0.82, 4);
  coneGeo.rotateX(Math.PI / 2);
  const cone = new THREE.Mesh(coneGeo, arrowMat);
  cone.position.set(0, 0, 0.35);
  group.add(cone);

  const tailGeo = new THREE.BoxGeometry(0.18, 0.12, 0.45);
  const tail = new THREE.Mesh(tailGeo, arrowMat);
  tail.position.set(0, 0, -0.2);
  group.add(tail);

  group.visible = false;
  return group;
}

// Authentic Rocket League 3D Goal Explosion Shockwave Sphere & Ring
export function buildGoalExplosionRig(): GoalExplosionRig {
  const group = new THREE.Group();
  const sphereMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.55,
    wireframe: false,
    depthWrite: false,
  });
  const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 18), sphereMat);
  group.add(coreSphere);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.75, 36), ringMat);
  group.add(shockRing);

  group.visible = false;
  return { group, coreSphere, shockRing };
}

// Holographic Ghost Car for racing your own previous run!
export function buildGhostCarMesh(): THREE.Group {
  const group = new THREE.Group();
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    wireframe: false,
    depthWrite: false,
  });
  const wireMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.65,
  });

  const hullGeo = new THREE.BoxGeometry(1.68, 0.56, 3.3);
  const hull = new THREE.Mesh(hullGeo, ghostMat);
  group.add(hull);

  const wire = new THREE.LineSegments(new THREE.EdgesGeometry(hullGeo), wireMat);
  group.add(wire);

  group.visible = false;
  return group;
}

export function buildSoccerBallMesh(maxAnisotropy = 4): BallRig {
  const root = new THREE.Group();

  const ballTex = createFuturisticBallTexture(maxAnisotropy);
  const geo = new THREE.SphereGeometry(BALL_RADIUS, 32, 24);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ballTex,
    roughness: 0.24,
    metalness: 0.55,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  root.add(mesh);

  // Glowing Equatorial Energy Halo around the ball
  const eqGeo = new THREE.TorusGeometry(BALL_RADIUS * 1.012, 0.055, 10, 36);
  const eqMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const equatorRing = new THREE.Mesh(eqGeo, eqMat);
  mesh.add(equatorRing);

  // Multi-Ring Floor Dribble & Catch Reticle
  const groundIndicator = new THREE.Group();

  const ringGeo = new THREE.RingGeometry(BALL_RADIUS * 0.94, BALL_RADIUS * 1.12, 36);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const outerRing = new THREE.Mesh(ringGeo, ringMat);
  groundIndicator.add(outerRing);

  const innerRingGeo = new THREE.RingGeometry(BALL_RADIUS * 0.42, BALL_RADIUS * 0.5, 24);
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRing = new THREE.Mesh(
    innerRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  groundIndicator.add(innerRing);

  const discGeo = new THREE.CircleGeometry(BALL_RADIUS * 0.92, 24);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const innerDisc = new THREE.Mesh(discGeo, discMat);
  groundIndicator.add(innerDisc);

  return {
    root,
    mesh,
    equatorRing,
    groundIndicator,
    outerRing,
    innerDisc,
  };
}

// Flat Octagonal Silver & Glowing Gold Boost Pads (Exact match to reference screenshot!)
export function buildBoostPadsRig(pads: BoostPad[]): BoostPadsRig {
  const group = new THREE.Group();
  const padMeshes = new Map<number, { base: THREE.Mesh; orb: THREE.Group }>();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.45,
    metalness: 0.75,
  });
  const goldPadMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xfacc15,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.3,
  });
  const bigOrbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.35,
    roughness: 0.15,
    metalness: 0.3,
  });

  const bigBaseGeo = new THREE.CylinderGeometry(1.65, 1.85, 0.12, 8);
  const smallBaseGeo = new THREE.CylinderGeometry(1.15, 1.3, 0.1, 8);
  const bigGoldInsertGeo = new THREE.CylinderGeometry(1.25, 1.35, 0.08, 8);
  const smallGoldInsertGeo = new THREE.CylinderGeometry(0.82, 0.9, 0.07, 8);
  const bigFloatingOrbGeo = new THREE.SphereGeometry(0.58, 16, 12);

  pads.forEach((pad) => {
    const base = new THREE.Mesh(pad.isBig ? bigBaseGeo : smallBaseGeo, frameMat);
    base.position.set(pad.x, 0.06, pad.z);
    group.add(base);

    const orbGroup = new THREE.Group();
    orbGroup.position.set(pad.x, 0.11, pad.z);

    if (pad.isBig) {
      const insert = new THREE.Mesh(bigGoldInsertGeo, goldPadMat);
      orbGroup.add(insert);
      const orb = new THREE.Mesh(bigFloatingOrbGeo, bigOrbMat);
      orb.position.y = 0.85;
      orbGroup.add(orb);
    } else {
      const insert = new THREE.Mesh(smallGoldInsertGeo, goldPadMat);
      orbGroup.add(insert);
    }

    group.add(orbGroup);
    padMeshes.set(pad.id, { base, orb: orbGroup });
  });

  return { group, padMeshes };
}

