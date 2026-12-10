import type { Vector3, Quaternion } from 'three';

export type Team = 'blue' | 'orange';
export type CarModelId = 'vortex' | 'specter' | 'titan' | 'nova';
export type ArenaId = 'docks' | 'sunset' | 'cryo';
export type FinishId = 'gloss' | 'metal' | 'matte';
export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';
export type Screen = 'menu' | 'garage' | 'settings' | 'howto' | 'playing' | 'paused' | 'result';
export type MatchPhase = 'countdown' | 'playing' | 'goal' | 'ended';

export interface CarConfig {
  model: CarModelId;
  primary: string;
  secondary: string;
  accent: string;
  wheel: string;
  boost: string;
  finish: FinishId;
}

export interface ArenaTheme {
  id: ArenaId;
  name: string;
  tagline: string;
  sky: [string, string];
  fog: string;
  fieldBase: string;
  accentA: string;
  accentB: string;
  line: string;
  wallBase: string;
  wallAccent: string;
  standBase: string;
  sun: string;
  ambient: string;
  fogDensity: number;
  sunIntensity: number;
  style: 'neon' | 'sunset' | 'cryo';
}

export type BindAction = 'jump' | 'boost' | 'drift' | 'airLeft' | 'airRight' | 'ballCam' | 'reset';
export type KeyBinds = Record<BindAction, string>;

export const DEFAULT_BINDS: KeyBinds = {
  jump: 'Space',
  boost: 'ShiftLeft',
  drift: 'ControlLeft',
  airLeft: 'KeyQ',
  airRight: 'KeyE',
  ballCam: 'KeyC',
  reset: 'KeyR',
};

export interface Settings {
  quality: QualityTier;
  bloom: boolean;
  shadows: boolean;
  motionBlur: boolean;
  cameraShake: number; // 0..1
  fov: number;
  cameraDistance: number;
  ballCam: boolean;
  invertPitch: boolean;
  volume: number;
  sensitivity: number;
  /** Gamepad / stick response. */
  deadzone: number;
  steerCurve: number;
  airSensitivity: number;
  binds: KeyBinds;
  scoreLimit: number;
  duration: number;
}

export interface CarInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  /** Raw stick direction for dodges (never inverted by settings). */
  moveX: number; // -1..1
  moveY: number; // -1..1
  pitch: number; // -1..1
  yaw: number; // -1..1
  roll: number; // -1..1
  jumpHeld: boolean;
  jumpPressed: boolean;
  boostHeld: boolean;
  driftHeld: boolean;
  ballCamPressed: boolean;
}

export type DodgeType =
  | 'none'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'frontLeft'
  | 'frontRight'
  | 'backLeft'
  | 'backRight'
  | 'speed';

export interface CarEvent {
  type:
    | 'jump'
    | 'doubleJump'
    | 'flip'
    | 'speedFlip'
    | 'flipCancel'
    | 'dodge'
    | 'flipReset'
    | 'land'
    | 'wallHit'
    | 'ballHit'
    | 'carHit'
    | 'supersonic'
    | 'demo';
  power: number;
  position?: Vector3;
  dodge?: DodgeType;
}

export interface CarState {
  id: string;
  team: Team;
  isPlayer: boolean;
  model: CarModelId;
  pos: Vector3;
  vel: Vector3;
  quat: Quaternion;
  boost: number;
  onGround: boolean;
  surfaceNormal: Vector3;
  jumpsUsed: number;
  canFlip: boolean;
  flipTime: number;
  flipAxis: Vector3;
  jumpBuffer: number;
  wheelSpin: number;
  steerVisual: number;
  suspension: number; // -1..1 compression for visuals
  airSpin: Vector3;
  /** Local angular rates (pitch, yaw, roll) while airborne. */
  angVelLocal: Vector3;
  /** World angular velocity, used for contact-point velocity on ball hits. */
  angVel: Vector3;
  /** Simulation clock, for wheel-contact windows. */
  clock: number;
  groundLock: number;
  airTime: number;
  boosting: boolean;
  drifting: boolean;
  powerslide: boolean;
  /** Dodge (flip) state. */
  dodgeTime: number;
  dodgeTotal: number;
  dodgeSpinRate: number;
  dodgeAxis: Vector3;
  dodgeDir: Vector3;
  dodgeType: DodgeType;
  holdTimer: number;
  jumpHold: number;
  /** Four-wheel flip reset bookkeeping. */
  wheelTouch: [number, number, number, number];
  flipResetCooldown: number;
  flipResetFlash: number;
  landTimer: number;
  airRollInput: number;
  supersonic: boolean;
  speed: number;
  isDemoed: boolean;
  demoTimer: number;
  respawnTimer: number;
  lastHitTime: number;
  stat: {
    goals: number;
    shots: number;
    saves: number;
    touches: number;
    boostUsed: number;
    topSpeed: number;
    distance: number;
  };
}

export interface BallState {
  pos: Vector3;
  vel: Vector3;
  spin: Vector3;
  radius: number;
  lastTouchTeam: Team | null;
  lastTouchTime: number;
  lastTouchPower: number;
  rotation: Quaternion;
}

export interface BoostPad {
  x: number;
  z: number;
  big: boolean;
  active: boolean;
  timer: number;
}

export interface TeamStats {
  goals: number;
  shots: number;
  saves: number;
  touches: number;
  topSpeed: number;
}

export interface HudState {
  phase: MatchPhase;
  timeLeft: number;
  blueScore: number;
  orangeScore: number;
  playerBoost: number;
  playerSpeed: number;
  ballSpeed: number;
  supersonic: boolean;
  playerBoosting: boolean;
  blueStats: TeamStats;
  orangeStats: TeamStats;
  ballCam: boolean;
  boost: number;
  countdown: number;
  overtime: boolean;
  lastEvent: string;
  eventKey: number;
  carOnGround: boolean;
  ballIndicator: { x: number; y: number; visible: boolean };
  touchName: string;
}

export interface MatchResult {
  win: boolean;
  blueScore: number;
  orangeScore: number;
  shots: number;
  saves: number;
  touches: number;
  topSpeed: number;
  boostUsed: number;
  overtime: boolean;
}

export interface MatchConfig {
  arena: ArenaId;
  difficulty: 'rookie' | 'pro' | 'legend';
  duration: number;
  scoreLimit: number;
  carConfig: CarConfig;
  /** Free-play lab: no bot, no clock, no scoring. */
  training?: boolean;
}
