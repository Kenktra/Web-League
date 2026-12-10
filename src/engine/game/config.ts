/**
 * PHONK LEAGUE — central tuning table.
 * All gameplay values live here so the feel can be tuned in one place.
 * Units: metres, seconds, radians. Long axis = Z, goals at Z = ±halfLength.
 */

export const ARENA = {
  halfWidth: 46, // X
  halfLength: 68, // Z
  height: 26, // Y
  /** Radius of every floor<->wall and wall<->ceiling transition. */
  corner: 8,
  goalHalfWidth: 10,
  goalHeight: 9,
  goalDepth: 10,
  get centerY() {
    return this.height * 0.5;
  },
  /** Flat floor limit on X (wall fillet starts here). */
  get flatX() {
    return this.halfWidth - this.corner;
  },
  /** Flat floor limit on Z. */
  get flatZ() {
    return this.halfLength - this.corner;
  },
} as const;

export const CAR = {
  halfLength: 1.95,
  halfWidth: 0.95,
  halfHeight: 0.58,
  rideHeight: 0.72,
  mass: 180,
  /** Engine force at rest, tapering with speed. */
  engineAccel: 25,
  boostAccel: 27,
  reverseAccel: 15,
  brakeAccel: 52,
  /** Coasting deceleration, before speed-proportional drag. */
  coastDrag: 1.1,
  maxDriveSpeed: 25,
  maxBoostSpeed: 39,
  supersonicSpeed: 30,
  /** Jump: impulse plus a short hold window for variable height. */
  jumpImpulse: 7.4,
  jumpHoldAccel: 9.5,
  jumpHoldTime: 0.17,
  doubleJumpImpulse: 7.0,
  /** Dodge (flip) impulse, lift and full-rotation time. */
  flipImpulse: 10.2,
  flipLift: 1.7,
  flipDuration: 0.42,
  /** Air control: angular speed per axis (rad/s) and how fast it builds. */
  airPitchRate: 5.2,
  airYawRate: 4.4,
  airRollRate: 7.0,
  airControlBlend: 18,
  airDrag: 0.035,
  airDamping: 1.6,
  groundStick: 26,
  /** Lateral grip: high = planted, low = slide. */
  grip: 15,
  driftGrip: 2.9,
  driftSteer: 1.45,
  steerRate: 3.5,
  highSpeedSteer: 1.5,
  /** Wheel layout, used for ball contacts and four-wheel flip resets. */
  track: 0.86,
  wheelbase: 1.27,
  wheelY: -0.3,
  wheelRadius: 0.42,
  boostDrain: 31,
  boostPadSmall: 12,
  boostPadBig: 100,
  collisionRestitution: 0.35,
  hitBoost: 6.5,
} as const;

export const BALL = {
  radius: 2.45,
  mass: 34,
  gravity: 18.5,
  restitution: 0.68,
  wallRestitution: 0.64,
  friction: 0.82,
  drag: 0.016,
  angularDrag: 0.32,
  maxSpeed: 74,
  magnus: 0.0016,
  /** Restitution against the car chassis at low contact speed (dribbles). */
  carRestitution: 0.38,
  carRestitutionSoft: 0.04,
} as const;

export const PHYS = {
  /** Fixed simulation rate. Rendering interpolates between steps. */
  step: 1 / 120,
  maxStepsPerFrame: 6,
  gravity: 25,
} as const;

export const MATCH = {
  duration: 300, // 5 minutes
  kickoffCountdown: 3,
  goalCelebration: 4.2,
  overtime: 300,
  scoreLimit: 0, // 0 = no limit
} as const;

export const AI = {
  reactionTime: 0.09,
  maxSpeedFactor: 0.96,
  boostAggression: 0.75,
  jumpReadiness: 0.55,
  lookahead: 0.22,
} as const;

export const BOOST_PADS = {
  small: [
    { x: -30, z: -50 },
    { x: 30, z: -50 },
    { x: -30, z: 50 },
    { x: 30, z: 50 },
    { x: -22, z: -22 },
    { x: 22, z: -22 },
    { x: -22, z: 22 },
    { x: 22, z: 22 },
    { x: 0, z: -44 },
    { x: 0, z: 44 },
    { x: -38, z: 0 },
    { x: 38, z: 0 },
  ],
  big: [
    { x: -36, z: -56 },
    { x: 36, z: -56 },
    { x: -36, z: 56 },
    { x: 36, z: 56 },
    { x: 0, z: -60 },
    { x: 0, z: 60 },
  ],
} as const;

export const KICKOFF = {
  ball: { x: 0, y: 2.46, z: 0 },
  blue: { x: 0, y: CAR.rideHeight, z: -26 },
  orange: { x: 0, y: CAR.rideHeight, z: 26 },
  blue2: { x: -14, y: CAR.rideHeight, z: -44 },
  orange2: { x: 14, y: CAR.rideHeight, z: 44 },
} as const;

export const GOAL_CENTER_Z = ARENA.halfLength + ARENA.goalDepth * 0.5;
