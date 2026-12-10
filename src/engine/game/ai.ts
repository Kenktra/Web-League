import { Vector3 } from 'three';
import { ARENA, BALL, CAR } from './config';
import type { BallState, CarInput, CarState } from './types';

export interface BotBrain {
  think: number;
  aimX: number;
  aimZ: number;
  jumpTimer: number;
  flipTimer: number;
  aggression: number;
  skill: number;
  stuckTimer: number;
  lastPos: Vector3;
}

export interface BotTuning {
  skill: number; // 0..1 reaction + accuracy
  aggression: number; // 0..1 boost + speed use
  reaction: number;
}

export const BOT_TUNING: Record<'rookie' | 'pro' | 'legend', BotTuning> = {
  rookie: { skill: 0.62, aggression: 0.55, reaction: 0.19 },
  pro: { skill: 0.84, aggression: 0.8, reaction: 0.1 },
  legend: { skill: 0.98, aggression: 1, reaction: 0.045 },
};

const _toGoal = new Vector3();
const _aim = new Vector3();
const _pred = new Vector3();
const _local = new Vector3();

export function createBrain(skill: number, aggression: number): BotBrain {
  return {
    think: 0,
    aimX: 0,
    aimZ: 0,
    jumpTimer: 0,
    flipTimer: 0,
    aggression,
    skill,
    stuckTimer: 0,
    lastPos: new Vector3(),
  };
}

function localOf(car: CarState, world: Vector3): Vector3 {
  _local.copy(world).sub(car.pos).applyQuaternion(car.quat.clone().invert());
  return _local;
}

/**
 * A real opponent: predicts the ball, positions behind it relative to the
 * target goal, defends when needed, boosts on straights and jumps for aerials.
 */
export function botInput(
  bot: CarState,
  brain: BotBrain,
  ball: BallState,
  tuning: BotTuning,
  dt: number
): CarInput {
  const attackZ = bot.team === 'blue' ? 1 : -1;
  const ownGoalZ = -attackZ * ARENA.halfLength;
  brain.think -= dt;
  brain.jumpTimer = Math.max(0, brain.jumpTimer - dt);
  brain.flipTimer = Math.max(0, brain.flipTimer - dt);

  const distToBall = bot.pos.distanceTo(ball.pos);

  if (brain.think <= 0) {
    brain.think = tuning.reaction * (0.7 + Math.random() * 0.6);

    const lead = Math.min(0.55, distToBall / 55) * (0.5 + tuning.skill);
    _pred
      .copy(ball.pos)
      .addScaledVector(ball.vel, lead)
      .addScaledVector(new Vector3(0, -1, 0), BALL.gravity * 0.5 * lead * lead);
    _pred.y = Math.max(_pred.y, ball.radius);
    _pred.x = Math.max(-ARENA.halfWidth + 3, Math.min(ARENA.halfWidth - 3, _pred.x));
    _pred.z = Math.max(-ARENA.halfLength + 2, Math.min(ARENA.halfLength - 2, _pred.z));

    _toGoal.set(0, 2.2, attackZ * (ARENA.halfLength + 2)).sub(_pred).normalize();
    // Behind the ball: aim through it toward goal. Wrong side: swing wide and
    // come back, so we never shovel the ball into our own net.
    const behindDot =
      (bot.pos.x - _pred.x) * _toGoal.x + (bot.pos.z - _pred.z) * _toGoal.z;
    if (behindDot < -1.6) {
      _aim.copy(_pred).addScaledVector(_toGoal, 2.6);
    } else {
      const side = bot.pos.x < _pred.x ? -1 : 1;
      _aim.set(-_toGoal.z * side, 0, _toGoal.x * side).multiplyScalar(5.5).add(_pred);
      _aim.addScaledVector(_toGoal, -4.5);
    }

    const ballThreat =
      Math.sign(ball.pos.z) === Math.sign(ownGoalZ) &&
      Math.abs(ball.pos.z - ownGoalZ) < 34 &&
      ball.vel.dot(new Vector3(0, 0, ownGoalZ).normalize()) > 4;

    if (ballThreat) {
      // Drop between the ball and our net instead of chasing a lost ball.
      const goal = new Vector3(0, 0.2, ownGoalZ + attackZ * 5);
      _aim.copy(ball.pos).lerp(goal, 0.55 + 0.25 * (1 - tuning.skill));
      _aim.x = Math.max(-13, Math.min(13, ball.pos.x * 0.55));
    }

    // Never navigate into the goal pocket: drive back out to the field.
    if (Math.abs(bot.pos.z) > ARENA.halfLength - 7.5 && Math.abs(bot.pos.x) < 9) {
      _aim.set(bot.pos.x * 0.4, 0, Math.sign(bot.pos.z) * (ARENA.halfLength - 16));
    }
    // Stuck on a wall: aim for the middle of the field and drive out.
    if (
      (Math.abs(bot.pos.x) > ARENA.halfWidth - 7 || Math.abs(bot.pos.z) > ARENA.halfLength - 7) &&
      bot.speed < 5
    ) {
      _aim.set(-bot.pos.x * 0.2, 0, -bot.pos.z * 0.2);
    }

    // Small human error that shrinks with skill.
    const err = (1 - tuning.skill) * 3.6;
    _aim.x += (Math.random() - 0.5) * err;
    _aim.z += (Math.random() - 0.5) * err;

    brain.aimX = _aim.x;
    brain.aimZ = _aim.z;

    // Unstick logic
    if (bot.speed < 1.5 && bot.onGround) brain.stuckTimer += tuning.reaction;
    else brain.stuckTimer = 0;
  }

  _aim.set(brain.aimX, bot.pos.y, brain.aimZ);
  _local.copy(_aim).sub(bot.pos).applyQuaternion(bot.quat.clone().invert());
  const angle = Math.atan2(_local.x, _local.z);
  const distance = Math.hypot(_local.x, _local.z);

  let steer = Math.max(-1, Math.min(1, angle * 2.1));
  // Speed planning: arrive at the aim point, do not blow past it.
  const absAngle = Math.abs(angle);
  let desiredSpeed = Math.min(27, 7 + distance * 1.25);
  if (absAngle > 0.9) desiredSpeed = Math.min(desiredSpeed, 15);
  if (absAngle > 1.6) desiredSpeed = Math.min(desiredSpeed, 9);
  const striking = distToBall < 9 && absAngle < 0.45 && bot.speed > 6;
  if (striking) desiredSpeed = 27;
  let throttle: number;
  if (bot.speed > desiredSpeed + 2) throttle = -0.7;
  else if (bot.speed < desiredSpeed - 1) throttle = 1;
  else throttle = 0.25;
  if (absAngle > 2.2) {
    // Facing away: brake first, then carve back toward the target.
    throttle = bot.speed > 12 ? -1 : 0.85;
    steer = Math.sign(angle) || 1;
  }

  // Desired nose direction for the flip in the air.
  let pitch = 0;
  let yaw = 0;
  if (!bot.onGround) {
    const ballLocal = localOf(bot, ball.pos);
    pitch = Math.max(-1, Math.min(1, (ballLocal.y / Math.max(2, ballLocal.length())) * 1.6));
    yaw = Math.max(-1, Math.min(1, Math.atan2(ballLocal.x, ballLocal.z) * 1.4));
  }

  const facing = absAngle < 0.3;
  const boostWanted =
    brain.aggression > 0.4 &&
    facing &&
    bot.boost > 12 &&
    distToBall > 9 &&
    bot.speed < 30 &&
    (distToBall > 16 || (ball.vel.length() > 18 && distToBall < 20));

  // Stay on the ground unless a real aerial is on: a hopping bot just loses the ball.
  const aerial = ball.pos.y > bot.pos.y + 5.2 && distToBall < 6.5 && bot.boost > 18;
  const strike = distToBall < 5.5 && absAngle < 0.45 && bot.speed > 8 && bot.boost < 92;
  let jumpPressed = false;
  if (bot.onGround && brain.jumpTimer <= 0 && aerial && Math.random() < 0.4 + tuning.skill * 0.5) {
    jumpPressed = true;
    brain.jumpTimer = 0.9;
  } else if (bot.onGround && brain.jumpTimer <= 0 && strike && Math.random() < 0.25 + tuning.skill * 0.3) {
    // Jump into the ball, then flip through it on the next input.
    jumpPressed = true;
    brain.jumpTimer = 0.9;
    brain.flipTimer = 0.13;
  } else if (!bot.onGround && bot.jumpsUsed === 1 && brain.flipTimer > 0 && distToBall < 6.5) {
    jumpPressed = true;
    brain.flipTimer = 0;
  }

  // Occasional double jump / flip toward the ball when close in the air.
  if (!bot.onGround && bot.jumpsUsed === 1 && distToBall < 5.5 && brain.flipTimer <= 0) {
    jumpPressed = true;
    brain.flipTimer = 1.1;
  }

  let throttleFinal = throttle;
  if (brain.stuckTimer > 0.5) {
    throttleFinal = -1;
    steer = 1;
    brain.stuckTimer = 0;
  }

  return {
    throttle: throttleFinal,
    steer,
    moveX: steer,
    moveY: throttleFinal,
    pitch,
    yaw,
    roll: 0,
    jumpHeld: jumpPressed,
    jumpPressed,
    boostHeld: boostWanted,
    driftHeld: absAngle > 0.8 && bot.speed > 14,
    ballCamPressed: false,
  };
}

export const BOT_DRIVE_LIMIT = CAR.maxDriveSpeed;
