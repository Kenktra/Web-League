import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_HALF_L,
  ARENA_HALF_W,
  ARENA_HEIGHT,
  BALL_RADIUS,
  CAR_HALF_H,
  createArenaBoostPads,
  createInitialBallState,
  createInitialCarState,
  freePlayBallInFront,
  freePlayBallOnRoof,
  freePlayPlaceCarSurface,
  freePlayStartAirDribble,
  MAX_BOOST_SPEED,
  MAX_THROTTLE_SPEED,
  predictBallTrajectory,
  stepPhysics,
  toRocketLeagueKmh,
} from './physics';
import { GameplaySettings, InputState } from '../types/game';

const defaultSettings: GameplaySettings = {
  steeringSensitivity: 1.3,
  aerialSensitivity: 1.4,
  rotationSensitivity: 1.4,
  controllerDeadzone: 0.1,
  dodgeDeadzone: 0.5,
  cameraShake: true,
  vibration: true,
  unlimitedBoostInFreePlay: false,
  showBallTrajectory: true,
  showHitboxWireframe: false,
  gameSpeed: 1.0,
  ballBounciness: 1.0,
  gravityMultiplier: 1.0,
};

const emptyInput: InputState = {
  throttle: 0,
  steer: 0,
  pitch: 0,
  yaw: 0,
  roll: 0,
  jumpHeld: false,
  jumpJustPressed: false,
  boostHeld: false,
  powerslideHeld: false,
  airRollHeld: false,
  airRollLeftHeld: false,
  airRollRightHeld: false,
  ballCamJustPressed: false,
  resetJustPressed: false,
};

test('car accelerates with throttle and reaches supersonic with boost', () => {
  const car = createInitialCarState();
  const ball = createInitialBallState();
  ball.position.x = 25; // move ball out of the way
  const pads = createArenaBoostPads();

  for (let i = 0; i < 60; i++) {
    stepPhysics(
      car,
      ball,
      pads,
      null,
      { ...emptyInput, throttle: 1, boostHeld: true },
      defaultSettings,
      1 / 60,
      i / 60
    );
  }

  assert.ok(car.speed > 20, `Expected car speed > 20, got ${car.speed}`);
  assert.ok(car.boost < 100, `Expected boost to be consumed, got ${car.boost}`);
  assert.ok(car.position.z > -32, 'Expected car to move forward along +Z');
});

test('jump, double jump, and directional dodge mechanics work accurately', () => {
  const car = createInitialCarState();
  const ball = createInitialBallState();
  const pads = createArenaBoostPads();

  // First jump
  const events1 = stepPhysics(
    car,
    ball,
    pads,
    null,
    { ...emptyInput, jumpHeld: true, jumpJustPressed: true },
    defaultSettings,
    1 / 60,
    0.1
  );
  assert.equal(car.onGround, false);
  assert.equal(car.hasJumped, true);
  assert.ok(car.velocity.y > 8, 'First jump should give upward velocity');
  assert.ok(events1.some((e) => e.type === 'jump'));

  // Second jump with forward pitch -> directional flip / dodge
  const events2 = stepPhysics(
    car,
    ball,
    pads,
    null,
    { ...emptyInput, pitch: -1, jumpHeld: true, jumpJustPressed: true },
    defaultSettings,
    1 / 60,
    0.25
  );
  assert.equal(car.isFlipping, true);
  assert.equal(car.hasDoubleJumped, true);
  assert.ok(car.velocity.z > 6, 'Forward dodge should add forward velocity impulse');
  assert.ok(events2.some((e) => e.type === 'dodge'));
});

test('car-ball collision transfers momentum and detects goal in Orange net', () => {
  const car = createInitialCarState();
  const ball = createInitialBallState();
  const pads = createArenaBoostPads();

  // Place ball directly in front of car and ram it
  car.position = { x: 0, y: CAR_HALF_H, z: -3.6 };
  car.velocity = { x: 0, y: 0, z: 28 };
  car.speed = 28;
  ball.position = { x: 0, y: BALL_RADIUS, z: 0 };
  ball.velocity = { x: 0, y: 0, z: 0 };

  const touchEvents = stepPhysics(car, ball, pads, null, emptyInput, defaultSettings, 1 / 60, 1.0);
  assert.ok(ball.velocity.z > 15, `Expected ball to shoot forward, got vz=${ball.velocity.z}`);
  assert.ok(
    touchEvents.some((e) => e.type === 'power_shot' || e.type === 'ball_touch'),
    'Expected ball touch or power shot event'
  );

  // Move ball into Orange top-right corner goal and verify target_hit + goal_orange telemetry
  ball.position = { x: 8.8, y: 5.8, z: ARENA_HALF_L + BALL_RADIUS };
  ball.velocity = { x: 0, y: 0, z: 52 };
  ball.speed = 52;
  const goalEvents = stepPhysics(
    car,
    ball,
    pads,
    null,
    emptyInput,
    defaultSettings,
    1 / 60,
    2.0,
    false
  );
  const goalEv = goalEvents.find((e) => e.type === 'goal_orange');
  assert.ok(goalEv, 'Expected Orange goal event');
  assert.ok(
    (goalEv.speedKmh || 0) >= 110,
    `Expected goal speedKmh >= 110, got ${goalEv.speedKmh}`
  );
  assert.equal(goalEv.shotTypeLabel, 'TOP CORNER PRECISION SNIPE');
  assert.ok(
    goalEvents.some((e) => e.type === 'target_hit'),
    'Expected top-corner target_hit event'
  );
});

test('wall, ceiling, and roof dribble Free Play helpers position car and ball properly', () => {
  const car = createInitialCarState();
  const ball = createInitialBallState();

  freePlayPlaceCarSurface(car, ball, 'wall_left');
  assert.equal(car.surfaceType, 'wall_left');
  assert.ok(Math.abs(car.position.x - (-ARENA_HALF_W + CAR_HALF_H)) < 0.01);

  freePlayPlaceCarSurface(car, ball, 'ceiling');
  assert.equal(car.surfaceType, 'ceiling');
  assert.ok(Math.abs(car.position.y - (ARENA_HEIGHT - CAR_HALF_H)) < 0.01);

  freePlayPlaceCarSurface(car, ball, 'floor');
  freePlayBallOnRoof(car, ball);
  assert.ok(ball.position.y > car.position.y + CAR_HALF_H);

  freePlayBallInFront(car, ball, 10);
  assert.ok(ball.position.z > car.position.z + 8);

  const traj = predictBallTrajectory(ball, defaultSettings, 20, 0.05);
  assert.equal(traj.length, 20);
});

test('exact Rocket League forces: braking, constant coasting, air throttle, and air boost > ground boost', () => {
  const ball = createInitialBallState();
  ball.position.x = 30;
  const pads = createArenaBoostPads();

  // 1. Air Boost acceleration must exceed Ground Boost acceleration (1058.33 vs 991.67 uu/s^2 ratio)
  const groundCar = createInitialCarState();
  const airCar = createInitialCarState();
  airCar.position.y = 8;
  airCar.onGround = false;
  airCar.surfaceType = 'air';

  stepPhysics(
    groundCar,
    ball,
    pads,
    null,
    { ...emptyInput, boostHeld: true },
    defaultSettings,
    1 / 60,
    0.1
  );
  stepPhysics(
    airCar,
    ball,
    pads,
    null,
    { ...emptyInput, boostHeld: true },
    defaultSettings,
    1 / 60,
    0.1
  );
  assert.ok(
    airCar.velocity.z > groundCar.velocity.z,
    `Expected air boost (${airCar.velocity.z}) > ground boost (${groundCar.velocity.z})`
  );

  // 2. Constant coasting decelerates linearly to exact 0 without sign oscillation
  const coastCar = createInitialCarState();
  coastCar.velocity = { x: 0, y: 0, z: 5.0 };
  for (let i = 0; i < 60; i++) {
    stepPhysics(coastCar, ball, pads, null, emptyInput, defaultSettings, 1 / 60, i / 60);
  }
  assert.equal(coastCar.velocity.z, 0, 'Coasting should reach exact 0 without oscillating');

  // 3. Braking force stops car much faster than coasting
  const brakeCar = createInitialCarState();
  brakeCar.velocity = { x: 0, y: 0, z: 10.0 };
  stepPhysics(
    brakeCar,
    ball,
    pads,
    null,
    { ...emptyInput, throttle: -1 },
    defaultSettings,
    1 / 60,
    0.1
  );
  assert.ok(brakeCar.velocity.z < 9.2, `Expected strong RL braking, got vz=${brakeCar.velocity.z}`);

  // 4. Subtle mid-air throttle adds forward acceleration along nose
  const airThrottleCar = createInitialCarState();
  airThrottleCar.position.y = 10;
  airThrottleCar.onGround = false;
  airThrottleCar.surfaceType = 'air';
  stepPhysics(
    airThrottleCar,
    ball,
    pads,
    null,
    { ...emptyInput, throttle: 1 },
    defaultSettings,
    1 / 60,
    0.1
  );
  assert.ok(
    airThrottleCar.velocity.z > 0.01,
    `Expected subtle RL air throttle impulse, got vz=${airThrottleCar.velocity.z}`
  );
});

test('aerial 3-axis torque matches Rocket League pitch/yaw/roll directions and 5.5 rad/s clamp', () => {
  const ball = createInitialBallState();
  ball.position.x = 30;
  const pads = createArenaBoostPads();

  // Pull back (pitch = +1, S / ArrowDown / stick back) must tilt nose UP (forward.y > 0)
  const pitchUpCar = createInitialCarState();
  pitchUpCar.position.y = 12;
  pitchUpCar.onGround = false;
  pitchUpCar.surfaceType = 'air';
  for (let i = 0; i < 15; i++) {
    stepPhysics(
      pitchUpCar,
      ball,
      pads,
      null,
      { ...emptyInput, pitch: 1 },
      defaultSettings,
      1 / 60,
      i / 60
    );
  }
  assert.ok(
    pitchUpCar.forward.y > 0.2,
    `Expected pitch=+1 to tilt nose UP, got forward.y=${pitchUpCar.forward.y}`
  );

  // Air Roll Right must roll roof clockwise toward screen right (-X)
  const rollRightCar = createInitialCarState();
  rollRightCar.position.y = 12;
  rollRightCar.onGround = false;
  rollRightCar.surfaceType = 'air';
  for (let i = 0; i < 15; i++) {
    stepPhysics(
      rollRightCar,
      ball,
      pads,
      null,
      { ...emptyInput, airRollRightHeld: true },
      defaultSettings,
      1 / 60,
      i / 60
    );
  }
  assert.ok(
    rollRightCar.up.x < -0.2,
    `Expected Air Roll Right to roll roof toward -X (screen right), got up.x=${rollRightCar.up.x}`
  );

  // Sustained multi-axis air input must stay clamped to RL's exact 5.5 rad/s angular speed sphere
  const spinCar = createInitialCarState();
  spinCar.position.y = 15;
  spinCar.onGround = false;
  spinCar.surfaceType = 'air';
  for (let i = 0; i < 60; i++) {
    stepPhysics(
      spinCar,
      ball,
      pads,
      null,
      { ...emptyInput, pitch: 1, steer: 1, airRollRightHeld: true },
      defaultSettings,
      1 / 60,
      i / 60
    );
  }
  const angSpeed = Math.hypot(
    spinCar.angularVelocity.x,
    spinCar.angularVelocity.y,
    spinCar.angularVelocity.z
  );
  assert.ok(angSpeed <= 5.51, `Expected angular speed <= 5.5 rad/s, got ${angSpeed}`);
});

test('advanced mechanics: vertical dodge safety, stall, flip cancel half-flip, wavedash, and 45-deg corner adhesion', () => {
  const ball = createInitialBallState();
  ball.position.x = 30;
  const pads = createArenaBoostPads();

  // 1. Vertical-nose aerial dodge must produce finite, non-zero horizontal velocity (no NaN)
  const vertCar = createInitialCarState();
  vertCar.position = { x: 0, y: 10, z: 0 };
  vertCar.onGround = false;
  vertCar.surfaceType = 'air';
  vertCar.hasJumped = true;
  vertCar.canDodge = true;
  vertCar.dodgeTimer = 1.0;
  // Point nose straight up (+Y)
  vertCar.quaternion = { x: -Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
  vertCar.forward = { x: 0, y: 1, z: 0 };
  vertCar.up = { x: 0, y: 0, z: -1 };
  vertCar.right = { x: 1, y: 0, z: 0 };
  vertCar.velocity = { x: 0, y: -5, z: 0 };

  const vertEvs = stepPhysics(
    vertCar,
    ball,
    pads,
    null,
    { ...emptyInput, pitch: -1, jumpHeld: true, jumpJustPressed: true },
    defaultSettings,
    1 / 60,
    0.1
  );
  assert.ok(vertEvs.some((e) => e.type === 'dodge'), 'Vertical car should still dodge cleanly');
  assert.ok(Number.isFinite(vertCar.velocity.x) && Number.isFinite(vertCar.velocity.z));
  assert.ok(
    Math.hypot(vertCar.velocity.x, vertCar.velocity.z) > 6,
    'Vertical car dodge must apply full horizontal impulse'
  );

  // 2. Stall mechanic (Air Roll Left + Steer Right + Jump) cancels falling velocity & fires 'stall'
  const stallCar = createInitialCarState();
  stallCar.position = { x: 0, y: 12, z: 0 };
  stallCar.onGround = false;
  stallCar.surfaceType = 'air';
  stallCar.hasJumped = true;
  stallCar.canDodge = true;
  stallCar.dodgeTimer = 1.0;
  stallCar.velocity = { x: 0, y: -12, z: 5 };

  const stallEvs = stepPhysics(
    stallCar,
    ball,
    pads,
    null,
    { ...emptyInput, airRollLeftHeld: true, steer: 1, jumpHeld: true, jumpJustPressed: true },
    defaultSettings,
    1 / 60,
    0.1
  );
  assert.ok(stallEvs.some((e) => e.type === 'stall'), 'Expected stall event');
  assert.ok(
    Math.abs(stallCar.velocity.y) < 0.6,
    `Expected stall to cancel falling velocity, got vy=${stallCar.velocity.y}`
  );

  // 3. Flip Cancel + Air Roll fires 'half_flip' exactly once and rotates around roll axis
  const hfCar = createInitialCarState();
  hfCar.position = { x: 0, y: 8, z: 0 };
  hfCar.onGround = false;
  hfCar.surfaceType = 'air';
  hfCar.hasJumped = true;
  hfCar.canDodge = true;
  hfCar.dodgeTimer = 1.0;
  // Trigger Backflip (pitch = +1)
  stepPhysics(
    hfCar,
    ball,
    pads,
    null,
    { ...emptyInput, pitch: 1, jumpHeld: true, jumpJustPressed: true },
    defaultSettings,
    1 / 120,
    0.1
  );
  let halfFlipCount = 0;
  for (let i = 0; i < 60; i++) {
    const evs = stepPhysics(
      hfCar,
      ball,
      pads,
      null,
      { ...emptyInput, pitch: -1, airRollRightHeld: true },
      defaultSettings,
      1 / 120,
      0.1 + (i + 1) / 120
    );
    halfFlipCount += evs.filter((e) => e.type === 'half_flip').length;
  }
  assert.equal(halfFlipCount, 1, `Expected half_flip to fire exactly once, fired ${halfFlipCount}`);

  // 4. Wavedash landing while flipping fires 'wavedash' and boosts forward speed
  const wdCar = createInitialCarState();
  wdCar.position = { x: 0, y: CAR_HALF_H + 0.05, z: -10 };
  wdCar.velocity = { x: 0, y: -4, z: 14 };
  wdCar.onGround = false;
  wdCar.surfaceType = 'air';
  wdCar.airTime = 0.25;
  wdCar.isFlipping = true;
  wdCar.flipTimer = 0.55;
  const wdEvs = stepPhysics(
    wdCar,
    ball,
    pads,
    null,
    { ...emptyInput, throttle: 1 },
    defaultSettings,
    1 / 60,
    0.5
  );
  assert.ok(wdEvs.some((e) => e.type === 'wavedash'), 'Expected wavedash event on flip landing');
  assert.ok(
    wdCar.velocity.z > 20,
    `Expected wavedash speed burst > 20, got vz=${wdCar.velocity.z}`
  );

  // 5. 45-degree corner wall adhesion keeps car grounded across multiple frames
  const cornerCar = createInitialCarState();
  // Corner plane equation: x + z = ARENA_HALF_W + ARENA_HALF_L - CORNER_CHAMFER = 89.5
  cornerCar.position = { x: 38.0, y: 8.0, z: 51.0 };
  cornerCar.velocity = { x: -12, y: 0, z: 12 };
  cornerCar.onGround = true;
  cornerCar.surfaceType = 'wall_right';
  const cornerNormal = { x: -Math.SQRT1_2, y: 0, z: -Math.SQRT1_2 };
  cornerCar.surfaceNormal = cornerNormal;
  for (let i = 0; i < 10; i++) {
    stepPhysics(
      cornerCar,
      ball,
      pads,
      null,
      { ...emptyInput, throttle: 1 },
      defaultSettings,
      1 / 60,
      i / 60
    );
  }
  assert.equal(cornerCar.onGround, true, 'Car should maintain corner wall adhesion without glitching off');
});

test('lightweight Phonk League ball physics: low air drag (0.0305), floaty gravity, 6:1 car-ball punch, and 1v1 striker bot AI', () => {
  const pads = createArenaBoostPads();

  // 1. Low linear damping (0.0305) retains >96% horizontal velocity over 1.0s of flight
  const flightCar = createInitialCarState();
  flightCar.position.x = -35;
  const flightBall = createInitialBallState();
  flightBall.position = { x: 0, y: 12, z: 0 };
  flightBall.velocity = { x: 0, y: 0, z: 30 };
  flightBall.speed = 30;

  for (let i = 0; i < 60; i++) {
    stepPhysics(flightCar, flightBall, pads, null, emptyInput, defaultSettings, 1 / 60, i / 60);
  }
  assert.ok(
    flightBall.velocity.z > 28.8,
    `Expected lightweight ball to retain >96% horizontal speed after 1s, got vz=${flightBall.velocity.z}`
  );

  // 2. Feather-light 6:1 Car-to-Ball collision delivers lively 3D pop (>24 u/s, vy > 3.5)
  // AND calibrated Rocket League KM/H formula (toRocketLeagueKmh) displays ~60 km/h on a standard touch!
  const strikerCar = createInitialCarState();
  const hitBall = createInitialBallState();
  strikerCar.position = { x: 0, y: CAR_HALF_H, z: -3.55 };
  strikerCar.velocity = { x: 0, y: 0, z: 18 };
  strikerCar.speed = 18;
  hitBall.position = { x: 0, y: BALL_RADIUS, z: 0 };
  hitBall.velocity = { x: 0, y: 0, z: 0 };

  stepPhysics(strikerCar, hitBall, pads, null, emptyInput, defaultSettings, 1 / 60, 0.5);
  const hitBallKmh = toRocketLeagueKmh(hitBall.speed);
  assert.ok(
    hitBall.speed > 24,
    `Expected feather-light ball to launch with lively 3D velocity > 24 u/s from 18 u/s car, got ${hitBall.speed}`
  );
  assert.ok(
    hitBall.velocity.y > 3.5,
    `Expected feather-light upward pop vy > 3.5, got vy=${hitBall.velocity.y}`
  );
  assert.ok(
    hitBallKmh >= 54 && hitBallKmh <= 66,
    `Expected calibrated Rocket League KM/H reading around ~60 km/h (54..66 km/h), got ${hitBallKmh} km/h`
  );
  assert.equal(
    toRocketLeagueKmh(MAX_THROTTLE_SPEED),
    54,
    'Max throttle speed should calibrate to 54 km/h'
  );
  assert.equal(
    toRocketLeagueKmh(MAX_BOOST_SPEED),
    83,
    'Max supersonic boost speed should calibrate to exact Rocket League 83 km/h'
  );

  // 3. 1v1 PHONK-BOT ('striker' mode) actively drives toward the ball and attacks toward Blue goal (-Z)
  const idleCar = createInitialCarState();
  idleCar.position = { x: -35, y: CAR_HALF_H, z: -45 };
  const matchBall = createInitialBallState();
  matchBall.position = { x: 0, y: BALL_RADIUS, z: 10 };
  matchBall.velocity = { x: 0, y: 0, z: 0 };

  const phonkBot = {
    active: true,
    mode: 'striker' as const,
    position: { x: 0, y: CAR_HALF_H, z: 25 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: Math.PI,
  };

  for (let i = 0; i < 90; i++) {
    stepPhysics(idleCar, matchBall, pads, phonkBot, emptyInput, defaultSettings, 1 / 60, i / 60);
  }

  assert.ok(
    phonkBot.position.z < 20,
    `Expected striker PHONK-BOT to drive downfield from z=25 toward ball at z=10, got z=${phonkBot.position.z}`
  );
  assert.ok(
    matchBall.velocity.z < -10,
    `Expected striker PHONK-BOT to strike ball toward Blue goal (-Z), got ball vz=${matchBall.velocity.z}`
  );
});

test('Air Dribble multi-touch cradle, Wall-to-Air Dribble setup pop, and Undercarriage Flip Reset mechanics', () => {
  const pads = createArenaBoostPads();

  // 1. freePlayStartAirDribble + Mid-Air Cradle keeps ball close to nose across multiple boosted aerial touches
  const adCar = createInitialCarState();
  const adBall = createInitialBallState();
  freePlayStartAirDribble(adCar, adBall);

  let aerialTouches = 0;
  for (let i = 0; i < 45; i++) {
    const evs = stepPhysics(
      adCar,
      adBall,
      pads,
      null,
      { ...emptyInput, boostHeld: true },
      defaultSettings,
      1 / 60,
      i / 60,
      true
    );
    aerialTouches += evs.filter((e) => e.type === 'aerial_touch').length;
  }

  const distAfterCarry = Math.hypot(
    adBall.position.x - adCar.position.x,
    adBall.position.y - adCar.position.y,
    adBall.position.z - adCar.position.z
  );
  assert.ok(aerialTouches >= 1, `Expected at least 1 aerial cradle touch, got ${aerialTouches}`);
  assert.ok(
    distAfterCarry < 6.8,
    `Expected air-dribble cradle to keep ball close to car (< 6.8m), got ${distAfterCarry.toFixed(2)}m`
  );
  assert.ok(adCar.dribbleTime > 0, `Expected car.dribbleTime > 0 during air dribble, got ${adCar.dribbleTime}`);

  // 2. Wall-to-Air Dribble setup pop: hitting ball while climbing left wall pops ball inward (+X) and upward (+Y)
  const wallCar = createInitialCarState();
  const wallBall = createInitialBallState();
  freePlayPlaceCarSurface(wallCar, wallBall, 'wall_left');
  wallCar.velocity = { x: 0, y: 14, z: 12 };
  wallCar.speed = Math.hypot(14, 12);
  wallBall.position = {
    x: wallCar.position.x + 0.4,
    y: wallCar.position.y + 1.9,
    z: wallCar.position.z + 1.4,
  };
  wallBall.velocity = { x: 0, y: 10, z: 11 };

  stepPhysics(wallCar, wallBall, pads, null, { ...emptyInput, throttle: 1 }, defaultSettings, 1 / 60, 0.2);
  assert.ok(
    wallBall.velocity.x > 5.0,
    `Expected wall-to-air dribble setup pop to push ball inward toward arena center (vx > 5), got vx=${wallBall.velocity.x}`
  );
  assert.ok(
    wallBall.velocity.y > 14.0,
    `Expected wall-to-air dribble setup pop to lift ball upward (vy > 14), got vy=${wallBall.velocity.y}`
  );

  // 3. Undercarriage Flip Reset: inverted car touching ball belly-first earns Flip Reset and can execute a fresh dodge
  const resetCar = createInitialCarState();
  const resetBall = createInitialBallState();
  resetCar.position = { x: 0, y: 12.25, z: 0 };
  resetCar.onGround = false;
  resetCar.surfaceType = 'air';
  resetCar.airTime = 1.8;
  resetCar.hasJumped = true;
  resetCar.hasDoubleJumped = true;
  resetCar.canDodge = false;
  resetCar.hasFlipReset = false;
  // Invert car (180 deg roll around Z) so wheels/undercarriage face UP (+Y), and place ball just above wheels
  resetCar.quaternion = { x: 0, y: 0, z: 1, w: 0 };
  resetCar.up = { x: 0, y: -1, z: 0 };
  resetCar.right = { x: -1, y: 0, z: 0 };
  resetCar.forward = { x: 0, y: 0, z: 1 };
  resetCar.velocity = { x: 0, y: 3.5, z: 10 };

  resetBall.position = { x: 0, y: 14.1, z: 0 };
  resetBall.velocity = { x: 0, y: -1.0, z: 10 };

  const resetEvs = stepPhysics(
    resetCar,
    resetBall,
    pads,
    null,
    emptyInput,
    defaultSettings,
    1 / 60,
    1.0
  );
  assert.equal(resetCar.hasFlipReset, true, 'Expected undercarriage contact to grant hasFlipReset = true');
  assert.equal(resetCar.canDodge, true, 'Expected undercarriage contact to restore canDodge = true');
  assert.ok(resetEvs.some((e) => e.type === 'flip_reset'), 'Expected flip_reset event');

  // Execute post-Flip-Reset directional dodge in mid-air
  const dodgeEvs = stepPhysics(
    resetCar,
    resetBall,
    pads,
    null,
    { ...emptyInput, pitch: -1, jumpHeld: true, jumpJustPressed: true },
    defaultSettings,
    1 / 60,
    1.05
  );
  assert.ok(dodgeEvs.some((e) => e.type === 'dodge'), 'Expected car to dodge after earning Flip Reset');
  assert.equal(resetCar.hasFlipReset, false, 'Expected dodge to consume hasFlipReset');
});


