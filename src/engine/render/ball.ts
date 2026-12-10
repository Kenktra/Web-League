import * as THREE from 'three';
import { BALL } from '../game/config';
import { createBallTexture } from './textures';

/**
 * A real football: a Goldberg polyhedron (pentagons + hexagons) built as the
 * dual of an icosphere, so every panel has its own bevel and the seams read
 * at any distance. A glossy clearcoat sits on top.
 */
function buildGoldberg(radius: number, detail: number): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(radius, detail);
  const src = base.getAttribute('position');
  const index = base.getIndex();
  const triCount = index ? index.count / 3 : src.count / 3;
  const verts: THREE.Vector3[] = [];
  const unique = new Map<string, number>();
  const keyOf = (v: THREE.Vector3) => `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
  const addVertex = (v: THREE.Vector3) => {
    const k = keyOf(v);
    const hit = unique.get(k);
    if (hit !== undefined) return hit;
    const idx = verts.length;
    verts.push(v.clone());
    unique.set(k, idx);
    return idx;
  };
  const triangles: [number, number, number][] = [];
  for (let t = 0; t < triCount; t++) {
    const a = new THREE.Vector3().fromBufferAttribute(src, index ? index.getX(t * 3) : t * 3);
    const b = new THREE.Vector3().fromBufferAttribute(src, index ? index.getX(t * 3 + 1) : t * 3 + 1);
    const c = new THREE.Vector3().fromBufferAttribute(src, index ? index.getX(t * 3 + 2) : t * 3 + 2);
    // project onto sphere so the dual is regular
    a.normalize().multiplyScalar(radius);
    b.normalize().multiplyScalar(radius);
    c.normalize().multiplyScalar(radius);
    triangles.push([addVertex(a), addVertex(b), addVertex(c)]);
  }

  // collect face centroids per original vertex -> dual polygon
  const facesByVertex = new Map<number, number[]>();
  const centroids: THREE.Vector3[] = [];
  const centroidNormals: THREE.Vector3[] = [];
  for (let t = 0; t < triangles.length; t++) {
    const [a, b, c] = triangles[t];
    const centroid = verts[a]
      .clone()
      .add(verts[b])
      .add(verts[c])
      .multiplyScalar(1 / 3)
      .normalize()
      .multiplyScalar(radius);
    centroids.push(centroid);
    centroidNormals.push(centroid.clone().normalize());
    for (const v of [a, b, c]) {
      if (!facesByVertex.has(v)) facesByVertex.set(v, []);
      facesByVertex.get(v)!.push(t);
    }
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const panelInset = radius * 0.988;

  // sort each dual polygon's face centroids around its axis
  const vAxis = new THREE.Vector3();
  facesByVertex.forEach((faces, v) => {
    vAxis.copy(verts[v]).normalize();
    const ordered = faces
      .map((f) => ({ f, c: centroids[f] }))
      .sort((p, q) => {
        // build a stable tangent frame
        const ref = Math.abs(vAxis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
        const tx = new THREE.Vector3().crossVectors(vAxis, ref).normalize();
        const ty = new THREE.Vector3().crossVectors(vAxis, tx).normalize();
        const angP = Math.atan2(p.c.dot(ty), p.c.dot(tx));
        const angQ = Math.atan2(q.c.dot(ty), q.c.dot(tx));
        return angP - angQ;
      });
    const n = ordered.length;
    // Build an inset n-gon: lerp centroid corners toward the panel centre.
    const panelCenter = ordered
      .reduce((acc, o) => acc.add(o.c), new THREE.Vector3())
      .multiplyScalar(1 / n)
      .normalize()
      .multiplyScalar(panelInset);
    const isPentagon = n === 5;
    for (let i = 0; i < n; i++) {
      const p1 = ordered[i].c.clone().normalize().multiplyScalar(panelInset);
      const p2 = ordered[(i + 1) % n].c.clone().normalize().multiplyScalar(panelInset);
      const i1 = p1.clone().lerp(panelCenter, 0.055);
      const i2 = p2.clone().lerp(panelCenter, 0.055);
      const nrm = panelCenter.clone().normalize();
      positions.push(panelCenter.x, panelCenter.y, panelCenter.z, i1.x, i1.y, i1.z, i2.x, i2.y, i2.z);
      for (let k = 0; k < 3; k++) normals.push(nrm.x, nrm.y, nrm.z);
      // dark pentagons, two-tone hexagons for readability
      const shade = isPentagon ? 0.14 : 0.96;
      for (let k = 0; k < 3; k++) colors.push(shade, shade, shade + 0.02);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  base.dispose();
  return geo;
}

export interface BallVisual {
  root: THREE.Group;
  spinGroup: THREE.Group;
  update(ball: { rotation: THREE.Quaternion; pos: THREE.Vector3; radius: number }): void;
  setAccent(color: string): void;
  dispose(): void;
}

export function createBallVisual(quality: QualityTierLike): BallVisual {
  const detail = quality === 'low' ? 1 : 2;
  const radius = BALL.radius;
  const root = new THREE.Group();
  const spinGroup = new THREE.Group();
  root.add(spinGroup);

  const tex = createBallTexture('#00e5ff');
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    vertexColors: true,
    metalness: 0.15,
    roughness: 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.2,
  });
  const geo = new THREE.SphereGeometry(radius, quality === 'low' ? 28 : 48, quality === 'low' ? 18 : 32);
  const textureUV = geo.getAttribute('uv');
  void textureUV;
  mat.color.set('#cdd8e2');
  const sphere = new THREE.Mesh(geo, mat);
  sphere.castShadow = true;
  sphere.receiveShadow = true;
  spinGroup.add(sphere);

  // Real panelled shell on top (pentagon / hexagon dual). Slight offset.
  const panelGeo = buildGoldberg(radius * 1.006, quality === 'low' ? 1 : 2);
  const panelMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 0.2,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
    emissive: new THREE.Color('#24313c'),
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  const panels = new THREE.Mesh(panelGeo, panelMat);
  panels.castShadow = true;
  spinGroup.add(panels);

  // Team-colour equator band for instant orientation reading.
  const bandMat = new THREE.MeshBasicMaterial({
    color: '#00e5ff',
    transparent: true,
    opacity: 0.85,
    toneMapped: false,
  });
  const band = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.004, radius * 0.028, 8, 64), bandMat);
  band.rotation.x = Math.PI / 2;
  spinGroup.add(band);

  // soft contact halo
  return {
    root,
    spinGroup,
    update(ball) {
      root.position.copy(ball.pos);
      spinGroup.quaternion.copy(ball.rotation);
    },
    setAccent(color: string) {
      bandMat.color.set(color);
    },
    dispose() {
      tex.dispose();
      geo.dispose();
      panelGeo.dispose();
      mat.dispose();
      panelMat.dispose();
      bandMat.dispose();
      band.geometry.dispose();
    },
  };
}

type QualityTierLike = 'low' | 'medium' | 'high' | 'ultra';
