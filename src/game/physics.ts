import {
  BallState,
  BoostPad,
  BotCarState,
  CarState,
  GameplaySettings,
  InputState,
  LandingQuality,
  Quat,
  SurfaceType,
  TrainingSituation,
  Vec3,
} from '../types/game';

export const ARENA_HALF_W = 42;
export const ARENA_HALF_L = 60;
export const ARENA_HEIGHT = 24;
export const WALL_RAMP_RADIUS = 4.6; // Curved wall-to-floor transition radius
export const CORNER_CHAMFER = 12.5; // Authentic 45-degree Rocket League stadium corner bevel
export const GOAL_HALF_W = 11;
export const GOAL_HEIGHT = 8.5;
export const GOAL_DEPTH = 9;
export const CAR_HALF_L = 1.75;
export const CAR_HALF_W = 0.95;
export const CAR_HALF_H = 0.58;
export const BALL_RADIUS = 2.05;

export const MAX_THROTTLE_SPEED = 24.5; // ~88 km/h normal max throttle
export const MAX_BOOST_SPEED = 38.0; // ~137 km/h supersonic top speed
export const SUPERSONIC_THRESHOLD = 33.0; // ~119 km/h supersonic trail activation
export const BASE_GRAVITY = 21.5;
export const BALL_BASE_GRAVITY = 13.4; // Feather-light 30kg Rocket League / Phonk League ball gravity (car 180kg vs ball 30kg)
export const BALL_LINEAR_DAMPING = 0.0285; // Ultra-low 2.85%/s air drag so the ball stays light and fast in flight
export const BALL_ANGULAR_DAMPING = 0.04;
export const BALL_MAX_SPEED = 66.0; // ~144 km/h max Rocket League boomer speed

// Exact Rocket League KM/H conversion factor for our 3D arena scale:
// Normal max throttle (24.5 u/s) -> 54 KM/H | Max supersonic boost (38.0 u/s) -> 83 KM/H | Standard ball touch (~27.5 u/s) -> ~60 KM/H
export const RL_KMH_FACTOR = 2.185;
export function toRocketLeagueKmh(internalSpeed: number): number {
  return Math.round(internalSpeed * RL_KMH_FACTOR);
}

export interface PhysicsEvent {
  type:
    | 'goal_orange'
    | 'goal_blue'
    | 'ball_touch'
    | 'power_shot'
    | 'aerial_touch'
    | 'wall_hit'
    | 'dribble_carry'
    | 'flick'
    | 'flip_reset'
    | 'recovery_land'
    | 'boost_pickup'
    | 'ball_bounce'
    | 'jump'
    | 'dodge'
    | 'wavedash'
    | 'half_flip'
    | 'stall'
    | 'target_hit';
  speedKmh?: number;
  distanceMeters?: number;
  shotTypeLabel?: string;
  position?: Vec3;
  detail?: string;
  landingQuality?: LandingQuality;
}

// Pure 3D math utilities
export function vec3(x = 0, y = 0, z = 0): Vec3 {
  return { x, y, z };
}

export function copyVec3(target: Vec3, src: Vec3): Vec3 {
  target.x = src.x;
  target.y = src.y;
  target.z = src.z;
  return target;
}

export function addVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function subVec3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scaleVec3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function dotVec3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function crossVec3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function lenVec3(v: Vec3): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
}

export function normVec3(v: Vec3): Vec3 {
  const l = lenVec3(v);
  if (l < 1e-6) return { x: 0, y: 0, z: 0 };
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function quatFromAxisAngle(axis: Vec3, angle: number): Quat {
  const half = angle * 0.5;
  const s = Math.sin(half);
  const n = normVec3(axis);
  return {
    x: n.x * s,
    y: n.y * s,
    z: n.z * s,
    w: Math.cos(half),
  };
}

export function quatFromEulerYXZ(yaw: number, pitch: number, roll: number): Quat {
  const qYaw = quatFromAxisAngle({ x: 0, y: 1, z: 0 }, yaw);
  const qPitch = quatFromAxisAngle({ x: 1, y: 0, z: 0 }, pitch);
  const qRoll = quatFromAxisAngle({ x: 0, y: 0, z: 1 }, roll);
  return normQuat(mulQuat(mulQuat(qYaw, qPitch), qRoll));
}

export function mulQuat(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export function normQuat(q: Quat): Quat {
  const l = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
  if (l < 1e-6) return { x: 0, y: 0, z: 0, w: 1 };
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
}

export function slerpQuat(a: Quat, b: Quat, t: number): Quat {
  let cosHalfTheta = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  let bx = b.x,
    by = b.y,
    bz = b.z,
    bw = b.w;
  if (cosHalfTheta < 0) {
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
    cosHalfTheta = -cosHalfTheta;
  }
  if (cosHalfTheta >= 0.9995) {
    return normQuat({
      x: a.x + t * (bx - a.x),
      y: a.y + t * (by - a.y),
      z: a.z + t * (bz - a.z),
      w: a.w + t * (bw - a.w),
    });
  }
  const halfTheta = Math.acos(clamp(cosHalfTheta, -1, 1));
  const sinHalfTheta = Math.sqrt(1.0 - cosHalfTheta * cosHalfTheta);
  const ratioA = Math.sin((1 - t) * halfTheta) / sinHalfTheta;
  const ratioB = Math.sin(t * halfTheta) / sinHalfTheta;
  return {
    x: a.x * ratioA + bx * ratioB,
    y: a.y * ratioA + by * ratioB,
    z: a.z * ratioA + bz * ratioB,
    w: a.w * ratioA + bw * ratioB,
  };
}

export function rotateVec3ByQuat(v: Vec3, q: Quat): Vec3 {
  const uv = crossVec3({ x: q.x, y: q.y, z: q.z }, v);
  const uuv = crossVec3({ x: q.x, y: q.y, z: q.z }, uv);
  return {
    x: v.x + 2 * (q.w * uv.x + uuv.x),
    y: v.y + 2 * (q.w * uv.y + uuv.y),
    z: v.z + 2 * (q.w * uv.z + uuv.z),
  };
}

export function quatFromBasis(right: Vec3, up: Vec3, forward: Vec3): Quat {
  const m00 = right.x,
    m01 = up.x,
    m02 = forward.x;
  const m10 = right.y,
    m11 = up.y,
    m12 = forward.y;
  const m20 = right.z,
    m21 = up.z,
    m22 = forward.z;
  const trace = m00 + m11 + m22;
  let q: Quat;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0);
    q = {
      w: 0.25 / s,
      x: (m21 - m12) * s,
      y: (m02 - m20) * s,
      z: (m10 - m01) * s,
    };
  } else if (m00 > m11 && m00 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m00 - m11 - m22);
    q = {
      w: (m21 - m12) / s,
      x: 0.25 * s,
      y: (m01 + m10) / s,
      z: (m02 + m20) / s,
    };
  } else if (m11 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m00 - m22);
    q = {
      w: (m02 - m20) / s,
      x: (m01 + m10) / s,
      y: 0.25 * s,
      z: (m12 + m21) / s,
    };
  } else {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m00 - m11);
    q = {
      w: (m10 - m01) / s,
      x: (m02 + m20) / s,
      y: (m12 + m21) / s,
      z: 0.25 * s,
    };
  }
  return normQuat(q);
}

export function updateCarAxesFromQuat(car: CarState): void {
  car.right = normVec3(rotateVec3ByQuat({ x: 1, y: 0, z: 0 }, car.quaternion));
  car.up = normVec3(rotateVec3ByQuat({ x: 0, y: 1, z: 0 }, car.quaternion));
  car.forward = normVec3(rotateVec3ByQuat({ x: 0, y: 0, z: 1 }, car.quaternion));
}

// Exact Rocket League Piecewise Linear Steering Curvature (RocketSim / HalfwayDead table)
// Returns angular yaw rate (rad/s) = speed * curvature(speed)
function getRocketLeagueTurnRate(forwardSpeedAbs: number, isPowersliding: boolean): number {
  const s = clamp(forwardSpeedAbs / MAX_BOOST_SPEED, 0, 1);
  // Piecewise curvature scaled to arena units:
  // s=0.0 -> 0.42, s=0.22 -> 0.242, s=0.44 -> 0.143, s=0.65 -> 0.084, s=1.0 -> 0.053
  let curv: number;
  if (s < 0.22) {
    curv = 0.42 + (0.242 - 0.42) * (s / 0.22);
  } else if (s < 0.44) {
    curv = 0.242 + (0.143 - 0.242) * ((s - 0.22) / 0.22);
  } else if (s < 0.65) {
    curv = 0.143 + (0.084 - 0.143) * ((s - 0.44) / 0.21);
  } else {
    curv = 0.084 + (0.053 - 0.084) * ((s - 0.65) / 0.35);
  }
  const omega = forwardSpeedAbs * curv;
  return omega * (isPowersliding ? 1.48 : 1.0);
}

// Exact Rocket League Piecewise Linear Throttle Acceleration Curve (RocketSim / Rocket Science)
// 1600 uu/s^2 at standstill -> 160 uu/s^2 at 99% max throttle speed -> 0 above MAX_THROTTLE_SPEED
function getRocketLeagueThrottleAccel(forwardSpeedAbs: number): number {
  if (forwardSpeedAbs >= MAX_THROTTLE_SPEED) return 0;
  const ratio = clamp(forwardSpeedAbs / MAX_THROTTLE_SPEED, 0, 1);
  // Exact 10:1 low-end to top-end torque ratio: 26.8 m/s^2 at 0 -> 2.7 m/s^2 near 24.5 m/s
  return 26.8 * (1 - ratio * 0.9);
}

export function createInitialCarState(): CarState {
  const car: CarState = {
    position: { x: 0, y: CAR_HALF_H, z: -32 },
    velocity: { x: 0, y: 0, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
    forward: { x: 0, y: 0, z: 1 },
    up: { x: 0, y: 1, z: 0 },
    right: { x: 1, y: 0, z: 0 },
    speed: 0,
    forwardSpeed: 0,
    boost: 100,
    isBoosting: false,
    isSupersonic: false,
    onGround: true,
    surfaceType: 'floor',
    surfaceNormal: { x: 0, y: 1, z: 0 },
    coyoteTimer: 0.12,
    airTime: 0,
    hasJumped: false,
    hasDoubleJumped: false,
    canDodge: true,
    hasFlipReset: false,
    dodgeTimer: 0,
    isFlipping: false,
    flipTimer: 0,
    flipAxis: { x: 1, y: 0, z: 0 },
    jumpHoldTimer: 0,
    isPowersliding: false,
    steerAngle: 0,
    wheelRotation: 0,
    lastTouchTime: -999,
    lastLandingQuality: 'none',
    lastLandingScore: 100,
    dribbleTime: 0,
    isDribbling: false,
  };
  updateCarAxesFromQuat(car);
  return car;
}

export function createInitialBallState(): BallState {
  return {
    position: { x: 0, y: BALL_RADIUS + 0.05, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    angularVelocity: { x: 0, y: 0, z: 0 },
    radius: BALL_RADIUS,
    speed: 0,
    lastTouchTime: -999,
    lastTouchSpeed: 0,
    lastTouchType: 'none',
    bouncesSinceTouch: 0,
    highestAirTouchY: 0,
  };
}

export function createArenaBoostPads(): BoostPad[] {
  const pads: BoostPad[] = [];
  let id = 1;

  const bigCoords: [number, number][] = [
    [-35, -46],
    [35, -46],
    [-37, 0],
    [37, 0],
    [-35, 46],
    [35, 46],
  ];
  for (const [x, z] of bigCoords) {
    pads.push({
      id: id++,
      x,
      z,
      isBig: true,
      active: true,
      cooldown: 0,
      maxCooldown: 10.0,
    });
  }

  const smallCoords: [number, number][] = [
    [0, -44],
    [-14, -38],
    [14, -38],
    [-25, -26],
    [0, -26],
    [25, -26],
    [-13, -14],
    [13, -14],
    [-18, 0],
    [18, 0],
    [-13, 14],
    [13, 14],
    [-25, 26],
    [0, 26],
    [25, 26],
    [-14, 38],
    [14, 38],
    [0, 44],
    [-28, -10],
    [28, -10],
    [-28, 10],
    [28, 10],
  ];
  for (const [x, z] of smallCoords) {
    pads.push({
      id: id++,
      x,
      z,
      isBig: false,
      active: true,
      cooldown: 0,
      maxCooldown: 4.0,
    });
  }

  return pads;
}

export function applySituationToState(
  car: CarState,
  ball: BallState,
  pads: BoostPad[],
  situation: TrainingSituation
): void {
  car.position = { ...situation.carPos };
  car.velocity = { x: 0, y: 0, z: 0 };
  car.angularVelocity = { x: 0, y: 0, z: 0 };

  const pitch = situation.carPitch ?? 0;
  const yaw = situation.carYaw ?? 0;

  if (situation.carSurface === 'wall_left') {
    const up = { x: 1, y: 0, z: 0 };
    const forward = normVec3({ x: 0, y: Math.sin(-pitch), z: Math.cos(yaw) });
    const right = normVec3(crossVec3(up, forward));
    car.quaternion = quatFromBasis(right, up, forward);
    car.onGround = true;
    car.surfaceType = 'wall_left';
    car.surfaceNormal = up;
  } else if (situation.carSurface === 'wall_right') {
    const up = { x: -1, y: 0, z: 0 };
    const forward = normVec3({ x: 0, y: Math.sin(-pitch), z: Math.cos(yaw) });
    const right = normVec3(crossVec3(up, forward));
    car.quaternion = quatFromBasis(right, up, forward);
    car.onGround = true;
    car.surfaceType = 'wall_right';
    car.surfaceNormal = up;
  } else if (situation.carSurface === 'ceiling') {
    const up = { x: 0, y: -1, z: 0 };
    const forward = normVec3({ x: Math.sin(yaw), y: 0, z: Math.cos(yaw) });
    const right = normVec3(crossVec3(up, forward));
    car.quaternion = quatFromBasis(right, up, forward);
    car.onGround = true;
    car.surfaceType = 'ceiling';
    car.surfaceNormal = up;
  } else {
    car.quaternion = quatFromEulerYXZ(yaw, pitch, 0);
    car.onGround = situation.carPos.y <= CAR_HALF_H + 0.25 && situation.carSurface !== 'air';
    car.surfaceType = car.onGround ? 'floor' : 'air';
    car.surfaceNormal = { x: 0, y: 1, z: 0 };
  }

  updateCarAxesFromQuat(car);

  if (situation.carSpeed && situation.carSpeed > 0) {
    car.velocity = scaleVec3(car.forward, situation.carSpeed);
    car.speed = situation.carSpeed;
    car.forwardSpeed = situation.carSpeed;
  } else {
    car.speed = 0;
    car.forwardSpeed = 0;
  }

  car.boost = clamp(situation.startBoost, 0, 100);
  car.isBoosting = false;
  car.isSupersonic = car.speed >= SUPERSONIC_THRESHOLD;
  car.hasJumped = !car.onGround;
  car.hasDoubleJumped = false;
  car.canDodge = true;
  car.hasFlipReset = false;
  car.dodgeTimer = car.onGround ? 0 : 1.45;
  car.isFlipping = false;
  car.flipTimer = 0;
  car.jumpHoldTimer = 0;
  car.airTime = 0;
  car.coyoteTimer = car.onGround ? 0.12 : 0;
  car.dribbleTime = 0;
  car.isDribbling = false;
  car.lastLandingQuality = 'none';

  ball.position = { ...situation.ballPos };
  ball.velocity = { ...situation.ballVel };
  ball.angularVelocity = {
    x: situation.ballVel.z * 0.2,
    y: 0,
    z: -situation.ballVel.x * 0.2,
  };
  ball.speed = lenVec3(ball.velocity);
  ball.lastTouchType = 'none';
  ball.bouncesSinceTouch = 0;
  ball.highestAirTouchY = 0;

  for (const pad of pads) {
    pad.active = true;
    pad.cooldown = 0;
  }
}

export function stepPhysics(
  car: CarState,
  ball: BallState,
  pads: BoostPad[],
  bot: BotCarState | null,
  input: InputState,
  settings: GameplaySettings,
  rawDt: number,
  currentTime: number,
  forceUnlimitedBoost = false
): PhysicsEvent[] {
  const events: PhysicsEvent[] = [];
  const dt = Math.min(rawDt, 0.05) * settings.gameSpeed;
  if (dt <= 0) return events;

  const gravity = BASE_GRAVITY * settings.gravityMultiplier;

  // 1. Update Boost Pads
  for (const pad of pads) {
    if (!pad.active) {
      pad.cooldown -= dt;
      if (pad.cooldown <= 0) {
        pad.active = true;
        pad.cooldown = 0;
      }
    } else if (car.position.y < 2.5) {
      const dx = car.position.x - pad.x;
      const dz = car.position.z - pad.z;
      const pickupRadius = pad.isBig ? 2.65 : 1.95;
      if (dx * dx + dz * dz <= pickupRadius * pickupRadius) {
        if (car.boost < 100 || !settings.unlimitedBoostInFreePlay) {
          car.boost = Math.min(100, car.boost + (pad.isBig ? 100 : 12));
          pad.active = false;
          pad.cooldown = pad.maxCooldown;
          events.push({
            type: 'boost_pickup',
            position: { x: pad.x, y: 0.5, z: pad.z },
            detail: pad.isBig ? '+100 BOOST' : '+12 BOOST',
          });
        }
      }
    }
  }

  if (settings.unlimitedBoostInFreePlay || forceUnlimitedBoost) {
    car.boost = 100;
  }

  // 2. Evaluate Car Surface Contact (Floor, Curved Wall Ramps, Walls, Ceiling)
  const prevOnGround = car.onGround;
  const prevAirTime = car.airTime;
  detectAndResolveCarArenaContacts(car, events);

  // Check if car just landed from air (Wavedash + Recovery Quality!)
  if (!prevOnGround && car.onGround && prevAirTime > 0.14) {
    const upAlignment = dotVec3(car.up, car.surfaceNormal);
    const velLen = lenVec3(car.velocity);
    const velDir = velLen > 1.5 ? scaleVec3(car.velocity, 1 / velLen) : car.forward;
    const forwardAlignment = Math.abs(dotVec3(car.forward, velDir));

    // Authentic Rocket League Wavedash: flipping into the ground/wall with wheels down converts flip into instant speed burst!
    if (car.isFlipping && upAlignment > 0.65) {
      const dashDir = normVec3(
        subVec3(car.forward, scaleVec3(car.surfaceNormal, dotVec3(car.forward, car.surfaceNormal)))
      );
      if (lenVec3(dashDir) > 0.1) {
        car.velocity = addVec3(car.velocity, scaleVec3(dashDir, 8.6));
      }
      car.isFlipping = false;
      car.flipTimer = 0;
      car.lastLandingQuality = 'perfect';
      car.lastLandingScore = 100;
      events.push({
        type: 'wavedash',
        position: { ...car.position },
        detail: '★ WAVEDASH BOOST!',
      });
    } else if (prevAirTime > 0.32) {
      let quality: LandingQuality = 'clean';
      let score = 80;
      if (upAlignment < 0.45) {
        quality = 'tumble';
        score = 25;
        car.velocity = scaleVec3(car.velocity, 0.52);
      } else if (upAlignment > 0.85 && (forwardAlignment > 0.82 || input.powerslideHeld)) {
        quality = 'perfect';
        score = 100;
      } else if (upAlignment > 0.68 && forwardAlignment > 0.58) {
        quality = 'clean';
        score = 84;
      } else {
        quality = 'sloppy';
        score = 55;
        car.velocity = scaleVec3(car.velocity, 0.78);
      }
      car.lastLandingQuality = quality;
      car.lastLandingScore = score;
      events.push({
        type: 'recovery_land',
        landingQuality: quality,
        position: { ...car.position },
        detail: `Recovery: ${quality.toUpperCase()} (${score}%)`,
      });
    }
  }

  if (car.onGround) {
    car.coyoteTimer = 0.13;
    car.airTime = 0;
    car.hasJumped = false;
    car.hasDoubleJumped = false;
    car.canDodge = true;
    car.hasFlipReset = false;
    car.dodgeTimer = 1.45;
    car.angularVelocity = { x: 0, y: 0, z: 0 };
    if (car.isFlipping && car.flipTimer < 0.52) {
      car.isFlipping = false;
      car.flipTimer = 0;
    }
  } else {
    car.coyoteTimer = Math.max(0, car.coyoteTimer - dt);
    car.airTime += dt;
    if (car.hasJumped && !car.hasFlipReset) {
      car.dodgeTimer = Math.max(0, car.dodgeTimer - dt);
      if (car.dodgeTimer <= 0) {
        car.canDodge = false;
      }
    }
  }

  // 3. Exact Rocket League Jump, Variable Hold, Fast Aerial Double Jump, Stall, & Directional Flip / Dodge
  car.isPowersliding = input.powerslideHeld && car.onGround;

  if (input.jumpJustPressed) {
    if (car.onGround || (car.coyoteTimer > 0 && !car.hasJumped)) {
      car.onGround = false;
      car.coyoteTimer = 0;
      car.hasJumped = true;
      car.hasDoubleJumped = false;
      car.canDodge = true;
      car.dodgeTimer = 1.45; // Exact RL 1.45s dodge window
      car.jumpHoldTimer = 0.2; // Exact RL 0.20s variable jump hold window

      const jumpImpulse = 9.6; // ~291.67 uu/s instant impulse
      car.velocity = addVec3(car.velocity, scaleVec3(car.surfaceNormal, jumpImpulse));
      car.position = addVec3(car.position, scaleVec3(car.surfaceNormal, 0.2));
      car.surfaceType = 'air';
      events.push({ type: 'jump', position: { ...car.position } });
    } else if (!car.hasDoubleJumped && (car.canDodge || car.hasFlipReset || !car.hasJumped)) {
      car.hasDoubleJumped = true;
      car.canDodge = false;
      car.hasFlipReset = false;

      const pitchIn = input.pitch;
      const yawIn = input.steer || input.yaw;
      const rollIn = (input.airRollLeftHeld ? -1 : 0) + (input.airRollRightHeld ? 1 : 0);

      // Authentic Rocket League STALL Mechanic (Air Roll Left + Steer Right + Jump, or Air Roll Right + Steer Left + Jump)
      const isStallInput =
        Math.abs(pitchIn) < 0.25 &&
        ((input.airRollLeftHeld && yawIn > 0.5) || (input.airRollRightHeld && yawIn < -0.5));

      if (isStallInput) {
        // Cancels downward velocity completely and keeps car flat for Chain Flip Resets!
        car.velocity.y = 0;
        car.angularVelocity = { x: 0, y: 0, z: 0 };
        events.push({
          type: 'stall',
          position: { ...car.position },
          detail: '★ STALL!',
        });
      } else {
        const dirMag = Math.sqrt(pitchIn * pitchIn + yawIn * yawIn + rollIn * rollIn);
        if (dirMag >= settings.dodgeDeadzone) {
          // Exact Rocket League Directional Flip / Dodge (with safe vertical-car projection!)
          car.isFlipping = true;
          car.flipTimer = 0.65;

          let flatForward = { x: car.forward.x, y: 0, z: car.forward.z };
          if (lenVec3(flatForward) < 0.08) {
            // Safe fallback when nose points straight up/down during an aerial!
            flatForward = { x: -car.up.x, y: 0, z: -car.up.z };
          }
          flatForward = normVec3(flatForward);
          if (lenVec3(flatForward) < 0.08) flatForward = { x: 0, y: 0, z: 1 };
          const flatRight = normVec3({ x: -flatForward.z, y: 0, z: flatForward.x });

          const forwardDodge = -pitchIn;
          const sideDodge = yawIn || rollIn;

          const worldDodgeDir = normVec3(
            addVec3(scaleVec3(flatForward, forwardDodge), scaleVec3(flatRight, sideDodge))
          );

          // Exact RL Dodge Impulse Scaling:
          // Forward/diagonal adds ~8.8 m/s (tapered slightly near max speed),
          // Backwards dodge against forward momentum gets RL's 1 + 1.5*(v/vmax) braking boost!
          const horizFwdVel = dotVec3(
            { x: car.velocity.x, y: 0, z: car.velocity.z },
            flatForward
          );
          const speedRatio = clamp(Math.abs(horizFwdVel) / MAX_BOOST_SPEED, 0, 1);
          const isBackwardsAgainstVel = forwardDodge * horizFwdVel < -0.5;
          const dodgeImpulse = isBackwardsAgainstVel
            ? 8.8 * (1 + 1.35 * speedRatio)
            : 8.8 * (1 - 0.18 * speedRatio);

          car.velocity.x += worldDodgeDir.x * dodgeImpulse;
          car.velocity.z += worldDodgeDir.z * dodgeImpulse;

          // Exact RL Vertical Velocity Stabilization on Dodge (kills falling velocity cleanly!)
          if (car.velocity.y < 0) {
            car.velocity.y = 0;
          } else {
            car.velocity.y *= 0.35;
          }

          car.flipAxis = normVec3({
            x: forwardDodge,
            y: 0,
            z: sideDodge,
          });

          events.push({
            type: 'dodge',
            position: { ...car.position },
            detail:
              Math.abs(forwardDodge) > 0.3 && Math.abs(sideDodge) > 0.3
                ? 'Diagonal Flip'
                : forwardDodge > 0.3
                ? 'Front Flip'
                : forwardDodge < -0.3
                ? 'Back Flip'
                : 'Side Dodge',
          });
        } else {
          // Exact Rocket League Fast Aerial Double Jump along car.up
          car.velocity = addVec3(car.velocity, scaleVec3(car.up, 9.6));
          events.push({
            type: 'jump',
            position: { ...car.position },
            detail: 'Double Jump',
          });
        }
      }
    }
  }

  // Exact RL Variable Jump Hold Force (up to 0.20s adds 1458.33 uu/s^2 => 22.5 * dt)
  if (input.jumpHeld && car.jumpHoldTimer > 0 && !car.onGround) {
    car.jumpHoldTimer -= dt;
    car.velocity = addVec3(car.velocity, scaleVec3(car.up, 22.5 * dt));
  } else {
    car.jumpHoldTimer = 0;
  }

  // 4. Exact Rocket League Boost Force (Air Boost is 6.7% stronger than Ground Boost!)
  car.isBoosting = input.boostHeld && car.boost > 0;
  if (car.isBoosting) {
    if (!settings.unlimitedBoostInFreePlay && !forceUnlimitedBoost) {
      car.boost = Math.max(0, car.boost - 33.333 * dt);
    }
    // Exact RL ratio: 991.67 uu/s^2 on ground vs 1058.33 uu/s^2 in air
    const boostAccel = car.onGround ? 27.6 : 29.5;
    car.velocity = addVec3(car.velocity, scaleVec3(car.forward, boostAccel * dt));
  }

  // 5. Ground vs Air Dynamics & Exact RL 3-Axis Orientation Physics
  updateCarAxesFromQuat(car);

  if (car.onGround) {
    const targetUp = car.surfaceNormal;
    const dotF = dotVec3(car.forward, targetUp);
    let projForward = normVec3(subVec3(car.forward, scaleVec3(targetUp, dotF)));
    if (lenVec3(projForward) < 0.01) {
      projForward = { x: 0, y: 0, z: 1 };
    }

    const forwardVel = dotVec3(car.velocity, projForward);
    car.forwardSpeed = forwardVel;

    // Exact Rocket League Curvature Steering
    const steerSens = settings.steeringSensitivity;
    const turnRate =
      getRocketLeagueTurnRate(Math.abs(forwardVel), car.isPowersliding) * steerSens;
    const steerDir = forwardVel >= -0.4 ? 1 : -1;
    const yawDelta = -input.steer * turnRate * steerDir * dt;
    car.steerAngle = clamp(-input.steer * 0.45, -0.45, 0.45);

    if (Math.abs(yawDelta) > 1e-6) {
      const qSteer = quatFromAxisAngle(targetUp, yawDelta);
      projForward = normVec3(rotateVec3ByQuat(projForward, qSteer));
    }

    const newRight = normVec3(crossVec3(targetUp, projForward));
    const alignedQuat = quatFromBasis(newRight, targetUp, projForward);
    car.quaternion = slerpQuat(car.quaternion, alignedQuat, Math.min(1, dt * 30));
    updateCarAxesFromQuat(car);

    // Exact Rocket League Throttle / Braking / Constant Coasting
    if (Math.abs(input.throttle) > 0.01) {
      const sameSign = input.throttle * forwardVel >= -0.25;
      if (sameSign) {
        // Authentic Rocket League Supersonic Retention:
        // Holding forward throttle while supersonic & steering gently retains supersonic without boost!
        if (
          car.isSupersonic &&
          input.throttle > 0.5 &&
          Math.abs(input.steer) < 0.3 &&
          !car.isPowersliding
        ) {
          const targetSpeed = Math.max(forwardVel, SUPERSONIC_THRESHOLD + 0.5);
          const diff = targetSpeed - forwardVel;
          if (diff > 0) {
            car.velocity = addVec3(
              car.velocity,
              scaleVec3(car.forward, diff * Math.min(1, dt * 8))
            );
          }
        } else {
          const accel = getRocketLeagueThrottleAccel(Math.abs(forwardVel));
          car.velocity = addVec3(
            car.velocity,
            scaleVec3(car.forward, input.throttle * accel * dt)
          );
        }
      } else {
        // Exact RL Braking Force (3500 uu/s^2 -> 57.8 m/s^2, stops cleanly without overshoot)
        const brakeDelta = Math.min(Math.abs(forwardVel), 57.8 * dt);
        car.velocity = addVec3(
          car.velocity,
          scaleVec3(car.forward, Math.sign(input.throttle) * brakeDelta)
        );
      }
    } else if (!car.isBoosting) {
      // Exact RL Constant Coasting Deceleration (525 uu/s^2 -> 8.67 m/s^2)
      const coastDelta = Math.min(Math.abs(forwardVel), 8.67 * dt);
      car.velocity = subVec3(
        car.velocity,
        scaleVec3(car.forward, Math.sign(forwardVel) * coastDelta)
      );
    }

    // Lateral Tire Grip & Smooth Rocket League Powerslide Drift
    const latVel = dotVec3(car.velocity, car.right);
    const latGrip = car.isPowersliding ? 2.4 : 20.0;
    const latCorrection = clamp(latGrip * dt, 0, 1);
    car.velocity = subVec3(car.velocity, scaleVec3(car.right, latVel * latCorrection));

    // Surface adhesion & sticky tire suction on walls & ceiling
    const gravVec = { x: 0, y: -gravity, z: 0 };
    if (car.surfaceType === 'floor') {
      if (car.velocity.y < 0) car.velocity.y = 0;
    } else {
      const tangentialGrav = subVec3(
        gravVec,
        scaleVec3(targetUp, dotVec3(gravVec, targetUp))
      );
      car.velocity = addVec3(car.velocity, scaleVec3(tangentialGrav, dt * 0.58));
      // Sticky suction holds car on ceiling/walls above minimum speed
      if (car.surfaceType === 'ceiling' && lenVec3(car.velocity) < 6.0) {
        car.onGround = false;
        car.surfaceType = 'air';
      }
    }
  } else {
    // EXACT ROCKET LEAGUE AIRBORNE PHYSICS:
    // 1. Subtle RL Air Throttle (66.67 uu/s^2 => 1.15 m/s^2 along nose!)
    if (Math.abs(input.throttle) > 0.05 && !car.isFlipping) {
      car.velocity = addVec3(
        car.velocity,
        scaleVec3(car.forward, input.throttle * 1.15 * dt)
      );
    }

    // 2. Gravity (suppressed during the active dodge impulse window 0.25s..0.65s!)
    const gravityScale = car.isFlipping && car.flipTimer > 0.26 ? 0.18 : 1.0;
    car.velocity.y -= gravity * gravityScale * dt;

    if (car.isFlipping) {
      const prevFlipTimer = car.flipTimer;
      car.flipTimer -= dt;
      const flipSpeed = (Math.PI * 2) / 0.56;

      // Authentic Rocket League Flip Cancel (Half-Flip & Speedflip!)
      // Cancels ONLY the pitch component while preserving diagonal roll & allowing manual Air Roll!
      const isCancellingFlip =
        Math.abs(car.flipAxis.x) > 0.45 && input.pitch * car.flipAxis.x > 0.3;

      if (isCancellingFlip) {
        const pitchDelta = car.flipAxis.x * flipSpeed * 0.05 * dt;
        const cancelRollInput =
          (input.airRollLeftHeld ? -1 : 0) +
          (input.airRollRightHeld ? 1 : 0) +
          (input.airRollHeld ? input.steer : 0);
        const rollDelta = (car.flipAxis.z * flipSpeed + cancelRollInput * 5.4) * dt;

        if (Math.abs(pitchDelta) > 1e-5) {
          car.quaternion = mulQuat(
            car.quaternion,
            quatFromAxisAngle({ x: 1, y: 0, z: 0 }, pitchDelta)
          );
        }
        if (Math.abs(rollDelta) > 1e-5) {
          car.quaternion = mulQuat(
            car.quaternion,
            quatFromAxisAngle({ x: 0, y: 0, z: 1 }, rollDelta)
          );
        }
        car.quaternion = normQuat(car.quaternion);

        if (
          prevFlipTimer >= 0.4 &&
          car.flipTimer < 0.4 &&
          (Math.abs(cancelRollInput) > 0.1 || Math.abs(car.flipAxis.z) > 0.25)
        ) {
          events.push({
            type: 'half_flip',
            position: { ...car.position },
            detail: car.flipAxis.x < 0 ? '★ HALF-FLIP!' : '★ SPEEDFLIP CANCEL!',
          });
        }
      } else {
        const qFlip = quatFromAxisAngle(car.flipAxis, flipSpeed * dt);
        car.quaternion = normQuat(mulQuat(car.quaternion, qFlip));
      }

      if (car.flipTimer <= 0) {
        car.isFlipping = false;
        car.flipTimer = 0;
      }
    } else {
      // EXACT ROCKET LEAGUE 3-AXIS AERIAL TORQUE & DAMPING (RocketSim Constants)
      // Max angular speed ||ω|| = 5.5 rad/s
      const MAX_AIR_ANG_VEL = 5.5;
      const airSens = clamp(settings.aerialSensitivity, 0.5, 3.0);
      const rotSens = clamp(settings.rotationSensitivity, 0.5, 3.0);

      // input.pitch = +1 (S/ArrowDown/Stick Back) pitches nose UP (-X rotation around car local +X)
      // input.pitch = -1 (W/ArrowUp/Stick Forward) pitches nose DOWN (+X rotation around car local +X)
      const pitchInput = clamp(-input.pitch * airSens, -1, 1);
      const yawInput = input.airRollHeld ? 0 : clamp(-input.steer * airSens, -1, 1);
      const rawRollInput =
        (input.airRollHeld ? input.steer : 0) +
        (input.airRollLeftHeld ? -1 : 0) +
        (input.airRollRightHeld ? 1 : 0);
      const rollInput = clamp(rawRollInput * rotSens, -1, 1);

      // Exact RL Torque Accelerations (rad/s^2): Pitch=12.46, Yaw=9.11, Roll=38.34
      const PITCH_TORQUE = 12.46;
      const YAW_TORQUE = 9.11;
      const ROLL_TORQUE = 38.34;

      // Exact RL Damping Constants: Pitch=2.79, Yaw=1.89, Roll=4.47
      // In RL, Pitch & Yaw damping scale by (1 - |input|) so active input reaches full angular speed cleanly,
      // while releasing the stick damps rotation crisply!
      const PITCH_DAMP = 2.79 * (1 - Math.abs(pitchInput) * 0.85) + 1.8 * (Math.abs(pitchInput) < 0.05 ? 2.2 : 0);
      const YAW_DAMP = 1.89 * (1 - Math.abs(yawInput) * 0.85) + 1.6 * (Math.abs(yawInput) < 0.05 ? 2.2 : 0);
      const ROLL_DAMP = 4.47 + (Math.abs(rollInput) < 0.05 ? 4.0 : 0);

      car.angularVelocity.x += (pitchInput * PITCH_TORQUE - car.angularVelocity.x * PITCH_DAMP) * dt;
      car.angularVelocity.y += (yawInput * YAW_TORQUE - car.angularVelocity.y * YAW_DAMP) * dt;
      car.angularVelocity.z += (rollInput * ROLL_TORQUE - car.angularVelocity.z * ROLL_DAMP) * dt;

      // Clamp total angular velocity magnitude to exact RL 5.5 rad/s sphere!
      const angMag = lenVec3(car.angularVelocity);
      if (angMag > MAX_AIR_ANG_VEL) {
        car.angularVelocity = scaleVec3(car.angularVelocity, MAX_AIR_ANG_VEL / angMag);
      }

      if (Math.abs(car.angularVelocity.x) > 1e-4) {
        car.quaternion = mulQuat(
          car.quaternion,
          quatFromAxisAngle({ x: 1, y: 0, z: 0 }, car.angularVelocity.x * dt)
        );
      }
      if (Math.abs(car.angularVelocity.y) > 1e-4) {
        car.quaternion = mulQuat(
          car.quaternion,
          quatFromAxisAngle({ x: 0, y: 1, z: 0 }, car.angularVelocity.y * dt)
        );
      }
      if (Math.abs(car.angularVelocity.z) > 1e-4) {
        car.quaternion = mulQuat(
          car.quaternion,
          quatFromAxisAngle({ x: 0, y: 0, z: 1 }, car.angularVelocity.z * dt)
        );
      }
      car.quaternion = normQuat(car.quaternion);
    }
    updateCarAxesFromQuat(car);

    car.velocity = scaleVec3(car.velocity, 1 - 0.08 * dt);
  }

  // Clamp max car speed
  car.speed = lenVec3(car.velocity);
  if (car.speed > MAX_BOOST_SPEED) {
    car.velocity = scaleVec3(car.velocity, MAX_BOOST_SPEED / car.speed);
    car.speed = MAX_BOOST_SPEED;
  }
  car.forwardSpeed = dotVec3(car.velocity, car.forward);
  car.isSupersonic = car.speed >= SUPERSONIC_THRESHOLD;
  car.wheelRotation += car.forwardSpeed * dt * 1.9;

  // Integrate Car Position
  car.position = addVec3(car.position, scaleVec3(car.velocity, dt));
  detectAndResolveCarArenaContacts(car, events);

  // 6. Optional Bot / Defender Vehicle Update
  if (bot && bot.active) {
    updateBotCar(bot, ball, car, dt);
  }

  // 7. Step Ball Physics (Lightweight 30kg Ball Gravity + Low 0.0305 Air Drag + Magnus Spin Curve)
  const ballGravity = BALL_BASE_GRAVITY * settings.gravityMultiplier;
  ball.velocity.y -= ballGravity * dt;

  // Authentic Phonk League Magnus Effect: spin cross velocity creates curve in flight when airborne
  const bSpeedNow = lenVec3(ball.velocity);
  const bSpinNow = lenVec3(ball.angularVelocity);
  if (ball.position.y > ball.radius + 0.15 && bSpeedNow > 4.0 && bSpinNow > 0.25) {
    const magnus = crossVec3(ball.angularVelocity, ball.velocity);
    ball.velocity.x += magnus.x * 0.0045 * dt;
    ball.velocity.y += magnus.y * 0.00225 * dt;
    ball.velocity.z += magnus.z * 0.0045 * dt;
  }

  // Exact Phonk League / Rocket League 0.0305 Linear Damping & 0.04 Angular Damping (no heavy air drag!)
  const linDecay = Math.max(0, 1 - BALL_LINEAR_DAMPING * dt);
  ball.velocity = scaleVec3(ball.velocity, linDecay);
  const angDecay = Math.max(0, 1 - BALL_ANGULAR_DAMPING * dt);
  ball.angularVelocity = scaleVec3(ball.angularVelocity, angDecay);
  if (bSpinNow > 6.0) {
    ball.angularVelocity = scaleVec3(ball.angularVelocity, 6.0 / bSpinNow);
  }

  ball.position = addVec3(ball.position, scaleVec3(ball.velocity, dt));

  // 7b. Undercarriage Wheel Magnet Assist for Flip Resets when flying belly-first toward the ball
  if (!car.onGround && !car.isFlipping && car.airTime > 0.12 && !car.hasFlipReset) {
    const toBall = subVec3(ball.position, car.position);
    const distToBallCenter = lenVec3(toBall);
    if (distToBallCenter < 4.1 && distToBallCenter > 1.2) {
      const toBallDir = scaleVec3(toBall, 1 / distToBallCenter);
      const bellyAlign = -dotVec3(toBallDir, car.up); // > 0 when car's 4 wheels face the ball
      if (bellyAlign > 0.35) {
        const pullStrength = 4.6 * bellyAlign * dt;
        car.velocity = addVec3(car.velocity, scaleVec3(toBallDir, pullStrength));
      }
    }
  }

  // 8. Car <-> Ball Collision (Phonk League + Psyonix 6:1 Mass Ratio + Air-Dribble Cradle & Flip Reset)
  resolveCarBallCollision(car, ball, currentTime, dt, events);

  // 9. Bot <-> Ball Collision if Bot is active
  if (bot && bot.active) {
    resolveBotBallCollision(bot, ball);
  }

  // 10. Ball <-> Arena Walls, Curved Ramps, Floor, Ceiling, Corners & Goals
  resolveBallArenaCollisions(car, ball, settings, events);

  ball.speed = lenVec3(ball.velocity);

  return events;
}

function detectAndResolveCarArenaContacts(car: CarState, _events: PhysicsEvent[]): void {
  const r = CAR_HALF_H;
  let contacted = false;

  // Curved Wall-to-Floor Ramp Transition along Left & Right Walls!
  const distToLeftWall = car.position.x - (-ARENA_HALF_W + r);
  const distToRightWall = ARENA_HALF_W - r - car.position.x;

  // Floor contact
  if (car.position.y <= r + 0.05 && car.velocity.y <= 1.8) {
    car.position.y = r;
    if (car.velocity.y < 0) car.velocity.y = 0;
    car.onGround = true;
    car.surfaceType = 'floor';

    // Smoothly tilt surfaceNormal near the wall ramp so driving onto the wall is effortless!
    if (distToLeftWall < WALL_RAMP_RADIUS) {
      const rampT = clamp(1 - distToLeftWall / WALL_RAMP_RADIUS, 0, 1);
      car.surfaceNormal = normVec3({ x: rampT * 0.65, y: 1 - rampT * 0.35, z: 0 });
    } else if (distToRightWall < WALL_RAMP_RADIUS) {
      const rampT = clamp(1 - distToRightWall / WALL_RAMP_RADIUS, 0, 1);
      car.surfaceNormal = normVec3({ x: -rampT * 0.65, y: 1 - rampT * 0.35, z: 0 });
    } else {
      car.surfaceNormal = { x: 0, y: 1, z: 0 };
    }
    contacted = true;
  }

  // Ceiling contact
  if (car.position.y >= ARENA_HEIGHT - r - 0.05) {
    car.position.y = ARENA_HEIGHT - r;
    if (car.velocity.y > 0) car.velocity.y = 0;
    if (car.speed > 6.5 || dotVec3(car.up, { x: 0, y: -1, z: 0 }) > 0.45) {
      car.onGround = true;
      car.surfaceType = 'ceiling';
      car.surfaceNormal = { x: 0, y: -1, z: 0 };
      contacted = true;
    }
  }

  // Left Wall (X = -ARENA_HALF_W)
  if (car.position.x <= -ARENA_HALF_W + r + 0.06) {
    car.position.x = -ARENA_HALF_W + r;
    if (car.velocity.x < 0) {
      if (car.onGround && car.velocity.x < -2.2) {
        car.velocity.y = Math.max(car.velocity.y, Math.abs(car.velocity.x) * 0.94);
      }
      car.velocity.x = 0;
    }
    if (
      car.position.y > r + 0.2 &&
      (car.speed > 4.2 || dotVec3(car.up, { x: 1, y: 0, z: 0 }) > 0.4)
    ) {
      car.onGround = true;
      car.surfaceType = 'wall_left';
      car.surfaceNormal = { x: 1, y: 0, z: 0 };
      contacted = true;
    }
  }

  // Right Wall (X = +ARENA_HALF_W)
  if (car.position.x >= ARENA_HALF_W - r - 0.06) {
    car.position.x = ARENA_HALF_W - r;
    if (car.velocity.x > 0) {
      if (car.onGround && car.velocity.x > 2.2) {
        car.velocity.y = Math.max(car.velocity.y, Math.abs(car.velocity.x) * 0.94);
      }
      car.velocity.x = 0;
    }
    if (
      car.position.y > r + 0.2 &&
      (car.speed > 4.2 || dotVec3(car.up, { x: -1, y: 0, z: 0 }) > 0.4)
    ) {
      car.onGround = true;
      car.surfaceType = 'wall_right';
      car.surfaceNormal = { x: -1, y: 0, z: 0 };
      contacted = true;
    }
  }

  // Back Walls (Z = ±ARENA_HALF_L, with Goal Opening cutout + seamless Backboard wall-driving)
  const inGoalWidth = Math.abs(car.position.x) < GOAL_HALF_W - CAR_HALF_W;
  const inGoalHeight = car.position.y < GOAL_HEIGHT - CAR_HALF_H;
  const inGoalOpening = inGoalWidth && inGoalHeight;

  if (!inGoalOpening) {
    if (car.position.z <= -ARENA_HALF_L + r + 0.06) {
      car.position.z = -ARENA_HALF_L + r;
      if (car.velocity.z < 0) {
        if (car.onGround && car.velocity.z < -2.2) {
          car.velocity.y = Math.max(car.velocity.y, Math.abs(car.velocity.z) * 0.92);
        }
        car.velocity.z = 0;
      }
      if (car.position.y > r + 0.25 && car.speed > 4.2) {
        car.onGround = true;
        car.surfaceType = 'wall_back_blue';
        car.surfaceNormal = { x: 0, y: 0, z: 1 };
        contacted = true;
      }
    } else if (car.position.z >= ARENA_HALF_L - r - 0.06) {
      car.position.z = ARENA_HALF_L - r;
      if (car.velocity.z > 0) {
        if (car.onGround && car.velocity.z > 2.2) {
          car.velocity.y = Math.max(car.velocity.y, Math.abs(car.velocity.z) * 0.92);
        }
        car.velocity.z = 0;
      }
      if (car.position.y > r + 0.25 && car.speed > 4.2) {
        car.onGround = true;
        car.surfaceType = 'wall_back_orange';
        car.surfaceNormal = { x: 0, y: 0, z: -1 };
        contacted = true;
      }
    }
  } else {
    if (car.position.z <= -ARENA_HALF_L - GOAL_DEPTH + CAR_HALF_L) {
      car.position.z = -ARENA_HALF_L - GOAL_DEPTH + CAR_HALF_L;
      if (car.velocity.z < 0) car.velocity.z = 0;
    } else if (car.position.z >= ARENA_HALF_L + GOAL_DEPTH - CAR_HALF_L) {
      car.position.z = ARENA_HALF_L + GOAL_DEPTH - CAR_HALF_L;
      if (car.velocity.z > 0) car.velocity.z = 0;
    }
  }

  // Authentic 45-degree Chamfered Corner Walls for the Car (glitch-free corner wall-riding!)
  const carCornerLimit = ARENA_HALF_W + ARENA_HALF_L - CORNER_CHAMFER;
  const carSumAbs = Math.abs(car.position.x) + Math.abs(car.position.z);
  const onCornerSurface = carSumAbs >= carCornerLimit - r * 1.414 - 0.35;
  if (carSumAbs > carCornerLimit - r * 1.414) {
    const sx = Math.sign(car.position.x) || 1;
    const sz = Math.sign(car.position.z) || 1;
    const cn = { x: -sx * Math.SQRT1_2, y: 0, z: -sz * Math.SQRT1_2 };
    const pen = (carSumAbs - (carCornerLimit - r * 1.414)) * Math.SQRT1_2;
    car.position.x += cn.x * pen;
    car.position.z += cn.z * pen;
    const vn = dotVec3(car.velocity, cn);
    if (vn < 0) {
      if (car.onGround && vn < -2.4) {
        car.velocity.y = Math.max(car.velocity.y, Math.abs(vn) * 0.85);
      }
      car.velocity = subVec3(car.velocity, scaleVec3(cn, vn));
    }
    if (car.position.y > r + 0.3 && car.speed > 4.2) {
      car.onGround = true;
      car.surfaceType = sx < 0 ? 'wall_left' : 'wall_right';
      car.surfaceNormal = cn;
      contacted = true;
    }
  }

  if (!contacted && !onCornerSurface) {
    if (car.surfaceType === 'floor' && car.position.y > r + 0.14) {
      car.onGround = false;
      car.surfaceType = 'air';
    } else if (
      car.surfaceType === 'wall_left' &&
      car.position.x > -ARENA_HALF_W + r + 0.25
    ) {
      car.onGround = false;
      car.surfaceType = 'air';
    } else if (
      car.surfaceType === 'wall_right' &&
      car.position.x < ARENA_HALF_W - r - 0.25
    ) {
      car.onGround = false;
      car.surfaceType = 'air';
    } else if (
      car.surfaceType === 'wall_back_blue' &&
      car.position.z > -ARENA_HALF_L + r + 0.25
    ) {
      car.onGround = false;
      car.surfaceType = 'air';
    } else if (
      car.surfaceType === 'wall_back_orange' &&
      car.position.z < ARENA_HALF_L - r - 0.25
    ) {
      car.onGround = false;
      car.surfaceType = 'air';
    } else if (
      car.surfaceType === 'ceiling' &&
      car.position.y < ARENA_HEIGHT - r - 0.25
    ) {
      car.onGround = false;
      car.surfaceType = 'air';
    }
  }
}

function resolveCarBallCollision(
  car: CarState,
  ball: BallState,
  currentTime: number,
  dt: number,
  events: PhysicsEvent[]
): void {
  const relPos = subVec3(ball.position, car.position);
  const localX = dotVec3(relPos, car.right);
  const localY = dotVec3(relPos, car.up);
  const localZ = dotVec3(relPos, car.forward);

  const clampedX = clamp(localX, -CAR_HALF_W, CAR_HALF_W);
  const clampedY = clamp(localY, -CAR_HALF_H, CAR_HALF_H + 0.2);
  const clampedZ = clamp(localZ, -CAR_HALF_L, CAR_HALF_L);

  const diffLocal = {
    x: localX - clampedX,
    y: localY - clampedY,
    z: localZ - clampedZ,
  };
  const distSq =
    diffLocal.x * diffLocal.x + diffLocal.y * diffLocal.y + diffLocal.z * diffLocal.z;

  if (distSq >= ball.radius * ball.radius) {
    car.isDribbling = false;
    return;
  }

  const dist = Math.sqrt(distSq);
  const localNormal =
    dist > 1e-4
      ? { x: diffLocal.x / dist, y: diffLocal.y / dist, z: diffLocal.z / dist }
      : { x: 0, y: 1, z: 0 };

  const worldNormal = normVec3(
    addVec3(
      addVec3(
        scaleVec3(car.right, localNormal.x),
        scaleVec3(car.up, localNormal.y)
      ),
      scaleVec3(car.forward, localNormal.z)
    )
  );

  const penetration = ball.radius - dist;
  ball.position = addVec3(ball.position, scaleVec3(worldNormal, penetration + 0.012));

  // Roof Dribble / Ball Carry stability cradle
  const isOnRoof =
    localNormal.y > 0.7 &&
    Math.abs(localX) < CAR_HALF_W * 0.96 &&
    Math.abs(localZ) < CAR_HALF_L * 0.96;
  if (isOnRoof && car.onGround && !car.isFlipping) {
    car.isDribbling = true;
    car.dribbleTime += dt;

    ball.velocity.x = ball.velocity.x * 0.82 + car.velocity.x * 0.18;
    ball.velocity.z = ball.velocity.z * 0.82 + car.velocity.z * 0.18;
    if (ball.velocity.y < 0) ball.velocity.y = 0;

    ball.velocity = addVec3(
      ball.velocity,
      scaleVec3(car.forward, (localZ / CAR_HALF_L) * 6.8 * dt)
    );
    ball.velocity = addVec3(
      ball.velocity,
      scaleVec3(car.right, (localX / CAR_HALF_W) * 7.5 * dt)
    );

    ball.lastTouchType = 'dribble_carry';
    ball.bouncesSinceTouch = 0;
    if (currentTime - car.lastTouchTime > 0.45) {
      car.lastTouchTime = currentTime;
      ball.lastTouchTime = currentTime;
      events.push({
        type: 'dribble_carry',
        position: { ...ball.position },
        speedKmh: toRocketLeagueKmh(lenVec3(ball.velocity)),
      });
    }
    return;
  }

  // 1. Authentic Rocket League Flip Reset Detection (4 undercarriage wheels touch ball cleanly with soft cushion!)
  const toBallDir = normVec3(relPos);
  const bellyDot = dotVec3(toBallDir, car.up);
  if (
    !car.onGround &&
    car.airTime > 0.10 &&
    (localNormal.y < -0.25 || localY < -0.05 || bellyDot < -0.25) &&
    Math.abs(localX) < CAR_HALF_W * 1.18 &&
    Math.abs(localZ) < CAR_HALF_L * 1.18 &&
    !car.hasFlipReset
  ) {
    car.hasFlipReset = true;
    car.hasDoubleJumped = false;
    car.canDodge = true;
    car.dodgeTimer = 99;
    car.isFlipping = false;
    car.flipTimer = 0;
    ball.lastTouchType = 'flip_reset';
    ball.bouncesSinceTouch = 0;
    // Soft suspension cushion & hang-time pop so car stays right beneath the ball to immediately fire the Flip Reset!
    ball.velocity = {
      x: ball.velocity.x * 0.72 + car.velocity.x * 0.28,
      y: Math.max(ball.velocity.y * 0.6 + 3.8, 4.8),
      z: ball.velocity.z * 0.72 + car.velocity.z * 0.28,
    };
    car.velocity = {
      x: car.velocity.x * 0.82 + ball.velocity.x * 0.18,
      y: Math.max(car.velocity.y * 0.5, 2.2),
      z: car.velocity.z * 0.82 + ball.velocity.z * 0.18,
    };
    car.angularVelocity = scaleVec3(car.angularVelocity, 0.35);
    const resetKmh = toRocketLeagueKmh(lenVec3(ball.velocity));
    ball.lastTouchSpeed = resetKmh;
    events.push({
      type: 'flip_reset',
      position: { ...ball.position },
      speedKmh: resetKmh,
      detail: '★ FLIP RESET!',
    });
    return;
  }

  // Exact Phonk League & Psyonix Rocket League 6:1 Mass-Ratio Car-Ball Hit Physics:
  const relVel = subVec3(car.velocity, ball.velocity);
  const relSpeed = lenVec3(relVel);

  // Hit direction from lowered Car Center-of-Mass to Ball Center
  const carCOM = {
    x: car.position.x - car.forward.x * 0.18,
    y: car.position.y - 0.28,
    z: car.position.z - car.forward.z * 0.18,
  };
  let hitDir = subVec3(ball.position, carCOM);
  hitDir = lenVec3(hitDir) < 1e-4 ? { ...car.forward } : normVec3(hitDir);

  const fwdSpeed = dotVec3(car.velocity, car.forward);
  const fwdAlign = dotVec3(hitDir, car.forward);
  const isFlipping = car.isFlipping;

  // 2. Wall-to-Air Dribble Setup Pop: hitting the ball while climbing the side wall pops it inward & upward cleanly!
  if (
    (car.surfaceType === 'wall_left' || car.surfaceType === 'wall_right') &&
    car.velocity.y > 2.0 &&
    !isFlipping
  ) {
    const inwardSign = car.surfaceType === 'wall_left' ? 1 : -1;
    ball.velocity = {
      x: inwardSign * clamp(car.speed * 0.42, 6.2, 10.5),
      y: Math.max(car.velocity.y * 1.05 + 2.4, 10.5),
      z: car.velocity.z * 1.04,
    };
    ball.lastTouchType = 'wall_hit';
    ball.bouncesSinceTouch = 0;
    const wallKmh = toRocketLeagueKmh(lenVec3(ball.velocity));
    ball.lastTouchSpeed = wallKmh;
    if (currentTime - car.lastTouchTime > 0.1) {
      car.lastTouchTime = currentTime;
      ball.lastTouchTime = currentTime;
      events.push({
        type: 'wall_hit',
        position: { ...ball.position },
        speedKmh: wallKmh,
        detail: `WALL AIR-DRIBBLE POP (${wallKmh} km/h)`,
      });
    }
    return;
  }

  // 3. Mid-Air Air-Dribble Cradle & Multi-Touch Carry (keeps ball glued on nose during controlled aerials!)
  const isControlledAirTouch =
    !car.onGround &&
    !isFlipping &&
    ball.position.y > BALL_RADIUS + 1.2 &&
    ball.position.y >= car.position.y - 0.55 &&
    fwdAlign > 0.22 &&
    relSpeed < 15.5;

  if (isControlledAirTouch) {
    car.isDribbling = true;
    car.dribbleTime += dt * 2.5;

    const carryHoriz = normVec3({ x: car.forward.x, y: 0, z: car.forward.z });
    const forwardPush = 2.0 + (car.isBoosting ? 1.5 : 0.4);
    const upwardLift = Math.max(
      car.velocity.y + 1.75,
      4.4 + (car.isBoosting ? 2.2 : 0.6)
    );

    const targetVx = car.velocity.x * 0.88 + carryHoriz.x * forwardPush;
    const targetVy = upwardLift;
    const targetVz = car.velocity.z * 0.88 + carryHoriz.z * forwardPush;

    ball.velocity = {
      x: ball.velocity.x * 0.22 + targetVx * 0.78,
      y: ball.velocity.y * 0.22 + targetVy * 0.78,
      z: ball.velocity.z * 0.22 + targetVz * 0.78,
    };

    // Gently center the ball onto the car's nose cone axis so multi-touch air dribbles stay locked in
    const idealNosePos = {
      x: car.position.x + car.forward.x * (CAR_HALF_L + ball.radius * 0.92),
      y: car.position.y + Math.max(0.45, car.forward.y * (CAR_HALF_L + ball.radius * 0.92)),
      z: car.position.z + car.forward.z * (CAR_HALF_L + ball.radius * 0.92),
    };
    ball.position.x = ball.position.x * 0.86 + idealNosePos.x * 0.14;
    ball.position.z = ball.position.z * 0.86 + idealNosePos.z * 0.14;

    if (car.isBoosting) {
      car.velocity.y = Math.max(car.velocity.y, ball.velocity.y - 1.35);
    }
    car.angularVelocity = scaleVec3(car.angularVelocity, 0.35);
    ball.angularVelocity = {
      x: ball.velocity.z * 0.22,
      y: 0,
      z: -ball.velocity.x * 0.22,
    };
    ball.bouncesSinceTouch = 0;
    ball.lastTouchType = 'aerial_touch';
    ball.highestAirTouchY = Math.max(ball.highestAirTouchY, ball.position.y);

    if (currentTime - car.lastTouchTime > 0.11) {
      car.lastTouchTime = currentTime;
      ball.lastTouchTime = currentTime;
      const airKmh = toRocketLeagueKmh(lenVec3(ball.velocity));
      ball.lastTouchSpeed = airKmh;
      events.push({
        type: 'aerial_touch',
        position: { ...ball.position },
        speedKmh: airKmh,
        detail: `AIR DRIBBLE (${airKmh} km/h)`,
      });
    }
    return;
  }

  // 4. Flick Mechanic when ball is on/near hood and player flips
  const wasNearRoof = localY > 0.22 && Math.abs(localZ) < CAR_HALF_L * 1.35;
  if (isFlipping && wasNearRoof) {
    ball.velocity = addVec3(
      car.velocity,
      addVec3(scaleVec3(car.forward, 17.5), { x: 0, y: 11.2, z: 0 })
    );
    ball.lastTouchType = 'flick';
    if (currentTime - car.lastTouchTime > 0.12) {
      car.lastTouchTime = currentTime;
      ball.lastTouchTime = currentTime;
      const kmh = toRocketLeagueKmh(lenVec3(ball.velocity));
      ball.lastTouchSpeed = kmh;
      events.push({
        type: 'flick',
        position: { ...ball.position },
        speedKmh: kmh,
        detail: `FLICK (${kmh} km/h)`,
      });
    }
    return;
  }

  // Detect Power Shot conditions (Half-Volley, Flip Strike, or Supersonic/Boost Strike)
  const isHalfVolley =
    ball.velocity.y > 0.35 &&
    ball.position.y < BALL_RADIUS + 2.8 &&
    (relSpeed >= 9.5 || car.speed >= 12);
  const isFlipShot = isFlipping && (relSpeed >= 8.5 || car.speed >= 10);
  const isBoomerSpeed =
    (car.isSupersonic || (car.isBoosting && relSpeed >= 13)) && relSpeed >= 12;
  const isPowerShot =
    fwdAlign > 0.5 && fwdSpeed > 7.5 && (isHalfVolley || isFlipShot || isBoomerSpeed);

  // Blend hitDir toward car.forward when driving forward
  if (fwdSpeed > 1.5) {
    const blend = isPowerShot ? 0.34 : 0.24;
    hitDir = normVec3({
      x: hitDir.x * (1 - blend) + car.forward.x * blend,
      y: hitDir.y * (1 - blend) + car.forward.y * blend,
      z: hitDir.z * (1 - blend) + car.forward.z * blend,
    });
  }

  // Feather-light upward arch lift so the ball pops effortlessly off the ground for aerials & air dribbles!
  const yLift =
    relSpeed < 4.5 && !isFlipping
      ? 0.08
      : isPowerShot
      ? 0.28
      : isFlipping
      ? 0.31
      : 0.21;
  hitDir.y = clamp(hitDir.y + yLift, -0.3, 0.72);
  hitDir = normVec3(hitDir);

  // Feather-light 6:1 Mass-Ratio Impulse (180kg Car vs 30kg Ball):
  // Standard driving touch (18 u/s = 39 km/h car) launches ball at ~27.5 u/s in 3D space,
  // which reads as an exact ~60 KM/H on the calibrated Rocket League speedometer!
  const normalClosing = Math.max(0, dotVec3(relVel, worldNormal));
  const baseNormalImpulse = normalClosing * 1.28;

  let pScale: number;
  if (relSpeed < 4.5) {
    pScale = 0.24;
  } else if (relSpeed < 14) {
    const t = (relSpeed - 4.5) / 9.5;
    pScale = 0.42 + (0.58 - 0.42) * t;
  } else {
    const t = Math.min(1, (relSpeed - 14) / 10);
    pScale = 0.58 + (0.68 - 0.58) * t;
  }
  if (isPowerShot) {
    pScale *= 1.38;
    if (isHalfVolley) pScale *= 1.08;
  } else if (isFlipping) {
    pScale *= 1.22;
  }

  const extraImpulse = Math.max(relSpeed, car.speed * 0.95) * pScale;

  const afterContactVel = addVec3(
    ball.velocity,
    scaleVec3(worldNormal, baseNormalImpulse * 0.52)
  );
  const newBallVel = addVec3(afterContactVel, scaleVec3(hitDir, extraImpulse));

  // Feather-light minimum forward response so the ball never feels heavy or sluggish when pushed
  const minForwardPush = car.speed < 4.5 ? car.speed * 1.25 : Math.max(car.speed * 1.42, 8.5);
  if (lenVec3(newBallVel) < minForwardPush && car.speed > 1.0) {
    newBallVel.x = hitDir.x * minForwardPush;
    newBallVel.y = Math.max(newBallVel.y, hitDir.y * minForwardPush);
    newBallVel.z = hitDir.z * minForwardPush;
  }

  // Effortless front-bumper pop off the turf so you can launch into air dribbles & flip resets cleanly
  if (
    car.onGround &&
    ball.position.y < BALL_RADIUS + 1.1 &&
    localZ > CAR_HALF_L * 0.35 &&
    car.speed > 5.5
  ) {
    newBallVel.y = Math.max(newBallVel.y, 3.6 + car.speed * 0.24);
  } else if (isHalfVolley) {
    newBallVel.y = Math.max(newBallVel.y, 8.4 + car.speed * 0.28);
  }

  ball.velocity = newBallVel;
  const bSpeed = lenVec3(ball.velocity);
  if (bSpeed > BALL_MAX_SPEED) {
    ball.velocity = scaleVec3(ball.velocity, BALL_MAX_SPEED / bSpeed);
  }

  // Stabilize car after ball hit
  if (!car.onGround && !car.isFlipping) {
    car.velocity = subVec3(car.velocity, scaleVec3(worldNormal, Math.min(1.1, relSpeed * 0.04)));
    car.angularVelocity = scaleVec3(car.angularVelocity, isPowerShot ? 0.45 : 0.72);
  }

  // Authentic spin generation from off-center impact
  const spinAxis = crossVec3(hitDir, relVel);
  const spinAxisLen = lenVec3(spinAxis);
  if (spinAxisLen > 0.1) {
    const spinMag = Math.min(4.2, relSpeed * (isPowerShot ? 0.2 : 0.15)) / spinAxisLen;
    ball.angularVelocity = addVec3(ball.angularVelocity, scaleVec3(spinAxis, spinMag));
  } else {
    ball.angularVelocity = {
      x: ball.velocity.z * 0.32,
      y: -localX * 2.8,
      z: -ball.velocity.x * 0.32,
    };
  }

  ball.bouncesSinceTouch = 0;

  if (currentTime - car.lastTouchTime > 0.09) {
    car.lastTouchTime = currentTime;
    ball.lastTouchTime = currentTime;
    const speedKmh = toRocketLeagueKmh(lenVec3(ball.velocity));
    ball.lastTouchSpeed = speedKmh;

    if (!car.onGround && ball.position.y > 4.0) {
      ball.lastTouchType = 'aerial_touch';
      ball.highestAirTouchY = Math.max(ball.highestAirTouchY, ball.position.y);
      events.push({
        type: 'aerial_touch',
        position: { ...ball.position },
        speedKmh,
        detail: `AERIAL STRIKE (${speedKmh} km/h)`,
      });
    } else if (
      car.surfaceType === 'wall_left' ||
      car.surfaceType === 'wall_right' ||
      Math.abs(ball.position.x) > ARENA_HALF_W - 5.5
    ) {
      ball.lastTouchType = 'wall_hit';
      events.push({
        type: 'wall_hit',
        position: { ...ball.position },
        speedKmh,
        detail: `WALL HIT (${speedKmh} km/h)`,
      });
    } else if (speedKmh >= 78) {
      ball.lastTouchType = 'power_shot';
      events.push({
        type: 'power_shot',
        position: { ...ball.position },
        speedKmh,
        detail: `POWER SHOT (${speedKmh} km/h)`,
      });
    } else {
      ball.lastTouchType = 'ground_hit';
      events.push({
        type: 'ball_touch',
        position: { ...ball.position },
        speedKmh,
      });
    }
  }
}

function resolveBallArenaCollisions(
  car: CarState,
  ball: BallState,
  settings: GameplaySettings,
  events: PhysicsEvent[]
): void {
  const r = ball.radius;
  const restitution = clamp(0.68 * settings.ballBounciness, 0.2, 0.96);

  // 1. Check Goals & Exact Entry Speed in KM/H!
  const inGoalX = Math.abs(ball.position.x) < GOAL_HALF_W - r * 0.32;
  const inGoalY = ball.position.y < GOAL_HEIGHT - r * 0.32;

  if (inGoalX && inGoalY) {
    const liveEntryKmh = Math.max(
      12,
      toRocketLeagueKmh(lenVec3(ball.velocity)),
      ball.lastTouchSpeed
    );
    const shotDistMeters = Math.round(lenVec3(subVec3(ball.position, car.position)));
    const isTopCorner =
      Math.abs(ball.position.x) > GOAL_HALF_W - 4.2 &&
      ball.position.y > GOAL_HEIGHT - 3.6;

    const classifyShot = (): string => {
      if (isTopCorner) return 'TOP CORNER PRECISION SNIPE';
      if (ball.lastTouchType === 'flip_reset') return 'FLIP RESET GOAL';
      if (ball.lastTouchType === 'flick') return 'ROOF FLICK GOAL';
      if (ball.lastTouchType === 'aerial_touch') return 'HIGH AERIAL GOAL';
      if (ball.lastTouchType === 'wall_hit') return 'WALL-TO-GOAL STRIKE';
      if (liveEntryKmh >= 110) return 'SUPERSONIC BOOMER';
      return 'CLEAN STRIKER FINISH';
    };

    if (ball.position.z >= ARENA_HALF_L + r * 0.6) {
      if (isTopCorner) {
        events.push({
          type: 'target_hit',
          speedKmh: liveEntryKmh,
          position: { ...ball.position },
          detail: 'TOP CORNER TARGET HIT!',
        });
      }
      events.push({
        type: 'goal_orange',
        speedKmh: liveEntryKmh,
        distanceMeters: shotDistMeters,
        shotTypeLabel: classifyShot(),
        position: { ...ball.position },
      });
      return;
    }
    if (ball.position.z <= -ARENA_HALF_L - r * 0.6) {
      events.push({
        type: 'goal_blue',
        speedKmh: liveEntryKmh,
        distanceMeters: shotDistMeters,
        shotTypeLabel: classifyShot(),
        position: { ...ball.position },
      });
      return;
    }
  }

  // 2. Curved Wall-to-Floor & Backboard Ramp Transition for Ball (ball rolls effortlessly up side walls & backboards!)
  if (ball.position.y < WALL_RAMP_RADIUS + r) {
    // Left wall lower curve
    if (ball.position.x < -ARENA_HALF_W + WALL_RAMP_RADIUS + r && ball.velocity.x < -1.2) {
      const rampDepth =
        (-ARENA_HALF_W + WALL_RAMP_RADIUS + r - ball.position.x) / WALL_RAMP_RADIUS;
      if (rampDepth > 0 && ball.position.y <= r + 1.1) {
        const upRedirect = Math.abs(ball.velocity.x) * 0.68 * clamp(rampDepth, 0, 1);
        ball.velocity.y = Math.max(ball.velocity.y, upRedirect);
      }
    }
    // Right wall lower curve
    if (ball.position.x > ARENA_HALF_W - WALL_RAMP_RADIUS - r && ball.velocity.x > 1.2) {
      const rampDepth =
        (ball.position.x - (ARENA_HALF_W - WALL_RAMP_RADIUS - r)) / WALL_RAMP_RADIUS;
      if (rampDepth > 0 && ball.position.y <= r + 1.1) {
        const upRedirect = Math.abs(ball.velocity.x) * 0.68 * clamp(rampDepth, 0, 1);
        ball.velocity.y = Math.max(ball.velocity.y, upRedirect);
      }
    }
    // Backboard lower curves (outside goal opening)
    if (!inGoalX) {
      if (ball.position.z < -ARENA_HALF_L + WALL_RAMP_RADIUS + r && ball.velocity.z < -1.2) {
        const rampDepth =
          (-ARENA_HALF_L + WALL_RAMP_RADIUS + r - ball.position.z) / WALL_RAMP_RADIUS;
        if (rampDepth > 0 && ball.position.y <= r + 1.1) {
          ball.velocity.y = Math.max(
            ball.velocity.y,
            Math.abs(ball.velocity.z) * 0.64 * clamp(rampDepth, 0, 1)
          );
        }
      } else if (ball.position.z > ARENA_HALF_L - WALL_RAMP_RADIUS - r && ball.velocity.z > 1.2) {
        const rampDepth =
          (ball.position.z - (ARENA_HALF_L - WALL_RAMP_RADIUS - r)) / WALL_RAMP_RADIUS;
        if (rampDepth > 0 && ball.position.y <= r + 1.1) {
          ball.velocity.y = Math.max(
            ball.velocity.y,
            Math.abs(ball.velocity.z) * 0.64 * clamp(rampDepth, 0, 1)
          );
        }
      }
    }
  }

  // 3. Floor Bounce (lively restitution down to -0.85 m/s so ball doesn't die heavily on turf)
  if (ball.position.y < r) {
    ball.position.y = r;
    if (ball.velocity.y < -0.85) {
      ball.velocity.y = -ball.velocity.y * restitution;
      // Low rolling friction on bounce (preserves horizontal momentum!)
      ball.velocity.x *= 0.985;
      ball.velocity.z *= 0.985;
      ball.bouncesSinceTouch += 1;
      events.push({ type: 'ball_bounce', position: { ...ball.position } });
    } else {
      ball.velocity.y = 0;
      ball.velocity.x *= 0.9965;
      ball.velocity.z *= 0.9965;
      // Authentic ground rolling angular velocity synchronization
      ball.angularVelocity.x = ball.velocity.z / r;
      ball.angularVelocity.z = -ball.velocity.x / r;
      ball.angularVelocity.y *= 0.96;
    }
  }

  // 4. Ceiling Bounce
  if (ball.position.y > ARENA_HEIGHT - r) {
    ball.position.y = ARENA_HEIGHT - r;
    if (ball.velocity.y > 0) {
      ball.velocity.y = -ball.velocity.y * restitution;
      events.push({ type: 'ball_bounce', position: { ...ball.position } });
    }
  }

  // 5. Side Walls (X = ±ARENA_HALF_W)
  if (ball.position.x < -ARENA_HALF_W + r) {
    ball.position.x = -ARENA_HALF_W + r;
    if (ball.velocity.x < 0) {
      ball.velocity.x = -ball.velocity.x * restitution;
      events.push({ type: 'ball_bounce', position: { ...ball.position } });
    }
  } else if (ball.position.x > ARENA_HALF_W - r) {
    ball.position.x = ARENA_HALF_W - r;
    if (ball.velocity.x > 0) {
      ball.velocity.x = -ball.velocity.x * restitution;
      events.push({ type: 'ball_bounce', position: { ...ball.position } });
    }
  }

  // 6. Back Walls (Z = ±ARENA_HALF_L outside Goal Opening)
  if (!(inGoalX && inGoalY)) {
    if (ball.position.z < -ARENA_HALF_L + r) {
      ball.position.z = -ARENA_HALF_L + r;
      if (ball.velocity.z < 0) {
        ball.velocity.z = -ball.velocity.z * restitution;
        events.push({ type: 'ball_bounce', position: { ...ball.position } });
      }
    } else if (ball.position.z > ARENA_HALF_L - r) {
      ball.position.z = ARENA_HALF_L - r;
      if (ball.velocity.z > 0) {
        ball.velocity.z = -ball.velocity.z * restitution;
        events.push({ type: 'ball_bounce', position: { ...ball.position } });
      }
    }
  }

  // 7. Authentic 45-degree Chamfered Stadium Corners (matches car & 3D arena!)
  const cornerLimit = ARENA_HALF_W + ARENA_HALF_L - CORNER_CHAMFER;
  const sumAbs = Math.abs(ball.position.x) + Math.abs(ball.position.z);
  if (sumAbs > cornerLimit - r * 1.414) {
    const sx = Math.sign(ball.position.x) || 1;
    const sz = Math.sign(ball.position.z) || 1;
    const n = { x: -sx * Math.SQRT1_2, y: 0, z: -sz * Math.SQRT1_2 };
    const pen = (sumAbs - (cornerLimit - r * 1.414)) * Math.SQRT1_2;
    ball.position.x += n.x * pen;
    ball.position.z += n.z * pen;
    const vn = dotVec3(ball.velocity, n);
    if (vn < 0) {
      ball.velocity = subVec3(ball.velocity, scaleVec3(n, (1 + restitution) * vn));
    }
  }
}

// Authentic Rocket League Goal Explosion Shockwave Blast on the Car!
export function applyGoalExplosionBlast(car: CarState, goalPos: Vec3): void {
  const diff = subVec3(car.position, goalPos);
  const dist = Math.max(4, lenVec3(diff));
  const dir = normVec3({ x: diff.x, y: Math.max(3.5, diff.y + 4.5), z: diff.z });
  const force = clamp(620 / dist, 14, 38);
  car.onGround = false;
  car.surfaceType = 'air';
  car.velocity = addVec3(scaleVec3(car.velocity, 0.35), scaleVec3(dir, force));
  car.angularVelocity = {
    x: (Math.random() - 0.5) * 9,
    y: (Math.random() - 0.5) * 9,
    z: (Math.random() - 0.5) * 9,
  };
}

function updateBotCar(
  bot: BotCarState,
  ball: BallState,
  playerCar: CarState,
  dt: number
): void {
  if (bot.mode === 'stationary') {
    bot.velocity = { x: 0, y: 0, z: 0 };
    return;
  }
  if (bot.mode === 'goalie') {
    const targetX = clamp(ball.position.x, -GOAL_HALF_W + 2.2, GOAL_HALF_W - 2.2);
    const dx = targetX - bot.position.x;
    bot.velocity.x = clamp(dx * 5.2, -19, 19);
    bot.velocity.z = (57 - bot.position.z) * 4.0;
    bot.position.x += bot.velocity.x * dt;
    bot.position.z += bot.velocity.z * dt;
    bot.position.y = CAR_HALF_H;
    bot.yaw = Math.PI;
  } else if (bot.mode === 'shadow') {
    const targetX = clamp(playerCar.position.x * 0.8, -30, 30);
    const targetZ = clamp(playerCar.position.z + 15, -40, 54);
    bot.velocity.x = clamp((targetX - bot.position.x) * 3.8, -20, 20);
    bot.velocity.z = clamp((targetZ - bot.position.z) * 3.8, -20, 20);
    bot.position.x += bot.velocity.x * dt;
    bot.position.z += bot.velocity.z * dt;
    bot.position.y = CAR_HALF_H;
    bot.yaw = Math.atan2(
      ball.position.x - bot.position.x,
      ball.position.z - bot.position.z
    );
  } else if (bot.mode === 'striker') {
    // Authentic PHONK-BOT 1v1 Duel AI: predicts ball trajectory, lines up behind ball toward Blue Goal (-Z), or rotates back on defense!
    const distToBall = Math.hypot(
      ball.position.x - bot.position.x,
      ball.position.z - bot.position.z
    );
    const leadTime = clamp(distToBall / 24, 0.08, 0.65);
    const predX = clamp(
      ball.position.x + ball.velocity.x * leadTime,
      -(ARENA_HALF_W - 4.5),
      ARENA_HALF_W - 4.5
    );
    const predZ = clamp(
      ball.position.z + ball.velocity.z * leadTime,
      -(ARENA_HALF_L - 2.5),
      ARENA_HALF_L - 2.5
    );

    const blueGoal = { x: 0, z: -ARENA_HALF_L };
    const isBehindBall = bot.position.z > predZ - 0.8;

    let targetX = predX;
    let targetZ = predZ;
    if (isBehindBall) {
      // Attack: line up behind ball along vector from Blue Goal through ball
      const dirFromGoal = normVec3({
        x: predX - blueGoal.x,
        y: 0,
        z: predZ - blueGoal.z,
      });
      const offset = distToBall < 6.5 ? 0.65 : 3.2;
      targetX = predX + dirFromGoal.x * offset;
      targetZ = predZ + dirFromGoal.z * offset;
    } else {
      // Rotate back toward Orange side around the ball without own-goaling
      const side = bot.position.x >= predX ? 1 : -1;
      targetX = clamp(predX + side * 8.5, -(ARENA_HALF_W - 5), ARENA_HALF_W - 5);
      targetZ = clamp(predZ + 11, -ARENA_HALF_L + 8, ARENA_HALF_L - 3);
    }

    const dx = targetX - bot.position.x;
    const dz = targetZ - bot.position.z;
    const dLen = Math.hypot(dx, dz);
    const maxBotSpeed = isBehindBall && distToBall < 14 ? 29.5 : 24.5;
    if (dLen > 0.1) {
      const desiredVx = (dx / dLen) * maxBotSpeed;
      const desiredVz = (dz / dLen) * maxBotSpeed;
      const accelLerp = Math.min(1, dt * 6.5);
      bot.velocity.x += (desiredVx - bot.velocity.x) * accelLerp;
      bot.velocity.z += (desiredVz - bot.velocity.z) * accelLerp;
      bot.yaw = Math.atan2(bot.velocity.x, bot.velocity.z);
    }
    bot.position.x = clamp(
      bot.position.x + bot.velocity.x * dt,
      -ARENA_HALF_W + 2,
      ARENA_HALF_W - 2
    );
    bot.position.z = clamp(
      bot.position.z + bot.velocity.z * dt,
      -ARENA_HALF_L + 2,
      ARENA_HALF_L - 2
    );
    bot.position.y = CAR_HALF_H;
  }
}

function resolveBotBallCollision(bot: BotCarState, ball: BallState): void {
  const diff = subVec3(ball.position, bot.position);
  const dist = lenVec3(diff);
  const minDist = ball.radius + 1.65;
  if (dist < minDist && dist > 1e-4) {
    const n = scaleVec3(diff, 1 / dist);
    ball.position = addVec3(bot.position, scaleVec3(n, minDist + 0.05));
    // Aim shot toward Blue Goal (-Z) with crisp power
    const toBlueGoal = normVec3({
      x: -ball.position.x * 0.45 + n.x * 0.55,
      y: Math.max(0.14, n.y + 0.14),
      z: Math.min(-0.6, n.z - 0.5),
    });
    const botSpeed = Math.hypot(bot.velocity.x, bot.velocity.z);
    const shotPower = Math.max(22.5, botSpeed * 1.22);
    ball.velocity = scaleVec3(toBlueGoal, shotPower);
    ball.lastTouchSpeed = toRocketLeagueKmh(shotPower);
  }
}

export function predictBallTrajectory(
  ball: BallState,
  settings: GameplaySettings,
  steps = 45,
  stepDt = 0.05
): Vec3[] {
  const points: Vec3[] = [];
  const simBall: BallState = {
    ...ball,
    position: { ...ball.position },
    velocity: { ...ball.velocity },
    angularVelocity: { ...ball.angularVelocity },
  };
  const dummyCar = createInitialCarState();
  const ballGravity = BALL_BASE_GRAVITY * settings.gravityMultiplier;
  const dummyEvents: PhysicsEvent[] = [];

  for (let i = 0; i < steps; i++) {
    points.push({ ...simBall.position });
    simBall.velocity.y -= ballGravity * stepDt;
    simBall.velocity = scaleVec3(
      simBall.velocity,
      Math.max(0, 1 - BALL_LINEAR_DAMPING * stepDt)
    );
    simBall.position = addVec3(
      simBall.position,
      scaleVec3(simBall.velocity, stepDt)
    );
    resolveBallArenaCollisions(dummyCar, simBall, settings, dummyEvents);
  }
  return points;
}

// Quick Free Play Action Helpers
export function freePlayBallInFront(
  car: CarState,
  ball: BallState,
  distance = 9.0
): void {
  const pos = addVec3(car.position, scaleVec3(car.forward, distance));
  ball.position = {
    x: clamp(
      pos.x,
      -ARENA_HALF_W + BALL_RADIUS + 1,
      ARENA_HALF_W - BALL_RADIUS - 1
    ),
    y: Math.max(BALL_RADIUS + 0.1, pos.y),
    z: clamp(
      pos.z,
      -ARENA_HALF_L + BALL_RADIUS + 1,
      ARENA_HALF_L - BALL_RADIUS - 1
    ),
  };
  ball.velocity = { ...car.velocity };
  ball.angularVelocity = { x: 0, y: 0, z: 0 };
}

export function freePlayBallOnRoof(car: CarState, ball: BallState): void {
  ball.position = {
    x: car.position.x + car.forward.x * 0.25,
    y: car.position.y + CAR_HALF_H + BALL_RADIUS - 0.02,
    z: car.position.z + car.forward.z * 0.25,
  };
  ball.velocity = { ...car.velocity };
  ball.angularVelocity = { x: 0, y: 0, z: 0 };
}

export function freePlayPassToCar(car: CarState, ball: BallState): void {
  const leadTarget = addVec3(car.position, scaleVec3(car.forward, 11.5));
  const toTarget = subVec3(leadTarget, ball.position);
  const dist = Math.max(5, lenVec3(toTarget));
  const flightTime = clamp(dist / 24, 0.55, 1.5);
  ball.velocity = {
    x: toTarget.x / flightTime,
    y: Math.max(
      8.5,
      toTarget.y / flightTime + 0.5 * BASE_GRAVITY * flightTime * 0.65
    ),
    z: toTarget.z / flightTime,
  };
}

export function freePlayPopBallUp(ball: BallState, power = 16.5): void {
  ball.velocity.y = power;
}

export function freePlayRollToWall(car: CarState, ball: BallState): void {
  const side = car.position.x >= 0 ? 1 : -1;
  ball.position = {
    x: side * (ARENA_HALF_W - 14),
    y: BALL_RADIUS + 0.05,
    z: clamp(car.position.z + 10, -40, 40),
  };
  ball.velocity = {
    x: side * 19.5,
    y: 4.5,
    z: 8.0,
  };
}

export function freePlayShootAtGoal(
  ball: BallState,
  targetOrange = true
): void {
  const goalZ = targetOrange ? ARENA_HALF_L + 2 : -ARENA_HALF_L - 2;
  const targetX = 0;
  const targetY = 4.6;
  const dx = targetX - ball.position.x;
  const dy = targetY - ball.position.y;
  const dz = goalZ - ball.position.z;
  const dist = Math.max(8, Math.sqrt(dx * dx + dy * dy + dz * dz));
  const speed = 34.5; // ~124 KM/H boomer
  const flightTime = dist / speed;
  ball.velocity = {
    x: dx / flightTime,
    y: dy / flightTime + 0.5 * BASE_GRAVITY * flightTime * 0.82,
    z: dz / flightTime,
  };
  ball.lastTouchSpeed = toRocketLeagueKmh(lenVec3(ball.velocity));
  ball.lastTouchType = 'power_shot';
}

export function freePlayPlaceCarSurface(
  car: CarState,
  ball: BallState,
  surface: 'floor' | 'wall_left' | 'wall_right' | 'ceiling'
): void {
  if (surface === 'floor') {
    car.position = { x: 0, y: CAR_HALF_H, z: -25 };
    car.quaternion = quatFromEulerYXZ(0, 0, 0);
    car.onGround = true;
    car.surfaceType = 'floor';
    car.surfaceNormal = { x: 0, y: 1, z: 0 };
    car.velocity = { x: 0, y: 0, z: 0 };
  } else if (surface === 'wall_left') {
    car.position = { x: -ARENA_HALF_W + CAR_HALF_H, y: 9.0, z: -10 };
    const up = { x: 1, y: 0, z: 0 };
    const forward = normVec3({ x: 0, y: 0.35, z: 0.93 });
    const right = normVec3(crossVec3(up, forward));
    car.quaternion = quatFromBasis(right, up, forward);
    car.onGround = true;
    car.surfaceType = 'wall_left';
    car.surfaceNormal = up;
    car.velocity = scaleVec3(forward, 15.0);
    ball.position = { x: -ARENA_HALF_W + BALL_RADIUS + 0.4, y: 12.5, z: -2 };
    ball.velocity = { x: 2.0, y: 7.5, z: 14.0 };
  } else if (surface === 'wall_right') {
    car.position = { x: ARENA_HALF_W - CAR_HALF_H, y: 9.0, z: -10 };
    const up = { x: -1, y: 0, z: 0 };
    const forward = normVec3({ x: 0, y: 0.35, z: 0.93 });
    const right = normVec3(crossVec3(up, forward));
    car.quaternion = quatFromBasis(right, up, forward);
    car.onGround = true;
    car.surfaceType = 'wall_right';
    car.surfaceNormal = up;
    car.velocity = scaleVec3(forward, 15.0);
    ball.position = { x: ARENA_HALF_W - BALL_RADIUS - 0.4, y: 12.5, z: -2 };
    ball.velocity = { x: -2.0, y: 7.5, z: 14.0 };
  } else if (surface === 'ceiling') {
    car.position = { x: 0, y: ARENA_HEIGHT - CAR_HALF_H, z: -8 };
    const up = { x: 0, y: -1, z: 0 };
    const forward = { x: 0, y: 0, z: 1 };
    const right = normVec3(crossVec3(up, forward));
    car.quaternion = quatFromBasis(right, up, forward);
    car.onGround = true;
    car.surfaceType = 'ceiling';
    car.surfaceNormal = up;
    car.velocity = { x: 0, y: 0, z: 16.0 };
    ball.position = { x: 0, y: 15.5, z: 6 };
    ball.velocity = { x: 0, y: 3.5, z: 14.0 };
  }
  updateCarAxesFromQuat(car);
}

// Launch an instant Air Dribble / Flip Reset setup in front of the car
export function freePlayStartAirDribble(car: CarState, ball: BallState): void {
  const flatFwd = normVec3({ x: car.forward.x, y: 0, z: car.forward.z });
  const fwd = lenVec3(flatFwd) > 0.1 ? flatFwd : { x: 0, y: 0, z: 1 };
  car.onGround = false;
  car.surfaceType = 'air';
  car.hasJumped = true;
  car.hasDoubleJumped = false;
  car.canDodge = true;
  car.dodgeTimer = 1.45;
  car.isFlipping = false;
  car.flipTimer = 0;
  // Tilt nose up (~32 deg) ready to carry the ball or flip-reset
  const yaw = Math.atan2(fwd.x, fwd.z);
  car.quaternion = quatFromEulerYXZ(yaw, -0.56, 0);
  updateCarAxesFromQuat(car);

  car.position = {
    x: clamp(car.position.x, -ARENA_HALF_W + 6, ARENA_HALF_W - 6),
    y: Math.max(4.2, car.position.y + 3.4),
    z: clamp(car.position.z, -ARENA_HALF_L + 8, ARENA_HALF_L - 18),
  };
  car.velocity = {
    x: fwd.x * 13.5,
    y: 8.6,
    z: fwd.z * 13.5,
  };
  car.speed = lenVec3(car.velocity);

  ball.position = {
    x: car.position.x + fwd.x * (CAR_HALF_L + BALL_RADIUS + 0.35),
    y: car.position.y + 1.45,
    z: car.position.z + fwd.z * (CAR_HALF_L + BALL_RADIUS + 0.35),
  };
  ball.velocity = {
    x: fwd.x * 13.8,
    y: 9.2,
    z: fwd.z * 13.8,
  };
  ball.angularVelocity = { x: 0, y: 0, z: 0 };
  ball.speed = lenVec3(ball.velocity);
}

