import { Quaternion, Vector3 } from 'three';
import { BALL, CAR } from './config';
import { arenaNormal, sdfArena } from './arena';
import { closestPointOnCar } from './car';
import type { BallState, CarEvent, CarState, Team } from './types';

const _n = new Vector3();
const _t = new Vector3();
const _rel = new Vector3();
const _closest = new Vector3();
const _axis = new Vector3();
const _dq = new Quaternion();
const _impulse = new Vector3();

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
  surface: 'ground' | 'wall' | 'ceiling';
}) => void;

/**
 * Integrates the ball and resolves it against the arena shell.
 * Contact uses the analytic SDF normal, restitution + tangential friction,
 * and feeds tangential slip into the ball's spin so curved shots are possible.
 */
export function stepBall(ball: BallState, dt: number, onHit?: BallHitCallback): void {
  const speed = ball.vel.length();
  if (speed > BALL.maxSpeed) ball.vel.multiplyScalar(BALL.maxSpeed / speed);

  ball.vel.y -= BALL.gravity * dt;
  // quadratic-ish drag keeps the arcade ball lively without flying forever
  ball.vel.multiplyScalar(Math.max(0, 1 - BALL.drag * (0.4 + speed * 0.02) * dt));

  // Magnus lift from spin
  if (ball.spin.lengthSq() > 0.01) {
    _impulse.copy(ball.spin).cross(ball.vel).multiplyScalar(BALL.magnus);
    ball.vel.add(_impulse);
  }

  ball.pos.addScaledVector(ball.vel, dt);

  // spin -> visual rotation
  const spinLen = ball.spin.length();
  if (spinLen > 0.0001) {
    _axis.copy(ball.spin).multiplyScalar(1 / spinLen);
    _dq.setFromAxisAngle(_axis, spinLen * dt);
    ball.rotation.premultiply(_dq).normalize();
    ball.spin.multiplyScalar(Math.max(0, 1 - BALL.angularDrag * dt));
  }

  // --- arena contact -------------------------------------------------------
  const d = sdfArena(ball.pos.x, ball.pos.y, ball.pos.z);
  const dist = -d;
  let touching = false;
  if (dist < ball.radius + 0.01) {
    touching = true;
    const penetration = ball.radius - dist;
    arenaNormal(ball.pos, _n);
    ball.pos.addScaledVector(_n, penetration);

    const vn = ball.vel.dot(_n);
    if (vn < -0.9) {
      const impact = Math.min(1, -vn / 42);
      const restitution = BALL.wallRestitution + (BALL.restitution - BALL.wallRestitution) * Math.abs(_n.y);
      ball.vel.addScaledVector(_n, -vn * (1 + restitution));
      _t.copy(ball.vel).addScaledVector(_n, -ball.vel.dot(_n));
      // Surfaced grip eats some tangential speed and spins the ball.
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
      // resting contact: kill the tiny gravity step so the ball does not jitter
      ball.vel.addScaledVector(_n, -vn);
    }
  }

  // Rolling: convert slip into spin and bleed speed slightly.
  if (touching) {
    _n.set(0, 0, 0);
    // recompute normal only for true contacts
    arenaNormal(ball.pos, _n);
    _t.copy(ball.vel).addScaledVector(_n, -ball.vel.dot(_n)); // tangential velocity
    const rolling = _t.length();
    if (rolling > 0.01) {
      // target spin for a rolling sphere = (n x v) / r
      _axis.copy(_n).cross(_t).multiplyScalar(1 / ball.radius);
      ball.spin.lerp(_axis, Math.min(1, 6 * dt));
      ball.vel.addScaledVector(_t, -Math.min(0.5, 0.9 * dt));
    }
  }
}

/** Sphere vs. car OBB with an impulse response; booleans tell the match what happened. */
export function collideBallWithCar(ball: BallState, car: CarState): boolean {
  if (car.isDemoed) return false;
  closestPointOnCar(car, ball.pos, _closest);
  _n.copy(ball.pos).sub(_closest);
  let dist = _n.length();
  if (dist > ball.radius) return false;
  if (dist < 0.0001) {
    _n.set(0, 1, 0);
    dist = 0.0001;
  } else {
    _n.multiplyScalar(1 / dist);
  }

  // Push the ball out of the chassis.
  ball.pos.addScaledVector(_n, ball.radius - dist + 0.001);

  // Relative velocity at the contact (car translation only: good enough, stable).
  _rel.copy(ball.vel).sub(car.vel);
  const vn = _rel.dot(_n);
  if (vn > 0) return false;

  const invBall = 1 / BALL.mass;
  const invCar = 1 / CAR.mass;
  const restitution = 0.52;
  const j = (-(1 + restitution) * vn) / (invBall + invCar);

  ball.vel.addScaledVector(_n, j * invBall);
  car.vel.addScaledVector(_n, -j * invCar * 0.55);

  // Hit power: boost and flips make the ball fly, like a Rocket League touch.
  const carSpeed = car.vel.length();
  const boostBonus = car.boosting ? 0.22 + carSpeed * 0.012 : 0;
  const flipBonus = car.flipTime > 0 ? 0.2 : 0;
  if (boostBonus + flipBonus > 0) {
    ball.vel.addScaledVector(_n, (boostBonus + flipBonus) * 26);
    // slight upward bias reads better on screen
    ball.vel.y += (boostBonus + flipBonus) * 6;
  }

  // Friction spins the ball.
  _t.copy(_rel).addScaledVector(_n, -vn);
  ball.spin.addScaledVector(_axis.copy(_n).cross(_t), 0.06);
  ball.spin.clampLength(0, 26);

  ball.lastTouchTeam = car.team;
  ball.lastTouchPower = ball.vel.length();
  car.stat.touches++;
  car.lastHitTime = 0;
  return true;
}

export function ballSpeedKmh(ball: BallState): number {
  return ball.vel.length() * 3.6 * 1.55;
}

export function teamFromZ(z: number): Team {
  return z < 0 ? 'blue' : 'orange';
}
