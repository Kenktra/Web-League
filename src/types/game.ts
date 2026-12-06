export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export type SurfaceType = 'floor' | 'wall_left' | 'wall_right' | 'wall_back_blue' | 'wall_back_orange' | 'ceiling' | 'air';

export type LandingQuality = 'none' | 'perfect' | 'clean' | 'sloppy' | 'tumble';

export interface CarState {
  position: Vec3;
  velocity: Vec3;
  angularVelocity: Vec3;
  quaternion: Quat;
  forward: Vec3;
  up: Vec3;
  right: Vec3;
  speed: number;
  forwardSpeed: number;
  boost: number;
  isBoosting: boolean;
  isSupersonic: boolean;
  onGround: boolean;
  surfaceType: SurfaceType;
  surfaceNormal: Vec3;
  coyoteTimer: number;
  airTime: number;
  hasJumped: boolean;
  hasDoubleJumped: boolean;
  canDodge: boolean;
  hasFlipReset: boolean;
  dodgeTimer: number;
  isFlipping: boolean;
  flipTimer: number;
  flipAxis: Vec3;
  jumpHoldTimer: number;
  isPowersliding: boolean;
  steerAngle: number;
  wheelRotation: number;
  lastTouchTime: number;
  lastLandingQuality: LandingQuality;
  lastLandingScore: number;
  dribbleTime: number;
  isDribbling: boolean;
}

export interface BallState {
  position: Vec3;
  velocity: Vec3;
  angularVelocity: Vec3;
  radius: number;
  speed: number;
  lastTouchTime: number;
  lastTouchSpeed: number;
  lastTouchType: 'none' | 'ground_hit' | 'power_shot' | 'aerial_touch' | 'wall_hit' | 'dribble_carry' | 'flick' | 'flip_reset';
  bouncesSinceTouch: number;
  highestAirTouchY: number;
}

export interface BoostPad {
  id: number;
  x: number;
  z: number;
  isBig: boolean;
  active: boolean;
  cooldown: number;
  maxCooldown: number;
}

export interface BotCarState {
  active: boolean;
  mode: 'stationary' | 'goalie' | 'passer' | 'shadow' | 'striker';
  position: Vec3;
  velocity: Vec3;
  yaw: number;
}

export interface InputState {
  throttle: number; // -1 to 1
  steer: number; // -1 (left) to 1 (right)
  pitch: number; // -1 (nose down) to 1 (nose up)
  yaw: number; // -1 (left) to 1 (right)
  roll: number; // -1 (roll left) to 1 (roll right)
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  boostHeld: boolean;
  powerslideHeld: boolean;
  airRollHeld: boolean;
  airRollLeftHeld: boolean;
  airRollRightHeld: boolean;
  ballCamJustPressed: boolean;
  resetJustPressed: boolean;
}

export type ArenaThemeId = 'classic' | 'dark' | 'futuristic' | 'neon' | 'minimalist' | 'cyberpunk';

export interface ArenaThemeConfig {
  id: ArenaThemeId;
  name: string;
  description: string;
  skyColor: string;
  fogColor: string;
  floorColor: string;
  floorGridColor: string;
  wallColor: string;
  blueAccent: string;
  orangeAccent: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
}

export type TrainingModeId =
  | 'freeplay'
  | 'mechanics'
  | 'shots'
  | 'aerial'
  | 'wall'
  | 'recovery'
  | 'dribbling'
  | 'boost'
  | 'tutorials'
  | 'custom_pack';

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';

export interface TrainingSituation {
  id: string;
  name: string;
  description: string;
  carPos: Vec3;
  carYaw: number; // radians, 0 = facing +Z (Orange goal)
  carPitch?: number;
  carSpeed?: number;
  carSurface?: 'floor' | 'wall_left' | 'wall_right' | 'ceiling' | 'air';
  ballPos: Vec3;
  ballVel: Vec3;
  startBoost: number;
  unlimitedBoost: boolean;
  timeLimit: number; // seconds, 0 = unlimited
  targetGoal: 'orange' | 'blue' | 'any';
  goalObjective: 'score_goal' | 'aerial_touch' | 'dribble_hold' | 'wall_hit' | 'recovery_land' | 'boost_route' | 'flip_reset';
  targetValue?: number; // e.g. hold dribble for 3s, hit speed > 80 km/h
}

export interface TrainingPack {
  id: string;
  title: string;
  creator: string;
  category: 'Shots' | 'Aerials' | 'Walls' | 'Dribbling' | 'Recoveries' | 'Defense' | 'Freestyle' | 'Boost';
  difficulty: DifficultyLevel;
  rankLevel: 'Bronze / Silver' | 'Gold / Platinum' | 'Diamond / Champion' | 'Grand Champion';
  description: string;
  isCustom?: boolean;
  createdAt: string;
  situations: TrainingSituation[];
}

export interface PackProgress {
  packId: string;
  attempts: number;
  completions: number;
  completedSituationIds: string[];
  bestTimeSeconds: number | null;
  lastPlayedAt: string;
  isFavorite: boolean;
}

export interface MechanicItem {
  id: string;
  name: string;
  category: DifficultyLevel;
  type: 'Shots' | 'Aerials' | 'Dribbling' | 'Wall Play' | 'Recovery' | 'Boost';
  summary: string;
  howItWorks: string;
  keySteps: string[];
  challengeGoal: string;
  targetCount: number;
  situation: TrainingSituation;
}

export interface TutorialStep {
  id: string;
  title: string;
  instruction: string;
  controlsHint: string;
  checkType: 'reach_speed' | 'powerslide_turn' | 'jump_double' | 'score_goal' | 'aerial_hit' | 'dribble_carry' | 'wall_touch' | 'clean_recovery';
  targetThreshold: number;
  situation: TrainingSituation;
}

export interface TutorialLesson {
  id: string;
  title: string;
  difficulty: DifficultyLevel;
  description: string;
  unlockRequirementId?: string;
  steps: TutorialStep[];
}

export interface ReplayFrame {
  time: number;
  carPos: Vec3;
  carQuat: Quat;
  carSpeed: number;
  carBoost: number;
  carBoosting: boolean;
  ballPos: Vec3;
  ballVel: Vec3;
  ballSpeed: number;
}

export interface ReplayEvent {
  time: number;
  type: 'touch' | 'power_shot' | 'aerial_hit' | 'wall_hit' | 'goal' | 'recovery' | 'flip_reset' | 'miss_warning';
  label: string;
  position: Vec3;
  speedKmh: number;
}

export interface ReplaySession {
  id: string;
  title: string;
  mode: string;
  recordedAt: string;
  duration: number;
  frames: ReplayFrame[];
  events: ReplayEvent[];
}

export interface PlayerStats {
  totalTrainingSeconds: number;
  sessionsCount: number;
  totalAttempts: number;
  totalShots: number;
  goalsScored: number;
  ballTouches: number;
  aerialTouches: number;
  wallHits: number;
  dribbleSeconds: number;
  cleanRecoveries: number;
  flipResets: number;
  totalBoostUsed: number;
  boostPadsCollected: number;
  fastestGoalKmh: number;
  longestAirDribbleSec: number;
  highestAerialMeters: number;
  timeByMode: Record<TrainingModeId, number>;
  dailyHistory: {
    date: string;
    trainingMinutes: number;
    goals: number;
    shots: number;
    accuracy: number;
  }[];
}

export type CarBodyId = 'apex' | 'vanguard' | 'striker';
export type PaintFinishId = 'glossy' | 'metallic' | 'matte' | 'pearlescent' | 'carbon';
export type WheelModelId = 'turbine' | 'apex_rim' | 'cyber_disc' | 'aerostar';
export type DecalId = 'none' | 'stripes' | 'wings' | 'tech';

export interface GarageConfig {
  bodyModel: CarBodyId;
  primaryColor: string;
  accentColor: string;
  paintFinish: PaintFinishId;
  wheelModel: WheelModelId;
  wheelColor: string;
  boostColor: string;
  trailColor: string;
  decal: DecalId;
  arenaTheme: ArenaThemeId;
}

export interface GameplaySettings {
  steeringSensitivity: number; // 0.5 to 3.0
  aerialSensitivity: number; // 0.5 to 3.0
  rotationSensitivity: number; // 0.5 to 3.0
  controllerDeadzone: number; // 0.05 to 0.35
  dodgeDeadzone: number; // 0.2 to 0.9
  cameraShake: boolean;
  vibration: boolean;
  unlimitedBoostInFreePlay: boolean;
  showBallTrajectory: boolean;
  showHitboxWireframe: boolean;
  gameSpeed: number; // 0.25 to 1.5
  ballBounciness: number; // 0.5 to 1.5
  gravityMultiplier: number; // 0.5 to 1.5
}

export interface CameraSettings {
  fov: number; // 70 to 110
  distance: number; // 6 to 16
  height: number; // 2 to 7
  angle: number; // -15 to 0 degrees
  stiffness: number; // 0.1 to 1.0
  swivelSpeed: number; // 1 to 10
  transitionSpeed: number; // 0.5 to 2.0
  defaultBallCam: boolean;
  ballCamToggleMode: 'toggle' | 'hold';
}

export interface ControlBindings {
  throttleForward: string;
  throttleReverse: string;
  steerLeft: string;
  steerRight: string;
  pitchUp: string;
  pitchDown: string;
  jump: string;
  boost: string;
  powerslide: string;
  airRoll: string;
  airRollLeft: string;
  airRollRight: string;
  ballCam: string;
  resetShot: string;
}

export interface AllSettings {
  gameplay: GameplaySettings;
  camera: CameraSettings;
  controls: ControlBindings;
}
