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
  engineAccel: 26,
  boostAccel: 30,
  reverseAccel: 15,
  brakeAccel: 34,
  maxDriveSpeed: 25,
  maxBoostSpeed: 41,
  supersonicSpeed: 32,
  jumpImpulse: 8.6,
  doubleJumpImpulse: 7.6,
  flipImpulse: 11.5,
  flipLift: 3.2,
  flipDuration: 0.46,
  airPitchRate: 5.6,
  airYawRate: 5.0,
  airRollRate: 7.4,
  airDamping: 1.6,
  groundStick: 26,
  grip: 13,
  driftGrip: 3.6,
  driftSteer: 1.5,
  steerRate: 3.1,
  highSpeedSteer: 1.25,
  boostDrain: 32,
  boostPadSmall: 12,
  boostPadBig: 100,
  collisionRestitution: 0.35,
  hitBoost: 6.5,
} as const;

export const BALL = {
  radius: 2.45,
  mass: 34,
  gravity: 18.5,
  restitution: 0.72,
  wallRestitution: 0.68,
  friction: 0.82,
  drag: 0.018,
  angularDrag: 0.35,
  maxSpeed: 78,
  magnus: 0.0016,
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
