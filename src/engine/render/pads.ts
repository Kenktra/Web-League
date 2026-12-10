import * as THREE from 'three';
import type { BoostPad } from '../game/types';

export interface PadField {
  root: THREE.Group;
  update(pads: BoostPad[], time: number): void;
  dispose(): void;
}

/**
 * Visible boost pads: a glowing disc plus a ring that pulses while the pad is
 * up and shrinks to a faint marker while it respawns.
 */
export function createPadField(pads: BoostPad[]): PadField {
  const root = new THREE.Group();
  const items = pads.map((pad) => {
    const radius = pad.big ? 2.45 : 1.5;
    const color = pad.big ? '#ffb800' : '#7dffb0';
    const discGeo = new THREE.CircleGeometry(radius, pad.big ? 28 : 20);
    const discMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(pad.x, 0.05, pad.z);

    const ringGeo = new THREE.RingGeometry(radius * 0.88, radius, pad.big ? 32 : 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pad.x, 0.055, pad.z);

    root.add(disc, ring);
    return { disc, ring, discMat, ringMat };
  });

  return {
    root,
    update(live: BoostPad[], time: number) {
      for (let i = 0; i < items.length; i++) {
        const pad = live[i];
        if (!pad) continue;
        const it = items[i];
        const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + i * 0.7);
        const on = pad.active;
        it.disc.scale.setScalar(on ? 1 + pulse * 0.05 : 0.4);
        it.ring.scale.setScalar(on ? 1 + pulse * 0.03 : 0.44);
        it.discMat.opacity = on ? 0.38 + pulse * 0.18 : 0.04;
        it.ringMat.opacity = on ? 0.75 + pulse * 0.25 : 0.06;
      }
    },
    dispose() {
      for (const it of items) {
        it.disc.geometry.dispose();
        it.ring.geometry.dispose();
        it.discMat.dispose();
        it.ringMat.dispose();
      }
      root.removeFromParent();
    },
  };
}
