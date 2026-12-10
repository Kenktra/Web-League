import { Quaternion, Vector3 } from 'three';
import { ARENA, BALL, CAR } from './config';
import { arenaNormal, isInsideGoal, sdfArena } from './arena';
import { TUNE } from './tuning';
import { closestPointOnCar, wheelWorldPoint } from './car';
import type { BallState, CarState, Team } from './types';

const _n = new Vector3();
const _t = new Vector3();
const _rel = new Vector3();
const _closest = new Vector3();
const _axis = new Vector3();
const _dq = new Quaternion();
const _impulse = new Vector3();
const _wheel = new Vector3();
const _delta = new Vector3();
const _point = new Vector3();
const _carVel = new Vector3();
const _cross = new Vector3();
const _r = new Vector3();
const _seg = new Vector3();

export function createBall(x: number, y: number, z: number): BallState {
  return {
    pos: new Vector3(x, y, z),
    vel: new Vector3(),
    spin: new Vector3(),
    radius: BALL.radius,
    lastTouchTeam: null,
    lastTouchTime: -10,
    lastTouchPower: 0,
    rotation: new Quaternion(),
  };
}

export type BallHitCallback = (data: {
  power: number;
  position: Vector3;
  surface: 'ground' | 'wall' | 'ceiling' | 'post';
}) => void;

/** Sphere vs. a capsule segment (goal posts and crossbar). */
function collideCapsule(
  ball: BallState,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  radius: number,
  onHit?: BallHitCallback
): void {
  _seg.set(bx - ax, by - ay, bz - az);
  const lenSq = Math.max(1e-6, _seg.lengthSq());
  const t = Math.min(
    1,
    Math.max(0, ((ball.pos.x - ax) * _seg.x + (ball.pos.y - ay) * _seg.y + (ball.pos.z - az) * _seg.z) / lenSq)
  );
  _closest.set(ax + _seg.x * t, ay + _seg.y * t, az + _seg.z * t);
  _delta.copy(ball.pos).sub(_closest);
  const dist = _delta.length();
  const reach = ball.radius + radius;
  if (dist >= reach) return;
  if (dist > 1e-5) _n.copy(_delta).multiplyScalar(1 / dist);
  else _n.set(0, 1, 0);
  ball.pos.addScaledVector(_n, reach - dist + 0.001);
  const vn = ball.vel.dot(_n);
  if (vn >= 0) return;
  const impact = -vn;
  ball.vel.addScaledVector(_n, impact * (1 + TUNE.ballWallBounce * 1.08));
  _t.copy(ball.vel).addScaledVector(_n, -ball.vel.dot(_n));
  if (_t.lengthSq() > 0.01) {
    ball.spin.addScaledVector(_axis.copy(_n).cross(_t), 0.03);
  }
  if (onHit && impact > 1.2) {
    onHit({ power: Math.min(1, impact / 34), position: ball.pos.clone(), surface: 'post' });
  }
}

/**
 * Integrates the ball and resolves it against the arena shell.
 * Contact uses the analytic SDF normal, restitution + tangential friction,
 * and feeds tangential slip into the ball's spin so curved shots are possible.
 */
export function stepBall(ball: BallState, dt: number, onHit?: BallHitCallback): void {
  const speed = ball.vel.length();
  if (speed > BALL.maxSpeed) ball.vel.multiplyScalar(BALL.maxSpeed / speed);

  ball.vel.y -= TUNE.ballGravity * dt;
  ball.vel.multiplyScalar(Math.max(0, 1 - BALL.drag * (0.4 + speed * 0.02) * dt));

  // Magnus lift from spin.
  if (ball.spin.lengthSq() > 0.01) {
    _impulse.copy(ball.spin).cross(ball.vel).multiplyScalar(BALL.magnus);
    ball.vel.add(_impulse);
  }

  ball.pos.addScaledVector(ball.vel, dt);

  // Spin -> visual rotation.
  const spinLen = ball.spin.length();
  if (spinLen > 0.0001) {
    _axis.copy(ball.spin).multiplyScalar(1 / spinLen);
    _dq.setFromAxisAngle(_axis, spinLen * dt);
    ball.rotation.premultiply(_dq).normalize();
    ball.spin.multiplyScalar(Math.max(0, 1 - BALL.angularDrag * dt));
  }

  // Arena contact.
  const d = sdfArena(ball.pos.x, ball.pos.y, ball.pos.z);
  const dist = -d;
  if (dist < ball.radius + 0.01) {
    const penetration = ball.radius - dist;
    arenaNormal(ball.pos, _n);
    ball.pos.addScaledVector(_n, penetration);

    const vn = ball.vel.dot(_n);
    if (vn < -0.9) {
      const impact = Math.min(1, -vn / 42);
      const restitution =
        (TUNE.ballWallBounce + (TUNE.ballBounce - TUNE.ballWallBounce) * Math.abs(_n.y)) *
        (0.75 + impact * 0.25);
      ball.vel.addScaledVector(_n, -vn * (1 + restitution));
      _t.copy(ball.vel).addScaledVector(_n, -ball.vel.dot(_n));
      const slip = _t.length();
      if (slip > 0.01) {
        ball.spin.addScaledVector(_axis.copy(_n).cross(_t), 0.055);
        ball.vel.addScaledVector(_t, -Math.min(0.22, 0.03 + impact * 0.12));
      }
      if (onHit && -vn > 1.2) {
        onHit({
          power: impact,
          position: ball.pos.clone(),
          surface: _n.y > 0.72 ? 'ground' : _n.y < -0.6 ? 'ceiling' : 'wall',
        });
      }
    } else if (vn < 0) {
      ball.vel.addScaledVector(_n, -vn);
    }

    // Rolling contact: slip becomes roll and bleeds a little speed.
    _t.copy(ball.vel).addScaledVector(_n, -ball.vel.dot(_n));
    const rolling = _t.length();
    if (rolling > 0.01) {
      _axis.copy(_n).cross(_t).multiplyScalar(1 / ball.radius);
      ball.spin.lerp(_axis, Math.min(1, 6 * dt));
      ball.vel.addScaledVector(_t, -Math.min(0.5, 0.9 * dt));
    }
  }

  // Goal frame: two posts and a crossbar at each mouth, then net drag.
  if (Math.abs(ball.pos.z) > ARENA.halfLength - 6 && Math.abs(ball.pos.x) < ARENA.goalHalfWidth + 5) {
    const side = Math.sign(ball.pos.z) || 1;
    const zLine = side * (ARENA.halfLength - 0.35);
    for (const sx of [-1, 1]) {
      collideCapsule(ball, sx * ARENA.goalHalfWidth, 0.2, zLine, sx * ARENA.goalHalfWidth, ARENA.goalHeight, zLine, 0.34, onHit);
    }
    collideCapsule(ball, -ARENA.goalHalfWidth, ARENA.goalHeight, zLine, ARENA.goalHalfWidth, ARENA.goalHeight, zLine, 0.3, onHit);
  }
  if (isInsideGoal(ball.pos) && Math.abs(ball.pos.z) > ARENA.halfLength + 0.1) {
    ball.vel.multiplyScalar(Math.max(0, 1 - 2.2 * dt));
    ball.spin.multiplyScalar(Math.max(0, 1 - 3.5 * dt));
  }
}

export interface BallContact {
  hit: boolean;
  /** Bitmask of the wheels that touched the ball this step. */
  wheels: number;
  /** True when all four wheels touched inside the reset window. */
  reset: boolean;
  power: number;
  depth: number;
  point: Vector3;
  normal: Vector3;
}

const CONTACT: BallContact = {
  hit: false,
  wheels: 0,
  reset: false,
  power: 0,
  depth: 0,
  point: new Vector3(),
  normal: new Vector3(),
};

/**
 * Sphere vs. car (chassis box + four wheel spheres) with an impulse response.
 * The car's angular velocity at the contact point is included, so dodges and
 * flips transfer real energy instead of a scripted bonus.
 */
export function collideBallWithCar(ball: BallState, car: CarState, out: BallContact = CONTACT): BallContact {
  out.hit = false;
  out.wheels = 0;
  out.reset = false;
  out.power = 0;
  out.depth = 0;
  if (car.isDemoed) return out;

  let bestDepth = 0;
  let wheels = 0;

  // Wheel spheres: contacts drive dribbles and four-wheel resets.
  for (let i = 0; i < 4; i++) {
    wheelWorldPoint(car, i, _wheel);
    _delta.copy(ball.pos).sub(_wheel);
    const dist = _delta.length();
    const reach = ball.radius + CAR.wheelRadius;
    if (dist < reach) {
      car.wheelTouch[i] = car.clock;
      wheels |= 1 << i;
      const depth = reach - dist;
      if (depth > bestDepth) {
        bestDepth = depth;
        if (dist > 1e-5) _n.copy(_delta).multiplyScalar(1 / dist);
        else _n.set(0, 1, 0);
        _point.copy(_wheel).addScaledVector(_n, CAR.wheelRadius);
      }
    }
  }

  // Chassis box.
  closestPointOnCar(car, ball.pos, _closest);
  _delta.copy(ball.pos).sub(_closest);
  const chassisDist = _delta.length();
  if (chassisDist < ball.radius) {
    const depth = ball.radius - chassisDist;
    if (depth > bestDepth) {
      bestDepth = depth;
      if (chassisDist > 1e-5) {
        _n.copy(_delta).multiplyScalar(1 / chassisDist);
      } else {
        // Ball centre inside the box: use the nearest face normal.
        _delta.copy(ball.pos).sub(car.pos).applyQuaternion(_dq.copy(car.quat).invert());
        const ax = Math.abs(_delta.x) / CAR.halfWidth;
        const ay = Math.abs(_delta.y) / CAR.halfHeight;
        const az = Math.abs(_delta.z) / CAR.halfLength;
        if (ay >= ax && ay >= az) _n.set(0, Math.sign(_delta.y) || 1, 0).applyQuaternion(car.quat);
        else if (ax >= az) _n.set(Math.sign(_delta.x) || 1, 0, 0).applyQuaternion(car.quat);
        else _n.set(0, 0, Math.sign(_delta.z) || 1).applyQuaternion(car.quat);
      }
      _point.copy(_closest);
    }
  }

  if (bestDepth <= 0) return out;
  out.wheels = wheels;

  // Four-wheel flip reset: every wheel touched inside the window. This does
  // not depend on the impact speed, so a soft roof touch still resets.
  if (!car.onGround && car.jumpsUsed >= 2 && !car.canFlip && car.flipResetCooldown <= 0) {
    const now = car.clock;
    let all = true;
    for (let i = 0; i < 4; i++) {
      if (now - car.wheelTouch[i] > 0.1) {
        all = false;
        break;
      }
    }
    out.reset = all;
  }

  // Separate first.
  ball.pos.addScaledVector(_n, bestDepth + 0.001);

  // Car velocity at the contact point: linear + angular.
  _r.copy(_point).sub(car.pos);
  _cross.copy(car.angVel).cross(_r);
  _carVel.copy(car.vel).add(_cross);
  if (_carVel.length() > 34) _carVel.setLength(34);

  _rel.copy(ball.vel).sub(_carVel);
  const vn = _rel.dot(_n);
  if (vn >= 0) {
    out.point.copy(_point);
    out.normal.copy(_n);
    out.depth = bestDepth;
    return out;
  }

  const impact = -vn;
  const soft = impact < 2.2;
  const restitution = soft ? BALL.carRestitutionSoft : TUNE.carBounce;
  const invBall = 1 / BALL.mass;
  const invCar = 1 / CAR.mass;
  let j = (-(1 + restitution) * vn) / (invBall + invCar);
  const maxJ = BALL.maxSpeed * BALL.mass * 0.6;
  if (j > maxJ) j = maxJ;

  ball.vel.addScaledVector(_n, j * invBall);
  car.vel.addScaledVector(_n, -j * invCar * 0.6);

  // Tangential friction: controlled touches and spin.
  _t.copy(_rel).addScaledVector(_n, -vn);
  const vt = _t.length();
  if (vt > 0.05) {
    _t.multiplyScalar(1 / vt);
    const jt = Math.min(vt * 0.18, j * 0.32);
    ball.vel.addScaledVector(_t, -jt * invBall);
    _axis.copy(_n).cross(_t);
    ball.spin.addScaledVector(_axis, jt * 0.011);
    ball.spin.clampLength(0, 30);
  }

  ball.lastTouchTeam = car.team;
  ball.lastTouchPower = ball.vel.length();
  car.stat.touches++;
  car.lastHitTime = 0;

  out.hit = true;
  out.power = Math.min(1, impact / 30 + ball.vel.length() / 120);
  out.point.copy(_point);
  out.normal.copy(_n);
  out.depth = bestDepth;

  return out;
}

export function ballSpeedKmh(ball: BallState): number {
  return ball.vel.length() * 3.6 * 1.55;
}

export function teamFromZ(z: number): Team {
  return z < 0 ? 'blue' : 'orange';
}
