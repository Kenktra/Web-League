import type { CarInput, Settings } from '../game/types';

const FORWARD = ['KeyW', 'ArrowUp'];
const BACK = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const BOOST = ['ShiftLeft', 'ShiftRight', 'KeyB'];
const DRIFT = ['ControlLeft', 'ControlRight', 'KeyX'];
const AIR_LEFT = ['KeyQ'];
const AIR_RIGHT = ['KeyE'];

/**
 * Keyboard + gamepad. Edges (jump, ball cam) are consumed once per simulation
 * step so a held key never retriggers a double jump.
 */
export class InputManager {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private ballCamEdge = false;
  private pauseEdge = false;
  private resetEdge = false;
  private target: Window;
  private onPause?: () => void;
  private padJumpHeld = false;
  private padBallCamHeld = false;
  private usingPad = false;
  private stickX = 0;
  private stickY = 0;
  private triggerF = 0;
  private triggerB = 0;
  private padButtons: boolean[] = [];

  constructor(onPause?: () => void) {
    this.target = window;
    this.onPause = onPause;
    window.addEventListener('keydown', this.handleDown);
    window.addEventListener('keyup', this.handleUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);
  }

  private handleDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (
      e.code === 'Space' ||
      e.code === 'Tab' ||
      e.code.startsWith('Arrow') ||
      e.code === 'ControlLeft' ||
      e.code === 'KeyC'
    ) {
      e.preventDefault();
    }
    if (!this.held.has(e.code)) this.pressed.add(e.code);
    this.held.add(e.code);
    if (e.code === 'KeyC' || e.code === 'KeyV') this.ballCamEdge = true;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      this.pauseEdge = true;
      this.onPause?.();
    }
    if (e.code === 'KeyR') this.resetEdge = true;
  };

  private handleUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private handleBlur = (): void => {
    this.held.clear();
    this.pressed.clear();
    this.stickX = 0;
    this.stickY = 0;
    this.triggerF = 0;
    this.triggerB = 0;
  };

  pollPad(): void {
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = pads && pads[0];
    this.padButtons = [];
    if (!pad) {
      this.usingPad = false;
      this.stickX = 0;
      this.stickY = 0;
      this.triggerF = 0;
      this.triggerB = 0;
      this.padJumpHeld = false;
      this.padBallCamHeld = false;
      return;
    }
    const dz = 0.14;
    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    this.stickX = Math.abs(ax) < dz ? 0 : ax;
    this.stickY = Math.abs(ay) < dz ? 0 : ay;
    this.triggerF = pad.buttons[7]?.value ?? 0;
    this.triggerB = pad.buttons[6]?.value ?? 0;
    if (Math.abs(this.stickX) > 0.2 || this.triggerF > 0.2) this.usingPad = true;
    for (let i = 0; i < pad.buttons.length; i++) this.padButtons[i] = !!pad.buttons[i]?.pressed;
    const jump = !!this.padButtons[0];
    if (jump && !this.padJumpHeld) this.pressed.add('__padJump');
    this.padJumpHeld = jump;
    const ballCam = !!this.padButtons[3];
    if (ballCam && !this.padBallCamHeld) this.ballCamEdge = true;
    this.padBallCamHeld = ballCam;
    if (this.padButtons[9]) {
      this.pauseEdge = true;
      this.onPause?.();
    }
  }

  sample(settings: Settings): CarInput {
    this.pollPad();
    const has = (codes: string[]) => codes.some((c) => this.held.has(c));
    const keyboardThrottle = (has(FORWARD) ? 1 : 0) - (has(BACK) ? 1 : 0);
    const keyboardSteer = (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0);
    const padThrottle = this.triggerF - this.triggerB;
    const throttle = Math.max(-1, Math.min(1, keyboardThrottle + padThrottle - this.stickY * 0));
    const steer = Math.max(-1, Math.min(1, (keyboardSteer + this.stickX) * settings.sensitivity));
    const invert = settings.invertPitch ? -1 : 1;
    return {
      throttle,
      steer,
      pitch: keyboardThrottle * invert,
      yaw: steer,
      roll: (has(AIR_RIGHT) ? 1 : 0) - (has(AIR_LEFT) ? 1 : 0),
      jumpHeld: has(['Space']) || this.padJumpHeld,
      jumpPressed: this.pressed.has('Space') || this.pressed.has('__padJump'),
      boostHeld: has(BOOST) || !!this.padButtons[1],
      driftHeld: has(DRIFT) || !!this.padButtons[2],
      ballCamPressed: false,
    };
  }

  /** Called after a simulation step: edges never survive into the next step. */
  consumeEdges(): void {
    this.pressed.clear();
    this.ballCamEdge = false;
    this.pauseEdge = false;
    this.resetEdge = false;
    this.usingPad = this.usingPad;
  }

  takeBallCamEdge(): boolean {
    const v = this.ballCamEdge;
    this.ballCamEdge = false;
    return v;
  }

  takeResetEdge(): boolean {
    const v = this.resetEdge;
    this.resetEdge = false;
    return v;
  }

  takePauseEdge(): boolean {
    const v = this.pauseEdge;
    this.pauseEdge = false;
    return v;
  }

  get gamepadActive(): boolean {
    return this.usingPad;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleDown);
    window.removeEventListener('keyup', this.handleUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);
  }
}
