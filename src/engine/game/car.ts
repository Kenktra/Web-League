import { Matrix4, Quaternion, Vector3 } from 'three';
import { CAR, PHYS } from './config';
import { arenaNormal, sdfArena } from './arena';
import type { CarEvent, CarInput, CarModelId, CarState, Team } from './types';

const WORLD_UP = new Vector3(0, 1, 0);
const LOCAL_FWD = new Vector3(0, 0, 1);
const LOCAL_UP = new Vector3(0, 1, 0);
const LOCAL_RIGHT = new Vector3(1, 0, 0);

// Scratch objects: physics never allocates per step.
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
    supersonic: false,
    speed: 0,
    isDemoed: false,
    demoTimer: 0,
    respawnTimer: 0,
    lastHitTime: -10,
    groundLock: 0,
    airSpin: new Vector3(),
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

/** Snap the chassis onto the driving surface without an instant, robotic flip. */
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

  readBasis(car);
  car.groundLock = Math.max(0, car.groundLock - dt);
  car.jumpBuffer = Math.max(0, car.jumpBuffer - dt);
  // Latch a jump press: a ground jump fires now, an air press is kept briefly
  // so double jumps and flips work even if the edge falls between steps.
  if (input.jumpPressed) car.jumpBuffer = 0.12;
  car.airTime = car.onGround ? 0 : car.airTime + dt;

  // --- gravity -------------------------------------------------------------
  car.vel.y -= PHYS.gravity * dt;

  // --- ground / wall / ceiling probe ---------------------------------------
  _p.copy(car.pos).addScaledVector(_up, -CAR.rideHeight);
  const d = sdfArena(_p.x, _p.y, _p.z);
  const clearance = -d;
  arenaNormal(_p, _n);
  const upDot = _up.dot(_n);
  const grounded =
    car.groundLock <= 0 && clearance < 0.26 && upDot > 0.35 && !car.isDemoed;

  if (grounded) {
    if (!car.onGround) {
      // Landing: convert some downward energy into a suspension squash + feedback.
      const impact = Math.min(1, Math.abs(car.vel.dot(_n)) / 24);
      if (impact > 0.12) events.push({ type: 'land', power: impact, position: car.pos.clone() });
      car.suspension = Math.min(1, impact + 0.15);
      car.jumpsUsed = 0;
      car.canFlip = true;
      car.flipTime = 0;
      car.airSpin.set(0, 0, 0);
    }
    car.onGround = true;
    car.surfaceNormal.copy(_n);
    car.pos.addScaledVector(_n, -d);

    // Remove the normal velocity component (the surface is not bouncy for tyres).
    const vn = car.vel.dot(_n);
    if (vn < 0) car.vel.addScaledVector(_n, -vn);

    // Steer the chassis upright relative to the surface.
    if (car.flipTime <= 0) alignToSurface(car, _n, dt, 18);
    readBasis(car);

    // Forward projected on the surface.
    _fwd.addScaledVector(_n, -_fwd.dot(_n));
    if (_fwd.lengthSq() > 0.0004) _fwd.normalize();
    _right.copy(_n).cross(_fwd).normalize();

    const fwdSpeed = car.vel.dot(_fwd);
    const absFwd = Math.abs(fwdSpeed);
    const boosting = boostEnabled && input.boostHeld && car.boost > 0 && input.throttle >= -0.1;
    car.boosting = boosting;

    // Engine.
    const cap = boosting ? CAR.maxBoostSpeed : CAR.maxDriveSpeed;
    if (boosting) {
      if (car.vel.length() < CAR.maxBoostSpeed) {
        car.vel.addScaledVector(_fwd, CAR.boostAccel * dt);
        car.stat.boostUsed += CAR.boostDrain * dt;
      }
      car.boost = Math.max(0, car.boost - CAR.boostDrain * dt);
    }

    if (input.throttle > 0.02) {
      if (fwdSpeed < cap) {
        const t = Math.min(1, Math.max(0, fwdSpeed / cap));
        car.vel.addScaledVector(_fwd, input.throttle * CAR.engineAccel * (1 - 0.7 * t * t) * dt);
      }
    } else if (input.throttle < -0.02) {
      if (fwdSpeed > 1.2) {
        car.vel.addScaledVector(_fwd, -CAR.brakeAccel * dt);
      } else if (fwdSpeed > -CAR.maxDriveSpeed * 0.42) {
        car.vel.addScaledVector(_fwd, input.throttle * CAR.reverseAccel * dt);
      }
    }

    // Lateral grip / drift.
    const lat = car.vel.dot(_right);
    const grip = input.driftHeld ? CAR.driftGrip : CAR.grip;
    car.vel.addScaledVector(_right, -lat * Math.min(1, grip * dt));

    // Rolling resistance.
    car.vel.multiplyScalar(Math.max(0, 1 - 0.22 * dt));

    // Steering around the surface normal.
    const speedFactor = Math.min(1, absFwd / CAR.maxDriveSpeed);
    const turnRate =
      (CAR.steerRate - (CAR.steerRate - CAR.highSpeedSteer) * speedFactor) *
      (input.driftHeld ? CAR.driftSteer : 1);
    const engage = Math.min(1, 0.2 + absFwd / 7);
    const dir = fwdSpeed < -0.4 ? -1 : 1;
    if (Math.abs(input.steer) > 0.02) {
      rotateWorld(car, _n, -input.steer * turnRate * engage * dir * dt);
    }

    // Hard speed cap.
    const capSpeed = boostEnabled && car.boost > 0 ? CAR.maxBoostSpeed : CAR.maxDriveSpeed + 3;
    const sp = car.vel.length();
    if (sp > capSpeed) car.vel.multiplyScalar(capSpeed / sp);

    car.drifting = input.driftHeld && absFwd > 6;
    car.steerVisual += (input.steer - car.steerVisual) * Math.min(1, 14 * dt);
  } else {
    car.onGround = false;
    car.boosting = boostEnabled && input.boostHeld && car.boost > 0;

    if (car.boosting) {
      _fwd.copy(LOCAL_FWD).applyQuaternion(car.quat);
      car.vel.addScaledVector(_fwd, CAR.boostAccel * 0.85 * dt);
      car.boost = Math.max(0, car.boost - CAR.boostDrain * dt);
      car.stat.boostUsed += CAR.boostDrain * dt;
    }

    // Air control: direct angular velocity blend (stable and predictable).
    if (car.flipTime <= 0) {
      const pitch = input.pitch * CAR.airPitchRate;
      const yaw = -input.steer * CAR.airYawRate;
      const roll = input.roll * CAR.airRollRate;
      const k = 1 - Math.exp(-12 * dt);
      car.airSpin.x += (pitch - car.airSpin.x) * k;
      car.airSpin.y += (yaw - car.airSpin.y) * k;
      car.airSpin.z += (roll - car.airSpin.z) * k;
    }
  }

  // --- rotation integration ------------------------------------------------
  if (car.flipTime > 0) {
    car.flipTime -= dt;
    rotateWorld(car, car.flipAxis, (Math.PI * 2 * dt) / Math.max(0.12, CAR.flipDuration));
  } else if (!car.onGround) {
    _axis.set(1, 0, 0).applyQuaternion(car.quat);
    if (Math.abs(car.airSpin.x) > 0.001) rotateWorld(car, _axis, car.airSpin.x * dt);
    _axis.set(0, 1, 0).applyQuaternion(car.quat);
    if (Math.abs(car.airSpin.y) > 0.001) rotateWorld(car, _axis, car.airSpin.y * dt);
    _axis.set(0, 0, 1).applyQuaternion(car.quat);
    if (Math.abs(car.airSpin.z) > 0.001) rotateWorld(car, _axis, car.airSpin.z * dt);
  }

  // --- jump / double jump / flip ------------------------------------------
  if (car.jumpBuffer > 0 && !car.isDemoed) {
    if (car.onGround) {
      _n.copy(car.surfaceNormal);
      car.vel.addScaledVector(_n, CAR.jumpImpulse);
      car.onGround = false;
      car.groundLock = 0.14;
      car.jumpsUsed = 1;
      car.canFlip = true;
      car.jumpBuffer = 0;
      car.suspension = -0.5;
      events.push({ type: 'jump', power: 0.5, position: car.pos.clone() });
    } else if (car.jumpsUsed === 1) {
      car.jumpsUsed = 2;
      car.jumpBuffer = 0;
      readBasis(car);
      const dx = input.steer;
      const dy = input.throttle;
      if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
        _dir.copy(_fwd).multiplyScalar(dy).addScaledVector(_right, dx).normalize();
        car.vel.addScaledVector(_dir, CAR.flipImpulse).addScaledVector(WORLD_UP, CAR.flipLift);
        car.flipTime = CAR.flipDuration;
        car.flipAxis.copy(_dir).cross(WORLD_UP);
        if (car.flipAxis.lengthSq() < 0.01) car.flipAxis.set(1, 0, 0);
        car.flipAxis.normalize();
        events.push({ type: 'flip', power: 1, position: car.pos.clone() });
      } else {
        car.vel.addScaledVector(_up, CAR.doubleJumpImpulse);
        events.push({ type: 'doubleJump', power: 0.8, position: car.pos.clone() });
      }
    }
  }

  // --- integrate position -------------------------------------------------
  car.vel.multiplyScalar(Math.max(0, 1 - (car.onGround ? 0 : 0.06) * dt));
  _v.copy(car.pos);
  car.pos.addScaledVector(car.vel, dt);
  car.suspension += (0 - car.suspension) * Math.min(1, 6 * dt);

  // --- resolve body against the shell -------------------------------------
  resolveBody(car, events);

  car.speed = car.vel.length();
  car.stat.topSpeed = Math.max(car.stat.topSpeed, car.speed * 3.6 * 1.55);
  car.stat.distance += _v.distanceTo(car.pos);
  car.supersonic = car.speed > CAR.supersonicSpeed;
  car.wheelSpin += (car.vel.dot(_fwd) / 0.46) * dt;
}

function resolveBody(car: CarState, events: CarEvent[]): void {
  let deepest = 0;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let hitPoint: Vector3 | null = null;

  for (let i = 0; i < CORNER_SIGNS.length; i++) {
    const s = CORNER_SIGNS[i];
    _m.set(s[0] * HALF.x * 0.96, s[1] * HALF.y * 0.94, s[2] * HALF.z * 0.97);
    _m.applyQuaternion(car.quat).add(car.pos);
    const sd = sdfArena(_m.x, _m.y, _m.z);
    if (sd > deepest) {
      deepest = sd;
      arenaNormal(_m, _n);
      nx = _n.x;
      ny = _n.y;
      nz = _n.z;
      hitPoint = hitPoint ?? new Vector3();
      hitPoint.copy(_m);
    }
  }

  if (deepest > 0.0005) {
    // n points into the field: move the chassis back inside by the penetration.
    car.pos.x += nx * deepest;
    car.pos.y += ny * deepest;
    car.pos.z += nz * deepest;
    const vn = car.vel.x * nx + car.vel.y * ny + car.vel.z * nz;
    if (vn < 0) {
      const restitution = CAR.collisionRestitution;
      car.vel.x -= nx * vn * (1 + restitution);
      car.vel.y -= ny * vn * (1 + restitution);
      car.vel.z -= nz * vn * (1 + restitution);
      if (-vn > 3.5) {
        events.push({
          type: 'wallHit',
          power: Math.min(1, -vn / 26),
          position: hitPoint ?? undefined,
        });
      }
    }
  }

  // Safety net: never lose the car outside the world.
  if (car.pos.y < -6 || car.pos.y > 60 || Math.abs(car.pos.x) > 80 || Math.abs(car.pos.z) > 100) {
    car.pos.set(0, CAR.rideHeight + 1, 0);
    car.vel.set(0, 0, 0);
    car.quat.identity();
    car.onGround = false;
    car.groundLock = 0;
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
