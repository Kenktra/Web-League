import type { CarInput } from './types';

/** Neutral input, reused by the sim, the AI fallback and the physics tests. */
export const BASE_INPUT: CarInput = {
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
