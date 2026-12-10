import * as THREE from 'three';
import { ARENA, BALL } from '../game/config';
import { createGlowTexture, createParticleTexture } from './materials';

const MAX_PARTICLES = 900;

interface Particle {
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  gravity: number;
  drag: number;
}

/**
 * One draw call for every spark, smoke puff and boost ember in the game.
 * Positions are CPU-integrated (900 particles is cheap) and rendered as
 * additive camera-facing sprites with per-particle colour and size.
 */
export class FxSystem {
  readonly root = new THREE.Group();
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;
  private points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private parts: Particle[] = [];
  private cursor = 0;
  private tex: THREE.Texture;

  private shadow: THREE.Mesh;
  private ring: THREE.Mesh;
  private ringMat: THREE.MeshBasicMaterial;
  private ringLife = 0;
  private burst: THREE.Mesh;
  private burstMat: THREE.MeshBasicMaterial;
  private burstLife = 0;
  private streak: THREE.Mesh;
  private streakMat: THREE.ShaderMaterial;

  constructor(camera: THREE.Camera) {
    this.pos = new Float32Array(MAX_PARTICLES * 3);
    this.col = new Float32Array(MAX_PARTICLES * 3);
    this.size = new Float32Array(MAX_PARTICLES);
    this.alpha = new Float32Array(MAX_PARTICLES);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.parts.push({ life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, size: 1, gravity: 0, drag: 1 });
      this.pos[i * 3 + 1] = -999;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.tex = createParticleTexture();
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: { uTex: { value: this.tex } },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = color;
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (300.0 / max(0.5, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vColor, t.a * vAlpha);
          if (gl_FragColor.a < 0.01) discard;
        }
      `,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.root.add(this.points);

    // ball contact shadow
    const shadowTex = createGlowTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)');
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(BALL.radius * 1.5, 24),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.55, depthWrite: false })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.renderOrder = 1;
    this.root.add(this.shadow);

    // goal shockwave ring on the floor
    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#00e5ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.08;
    this.ring.visible = false;
    this.root.add(this.ring);

    this.burstMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    });
    this.burst = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), this.burstMat);
    this.burst.visible = false;
    this.root.add(this.burst);

    // camera-attached speed streaks
    this.streakMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uSpeed: { value: 0 }, uBoost: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uSpeed;
        uniform float uBoost;
        float hash(float n) { return fract(sin(n) * 43758.5453); }
        void main() {
          vec2 p = vUv - 0.5;
          float r = length(p * vec2(1.6, 1.0));
          float a = atan(p.y, p.x);
          float streaks = 0.0;
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float lane = floor(a * (14.0 + fi * 6.0) + uTime * (1.5 + fi));
            float h = hash(lane * 1.37 + fi * 17.0);
            float d = abs(fract(a * (14.0 + fi * 6.0) + uTime * (1.5 + fi)) - 0.5);
            streaks += smoothstep(0.45, 0.0, d) * step(0.72, h) * (0.35 + 0.65 * h);
          }
          float edge = smoothstep(0.18, 0.62, r);
          float alpha = streaks * edge * uSpeed * 0.55 + uBoost * 0.05 * edge;
          vec3 col = mix(vec3(0.65, 0.95, 1.0), vec3(1.0, 0.6, 0.25), uBoost);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.streak = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.streakMat);
    this.streak.frustumCulled = false;
    this.streak.renderOrder = 999;
    this.streak.position.z = -0.4;
    this.streak.visible = false;
    camera.add(this.streak);
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: THREE.Color,
    size: number,
    life: number,
    gravity: number,
    drag: number
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    const p = this.parts[i];
    p.life = life;
    p.maxLife = life;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    p.gravity = gravity;
    p.drag = drag;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.col[i * 3] = color.r;
    this.col[i * 3 + 1] = color.g;
    this.col[i * 3 + 2] = color.b;
    this.size[i] = size;
    this.alpha[i] = 1;
  }

  boostTrail(pos: THREE.Vector3, color: THREE.Color, power = 1): void {
    const n = power > 0.7 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const c = color.clone().offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
      this.spawn(
        pos.x + (Math.random() - 0.5) * 0.28,
        pos.y + (Math.random() - 0.5) * 0.28,
        pos.z + (Math.random() - 0.5) * 0.28,
        (Math.random() - 0.5) * 2.2,
        (Math.random() - 0.5) * 2.2 + 1.1,
        (Math.random() - 0.5) * 2.2,
        c,
        0.32 + Math.random() * 0.3,
        0.34 + Math.random() * 0.22,
        1.2,
        0.88
      );
    }
  }

  tireSmoke(pos: THREE.Vector3, speed: number): void {
    for (let i = 0; i < 2; i++) {
      this.spawn(
        pos.x + (Math.random() - 0.5) * 1.6,
        pos.y + Math.random() * 0.2,
        pos.z + (Math.random() - 0.5) * 2.4,
        (Math.random() - 0.5) * 2.5,
        0.9 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2.5,
        new THREE.Color('#9fb2c2').multiplyScalar(0.5 + speed * 0.01),
        0.6 + Math.random() * 0.5,
        0.6 + Math.random() * 0.4,
        -0.6,
        0.9
      );
    }
  }

  hitBurst(pos: THREE.Vector3, color: THREE.Color, power: number, count = 14): void {
    const n = Math.round(count * (0.4 + power));
    for (let i = 0; i < n; i++) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize();
      const speed = (2 + Math.random() * 13) * (0.4 + power);
      this.spawn(
        pos.x,
        pos.y,
        pos.z,
        dir.x * speed,
        dir.y * speed,
        dir.z * speed,
        color.clone().offsetHSL((Math.random() - 0.5) * 0.06, 0, Math.random() * 0.2),
        0.24 + Math.random() * 0.32,
        0.3 + Math.random() * 0.35,
        9,
        0.86
      );
    }
  }

  goalBurst(pos: THREE.Vector3, color: THREE.Color): void {
    for (let i = 0; i < 160; i++) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize();
      const speed = 6 + Math.random() * 26;
      this.spawn(
        pos.x,
        pos.y,
        pos.z,
        dir.x * speed,
        dir.y * speed + 4,
        dir.z * speed,
        color.clone().offsetHSL((Math.random() - 0.5) * 0.08, 0.1, Math.random() * 0.3),
        0.35 + Math.random() * 0.6,
        0.9 + Math.random() * 1.2,
        7,
        0.93
      );
    }
    this.ring.position.set(pos.x, 0.09, pos.z);
    this.ringMat.color.copy(color);
    this.ringLife = 1.4;
    this.ring.visible = true;
    this.burst.position.copy(pos);
    this.burstMat.color.copy(color);
    this.burstLife = 1.2;
    this.burst.visible = true;
  }

  pickup(pos: THREE.Vector3, color: THREE.Color, big: boolean): void {
    const count = big ? 34 : 14;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (big ? 5 : 3) + Math.random() * 5;
      this.spawn(
        pos.x,
        pos.y + Math.random() * 1.4,
        pos.z,
        Math.cos(a) * s,
        3 + Math.random() * (big ? 9 : 4),
        Math.sin(a) * s,
        color,
        0.2 + Math.random() * 0.3,
        0.5 + Math.random() * 0.4,
        6,
        0.9
      );
    }
  }

  demoBurst(pos: THREE.Vector3, color: THREE.Color): void {
    this.hitBurst(pos, color, 1, 40);
    this.hitBurst(pos, new THREE.Color('#ffb800'), 1, 24);
    this.ring.position.set(pos.x, 0.09, pos.z);
    this.ringMat.color.copy(color);
    this.ringLife = 1.0;
    this.ring.visible = true;
  }

  ballTrail(pos: THREE.Vector3, speed: number): void {
    if (speed < 26) return;
    if (Math.random() > 0.55) return;
    this.spawn(
      pos.x + (Math.random() - 0.5) * 1.2,
      pos.y + (Math.random() - 0.5) * 1.2,
      pos.z + (Math.random() - 0.5) * 1.2,
      0,
      0.4,
      0,
      new THREE.Color('#8fe6ff').multiplyScalar(0.6),
      0.5 + Math.random() * 0.4,
      0.28,
      0,
      0.9
    );
  }

  setBallShadow(pos: THREE.Vector3): void {
    this.shadow.position.set(pos.x, 0.055, pos.z);
    const h = Math.max(0, pos.y - BALL.radius);
    const scale = 1 + h * 0.035;
    this.shadow.scale.setScalar(scale);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0.03, 0.5 - h * 0.014);
    this.shadow.visible = Math.abs(pos.x) < ARENA.halfWidth && Math.abs(pos.z) < ARENA.halfLength + ARENA.goalDepth;
  }

  setSpeed(speed01: number, boost: number): void {
    this.streak.visible = speed01 > 0.02;
    this.streakMat.uniforms.uSpeed.value = speed01;
    this.streakMat.uniforms.uBoost.value = boost;
  }

  update(dt: number, time: number): void {
    this.streakMat.uniforms.uTime.value = time;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.parts[i];
      if (p.life <= 0) {
        if (this.alpha[i] !== 0) this.alpha[i] = 0;
        continue;
      }
      p.life -= dt;
      const k = Math.max(0, p.life / p.maxLife);
      p.vy += p.gravity * dt;
      const dragK = Math.pow(p.drag, dt * 60);
      p.vx *= dragK;
      p.vy *= dragK;
      p.vz *= dragK;
      this.pos[i * 3] += p.vx * dt;
      this.pos[i * 3 + 1] += p.vy * dt;
      this.pos[i * 3 + 2] += p.vz * dt;
      if (this.pos[i * 3 + 1] < 0.06) {
        this.pos[i * 3 + 1] = 0.06;
        p.vy = Math.abs(p.vy) * 0.25;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      this.alpha[i] = k;
      this.size[i] = p.size * (0.6 + k * 0.6);
    }
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;

    if (this.ringLife > 0) {
      this.ringLife -= dt;
      const t = 1 - Math.max(0, this.ringLife) / 1.4;
      this.ring.scale.setScalar(1 + t * 26);
      this.ringMat.opacity = Math.max(0, 1 - t) * 0.85;
      this.ring.visible = this.ringLife > 0;
    }
    if (this.burstLife > 0) {
      this.burstLife -= dt;
      const t = 1 - Math.max(0, this.burstLife) / 1.2;
      this.burst.scale.setScalar(1 + t * 22);
      this.burstMat.opacity = Math.max(0, 1 - t) * 0.5;
      this.burst.visible = this.burstLife > 0;
    }
  }

  reset(): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.parts[i].life = 0;
      this.alpha[i] = 0;
      this.pos[i * 3 + 1] = -999;
    }
    this.ringLife = 0;
    this.burstLife = 0;
    this.ring.visible = false;
    this.burst.visible = false;
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.tex.dispose();
    this.streak.geometry.dispose();
    this.streakMat.dispose();
    this.ring.geometry.dispose();
    this.ringMat.dispose();
    this.burst.geometry.dispose();
    this.burstMat.dispose();
    (this.shadow.material as THREE.Material).dispose();
    this.shadow.geometry.dispose();
  }
}
