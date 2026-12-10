import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GameAudio } from '../audio/sound';
import { ARENA_THEMES, CAR_PRESETS } from '../../data/cars';
import { ARENA, BALL, CAR, KICKOFF, PHYS } from '../game/config';
import { TUNE } from '../game/tuning';
import { createPadField, type PadField } from '../render/pads';
import { createCar } from '../game/car';
import { ballSpeedKmh } from '../game/ball';
import { MatchSim, type MatchEvent } from '../game/match';
import type {
  ArenaId,
  ArenaTheme,
  CarConfig,
  CarState,
  HudState,
  MatchConfig,
  MatchResult,
  Settings,
  Team,
} from '../game/types';
import { InputManager } from './input';
import { CameraRig } from './camera';
import { createStudioEnvironment } from '../render/materials';
import { createStadium, type Stadium } from '../render/stadium';
import { createCarVisual, type CarVisual } from '../render/car';
import { createBallVisual, type BallVisual } from '../render/ball';
import { FxSystem } from '../render/fx';

export type UiEvent =
  | { type: 'goal'; team: Team; label: string }
  | { type: 'countdown'; value: number }
  | { type: 'go' }
  | { type: 'overtime' }
  | { type: 'end'; result: MatchResult }
  | { type: 'toast'; text: string; tone: 'info' | 'good' | 'bad' }
  | { type: 'save'; team: Team }
  | { type: 'shot'; team: Team }
  | { type: 'demo'; team: Team };

export interface EngineOptions {
  container: HTMLElement;
  settings: Settings;
  carConfig: CarConfig;
  arena: ArenaId;
  onHud: (hud: HudState) => void;
  onEvent: (event: UiEvent) => void;
}

const QUALITY = {
  low: { dpr: 1, shadows: false, shadowMap: 512, crowd: 0.5, bloom: false },
  medium: { dpr: 1.25, shadows: true, shadowMap: 1024, crowd: 0.8, bloom: false },
  high: { dpr: 1.6, shadows: true, shadowMap: 2048, crowd: 1, bloom: true },
  ultra: { dpr: 2, shadows: true, shadowMap: 2048, crowd: 1, bloom: true },
} as const;

const CLOCK_FMT = (s: number): string => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

const MENU_CENTER = new THREE.Vector3(0, 1.2, 0);
const ZERO_STATS = { goals: 0, shots: 0, saves: 0, touches: 0, topSpeed: 0 };

export class GameEngine {
  readonly audio = new GameAudio();
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cameraRig: CameraRig;
  private input: InputManager;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private env: THREE.Texture;
  private stadium: Stadium;
  private stadiumTheme: ArenaTheme;
  private fx: FxSystem;
  private ballVisual: BallVisual | null = null;
  private playerVisual: CarVisual;
  private botVisual: CarVisual | null = null;
  private padField: PadField | null = null;
  private showroomCar: CarState;
  private ballState = { pos: new THREE.Vector3(4.2, BALL.radius, 3.4), rotation: new THREE.Quaternion() };
  private ballGroup = new THREE.Group();
  private podium: THREE.Group;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private settings: Settings;
  private carConfig: CarConfig;
  private arenaId: ArenaId;
  private view: 'menu' | 'garage' | 'match' = 'menu';
  private paused = false;
  private match: MatchSim | null = null;
  private accumulator = 0;
  // Render interpolation: the simulation is fixed at 120 Hz, the screen is not.
  private readonly prevPlayerPos = new THREE.Vector3();
  private readonly prevPlayerQuat = new THREE.Quaternion();
  private readonly prevBotPos = new THREE.Vector3();
  private readonly prevBotQuat = new THREE.Quaternion();
  private readonly prevBallPos = new THREE.Vector3();
  private readonly prevBallQuat = new THREE.Quaternion();
  private readonly interpBall = { pos: new THREE.Vector3(), rotation: new THREE.Quaternion(), radius: 0 };
  private interpAlpha = 0;
  private last = performance.now();
  private elapsed = 0;
  private hudTimer = 0;
  private resultSent = false;
  private goalCamTeam: Team | null = null;
  private goalCamTimer = 0;
  private disposed = false;
  private frameId = 0;
  private onHud: (hud: HudState) => void;
  private onEvent: (event: UiEvent) => void;
  private resizeObserver: ResizeObserver;
  private lastHud: HudState;
  private eventKey = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private degraded = false;
  private ballTarget = new THREE.Vector3();
  private lookAt = new THREE.Vector3();
  private hudInterval: number;

  constructor(opts: EngineOptions) {
    this.container = opts.container;
    this.settings = opts.settings;
    this.carConfig = opts.carConfig;
    this.arenaId = opts.arena;
    this.onHud = opts.onHud;
    this.onEvent = opts.onEvent;
    this.hudInterval = 1 / 24;

    const q = QUALITY[this.settings.quality];
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.settings.quality !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.dpr));
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.cameraRig = new CameraRig(
      (this.container.clientWidth || window.innerWidth) / (this.container.clientHeight || window.innerHeight)
    );
    this.scene.add(this.cameraRig.camera);
    this.scene.fog = new THREE.FogExp2(new THREE.Color(ARENA_THEMES[this.arenaId].fog), ARENA_THEMES[this.arenaId].fogDensity);
    this.scene.background = new THREE.Color(ARENA_THEMES[this.arenaId].sky[0]);

    this.env = createStudioEnvironment(this.renderer);
    this.scene.environment = this.env;

    const skyTint = new THREE.Color(ARENA_THEMES[this.arenaId].ambient).lerp(new THREE.Color('#9fd6ee'), 0.45);
    this.hemi = new THREE.HemisphereLight(skyTint, 0x050a10, 2.35);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(new THREE.Color(ARENA_THEMES[this.arenaId].sun), 3.4);
    this.sun.position.set(30, 52, 24);
    this.sun.castShadow = this.settings.shadows;
    this.sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    const cam = this.sun.shadow.camera;
    cam.left = -58;
    cam.right = 58;
    cam.top = 58;
    cam.bottom = -58;
    cam.near = 1;
    cam.far = 160;
    this.sun.shadow.bias = -0.0007;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    const rim = new THREE.SpotLight(new THREE.Color(ARENA_THEMES[this.arenaId].accentA), 420, 110, 0.75, 0.55, 1.3);
    rim.position.set(-18, 24, -40);
    rim.target.position.set(0, 0, 0);
    this.scene.add(rim, rim.target);
    const rim2 = new THREE.SpotLight(new THREE.Color(ARENA_THEMES[this.arenaId].accentB), 340, 110, 0.8, 0.6, 1.3);
    rim2.position.set(16, 22, 42);
    rim2.target.position.set(0, 0, 0);
    this.scene.add(rim2, rim2.target);

    this.stadiumTheme = ARENA_THEMES[this.arenaId];
    this.stadium = createStadium(this.stadiumTheme, this.settings.quality);
    this.scene.add(this.stadium.root);

    this.showroomCar = createCar('blue', this.carConfig.model, 0, CAR.rideHeight, 0, 0.4, true);
    this.playerVisual = createCarVisual(this.carConfig, this.settings.quality);
    this.scene.add(this.playerVisual.root);
    this.ballVisual = createBallVisual(this.settings.quality);
    this.ballGroup.add(this.ballVisual.root);
    this.scene.add(this.ballGroup);

    this.fx = new FxSystem(this.cameraRig.camera);

    this.podium = this.buildPodium();
    this.scene.add(this.podium);

    this.input = new InputManager(() => {
      // pause is handled by the UI through the HUD snapshot; keydown also
      // raises a one-shot event the app can subscribe to via the callback.
      this.pauseRequest?.();
    });

    this.lastHud = {
      phase: 'countdown',
      timeLeft: this.settings.duration,
      blueScore: 0,
      orangeScore: 0,
      playerBoost: 34,
      playerSpeed: 0,
      ballSpeed: 0,
      supersonic: false,
      playerBoosting: false,
      blueStats: ZERO_STATS,
      orangeStats: ZERO_STATS,
      ballCam: this.settings.ballCam,
      boost: 0,
      countdown: 0,
      overtime: false,
      lastEvent: '',
      eventKey: 0,
      carOnGround: true,
      ballIndicator: { x: 0, y: 0, visible: false },
      touchName: '',
    };

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.resize);

    this.internalTick();
    // Diagnostics hook (used by the automated smoke test).
    (window as unknown as { __PL__?: GameEngine }).__PL__ = this;
  }

  onPauseRequest(cb: () => void): void {
    this.pauseRequest = cb;
  }
  private pauseRequest?: () => void;

  private buildPodium(): THREE.Group {
    const root = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.7, 0.32, 64),
      new THREE.MeshStandardMaterial({ color: '#070b10', metalness: 0.85, roughness: 0.28 })
    );
    base.position.y = 0.16;
    base.receiveShadow = true;
    root.add(base);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.42, 0.045, 8, 96),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(this.carConfig.accent), toneMapped: false })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.33;
    root.add(ring);
    const inner = new THREE.Mesh(
      new THREE.CircleGeometry(3.1, 64),
      new THREE.MeshBasicMaterial({ color: '#05080c' })
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.34;
    root.add(inner);
    const glow = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 3.3, 64),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(this.carConfig.accent),
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.345;
    root.add(glow);
    root.visible = false;
    return root;
  }

  setView(view: 'menu' | 'garage' | 'match'): void {
    this.view = view;
    this.podium.visible = view === 'garage';
    this.playerVisual.root.visible = view !== 'match' || !!this.match;
    this.ballGroup.visible = view === 'garage';
    if (view !== 'match') {
      this.paused = false;
    }
    if (view === 'garage') {
      this.ballGroup.position.set(4.8, BALL.radius, 3.1);
      this.ballVisual?.update({ pos: new THREE.Vector3(4.8, BALL.radius, 3.1), rotation: new THREE.Quaternion(), radius: BALL.radius });
    }
    this.cameraRig.time = 0;
  }

  startMatch(config: MatchConfig): void {
    this.leaveMatch(false);
    this.settings = { ...this.settings, duration: config.duration };
    this.paused = false;
    this.resultSent = false;
    this.modeArena = config.arena;
    this.applyArena(config.arena);
    this.playerVisual.setConfig(config.carConfig);
    this.carConfig = config.carConfig;
    this.match = new MatchSim(config);
    this.view = 'match';
    this.podium.visible = false;
    this.ballGroup.visible = false;
    this.playerVisual.root.visible = true;
    this.createBotVisual(config.carConfig);
    this.padField?.dispose();
    this.padField = createPadField(this.match.pads);
    this.scene.add(this.padField.root);
    this.fx.reset();
    this.accumulator = 0;
    this.last = performance.now();
    this.elapsed = 0;
    this.goalCamTimer = 0;
    this.goalCamTeam = null;
    this.cameraRig.ballCam = this.settings.ballCam;
    this.snapInterpolation();
    this.syncVisuals(0);
  }

  private snapshotInterpolation(): void {
    const m = this.match;
    if (!m) return;
    // A teleport (kickoff, goal reset, demo respawn) must not smear the frame.
    if (this.prevPlayerPos.distanceToSquared(m.player.pos) > 36 || this.prevBallPos.distanceToSquared(m.ball.pos) > 144) {
      this.snapInterpolation();
      return;
    }
    this.prevPlayerPos.copy(m.player.pos);
    this.prevPlayerQuat.copy(m.player.quat);
    this.prevBotPos.copy(m.bot.pos);
    this.prevBotQuat.copy(m.bot.quat);
    this.prevBallPos.copy(m.ball.pos);
    this.prevBallQuat.copy(m.ball.rotation);
  }

  /** Remove the visual interpolation gap after a teleport (start, reset). */
  private snapInterpolation(): void {
    const m = this.match;
    if (!m) return;
    this.prevPlayerPos.copy(m.player.pos);
    this.prevPlayerQuat.copy(m.player.quat);
    this.prevBotPos.copy(m.bot.pos);
    this.prevBotQuat.copy(m.bot.quat);
    this.prevBallPos.copy(m.ball.pos);
    this.prevBallQuat.copy(m.ball.rotation);
    this.interpAlpha = 1;
  }

  private createBotVisual(playerConfig: CarConfig): void {
    if (this.botVisual) {
      this.scene.remove(this.botVisual.root);
      this.botVisual.dispose();
    }
    const preset = this.match?.config.difficulty === 'legend' ? CAR_PRESETS[3] : CAR_PRESETS[2];
    const botConfig: CarConfig = {
      ...preset.config,
      primary: '#ff4d12',
      secondary: '#200a04',
      accent: '#ffb800',
      boost: '#ff7a1a',
    };
    void playerConfig;
    this.botVisual = createCarVisual(botConfig, this.settings.quality);
    this.scene.add(this.botVisual.root);
  }

  leaveMatch(showMenu = true): void {
    if (this.botVisual) {
      this.scene.remove(this.botVisual.root);
      this.botVisual.dispose();
      this.botVisual = null;
    }
    this.match = null;
    this.fx.reset();
          this.ballGroup.visible = false;
      if (showMenu) {
      this.view = 'menu';
      this.podium.visible = false;
      this.playerVisual.root.visible = true;
      this.ballGroup.position.set(4.4, BALL.radius, 3.6);
      this.showroomCar.pos.set(0, CAR.rideHeight, 0);
      this.playerVisual.root.position.copy(this.showroomCar.pos);
      this.playerVisual.root.quaternion.identity();
      this.playerVisual.root.visible = true;
    }
  }

  restartMatch(): void {
    if (!this.match) return;
    this.match.restart();
    this.resultSent = false;
    this.fx.reset();
    this.paused = false;
    this.goalCamTimer = 0;
    this.goalCamTeam = null;
    this.cameraRig.reset(this.match.player);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.audio.crowd(paused ? 0.15 : this.view === 'match' ? 0.5 : 0.25);
  }

  get isPaused(): boolean {
    return this.paused;
  }

  applyArena(id: ArenaId): void {
    if (this.arenaId === id) {
      this.modeArena = id;
      return;
    }
    this.arenaId = id;
    this.modeArena = id;
    this.stadiumTheme = ARENA_THEMES[id];
    this.scene.remove(this.stadium.root);
    this.stadium.dispose();
    this.stadium = createStadium(this.stadiumTheme, this.settings.quality);
    this.scene.add(this.stadium.root);
    this.scene.fog = new THREE.FogExp2(new THREE.Color(this.stadiumTheme.fog), this.stadiumTheme.fogDensity);
    this.scene.background = new THREE.Color(this.stadiumTheme.sky[0]);
    (this.hemi.color as THREE.Color).set(this.stadiumTheme.ambient);
    (this.sun.color as THREE.Color).set(this.stadiumTheme.sun);
    this.playerVisual.setConfig(this.carConfig);
  }

  private modeArena: ArenaId = 'docks';

  setCarConfig(config: CarConfig, rebuild = false): void {
    const modelChanged = !this.carConfig || config.model !== this.carConfig.model || rebuild;
    this.carConfig = config;
    if (modelChanged) {
      const old = this.playerVisual;
      this.scene.remove(old.root);
      old.dispose();
      this.playerVisual = createCarVisual(config, this.settings.quality);
      this.scene.add(this.playerVisual.root);
      this.showroomCar = createCar('blue', config.model, this.showroomCar.pos.x, this.showroomCar.pos.y, this.showroomCar.pos.z, 0.4, true);
    } else {
      this.playerVisual.setConfig(config);
    }
    this.updatePodiumColor(config.accent);
  }

  private podiumRing: THREE.Mesh | null = null;
  private updatePodiumColor(color: string): void {
    this.podium.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const m = o.material as THREE.MeshBasicMaterial;
        if (m && (m as THREE.MeshBasicMaterial).toneMapped === false) m.color.set(color);
        else if (m && m.color && m.transparent) m.color.set(color);
      }
    });
    void this.podiumRing;
  }

  updateSettings(settings: Settings): void {
    const qualityChanged = settings.quality !== this.settings.quality;
    const shadowsChanged = settings.shadows !== this.settings.shadows;
    const bloomChanged = settings.bloom !== this.settings.bloom;
    this.settings = settings;
    this.renderer.shadowMap.enabled = settings.shadows;
    this.sun.castShadow = settings.shadows;
    this.cameraRig.ballCam = settings.ballCam;
    if (qualityChanged) {
      const q = QUALITY[settings.quality];
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.dpr));
      this.resize();
      this.scene.remove(this.stadium.root);
      this.stadium.dispose();
      this.stadium = createStadium(this.stadiumTheme, settings.quality);
      this.scene.add(this.stadium.root);
      this.rainbow = 0;
      this.setupBloom();
    } else if (shadowsChanged || bloomChanged) {
      if (shadowsChanged) {
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null;
      }
      this.setupBloom();
    }
    if (this.audio.ready) this.audio.setVolume(settings.volume);
  }
  private rainbow = 0;

  private setupBloom(): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
    }
    const q = QUALITY[this.settings.quality];
    if (this.settings.bloom && q.bloom) {
      const size = this.renderer.getSize(new THREE.Vector2());
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.cameraRig.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.5, 0.55, 0.9);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
    }
  }

  private resize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.cameraRig.setAspect(w / Math.max(1, h));
    this.composer?.setSize(w, h);
  }

  private syncVisuals(dt: number): void {
    if (this.match) {
      const p = this.match.player;
      const a = this.interpAlpha;
      this.playerVisual.root.position.lerpVectors(this.prevPlayerPos, p.pos, a);
      this.playerVisual.root.quaternion.slerpQuaternions(this.prevPlayerQuat, p.quat, a);
      this.playerVisual.root.visible = !p.isDemoed;
      this.playerVisual.update(p, p.boosting, this.elapsed, dt);
      const b = this.match.bot;
      if (this.botVisual) {
        this.botVisual.root.position.lerpVectors(this.prevBotPos, b.pos, a);
        this.botVisual.root.quaternion.slerpQuaternions(this.prevBotQuat, b.quat, a);
        this.botVisual.root.visible = !b.isDemoed;
        this.botVisual.update(b, b.boosting, this.elapsed, dt);
      }
      const ball = this.match.ball;
      this.interpBall.pos.lerpVectors(this.prevBallPos, ball.pos, a);
      this.interpBall.rotation.slerpQuaternions(this.prevBallQuat, ball.rotation, a);
      this.interpBall.radius = ball.radius;
      this.ballVisual?.update(this.interpBall);
      this.fx.setBallShadow(this.match.ball.pos);
      const speed01 = Math.min(1, Math.max(0, (p.speed - 22) / 18));
      this.fx.setSpeed(speed01, p.boosting ? 1 : 0);
    } else {
      this.playerVisual.root.position.copy(this.showroomCar.pos);
      const spin = this.view === 'garage' ? 0.42 + Math.sin(this.elapsed * 0.25) * 0.12 : 0.6;
      this.playerVisual.root.rotation.set(0, spin, 0);
      this.playerVisual.root.visible = true;
      this.playerVisual.update(this.showroomCar, false, this.elapsed, dt);
      this.ballVisual?.update({ pos: this.ballGroup.position, rotation: new THREE.Quaternion(), radius: BALL.radius });
      this.fx.setSpeed(0, 0);
    }
  }

  private handleEvents(events: MatchEvent[]): void {
    for (const ev of events) {
      switch (ev.kind) {
        case 'goal':
          this.audio.goal();
          this.fx.goalBurst(ev.position, new THREE.Color(ev.team === 'blue' ? '#00e5ff' : '#ff6e1a'));
          this.cameraRig.addShake(0.85);
          this.goalCamTeam = ev.team;
          this.goalCamTimer = 4.2;
          this.stadium.setGoalFlash(ev.team, 1);
          this.onEvent({ type: 'goal', team: ev.team, label: ev.label });
          break;
        case 'countdown':
          this.audio.countdown(ev.value === 1);
          this.onEvent({ type: 'countdown', value: ev.value });
          break;
        case 'go':
          this.audio.kickoff();
          this.onEvent({ type: 'go' });
          break;
        case 'overtime':
          this.audio.save();
          this.onEvent({ type: 'overtime' });
          break;
        case 'ballBounce':
          if (ev.surface === 'post') {
            this.audio.postHit(ev.power);
            this.fx.hitBurst(ev.position, new THREE.Color('#ffe9b0'), ev.power, 10);
          } else {
            this.audio.ballHit(ev.power);
            this.audio.wallHit(ev.power * 0.5);
            this.fx.hitBurst(ev.position, new THREE.Color('#cfefff'), ev.power, 8);
          }
          this.cameraRig.addShake(ev.power * 0.12);
          break;
        case 'pickup':
          this.audio.pickup(ev.big);
          this.fx.pickup(ev.position, new THREE.Color(ev.big ? '#ffb800' : '#7dffb0'), ev.big);
          break;
        case 'touch':
          if (ev.power > 0.35) {
            this.audio.carHit(ev.power);
            this.cameraRig.addShake(ev.power * 0.3);
          }
          break;
        case 'jump':
          if (ev.double) this.audio.doubleJump();
          else this.audio.jump();
          break;
        case 'flip':
          this.audio.flip();
          break;
        case 'flipCancel':
          this.audio.flip();
          this.fx.hitBurst(ev.position, new THREE.Color('#7dffb0'), 0.35, 8);
          this.cameraRig.addShake(0.03);
          break;
        case 'speedFlip':
          this.audio.flip();
          this.cameraRig.addShake(0.08);
          break;
        case 'flipReset': {
          this.audio.pickup(true);
          this.fx.hitBurst(ev.position, new THREE.Color('#00e5ff'), 0.7, 20);
          this.cameraRig.addShake(0.07);
          const now = this.elapsed;
          if (now - this.lastFlipResetToast > 1.2) {
            this.lastFlipResetToast = now;
            this.onEvent({ type: 'toast', text: 'FLIP RESET', tone: 'good' });
          }
          break;
        }
        case 'pinch':
          this.audio.ballHit(1);
          this.fx.hitBurst(ev.position, new THREE.Color('#ffb800'), Math.min(1, ev.power), 22);
          this.cameraRig.addShake(ev.power * 0.35);
          break;
        case 'save':
          this.audio.save();
          this.onEvent({ type: 'save', team: ev.team });
          break;
        case 'shot':
          this.onEvent({ type: 'shot', team: ev.team });
          break;
        case 'demo':
          this.fx.demoBurst(ev.position, new THREE.Color('#ffb800'));
          this.audio.carHit(1);
          this.cameraRig.addShake(0.7);
          if (this.match) {
            const p = this.match.player;
            this.onEvent({ type: 'demo', team: ev.team });
            this.fx.hitBurst(p.pos, new THREE.Color('#ff6e1a'), 1, 30);
          }
          break;
        case 'wallHit':
          this.audio.wallHit(ev.power);
          break;
        case 'land':
          this.audio.land(ev.power);
          if (ev.power > 0.25) this.fx.tireSmoke(this.match?.player.pos ?? this.showroomCar.pos, 14);
          break;
        case 'end':
          this.resultSent = true;
          this.audio.matchEnd(ev.result.win);
          this.onEvent({ type: 'end', result: ev.result });
          break;
        default:
          break;
      }
    }
  }

  private emitHud(): void {
    const match = this.match;
    const fallback = this.lastHud;
    let hud: HudState;
    if (!match) {
      hud = {
        ...fallback,
        phase: 'countdown',
        timeLeft: this.settings.duration,
        blueScore: 0,
        orangeScore: 0,
        playerBoost: 34,
        playerSpeed: 0,
        ballSpeed: 0,
        supersonic: false,
        playerBoosting: false,
        blueStats: ZERO_STATS,
        orangeStats: ZERO_STATS,
        ballCam: this.settings.ballCam,
        countdown: 0,
        overtime: false,
      };
    } else {
      const p = match.player;
      const cam = this.cameraRig.camera;
      const projected = this.ballTarget.copy(match.ball.pos).project(cam);
      const offscreen = Math.abs(projected.x) > 0.92 || Math.abs(projected.y) > 0.92 || projected.z > 1;
      hud = {
        phase: match.phase,
        timeLeft: match.timeLeft,
        blueScore: match.score.blue,
        orangeScore: match.score.orange,
        playerBoost: p.boost,
        playerSpeed: p.speed * 3.6 * 1.55,
        ballSpeed: ballSpeedKmh(match.ball),
        supersonic: p.supersonic,
        playerBoosting: p.boosting,
        blueStats: {
          goals: match.player.stat.goals,
          shots: match.player.stat.shots,
          saves: match.player.stat.saves,
          touches: match.player.stat.touches,
          topSpeed: Math.round(match.player.stat.topSpeed * 3.6 * 1.55),
        },
        orangeStats: {
          goals: match.bot.stat.goals,
          shots: match.bot.stat.shots,
          saves: match.bot.stat.saves,
          touches: match.bot.stat.touches,
          topSpeed: Math.round(match.bot.stat.topSpeed * 3.6 * 1.55),
        },
        ballCam: this.cameraRig.ballCam,
        boost: p.boost,
        countdown: Math.max(0, Math.ceil(match.countdown)),
        overtime: match.overtime,
        lastEvent: fallback.lastEvent,
        eventKey: fallback.eventKey,
        carOnGround: p.onGround,
        ballIndicator: {
          x: Math.max(-1, Math.min(1, projected.x)),
          y: Math.max(-1, Math.min(1, projected.y)),
          visible: offscreen,
        },
        touchName: '',
      };
      this.stadium.setScore(match.score.blue, match.score.orange, CLOCK_FMT(match.timeLeft));
    }
    this.lastHud = hud;
    this.onHud(hud);
  }

  enableAudio(): void {
    this.audio.init();
    this.audio.setVolume(this.settings.volume);
    this.audio.setMuted(false);
  }

  private internalTick = (): void => {
    if (this.disposed) return;
    this.frameId = requestAnimationFrame(this.internalTick);
    const now = performance.now();
    let dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.view !== 'match' || this.paused) dt = Math.min(dt, 0.033);
    this.elapsed += dt;

    // adaptive quality: if we can't hold 45fps, drop the pixel ratio once
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum > 2.5) {
      const fps = this.fpsFrames / this.fpsAccum;
      if (fps < 42 && !this.degraded && this.renderer.getPixelRatio() > 1) {
        this.degraded = true;
        this.renderer.setPixelRatio(1);
        this.resize();
      }
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.input.pollPad();

    if (this.view === 'match' && this.match) {
      if (!this.paused && this.match.phase !== 'ended') {
        this.accumulator += dt;
        let steps = 0;
        while (this.accumulator >= PHYS.step && steps < PHYS.maxStepsPerFrame) {
          const input = this.input.sample(this.settings);
          if (this.input.takeBallCamEdge()) {
            this.cameraRig.ballCam = !this.cameraRig.ballCam;
            this.settings.ballCam = this.cameraRig.ballCam;
          }
          if (this.input.takeResetEdge()) {
            const p = this.match.player;
            p.pos.set(0, CAR.rideHeight, p.team === 'blue' ? -24 : 24);
            p.vel.set(0, 0, 0);
            p.quat.identity();
            p.angVel.set(0, 0, 0);
            p.angVelLocal.set(0, 0, 0);
            p.dodgeTime = 0;
            p.jumpsUsed = 0;
            p.onGround = true;
            p.groundLock = 0;
            if (this.match.config.training) this.match.resetBallCenter();
            this.snapInterpolation();
            this.fx.hitBurst(p.pos, new THREE.Color('#00e5ff'), 0.6, 12);
          }
          this.snapshotInterpolation();
          this.match.step(PHYS.step, input);
          this.input.consumeEdges();
          this.accumulator -= PHYS.step;
          steps++;
          if (this.match.events.length) this.handleEvents(this.match.events);
          if ((this.match.phase as string) === 'ended' && !this.resultSent) {
            this.match.forceEnd();
            this.handleEvents(this.match.events);
          }
        }
        if (steps >= PHYS.maxStepsPerFrame) this.accumulator = 0;
        this.interpAlpha = Math.min(1, Math.max(0, this.accumulator / PHYS.step));

        const p = this.match.player;
        if (p.boosting) {
          const accent = new THREE.Color(this.carConfig.boost);
          for (const emitter of this.playerVisual.boostEmitters) {
            emitter.getWorldPosition(this.lookAt);
            this.fx.boostTrail(this.lookAt, accent, 1);
          }
        }
        if (p.drifting && p.onGround && p.speed > 8) {
          this.fx.tireSmoke(p.pos, p.speed);
        }
        this.fx.ballTrail(this.match.ball.pos, this.match.ball.vel.length());
        this.audio.engine(Math.min(1, p.speed / TUNE.maxBoostSpeed), p.boosting, p.onGround);
        this.audio.screech(p.powerslide && p.onGround ? Math.min(1, p.speed / 16) : 0);
        const ball = this.match.ball;
        this.audio.ballRoll(Math.min(1, ball.vel.length() / 35), ball.pos.y < ball.radius + 1.2);
        this.audio.crowd(this.match.phase === 'goal' ? 1 : 0.55);
      } else {
        this.audio.engine(0, false, true);
        this.audio.screech(0);
        this.audio.ballRoll(0, false);
      }

      if (this.goalCamTimer > 0 && this.goalCamTeam) {
        this.goalCamTimer -= dt;
        this.lookAt.copy(this.match.ball.pos).lerp(this.match.player.pos, 0.25);
        this.cameraRig.goalOrbit(dt, this.match.ball.pos, this.lookAt, this.goalCamTeam);
      } else {
        this.cameraRig.chase(dt, this.match.player, this.match.ball.pos, this.settings, this.paused);
      }
    } else {
      this.audio.engine(0, false, true);
      this.audio.screech(0);
      this.audio.ballRoll(0, false);
      this.audio.crowd(this.view === 'garage' ? 0.1 : 0.22);
      this.showroomCar.wheelSpin += dt * 0.4;
      if (this.view === 'garage') {
        this.cameraRig.showroom(dt, this.showroomCar, this.settings, 1.1);
      } else {
        // Pull back and centre the shot on narrow (portrait) viewports.
        const aspect = this.cameraRig.camera.aspect || 1.6;
        const wide = Math.min(1.5, Math.max(0.5, aspect / 1.75));
        this.cameraRig.menuOrbit(
          dt,
          MENU_CENTER,
          13.2 * (1 + (1.5 - wide) * 0.42),
          5.6 + (1.5 - wide) * 1.6,
          -3.1 * wide
        );
      }
    }

    this.syncVisuals(dt);
    if (this.padField) {
      this.padField.root.visible = this.view === 'match';
      this.padField.update(this.match?.pads ?? [], this.elapsed);
    }
    this.fx.update(dt, this.elapsed);
    this.stadium.update(this.elapsed, dt, this.match?.ball.pos ?? this.showroomCar.pos);
    this.hudTimer += dt;
    if (this.hudTimer >= this.hudInterval) {
      this.hudTimer = 0;
      this.emitHud();
    }

    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.cameraRig.camera);
  };

  get matchRef(): MatchSim | null {
    return this.match;
  }

  private lastFlipResetToast = -10;

  /** Live physics readout for the debug overlay. */
  debugSnapshot(): Record<string, unknown> | null {
    const m = this.match;
    if (!m) return null;
    const p = m.player;
    const b = m.ball;
    const now = p.clock;
    return {
      speed: +p.speed.toFixed(2),
      kmh: Math.round(p.speed * 5.58),
      boost: +p.boost.toFixed(1),
      mode: p.onGround ? (p.surfaceNormal.y > 0.6 ? 'GROUND' : 'WALL') : 'AIR',
      jumps: p.jumpsUsed,
      canFlip: p.canFlip,
      dodge: p.dodgeType,
      dodgeTime: +p.dodgeTime.toFixed(2),
      spin: +p.angVel.length().toFixed(2),
      wheels: p.wheelTouch.map((t) => now - t < 0.12),
      resetFlash: +p.flipResetFlash.toFixed(2),
      powerslide: p.powerslide,
      ballSpeed: +b.vel.length().toFixed(2),
      ballSpin: +b.spin.length().toFixed(2),
      ballPos: [Math.round(b.pos.x), Math.round(b.pos.y), Math.round(b.pos.z)],
      carPos: [Math.round(p.pos.x), Math.round(p.pos.y), Math.round(p.pos.z)],
      touches: p.stat.touches,
      training: !!m.config.training,
    };
  }

  resetBallToCenter(): void {
    this.match?.resetBallCenter();
  }

  setBallCam(on: boolean): void {
    this.cameraRig.ballCam = on;
    this.settings.ballCam = on;
  }

  get ballCam(): boolean {
    return this.cameraRig.ballCam;
  }

  /** debug/test helper */
  debugKickoff(): void {
    if (this.match) {
      this.match.ball.pos.set(KICKOFF.ball.x, KICKOFF.ball.y, KICKOFF.ball.z);
      this.match.ball.vel.set(0, 0, 0);
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.resize);
    this.input.dispose();
    this.audio.dispose();
    this.playerVisual.dispose();
    this.botVisual?.dispose();
    this.padField?.dispose();
    this.ballVisual?.dispose();
    this.stadium.dispose();
    this.fx.dispose();
    this.composer?.dispose();
    this.env.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  get arena(): ArenaId {
    return this.arenaId;
  }

  get renderInfo(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  private _unusedArc = ARENA;
}
