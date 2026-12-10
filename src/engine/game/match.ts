import { Vector3 } from 'three';
import { AI, ARENA, BALL, BOOST_PADS, CAR, KICKOFF, MATCH } from './config';
import { goalScored, isInsideGoal } from './arena';
import { createBall, collideBallWithCar, stepBall } from './ball';
import { createCar, grantFlipReset, stepCar } from './car';
import { BOT_TUNING, botInput, createBrain, type BotBrain } from './ai';
import type {
  BallState,
  BoostPad,
  CarEvent,
  CarInput,
  CarState,
  MatchConfig,
  MatchPhase,
  MatchResult,
  Team,
} from './types';

export type MatchEvent =
  | { kind: 'goal'; team: Team; label: string; position: Vector3 }
  | { kind: 'save'; team: Team }
  | { kind: 'shot'; team: Team }
  | { kind: 'countdown'; value: number }
  | { kind: 'go' }
  | { kind: 'overtime' }
  | { kind: 'end'; result: MatchResult }
  | { kind: 'ballBounce'; power: number; position: Vector3; surface: 'ground' | 'wall' | 'ceiling' | 'post' }
  | { kind: 'pickup'; big: boolean; team: Team; position: Vector3 }
  | { kind: 'demo'; team: Team; position: Vector3 }
  | { kind: 'jump'; team: Team; double: boolean }
  | { kind: 'flip'; team: Team }
  | { kind: 'wallHit'; team: Team; power: number; position: Vector3 | undefined }
  | { kind: 'land'; team: Team; power: number }
  | { kind: 'flipReset'; team: Team; position: Vector3 }
  | { kind: 'speedFlip'; team: Team }
  | { kind: 'flipCancel'; team: Team; position: Vector3 }
  | { kind: 'pinch'; team: Team; position: Vector3; power: number }
  | { kind: 'touch'; team: Team; power: number };

const EMPTY_INPUT: CarInput = {
  throttle: 0,
  steer: 0,
  moveX: 0,
  moveY: 0,
  pitch: 0,
  yaw: 0,
  roll: 0,
  jumpHeld: false,
  jumpPressed: false,
  boostHeld: false,
  driftHeld: false,
  ballCamPressed: false,
};

const _preVel = new Vector3();
const _n = new Vector3();
const _pa = new Vector3();
const _pb = new Vector3();
const _fwd = new Vector3();
const _offsets = [-1.2, 0, 1.2];

export class MatchSim {
  readonly config: MatchConfig;
  cars: CarState[];
  ball: BallState;
  pads: BoostPad[];
  phase: MatchPhase = 'countdown';
  countdown = MATCH.kickoffCountdown;
  timeLeft: number;
  goalTimer = 0;
  overtime = false;
  score = { blue: 0, orange: 0 };
  events: MatchEvent[] = [];
  result: MatchResult | null = null;
  brain: BotBrain;
  simTime = 0;
  private lastCountdownTick = 4;
  private lastBounceAt = -10;
  private lastBouncePower = 0;

  constructor(config: MatchConfig) {
    this.config = config;
    this.timeLeft = config.duration;
    const player = createCar('blue', config.carConfig.model, KICKOFF.blue.x, KICKOFF.blue.y, KICKOFF.blue.z, 0, true);
    const botModel = config.difficulty === 'legend' ? 'nova' : config.difficulty === 'pro' ? 'specter' : 'titan';
    const bot = createCar('orange', botModel, KICKOFF.orange.x, KICKOFF.orange.y, KICKOFF.orange.z, Math.PI, false);
    bot.boost = 34;
    if (config.training) {
      // Free-play lab: park the bot off the field.
      bot.pos.set(0, 40, 0);
      bot.isDemoed = true;
      bot.demoTimer = 99999;
    }
    this.cars = [player, bot];
    this.ball = createBall(KICKOFF.ball.x, KICKOFF.ball.y, KICKOFF.ball.z);
    this.pads = [];
    for (const p of BOOST_PADS.small) this.pads.push({ x: p.x, z: p.z, big: false, active: true, timer: 0 });
    for (const p of BOOST_PADS.big) this.pads.push({ x: p.x, z: p.z, big: true, active: true, timer: 0 });
    const tuning = BOT_TUNING[config.difficulty];
    this.brain = createBrain(tuning.skill, AI.boostAggression * tuning.aggression);
    this.startKickoff(true);
  }

  get player(): CarState {
    return this.cars[0];
  }

  get bot(): CarState {
    return this.cars[1];
  }

  startKickoff(reset = false): void {
    this.phase = 'countdown';
    this.countdown = MATCH.kickoffCountdown;
    this.lastCountdownTick = 4;
    this.goalTimer = 0;
    this.ball.pos.set(KICKOFF.ball.x, KICKOFF.ball.y, KICKOFF.ball.z);
    this.ball.vel.set(0, 0, 0);
    this.ball.spin.set(0, 0, 0);
    this.ball.rotation.set(0, 0, 0, 1);
    this.ball.lastTouchTeam = null;
    this.ball.lastTouchPower = 0;
    const p = this.player;
    const b = this.bot;
    this.placeCar(p, KICKOFF.blue, 0, true);
    this.placeCar(b, KICKOFF.orange, Math.PI, reset);
    p.boost = 33;
    b.boost = 33;
    for (const pad of this.pads) {
      pad.active = true;
      pad.timer = 0;
    }
    this.brain.think = 0;
    this.brain.jumpTimer = 0;
    this.brain.flipTimer = 0;
    this.brain.stuckTimer = 0;
  }

  private placeCar(car: CarState, spot: { x: number; z: number }, yaw: number, resetStats: boolean) {
    car.pos.set(spot.x, CAR.rideHeight, spot.z);
    car.vel.set(0, 0, 0);
    car.quat.set(0, 0, 0, 1);
    car.quat.setFromAxisAngle(new Vector3(0, 1, 0), yaw);
    car.airSpin.set(0, 0, 0);
    car.onGround = true;
    car.groundLock = 0;
    car.jumpsUsed = 0;
    car.canFlip = true;
    car.flipTime = 0;
    car.isDemoed = false;
    car.demoTimer = 0;
    car.boosting = false;
    car.drifting = false;
    car.speed = 0;
    car.suspension = 0;
    car.jumpBuffer = 0;
    car.jumpHold = 0;
    car.surfaceNormal.set(0, 1, 0);
    car.angVel.set(0, 0, 0);
    car.angVelLocal.set(0, 0, 0);
    car.flipTime = 0;
    car.dodgeTime = 0;
    car.dodgeTotal = 0;
    car.dodgeSpinRate = 0;
    car.dodgeType = 'none';
    car.drifting = false;
    car.powerslide = false;
    car.flipResetCooldown = 0;
    car.flipResetFlash = 0;
    car.landTimer = 0;
    car.clock = 0;
    car.wheelTouch = [-10, -10, -10, -10];
    if (resetStats) {
      car.stat = { goals: 0, shots: 0, saves: 0, touches: 0, boostUsed: 0, topSpeed: 0, distance: 0 };
    }
  }

  step(dt: number, playerInput: CarInput): void {
    this.events = [];
    this.simTime += dt;
    if (this.phase === 'ended') return;

    // --- phase timers ------------------------------------------------------
    if (this.phase === 'countdown') {
      this.countdown -= dt;
      const tick = Math.ceil(this.countdown);
      if (tick < this.lastCountdownTick && tick > 0) {
        this.lastCountdownTick = tick;
        this.events.push({ kind: 'countdown', value: tick });
      }
      if (this.countdown <= 0) {
        this.phase = 'playing';
        this.events.push({ kind: 'go' });
      }
    } else if (this.phase === 'playing' && !this.config.training) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        if (this.score.blue !== this.score.orange) {
          this.endMatch();
          return;
        }
        if (!this.overtime) {
          this.overtime = true;
          this.timeLeft = MATCH.overtime;
          this.events.push({ kind: 'overtime' });
          this.startKickoff();
          return;
        }
        this.endMatch();
        return;
      }
    } else if (this.phase === 'goal' && this.config.training) {
      this.goalTimer -= dt;
      if (this.goalTimer <= 0) this.startKickoff();
      return;
    } else if (this.phase === 'goal') {
      this.goalTimer -= dt;
      if (this.goalTimer <= 0) {
        const limitReached =
          this.config.scoreLimit > 0 &&
          (this.score.blue >= this.config.scoreLimit || this.score.orange >= this.config.scoreLimit);
        if (this.overtime || limitReached || this.timeLeft <= 0) {
          this.endMatch();
        } else {
          this.startKickoff();
        }
        return;
      }
    }

    const simulate = this.phase === 'playing' || this.phase === 'goal';
    const sdt = this.phase === 'goal' ? dt * 0.55 : dt;

    // --- inputs ------------------------------------------------------------
    const tuning = BOT_TUNING[this.config.difficulty];
    const inputs = new Map<string, CarInput>();
    inputs.set(this.player.id, this.phase === 'playing' ? playerInput : EMPTY_INPUT);
    inputs.set(
      this.bot.id,
      this.phase === 'playing' && !this.bot.isDemoed && !this.config.training
        ? botInput(this.bot, this.brain, this.ball, tuning, dt)
        : EMPTY_INPUT
    );

    // --- physics -----------------------------------------------------------
    if (simulate) {
      for (const car of this.cars) {
        if (car.isDemoed) {
          car.demoTimer -= sdt;
          if (car.demoTimer <= 0) {
            const spot = car.team === 'blue' ? KICKOFF.blue : KICKOFF.orange;
            this.placeCar(car, { x: spot.x * 0.6, z: spot.z * 0.7 }, car.team === 'blue' ? 0 : Math.PI, false);
            car.boost = 34;
          }
          continue;
        }
        const carEvents: CarEvent[] = [];
        const input = inputs.get(car.id) ?? EMPTY_INPUT;
        // Deterministic jump edge for everyone: clear the pressed flag after use.
        const effective: CarInput = { ...input, jumpPressed: input.jumpPressed };
        stepCar(car, effective, sdt, carEvents);
        car.lastHitTime += sdt;
        for (const ev of carEvents) {
          if (ev.type === 'jump') this.events.push({ kind: 'jump', team: car.team, double: false });
          else if (ev.type === 'doubleJump') this.events.push({ kind: 'jump', team: car.team, double: true });
          else if (ev.type === 'flip') this.events.push({ kind: 'flip', team: car.team });
          else if (ev.type === 'speedFlip') this.events.push({ kind: 'speedFlip', team: car.team });
          else if (ev.type === 'flipReset')
            this.events.push({ kind: 'flipReset', team: car.team, position: car.pos.clone() });
          else if (ev.type === 'wallHit')
            this.events.push({ kind: 'wallHit', team: car.team, power: ev.power, position: ev.position });
          else if (ev.type === 'land') this.events.push({ kind: 'land', team: car.team, power: ev.power });
        }
      }

      _preVel.copy(this.ball.vel);
      stepBall(this.ball, sdt, (hit) => {
        this.events.push({ kind: 'ballBounce', ...hit });
        this.lastBounceAt = this.simTime;
        this.lastBouncePower = hit.power;
      });

      // car -> ball
      for (const car of this.cars) {
        if (car.isDemoed) continue;
        const towardOwnGoal = _preVel.z * (car.team === 'blue' ? -1 : 1);
        const nearOwnGoal = Math.abs(this.ball.pos.z - (car.team === 'blue' ? -ARENA.halfLength : ARENA.halfLength)) < 30;
        const wasDangerous = towardOwnGoal > 16 && nearOwnGoal;
        const contact = collideBallWithCar(this.ball, car);
        if (contact.reset && grantFlipReset(car)) {
          this.events.push({ kind: 'flipReset', team: car.team, position: car.pos.clone() });
        }
        if (!contact.hit) continue;
        if (wasDangerous && _preVel.length() > 16) {
          car.stat.saves++;
          this.events.push({ kind: 'save', team: car.team });
        }
        const towardAttack = this.ball.vel.z * (car.team === 'blue' ? 1 : -1);
        if (towardAttack > 20 && this.ball.vel.length() > 24) {
          car.stat.shots++;
          this.events.push({ kind: 'shot', team: car.team });
        }
        // A hit right after a bounce is a pinch: the ball was squeezed.
        if (this.simTime - this.lastBounceAt < 0.12 && this.lastBouncePower > 0.18 && contact.power > 0.3) {
          this.events.push({
            kind: 'pinch',
            team: car.team,
            position: contact.point.clone(),
            power: Math.min(1, contact.power + 0.3),
          });
        }
        this.events.push({
          kind: 'touch',
          team: car.team,
          power: contact.power,
        });
      }

      this.resolveCarCar(sdt);
      this.updatePads(sdt);

      // --- goal -------------------------------------------------------------
      const scorer = goalScored(this.ball.pos, this.ball.radius * 0.35);
      if (scorer && this.phase === 'playing') {
        if (this.config.training) this.resetBallCenter();
        else this.onGoal(scorer);
      }
    } else {
      // countdown: hold everything still
      for (const car of this.cars) {
        car.vel.set(0, 0, 0);
        car.airSpin.set(0, 0, 0);
      }
    }
  }

  private updatePads(dt: number): void {
    for (const pad of this.pads) {
      if (!pad.active) {
        pad.timer -= dt;
        if (pad.timer <= 0) pad.active = true;
        continue;
      }
      const radius = pad.big ? 3.1 : 2.1;
      for (const car of this.cars) {
        if (car.isDemoed) continue;
        const dx = car.pos.x - pad.x;
        const dz = car.pos.z - pad.z;
        if (dx * dx + dz * dz < radius * radius && car.pos.y < 5) {
          const amount = pad.big ? CAR.boostPadBig : CAR.boostPadSmall;
          if (car.boost < 100) {
            car.boost = Math.min(100, car.boost + amount);
            pad.active = false;
            pad.timer = pad.big ? 10 : 4;
            this.events.push({
              kind: 'pickup',
              big: pad.big,
              team: car.team,
              position: new Vector3(pad.x, 0.6, pad.z),
            });
          }
          break;
        }
      }
    }
  }

  private resolveCarCar(dt: number): void {
    const [a, b] = this.cars;
    if (a.isDemoed || b.isDemoed) return;
    _fwd.set(0, 0, 1).applyQuaternion(a.quat);
    const aFx = _fwd.x;
    const aFz = _fwd.z;
    _fwd.set(0, 0, 1).applyQuaternion(b.quat);
    const bFx = _fwd.x;
    const bFz = _fwd.z;

    for (const oa of _offsets) {
      for (const ob of _offsets) {
        _pa.set(a.pos.x + aFx * oa, a.pos.y, a.pos.z + aFz * oa);
        _pb.set(b.pos.x + bFx * ob, b.pos.y, b.pos.z + bFz * ob);
        _n.copy(_pb).sub(_pa);
        _n.y *= 1.6;
        const dist = _n.length();
        const minDist = 1.75;
        if (dist >= minDist || dist < 0.0001) continue;
        _n.multiplyScalar(1 / dist);
        const overlap = minDist - dist;
        a.pos.addScaledVector(_n, -overlap * 0.5);
        b.pos.addScaledVector(_n, overlap * 0.5);
        const vrel = (b.vel.dot(_n) - a.vel.dot(_n));
        if (vrel < 0) {
          const j = (-(1 + 0.32) * vrel) / 2;
          a.vel.addScaledVector(_n, -j);
          b.vel.addScaledVector(_n, j);
          if (-vrel > 3) {
            this.events.push({ kind: 'touch', team: a.team, power: Math.min(1, -vrel / 30) });
          }
          if (-vrel > 30) {
            const victim = a.speed > b.speed ? b : a;
            this.demoCar(victim);
          }
        }
      }
    }
    void dt;
  }

  private demoCar(car: CarState): void {
    car.isDemoed = true;
    car.demoTimer = 2.6;
    car.vel.set(0, 0, 0);
    car.boost = 0;
    this.events.push({ kind: 'demo', team: car.team, position: car.pos.clone() });
  }

  private onGoal(team: Team): void {
    this.score[team]++;
    this.phase = 'goal';
    this.goalTimer = MATCH.goalCelebration;
    const scoringCar = this.cars.find((c) => c.team === team);
    const lastTouch = this.ball.lastTouchTeam;
    if (scoringCar && lastTouch === team) scoringCar.stat.goals++;
    const label =
      team === 'blue'
        ? lastTouch === 'blue'
          ? 'BLUE STRIKE'
          : 'BLUE GOAL'
        : lastTouch === 'orange'
        ? 'ORANGE STRIKE'
        : 'ORANGE GOAL';
    this.events.push({
      kind: 'goal',
      team,
      label,
      position: this.ball.pos.clone(),
    });
    if (this.overtime) {
      this.goalTimer = MATCH.goalCelebration;
    }
  }

  private endMatch(): void {
    if (this.phase === 'ended') return;
    this.phase = 'ended';
    const p = this.player;
    const win = this.score.blue > this.score.orange;
    this.result = {
      win,
      blueScore: this.score.blue,
      orangeScore: this.score.orange,
      shots: p.stat.shots,
      saves: p.stat.saves,
      touches: p.stat.touches,
      topSpeed: Math.round(p.stat.topSpeed),
      boostUsed: Math.round(p.stat.boostUsed),
      overtime: this.overtime,
    };
    this.events.push({ kind: 'end', result: this.result });
  }

  /** Quick restart used by the pause menu / rematch. */
  restart(): void {
    this.score.blue = 0;
    this.score.orange = 0;
    this.overtime = false;
    this.timeLeft = this.config.duration;
    this.result = null;
    this.player.stat = { goals: 0, shots: 0, saves: 0, touches: 0, boostUsed: 0, topSpeed: 0, distance: 0 };
    this.startKickoff(true);
  }

  forceEnd(): void {
    this.endMatch();
  }

  inGoalArea(): boolean {
    return isInsideGoal(this.ball.pos);
  }

  debugBallTo(x: number, y: number, z: number): void {
    this.ball.pos.set(x, y, z);
    this.ball.vel.set(0, 0, 0);
  }

  resetBallCenter(): void {
    this.ball.pos.set(KICKOFF.ball.x, 9, KICKOFF.ball.z);
    this.ball.vel.set(0, 0, 0);
    this.ball.spin.set(0, 0, 0);
    this.ball.lastTouchTeam = null;
  }
}

export { BALL };
