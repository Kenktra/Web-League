import { Matrix4, Quaternion, Vector3 } from 'three';
import { CAR, PHYS } from './config';
import { TUNE } from './tuning';
import { arenaNormal, sdfArena } from './arena';
import type { CarEvent, CarInput, CarModelId, CarState, DodgeType, Team } from './types';

const WORLD_UP = new Vector3(0, 1, 0);
const LOCAL_FWD = new Vector3(0, 0, 1);
const LOCAL_UP = new Vector3(0, 1, 0);
const LOCAL_RIGHT = new Vector3(1, 0, 0);

// Scratch objects: the car step never allocates.
const _up = new Vector3();
const _fwd = new Vector3();
const _right = new Vector3();
const _n = new Vector3();
const _p = new Vector3();
const _v = new Vector3();
const _dir = new Vector3();
const _q = new Quaternion();
const _matrix = new Matrix4();
const _axis = new Vector3();
const _m = new Vector3();

const HALF = new Vector3(CAR.halfWidth, CAR.halfHeight, CAR.halfLength);
const CORNER_SIGNS: ReadonlyArray<readonly [number, number, number]> = [
  [-1, -1, -1],
  [1, -1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [-1, 1, -1],
  [1, 1, -1],
  [-1, 1, 1],
  [1, 1, 1],
];

/** Wheel centres in car space: front-left, front-right, rear-left, rear-right. */
export const WHEEL_LOCAL: ReadonlyArray<readonly [number, number, number]> = [
  [-CAR.track, CAR.wheelY, CAR.wheelbase],
  [CAR.track, CAR.wheelY, CAR.wheelbase],
  [-CAR.track, CAR.wheelY, -CAR.wheelbase],
  [CAR.track, CAR.wheelY, -CAR.wheelbase],
];

export function wheelWorldPoint(car: CarState, index: number, out: Vector3): Vector3 {
  const w = WHEEL_LOCAL[index];
  return out.set(w[0], w[1], w[2]).applyQuaternion(car.quat).add(car.pos);
}

export function createCar(
  team: Team,
  model: CarModelId,
  x: number,
  y: number,
  z: number,
  yaw: number,
  isPlayer = false
): CarState {
  const quat = new Quaternion().setFromAxisAngle(WORLD_UP, yaw);
  return {
    id: `${team}-${isPlayer ? 'player' : Math.random().toString(36).slice(2, 7)}`,
    team,
    isPlayer,
    model,
    pos: new Vector3(x, y, z),
    vel: new Vector3(),
    quat,
    boost: 34,
    onGround: true,
    surfaceNormal: new Vector3(0, 1, 0),
    jumpsUsed: 0,
    canFlip: true,
    flipTime: 0,
    flipAxis: new Vector3(1, 0, 0),
    jumpBuffer: 0,
    wheelSpin: 0,
    steerVisual: 0,
    suspension: 0,
    airTime: 0,
    boosting: false,
    drifting: false,
    powerslide: false,
    supersonic: false,
    speed: 0,
    isDemoed: false,
    demoTimer: 0,
    respawnTimer: 0,
    lastHitTime: -10,
    groundLock: 0,
    airSpin: new Vector3(),
    angVelLocal: new Vector3(),
    angVel: new Vector3(),
    clock: 0,
    dodgeTime: 0,
    dodgeTotal: 0,
    dodgeSpinRate: 0,
    dodgeAxis: new Vector3(1, 0, 0),
    dodgeDir: new Vector3(0, 0, 1),
    dodgeType: 'none',
    holdTimer: 0,
    jumpHold: 0,
    wheelTouch: [-10, -10, -10, -10],
    flipResetCooldown: 0,
    flipResetFlash: 0,
    landTimer: 0,
    airRollInput: 0,
    stat: {
      goals: 0,
      shots: 0,
      saves: 0,
      touches: 0,
      boostUsed: 0,
      topSpeed: 0,
      distance: 0,
    },
  };
}

function readBasis(car: CarState): void {
  _up.copy(LOCAL_UP).applyQuaternion(car.quat);
  _fwd.copy(LOCAL_FWD).applyQuaternion(car.quat);
  _right.copy(LOCAL_RIGHT).applyQuaternion(car.quat);
}

function rotateWorld(car: CarState, axis: Vector3, angle: number): void {
  _q.setFromAxisAngle(axis, angle);
  car.quat.premultiply(_q).normalize();
}

/** Ease the chassis onto the driving surface without an instant, robotic flip. */
function alignToSurface(car: CarState, normal: Vector3, dt: number, strength: number): void {
  _fwd.copy(LOCAL_FWD).applyQuaternion(car.quat);
  _right.copy(normal).cross(_fwd);
  if (_right.lengthSq() < 0.0001) {
    _right.copy(LOCAL_RIGHT).applyQuaternion(car.quat);
    _right.addScaledVector(normal, -_right.dot(normal));
  }
  _right.normalize();
  _fwd.copy(_right).cross(normal).normalize();
  const target = _q.setFromRotationMatrix(_matrix.makeBasis(_right, normal, _fwd));
  car.quat.slerp(target, 1 - Math.exp(-strength * dt));
}

/** Reset the second jump/flip while airborne: the four-wheel flip reset. */
export function grantFlipReset(car: CarState, events?: CarEvent[]): boolean {
  if (car.isDemoed || car.onGround) return false;
  if (car.jumpsUsed < 2 || car.canFlip) return false;
  if (car.flipResetCooldown > 0) return false;
  car.jumpsUsed = 1;
  car.canFlip = true;
  car.flipResetCooldown = 0.55;
  car.flipResetFlash = 0.6;
  events?.push({ type: 'flipReset', power: 1, position: car.pos.clone() });
  return true;
}

/** Ground movement: engine, brakes, boost, lateral grip, powerslide, steering. */
function groundDrive(car: CarState, input: CarInput, dt: number, boostEnabled: boolean): void {
  readBasis(car);
  const n = _n.copy(car.surfaceNormal);
  // Surface tangent frame.
  _fwd.addScaledVector(n, -_fwd.dot(n));
  if (_fwd.lengthSq() < 0.0004) _fwd.copy(LOCAL_FWD).applyQuaternion(car.quat);
  _fwd.normalize();
  _right.copy(n).cross(_fwd).normalize();

  let vf = car.vel.dot(_fwd);
  let vl = car.vel.dot(_right);
  const vn = car.vel.dot(n);

  // Tyre grip on steep surfaces cancels most of the downhill pull, so the car
  // can climb and hold a line on walls like it does in Rocket League.
  const steep = Math.min(1, Math.max(0, (0.85 - n.y) / 0.85));
  if (steep > 0) {
    _dir.set(0, -PHYS.gravity, 0);
    _dir.addScaledVector(n, -_dir.dot(n));
    if (_dir.lengthSq() > 0.01) {
      _dir.normalize();
      car.vel.addScaledVector(_dir, -0.9 * steep * PHYS.gravity * dt);
    }
  }

  const boosting = boostEnabled && input.boostHeld && car.boost > 0 && input.throttle >= -0.05;
  car.boosting = boosting;
  const cap = boosting ? TUNE.maxBoostSpeed : TUNE.maxDriveSpeed;

  // --- engine / brake / reverse ------------------------------------------
  if (input.throttle > 0.02) {
    if (vf < -0.3) {
      vf = Math.min(0, vf + TUNE.brakeAccel * input.throttle * dt);
    } else if (vf < cap) {
      const t = Math.min(1, vf / cap);
      vf += TUNE.engineAccel * (1 - 0.62 * t * t) * input.throttle * dt;
    }
  } else if (input.throttle < -0.02) {
    if (vf > 0.3) {
      vf = Math.max(0, vf + TUNE.brakeAccel * input.throttle * dt);
    } else {
      const revCap = TUNE.maxDriveSpeed * 0.5;
      vf = Math.max(-revCap, vf + input.throttle * TUNE.reverseAccel * dt);
    }
  } else {
    const decel = TUNE.coastDrag + Math.abs(vf) * 0.2;
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), decel * dt);
  }

  if (boosting) {
    if (vf < TUNE.maxBoostSpeed) vf = Math.min(TUNE.maxBoostSpeed, vf + TUNE.boostAccel * dt);
    const drain = TUNE.boostDrain * dt;
    car.boost = Math.max(0, car.boost - drain);
    car.stat.boostUsed += drain;
  }

  // Over-speed from a landing or a boost decays instead of snapping.
  if (!boosting && vf > cap) vf = Math.max(cap, vf - 9 * dt);
  vf = Math.min(vf, TUNE.maxBoostSpeed);
  vf = Math.max(vf, -TUNE.maxDriveSpeed * 0.55);

  // --- lateral grip / powerslide -----------------------------------------
  const slide = input.driftHeld && Math.abs(vf) > 4.5;
  car.drifting = slide;
  car.powerslide = slide;
  const grip = slide ? TUNE.driftGrip : TUNE.grip;
  vl *= Math.exp(-grip * dt);

  // --- steering -----------------------------------------------------------
  const ad = Math.abs(vf);
  const speed01 = Math.min(1, ad / TUNE.maxDriveSpeed);
  let turn = TUNE.steerRate - (TUNE.steerRate - TUNE.highSpeedSteer) * speed01;
  if (slide) turn *= CAR.driftSteer;
  const engage = Math.min(1, 0.16 + ad / 5.5);
  const dir = vf < -0.3 ? -1 : 1;
  if (Math.abs(input.steer) > 0.02) {
    rotateWorld(car, n, -input.steer * turn * engage * dir * dt);
  }

  // Rebuild world velocity from the surface frame (momentum preserved).
  car.vel.copy(_fwd).multiplyScalar(vf).addScaledVector(_right, vl).addScaledVector(n, vn);
  car.steerVisual += (input.steer - car.steerVisual) * Math.min(1, 14 * dt);
}

/** Air control: angular rates on all three axes, boost, momentum. */
function airControl(car: CarState, input: CarInput, dt: number, boostEnabled: boolean): void {
  car.boosting = boostEnabled && input.boostHeld && car.boost > 0;
  if (car.boosting) {
    _fwd.copy(LOCAL_FWD).applyQuaternion(car.quat);
    car.vel.addScaledVector(_fwd, TUNE.boostAccel * 0.92 * dt);
    const drain = TUNE.boostDrain * dt;
    car.boost = Math.max(0, car.boost - drain);
    car.stat.boostUsed += drain;
  }
  if (car.dodgeTime > 0) {
    car.angVel.copy(car.dodgeAxis).multiplyScalar(car.dodgeSpinRate);
    return;
  }

  const targetPitch = input.pitch * CAR.airPitchRate;
  const targetYaw = -input.steer * CAR.airYawRate;
  const targetRoll = input.roll * CAR.airRollRate;
  const k = 1 - Math.exp(-CAR.airControlBlend * dt);
  car.angVelLocal.x += (targetPitch - car.angVelLocal.x) * k;
  car.angVelLocal.y += (targetYaw - car.angVelLocal.y) * k;
  car.angVelLocal.z += (targetRoll - car.angVelLocal.z) * k;

  // Local rates -> world angular velocity, so ball contacts feel the spin.
  _right.copy(LOCAL_RIGHT).applyQuaternion(car.quat);
  _up.copy(LOCAL_UP).applyQuaternion(car.quat);
  _fwd.copy(LOCAL_FWD).applyQuaternion(car.quat);
  car.angVel
    .copy(_right)
    .multiplyScalar(car.angVelLocal.x)
    .addScaledVector(_up, car.angVelLocal.y)
    .addScaledVector(_fwd, car.angVelLocal.z);
}

const FLIP_PITCH_SIGN: Partial<Record<DodgeType, number>> = {
  front: 1,
  frontLeft: 1,
  frontRight: 1,
  back: -1,
  backLeft: -1,
  backRight: -1,
};

/**
 * Flip cancel: pull the stick against the flip while it turns. The impulse and
 * the flip charge stay spent, only the rotation stops, as in Rocket League.
 * This is what makes half flips, musty flicks and breezi flicks possible.
 */
function maybeCancelFlip(car: CarState, input: CarInput, events: CarEvent[]): void {
  if (car.dodgeTime <= 0) return;
  const sign = FLIP_PITCH_SIGN[car.dodgeType];
  if (!sign || car.dodgeTotal <= 0) return;
  const progress = 1 - car.dodgeTime / car.dodgeTotal;
  if (progress < 0.06 || progress > 0.92) return;
  // Raw stick direction: invertPitch must never change the cancel input.
  if (input.moveY * sign >= -0.45) return;
  car.dodgeTime = 0;
  car.dodgeSpinRate = 0;
  car.dodgeType = 'none';
  car.angVel.set(0, 0, 0);
  car.angVelLocal.set(0, 0, 0);
  events.push({ type: 'flipCancel', power: 1, position: car.pos.clone() });
}

function classifyDodge(dx: number, dy: number): DodgeType {
  if (dy > 0.35) {
    if (dx > 0.35) return 'frontRight';
    if (dx < -0.35) return 'frontLeft';
    return 'front';
  }
  if (dy < -0.35) {
    if (dx > 0.35) return 'backRight';
    if (dx < -0.35) return 'backLeft';
    return 'back';
  }
  return dx > 0 ? 'right' : 'left';
}

/** Jump, double jump, dodge/flip, speed flip. */
function handleJump(car: CarState, input: CarInput, events: CarEvent[]): void {
  if (car.jumpBuffer <= 0 || car.dodgeTime > 0) return;

  // First jump. Height depends on how long the button is held.
  if (car.onGround && car.jumpsUsed === 0) {
    car.vel.addScaledVector(car.surfaceNormal, TUNE.jumpImpulse);
    car.onGround = false;
    car.groundLock = 0.1;
    car.jumpsUsed = 1;
    car.canFlip = true;
    car.jumpBuffer = 0;
    car.jumpHold = CAR.jumpHoldTime;
    car.dodgeTotal = 0;
    car.airTime = 0;
    car.suspension = -0.6;
    car.angVel.set(0, 0, 0);
    car.angVelLocal.set(0, 0, 0);
    events.push({ type: 'jump', power: 0.5 });
    return;
  }

  if (car.onGround || car.jumpsUsed !== 1) return;

  // Second input in the air: double jump or a directional dodge.
  const dx = input.moveX;
  const dy = input.moveY;
  car.jumpBuffer = 0;

  if (Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) {
    _up.copy(LOCAL_UP).applyQuaternion(car.quat);
    car.vel.addScaledVector(_up, TUNE.doubleJumpImpulse);
    car.jumpsUsed = 2;
    car.canFlip = false;
    car.angVel.set(0, 0, 0);
    car.angVelLocal.set(0, 0, 0);
    events.push({ type: 'doubleJump', power: 0.8 });
    return;
  }

  readBasis(car);
  _dir.copy(_fwd).multiplyScalar(dy).addScaledVector(_right, dx);
  _dir.y = 0;
  if (_dir.lengthSq() < 0.0004) _dir.copy(_fwd).setY(0);
  _dir.normalize();

  // A forward dodge within the first frames of the jump, with boost, is a
  // speed flip: a fast, flat rotation that keeps the nose and the boost
  // pointing down the field.
  const speedFlip = car.airTime < 0.14 && input.boostHeld && dy > 0.35 && Math.abs(dx) < 0.45;
  const beforeHoriz = Math.hypot(car.vel.x, car.vel.z);
  const impulse = TUNE.flipImpulse * (speedFlip ? 1.35 : 1);
  car.vel.addScaledVector(_dir, impulse);
  car.vel.y += TUNE.flipLift * (speedFlip ? 0.45 : 1);
  // A dodge never slows the car, and its horizontal push tops out near the
  // drive limit: a flip at top speed is a redirect, not a free boost.
  const horiz = Math.hypot(car.vel.x, car.vel.z);
  const limit = Math.max(beforeHoriz, TUNE.maxDriveSpeed * 1.12);
  if (horiz > limit) {
    const k = limit / horiz;
    car.vel.x *= k;
    car.vel.z *= k;
  }
  car.jumpsUsed = 2;
  car.canFlip = false;
  // Speed flip: one full turn in 0.3 s instead of 0.42 s. Same landing pose,
  // but the nose is level again sooner, so boost keeps working downfield.
  car.dodgeTime = speedFlip ? 0.3 : CAR.flipDuration;
  car.dodgeTotal = car.dodgeTime;
  car.dodgeSpinRate = (Math.PI * 2) / car.dodgeTime;
  car.dodgeAxis.copy(WORLD_UP).cross(_dir).normalize();
  car.dodgeDir.copy(_dir);
  car.dodgeType = speedFlip ? 'speed' : classifyDodge(dx, dy);
  car.landTimer = 0;
  events.push({
    type: speedFlip ? 'speedFlip' : 'flip',
    power: 1,
    dodge: car.dodgeType,
  });
}

/** Rotation: dodge spin, air rates, or surface alignment on the ground. */
function integrateRotation(car: CarState, dt: number, onGround: boolean): void {
  if (car.dodgeTime > 0) {
    rotateWorld(car, car.dodgeAxis, car.dodgeSpinRate * dt);
    return;
  }
  if (onGround) {
    car.angVel.set(0, 0, 0);
    car.angVelLocal.set(0, 0, 0);
    if (car.flipTime <= 0) alignToSurface(car, car.surfaceNormal, dt, 22);
    return;
  }
  const len = car.angVel.length();
  if (len > 0.0005) {
    _axis.copy(car.angVel).multiplyScalar(1 / len);
    rotateWorld(car, _axis, len * dt);
  }
}

export function stepCar(
  car: CarState,
  input: CarInput,
  dt: number,
  events: CarEvent[],
  boostEnabled = true
): void {
  if (car.isDemoed) {
    car.demoTimer -= dt;
    return;
  }

  car.clock += dt;
  const dodgeWasActive = car.dodgeTime > 0;
  car.groundLock = Math.max(0, car.groundLock - dt);
  car.jumpBuffer = Math.max(0, car.jumpBuffer - dt);
  car.jumpHold = Math.max(0, car.jumpHold - dt);
  car.flipResetCooldown = Math.max(0, car.flipResetCooldown - dt);
  car.flipResetFlash = Math.max(0, car.flipResetFlash - dt);
  car.landTimer = Math.max(0, car.landTimer - dt);
  car.dodgeTime = Math.max(0, car.dodgeTime - dt);
  if (dodgeWasActive && car.dodgeTime <= 0) {
    car.angVel.set(0, 0, 0);
    car.angVelLocal.set(0, 0, 0);
    car.dodgeType = 'none';
  }
  maybeCancelFlip(car, input, events);
  if (input.jumpPressed) car.jumpBuffer = 0.12;
  car.jumpHold = input.jumpHeld && car.jumpHold > 0 ? car.jumpHold : 0;
  car.airRollInput = input.roll;

  const wasAirborne = !car.onGround;
  car.airTime = car.onGround ? 0 : car.airTime + dt;

  // Gravity.
  car.vel.y -= PHYS.gravity * dt;
  // Car basis must be current before the ground probe: a car on the ceiling
  // probes along its own up axis, not along world up.
  readBasis(car);

  // Ground / wall / ceiling probe.
  _p.copy(car.pos).addScaledVector(_up, -CAR.rideHeight);
  const d = sdfArena(_p.x, _p.y, _p.z);
  const clearance = -d;
  arenaNormal(_p, _n);
  const upDot = _up.dot(_n);
  const grounded = car.groundLock <= 0 && clearance < 0.3 && upDot > 0.3;

  if (grounded) {
    if (wasAirborne || !car.onGround) {
      // Landing: keep tangential momentum, cancel the dodge, allow a slide.
      const impact = Math.max(0, -car.vel.dot(_n));
      const impact01 = Math.min(1, impact / 24);
      car.pos.addScaledVector(_n, -d);
      const vn = car.vel.dot(_n);
      if (vn < 0) car.vel.addScaledVector(_n, -vn);
      car.onGround = true;
      car.surfaceNormal.copy(_n);
      car.jumpsUsed = 0;
      car.canFlip = true;
      car.dodgeTime = 0;
      car.dodgeTotal = 0;
      car.angVel.set(0, 0, 0);
      car.angVelLocal.set(0, 0, 0);
      car.dodgeType = 'none';
      car.jumpHold = 0;
      car.flipResetCooldown = 0;
      car.suspension = Math.min(1, impact01 + 0.12);
      car.landTimer = 0.2;
      if (impact01 > 0.08) {
        events.push({ type: 'land', power: impact01, position: car.pos.clone() });
      }
    } else {
      car.pos.addScaledVector(_n, -d);
      const vn = car.vel.dot(_n);
      if (vn < 0) car.vel.addScaledVector(_n, -vn);
    }
    car.onGround = true;
    car.surfaceNormal.copy(_n);
    // Downforce on steep surfaces: holds the car on walls and the ceiling like
    // Rocket League instead of letting gravity peel it off.
    if (_n.y < 0.5) car.vel.addScaledVector(_n, -PHYS.gravity * 0.85 * dt);
    // On the ceiling the ground snap cannot pull the car up: pin the wheel
    // contact point to the shell so ceiling driving stays stable.
    if (_n.y < -0.2) {
      _p.copy(car.pos).addScaledVector(_up, -CAR.rideHeight);
      const cl = -sdfArena(_p.x, _p.y, _p.z);
      if (cl > 0 && cl < 0.7) car.pos.addScaledVector(_up, -cl);
    }
    groundDrive(car, input, dt, boostEnabled);
  } else {
    car.onGround = false;
    airControl(car, input, dt, boostEnabled);
  }

  // Variable jump height: extra lift while the button stays down.
  if (!car.onGround && car.jumpHold > 0 && input.jumpHeld && car.jumpsUsed === 1 && car.dodgeTime <= 0) {
    _up.copy(LOCAL_UP).applyQuaternion(car.quat);
    car.vel.addScaledVector(_up, CAR.jumpHoldAccel * dt);
  }

  handleJump(car, input, events);
  integrateRotation(car, dt, car.onGround);

  // Integrate position.
  if (!car.onGround) car.vel.multiplyScalar(Math.max(0, 1 - CAR.airDrag * dt));
  _v.copy(car.pos);
  car.pos.addScaledVector(car.vel, dt);
  car.suspension += (0 - car.suspension) * Math.min(1, 6 * dt);

  resolveBody(car, events);
  clampInWorld(car);

  car.speed = car.vel.length();
  car.stat.topSpeed = Math.max(car.stat.topSpeed, car.speed * 3.6 * 1.55);
  car.stat.distance += _v.distanceTo(car.pos);
  car.supersonic = car.speed > TUNE.supersonicSpeed;
  car.wheelSpin += (car.vel.dot(_fwd) / CAR.wheelRadius) * dt;
}

function resolveBody(car: CarState, events: CarEvent[]): void {
  let deepest = 0;
  let normalX = 0;
  let normalY = 0;
  let normalZ = 0;
  let hitPoint: Vector3 | null = null;

  for (let i = 0; i < CORNER_SIGNS.length; i++) {
    const s = CORNER_SIGNS[i];
    _m.set(s[0] * HALF.x * 0.96, s[1] * HALF.y * 0.94, s[2] * HALF.z * 0.97);
    _m.applyQuaternion(car.quat).add(car.pos);
    const sd = sdfArena(_m.x, _m.y, _m.z);
    if (sd > deepest) {
      deepest = sd;
      arenaNormal(_m, _n);
      normalX = _n.x;
      normalY = _n.y;
      normalZ = _n.z;
      hitPoint = hitPoint ?? new Vector3();
      hitPoint.copy(_m);
    }
  }

  if (deepest > 0.0005) {
    car.pos.x += normalX * deepest;
    car.pos.y += normalY * deepest;
    car.pos.z += normalZ * deepest;
    const vn = car.vel.x * normalX + car.vel.y * normalY + car.vel.z * normalZ;
    if (vn < 0) {
      const restitution = CAR.collisionRestitution;
      car.vel.x -= normalX * vn * (1 + restitution);
      car.vel.y -= normalY * vn * (1 + restitution);
      car.vel.z -= normalZ * vn * (1 + restitution);
      if (-vn > 3.5) {
        events.push({
          type: 'wallHit',
          power: Math.min(1, -vn / 26),
          position: hitPoint ?? undefined,
        });
      }
    }
  }
}

/** Never lose the car outside the world. */
function clampInWorld(car: CarState): void {
  if (car.pos.y < -6 || car.pos.y > 60 || Math.abs(car.pos.x) > 80 || Math.abs(car.pos.z) > 100) {
    car.pos.set(0, CAR.rideHeight + 1, 0);
    car.vel.set(0, 0, 0);
    car.quat.identity();
    car.onGround = false;
    car.groundLock = 0;
    car.angVel.set(0, 0, 0);
    car.angVelLocal.set(0, 0, 0);
    car.dodgeTime = 0;
    car.jumpsUsed = 0;
  }
}

/** Closest point on the car's oriented box to a world point (for ball contact). */
export function closestPointOnCar(car: CarState, point: Vector3, out: Vector3): Vector3 {
  out.copy(point).sub(car.pos).applyQuaternion(_q.copy(car.quat).invert());
  out.x = Math.max(-CAR.halfWidth, Math.min(CAR.halfWidth, out.x));
  out.y = Math.max(-CAR.halfHeight, Math.min(CAR.halfHeight, out.y));
  out.z = Math.max(-CAR.halfLength, Math.min(CAR.halfLength, out.z));
  return out.applyQuaternion(car.quat).add(car.pos);
}
