import { Vector3, type Quaternion } from 'three';
import { ARENA, BOOST_PADS, CAR } from './config';
import { TUNE } from './tuning';
import { MatchSim } from './match';
import type { CarConfig, CarInput } from './types';
import { BASE_INPUT } from './inputDefaults';

export interface PhysicsTest {
  name: string;
  pass: boolean;
  detail: string;
}

const TEST_CAR: CarConfig = {
  model: 'vortex',
  primary: '#00e5ff',
  secondary: '#071833',
  accent: '#00e5ff',
  wheel: '#c9d6e4',
  boost: '#00e5ff',
  finish: 'gloss',
};

const BASE: CarInput = BASE_INPUT;

function makeSim(training = true): MatchSim {
  return new MatchSim({
    arena: 'docks',
    difficulty: 'rookie',
    duration: 300,
    scoreLimit: 0,
    carConfig: TEST_CAR,
    training,
  });
}

function prep(sim: MatchSim, z = -30): void {
  const p = sim.player;
  sim.phase = 'playing';
  p.pos.set(0, CAR.rideHeight, z);
  p.vel.set(0, 0, 0);
  p.quat.set(0, 0, 0, 1);
  p.onGround = true;
  p.groundLock = 0;
  p.jumpsUsed = 0;
  p.canFlip = true;
  p.boost = 100;
  p.dodgeTime = 0;
  p.dodgeSpinRate = 0;
  p.angVel.set(0, 0, 0);
  p.angVelLocal.set(0, 0, 0);
  p.airTime = 0;
  p.jumpHold = 0;
  p.jumpBuffer = 0;
  p.flipResetCooldown = 0;
  p.flipResetFlash = 0;
  p.wheelTouch = [-10, -10, -10, -10];
  p.clock = 0;
  sim.ball.pos.set(0, 60, 0);
  sim.ball.vel.set(0, 0, 0);
  sim.ball.spin.set(0, 0, 0);
}

function run(sim: MatchSim, steps: number, extra: Partial<CarInput> = {}, each?: () => void): void {
  const input: CarInput = { ...BASE, ...extra };
  if (extra.moveY === undefined) input.moveY = extra.throttle ?? 0;
  if (extra.moveX === undefined) input.moveX = extra.steer ?? 0;
  for (let i = 0; i < steps; i++) {
    sim.step(1 / 120, input);
    if (each) each();
  }
}

function yawOf(sim: MatchSim): number {
  const q = sim.player.quat;
  return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
}

function quatAngle(a: Quaternion, b: Quaternion): number {
  const d = Math.abs(a.dot(b));
  return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI;
}

/** Deterministic physics checks. Run in the browser from the debug panel. */
export function runPhysicsTests(): PhysicsTest[] {
  const out: PhysicsTest[] = [];
  const push = (name: string, pass: boolean, detail: string) => out.push({ name, pass, detail });
  const guard = (name: string, fn: () => void) => {
    try {
      fn();
    } catch (err) {
      out.push({ name, pass: false, detail: `error: ${String(err).slice(0, 60)}` });
    }
  };

  guard('ACCEL 0-25', () => {
    const sim = makeSim();
    prep(sim, -60);
    run(sim, 360, { throttle: 1 });
    const v = sim.player.speed;
    push('ACCEL 0-25', v >= 22 && v <= 25.6, `${v.toFixed(1)} m/s after 3.0 s`);
  });

  guard('BRAKE', () => {
    const sim = makeSim();
    prep(sim);
    run(sim, 180, { throttle: 1 });
    const from = sim.player.speed;
    run(sim, 55, { throttle: -1 });
    const to = sim.player.speed;
    push('BRAKE', to < 4.5, `${from.toFixed(1)} -> ${to.toFixed(2)} m/s in 0.46 s`);
  });

  guard('BOOST', () => {
    const sim = makeSim();
    prep(sim, -10);
    sim.player.pos.x = -4;
    run(sim, 144, { throttle: 1, boostHeld: true });
    push(
      'BOOST',
      sim.player.speed > 33 && sim.player.boost < 85,
      `${sim.player.speed.toFixed(1)} m/s, ${sim.player.boost.toFixed(0)} boost`
    );
  });

  guard('JUMP HEIGHT', () => {
    const sim = makeSim();
    prep(sim);
    let tap = 0;
    run(sim, 1, { jumpPressed: true, jumpHeld: true });
    run(sim, 220, {}, () => {
      tap = Math.max(tap, sim.player.pos.y - CAR.rideHeight);
    });
    prep(sim);
    let hold = 0;
    run(sim, 1, { jumpPressed: true, jumpHeld: true });
    run(sim, 24, { jumpHeld: true });
    run(sim, 220, {}, () => {
      hold = Math.max(hold, sim.player.pos.y - CAR.rideHeight);
    });
    push('JUMP HEIGHT', tap > 0.9 && hold > tap + 0.25, `tap ${tap.toFixed(2)} m / hold ${hold.toFixed(2)} m`);
  });

  guard('DOUBLE JUMP', () => {
    const sim = makeSim();
    prep(sim);
    run(sim, 1, { jumpPressed: true });
    run(sim, 20);
    run(sim, 1, { jumpPressed: true });
    let peak = 0;
    run(sim, 220, {}, () => {
      peak = Math.max(peak, sim.player.pos.y - CAR.rideHeight);
    });
    push('DOUBLE JUMP', peak > 2.2, `peak ${peak.toFixed(2)} m`);
  });

  guard('FRONT FLIP', () => {
    const sim = makeSim();
    prep(sim, -45);
    run(sim, 60, { throttle: 1 });
    const before = sim.player.speed;
    run(sim, 1, { jumpPressed: true });
    run(sim, 10);
    run(sim, 1, { jumpPressed: true, throttle: 1 });
    const type = sim.player.dodgeType;
    run(sim, 30);
    push(
      'FRONT FLIP',
      type === 'front' && sim.player.speed > before + 4,
      `${before.toFixed(1)} -> ${sim.player.speed.toFixed(1)} m/s (${type})`
    );
  });

  guard('SPEED FLIP', () => {
    const sim = makeSim();
    prep(sim, -50);
    run(sim, 150, { throttle: 1 });
    run(sim, 1, { jumpPressed: true, boostHeld: true });
    run(sim, 10, { boostHeld: true });
    run(sim, 1, { jumpPressed: true, throttle: 1, boostHeld: true });
    const type = sim.player.dodgeType;
    push('SPEED FLIP', type === 'speed', `dodge = ${type}`);
  });

  guard('POWERSLIDE', () => {
    const sim = makeSim();
    prep(sim);
    run(sim, 168, { throttle: 1 });
    const q0 = sim.player.quat.clone();
    const v0 = sim.player.speed;
    run(sim, 60, { throttle: 1, driftHeld: true, steer: 1 });
    const deg = quatAngle(q0, sim.player.quat);
    push(
      'POWERSLIDE',
      deg > 45 && sim.player.speed > 12,
      `${deg.toFixed(0)} deg turn, ${v0.toFixed(0)} -> ${sim.player.speed.toFixed(0)} m/s`
    );
  });

  guard('AIR ROLL', () => {
    const sim = makeSim();
    prep(sim);
    run(sim, 1, { jumpPressed: true });
    run(sim, 16);
    const q0 = sim.player.quat.clone();
    run(sim, 60, { roll: 1 });
    const deg = quatAngle(q0, sim.player.quat);
    push('AIR ROLL', deg > 110, `${deg.toFixed(0)} deg in 0.5 s`);
  });

  guard('FLIP RESET (4 wheels)', () => {
    const sim = makeSim();
    prep(sim);
    const p = sim.player;
    p.pos.set(0, 8, -10);
    p.quat.set(1, 0, 0, 0);
    p.vel.set(0, 3, 0);
    p.onGround = false;
    p.groundLock = 0;
    p.jumpsUsed = 2;
    p.canFlip = false;
    sim.ball.pos.set(0, 10.6, -10);
    sim.ball.vel.set(0, 0, 0);
    let reset = false;
    for (let i = 0; i < 14 && !reset; i++) {
      sim.step(1 / 120, BASE);
      reset = p.jumpsUsed === 1 && p.canFlip;
    }
    push('FLIP RESET (4 wheels)', reset, reset ? `jumps ${p.jumpsUsed}, flip ready` : 'no reset');
  });

  guard('BALL IMPULSE', () => {
    const sim = makeSim();
    prep(sim);
    const p = sim.player;
    p.pos.set(0, CAR.rideHeight, -30);
    p.vel.set(0, 0, 20);
    p.boost = 0;
    sim.ball.pos.set(0, 2.45, -6);
    sim.ball.vel.set(0, 0, 0);
    let peak = 0;
    run(sim, 120, { throttle: 1 }, () => {
      peak = Math.max(peak, sim.ball.vel.length());
    });
    push(
      'BALL IMPULSE',
      peak > 15 && peak < 45,
      `ball ${peak.toFixed(1)} m/s from a ${20} m/s hit`
    );
  });

  guard('ROOF DRIBBLE', () => {
    const sim = makeSim();
    prep(sim, -20);
    const p = sim.player;
    sim.ball.pos.set(p.pos.x, p.pos.y + CAR.halfHeight + sim.ball.radius + 0.02, p.pos.z);
    sim.ball.vel.set(0, 0, 0);
    let drop = 0;
    run(sim, 120, {}, () => {
      drop = Math.max(drop, Math.abs(sim.ball.pos.y - (p.pos.y + CAR.halfHeight + sim.ball.radius)));
    });
    const above = sim.ball.pos.y - p.pos.y;
    push('ROOF DRIBBLE', above > 1.6 && drop < 1.2, `ball ${above.toFixed(2)} m over the car, drift ${drop.toFixed(2)} m`);
  });

  guard('DRIBBLE CARRY', () => {
    const sim = makeSim();
    prep(sim, -30);
    const p = sim.player;
    p.vel.set(0, 0, 12);
    sim.ball.pos.set(0, p.pos.y + CAR.halfHeight + sim.ball.radius + 0.05, p.pos.z);
    sim.ball.vel.set(0, 0, 12);
    run(sim, 36, { throttle: 1 });
    const dy = sim.ball.pos.y - p.pos.y;
    const dz = Math.abs(sim.ball.pos.z - p.pos.z);
    push(
      'DRIBBLE CARRY',
      dy > 1.4 && dz < 3.2 && p.speed > 9,
      `ball ${dy.toFixed(2)} m up, ${dz.toFixed(2)} m apart at ${p.speed.toFixed(0)} m/s`
    );
  });

  guard('BALL REST', () => {
    const sim = makeSim();
    prep(sim, -40);
    sim.ball.pos.set(0, 7, 10);
    sim.ball.vel.set(0, 0, 0);
    run(sim, 300);
    const y = sim.ball.pos.y;
    push('BALL REST', Math.abs(y - sim.ball.radius) < 0.12, `rest y = ${y.toFixed(2)} m`);
  });

  guard('WALL DRIVE', () => {
    const sim = makeSim();
    prep(sim);
    const p = sim.player;
    p.pos.set(34, CAR.rideHeight, 0);
    p.quat.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    p.vel.set(22, 0, 0);
    run(sim, 90, { throttle: 1, boostHeld: true });
    push(
      'WALL DRIVE',
      p.pos.y > 4,
      `climbed to y ${p.pos.y.toFixed(2)} m at ${p.speed.toFixed(0)} m/s`
    );
  });

  guard('CAR REST', () => {
    const sim = makeSim();
    prep(sim, -20);
    run(sim, 240);
    const dy = Math.abs(sim.player.pos.y - CAR.rideHeight);
    push('CAR REST', dy < 0.05 && sim.player.speed < 0.4, `y drift ${dy.toFixed(3)} m, speed ${sim.player.speed.toFixed(2)}`);
  });

  guard('FLIP CANCEL', () => {
    const sim = makeSim();
    prep(sim, -40);
    run(sim, 120, { throttle: 1 });
    run(sim, 1, { jumpPressed: true });
    run(sim, 10);
    run(sim, 1, { jumpPressed: true, moveY: -1 });
    const type = sim.player.dodgeType;
    run(sim, 3, {});
    const turned = sim.player.dodgeTime > 0;
    // moveY is the raw stick: pitch is inverted here on purpose, as the
    // invert-air-pitch setting does, and must not affect the cancel.
    run(sim, 2, { moveY: 1, pitch: -1 });
    push(
      'FLIP CANCEL',
      type === 'back' && turned && sim.player.dodgeTime === 0 && !sim.player.onGround,
      `backflip ${turned ? 'rotating' : 'stuck'}, cancel ${sim.player.dodgeTime === 0 ? 'ok' : 'failed'}`
    );
  });

  guard('BOOST PADS', () => {
    const sim = makeSim();
    const small = sim.pads.filter((p) => !p.big).length;
    const big = sim.pads.filter((p) => p.big).length;
    push(
      'BOOST PADS',
      small === 34 && big === 6 && BOOST_PADS.small.length === 34,
      `${small} small / ${big} big`
    );
  });

  guard('KICKOFF BOOST', () => {
    const sim = makeSim(false);
    run(sim, 380);
    const ok = sim.phase === 'playing' && sim.player.boost === 33 && Math.abs(sim.ball.pos.z) < 1.5;
    push('KICKOFF BOOST', ok, `phase ${sim.phase}, ${sim.player.boost} boost, ball z ${sim.ball.pos.z.toFixed(1)}`);
  });

  guard('GOAL POST', () => {
    const sim = makeSim();
    prep(sim);
    const b = sim.ball;
    b.pos.set(ARENA.goalHalfWidth - 0.5, b.radius, ARENA.halfLength - 8);
    b.vel.set(0, 0, 26);
    b.spin.set(0, 0, 0);
    let post = false;
    for (let i = 0; i < 90; i++) {
      sim.step(1 / 120, BASE);
      if (sim.events.some((e) => e.kind === 'ballBounce' && e.surface === 'post')) post = true;
    }
    push(
      'GOAL POST',
      post && b.vel.z < -0.5,
      `${post ? 'post hit' : 'no post'}, z ${b.pos.z.toFixed(1)}, vz ${b.vel.z.toFixed(1)}`
    );
  });

  guard('CEILING DRIVE', () => {
    const sim = makeSim();
    prep(sim);
    const p = sim.player;
    p.pos.set(0, ARENA.height - CAR.rideHeight, 20);
    p.quat.set(0, 0, 1, 0);
    p.surfaceNormal.set(0, -1, 0);
    p.onGround = true;
    p.vel.set(0, 0, 18);
    run(sim, 40, { throttle: 1 });
    push(
      'CEILING DRIVE',
      p.pos.y > ARENA.height - 1.8 && p.speed > 6,
      `y ${p.pos.y.toFixed(1)} / ${ARENA.height}, speed ${p.speed.toFixed(0)}`
    );
  });

  guard('BUMP / DEMO', () => {
    const sim = makeSim();
    prep(sim);
    const p = sim.player;
    const b = sim.bot;
    p.pos.set(0, CAR.rideHeight, -20);
    p.vel.set(0, 0, 0);
    b.pos.set(0, CAR.rideHeight, -27);
    b.vel.set(0, 0, 34);
    b.quat.set(0, 0, 0, 1);
    b.onGround = true;
    run(sim, 80);
    push(
      'BUMP / DEMO',
      p.isDemoed || p.speed > 6,
      p.isDemoed ? 'demo triggered' : `bumped to ${p.speed.toFixed(1)} m/s`
    );
  });

  guard('BOUNCE ENERGY', () => {
    const sim = makeSim();
    prep(sim, -40);
    sim.ball.pos.set(0, 12, 10);
    sim.ball.vel.set(0, 0, 0);
    sim.ball.spin.set(0, 0, 0);
    let bounced = false;
    let peak = 0;
    run(sim, 600, {}, () => {
      if (!bounced && sim.ball.vel.y > 0.5) bounced = true;
      if (bounced) peak = Math.max(peak, sim.ball.pos.y);
    });
    push('BOUNCE ENERGY', bounced && peak > 2.6 && peak < 7, `rebound ${peak.toFixed(2)} m from 9.5 m`);
  });

  guard('WALL PINCH', () => {
    const sim = makeSim();
    prep(sim);
    const p = sim.player;
    p.pos.set(34, CAR.rideHeight, 0);
    p.quat.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    p.vel.set(26, 0, 0);
    sim.ball.pos.set(40.5, sim.ball.radius, 0);
    sim.ball.vel.set(0, 0, 0);
    let peak = 0;
    run(sim, 60, { throttle: 1 }, () => {
      peak = Math.max(peak, sim.ball.vel.length());
    });
    push('WALL PINCH', peak > 18, `ball ${peak.toFixed(1)} m/s off the wall squeeze`);
  });

  guard('TUNING LIVE', () => {
    const sim = makeSim();
    prep(sim);
    const base = TUNE.jumpImpulse;
    let low = 0;
    try {
      TUNE.jumpImpulse = base * 0.4;
      run(sim, 1, { jumpPressed: true });
      run(sim, 24, { jumpHeld: true });
      run(sim, 140, {}, () => {
        low = Math.max(low, sim.player.pos.y - CAR.rideHeight);
      });
    } finally {
      TUNE.jumpImpulse = base;
    }
    push('TUNING LIVE', low < 0.9 && low > 0.25, `40% impulse -> ${low.toFixed(2)} m`);
  });

  return out;
}
