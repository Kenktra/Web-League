/**
 * Live gameplay tuning. Physics reads this mutable table every step, so the
 * debug sliders take effect immediately, without a rebuild.
 */

export interface Tuning {
  engineAccel: number;
  boostAccel: number;
  brakeAccel: number;
  reverseAccel: number;
  coastDrag: number;
  maxDriveSpeed: number;
  maxBoostSpeed: number;
  supersonicSpeed: number;
  jumpImpulse: number;
  jumpHoldAccel: number;
  doubleJumpImpulse: number;
  flipImpulse: number;
  flipLift: number;
  grip: number;
  driftGrip: number;
  steerRate: number;
  highSpeedSteer: number;
  boostDrain: number;
  ballGravity: number;
  ballBounce: number;
  ballWallBounce: number;
  carBounce: number;
}

export const DEFAULT_TUNING: Tuning = {
  engineAccel: 25,
  boostAccel: 27,
  brakeAccel: 52,
  reverseAccel: 15,
  coastDrag: 1.1,
  maxDriveSpeed: 25,
  maxBoostSpeed: 39,
  supersonicSpeed: 30,
  jumpImpulse: 7.4,
  jumpHoldAccel: 9.5,
  doubleJumpImpulse: 7.0,
  flipImpulse: 10.2,
  flipLift: 1.7,
  grip: 15,
  driftGrip: 2.9,
  steerRate: 3.5,
  highSpeedSteer: 1.5,
  boostDrain: 31,
  ballGravity: 18.5,
  ballBounce: 0.68,
  ballWallBounce: 0.64,
  carBounce: 0.38,
};

/** Reference values from Rocket League, scaled to this arena (x1.33 length). */
export const TUNING_REF: Partial<Record<keyof Tuning, number>> = {
  maxDriveSpeed: 18.8,
  maxBoostSpeed: 30.6,
  supersonicSpeed: 29.3,
};

export interface TuningMeta {
  key: keyof Tuning;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export const TUNING_META: TuningMeta[] = [
  { key: 'maxDriveSpeed', label: 'DRIVE MAX', min: 15, max: 40, step: 0.5, unit: 'm/s' },
  { key: 'maxBoostSpeed', label: 'BOOST MAX', min: 25, max: 52, step: 0.5, unit: 'm/s' },
  { key: 'supersonicSpeed', label: 'SUPERSONIC', min: 22, max: 48, step: 0.5, unit: 'm/s' },
  { key: 'engineAccel', label: 'ENGINE', min: 10, max: 40, step: 0.5, unit: 'm/s²' },
  { key: 'boostAccel', label: 'BOOST ACCEL', min: 10, max: 45, step: 0.5, unit: 'm/s²' },
  { key: 'jumpImpulse', label: 'JUMP', min: 5, max: 10, step: 0.1, unit: 'm/s' },
  { key: 'flipImpulse', label: 'FLIP', min: 6, max: 16, step: 0.1, unit: 'm/s' },
  { key: 'grip', label: 'GRIP', min: 6, max: 30, step: 0.5, unit: '' },
  { key: 'ballBounce', label: 'BALL BOUNCE', min: 0.4, max: 0.92, step: 0.01, unit: '' },
  { key: 'carBounce', label: 'CAR BOUNCE', min: 0.1, max: 0.7, step: 0.01, unit: '' },
];

export const TUNE: Tuning = { ...DEFAULT_TUNING };

const STORE_KEY = 'phonk-league/tuning/v1';

export function loadTuning(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw) as Partial<Tuning>;
    for (const key of Object.keys(DEFAULT_TUNING) as (keyof Tuning)[]) {
      const v = data[key];
      if (typeof v === 'number' && Number.isFinite(v)) TUNE[key] = v;
    }
  } catch {
    /* ignore a corrupt save */
  }
}

export function saveTuning(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(TUNE));
  } catch {
    /* storage may be full or blocked */
  }
}

export function resetTuning(): void {
  for (const key of Object.keys(DEFAULT_TUNING) as (keyof Tuning)[]) {
    TUNE[key] = DEFAULT_TUNING[key];
  }
  saveTuning();
}

loadTuning();
