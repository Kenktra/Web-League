import type { BindAction, CarInput, KeyBinds, Settings } from '../game/types';
import { DEFAULT_BINDS } from '../game/types';

const THROTTLE = ['KeyW', 'ArrowUp'];
const BACK = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const PAUSE = ['Escape', 'KeyP'];

/** Human label for a KeyboardEvent.code, used by the remap UI. */
export function keyLabel(code: string): string {
  if (!code) return '--';
  const map: Record<string, string> = {
    Space: 'SPACE',
    ShiftLeft: 'L SHIFT',
    ShiftRight: 'R SHIFT',
    ControlLeft: 'L CTRL',
    ControlRight: 'R CTRL',
    AltLeft: 'L ALT',
    AltRight: 'R ALT',
    ArrowUp: 'UP',
    ArrowDown: 'DOWN',
    ArrowLeft: 'LEFT',
    ArrowRight: 'RIGHT',
    Escape: 'ESC',
    Tab: 'TAB',
    Enter: 'ENTER',
    Backspace: 'BKSP',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `NUM ${code.slice(6)}`;
  return code.toUpperCase();
}

/**
 * Keyboard + gamepad. Edges (jump, ball cam, reset) are consumed once per
 * simulation step so a held input never retriggers. Bindings, deadzone, stick
 * curve and air sensitivity come from Settings.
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
  private padRoll = 0;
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
    if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow') || e.code === 'ControlLeft') {
      e.preventDefault();
    }
    if (!this.held.has(e.code)) this.pressed.add(e.code);
    this.held.add(e.code);
    if (PAUSE.includes(e.code)) {
      this.pauseEdge = true;
      this.onPause?.();
    }
  };

  private handleUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private handleBlur = (): void => {
    this.held.clear();
    this.pressed.clear();
    this.stickX = 0;
    this.stickY = 0;
    this.padRoll = 0;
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
      this.padRoll = 0;
      this.triggerF = 0;
      this.triggerB = 0;
      this.padJumpHeld = false;
      this.padBallCamHeld = false;
      return;
    }
    const dz = 0.14;
    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    const rx = pad.axes[2] ?? 0;
    this.stickX = Math.abs(ax) < dz ? 0 : ax;
    this.stickY = Math.abs(ay) < dz ? 0 : ay;
    this.padRoll = Math.abs(rx) < dz ? 0 : rx;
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
    const binds: KeyBinds = { ...DEFAULT_BINDS, ...settings.binds };
    const has = (codes: string[]) => codes.some((c) => this.held.has(c));
    const bind = (action: BindAction) => binds[action];
    const curve = Math.max(0.5, Math.min(2, settings.steerCurve ?? 1.2));
    const deadzone = Math.max(0, Math.min(0.4, settings.deadzone ?? 0.12));
    const shape = (v: number): number => {
      const a = Math.abs(v);
      if (a < deadzone) return 0;
      const scaled = (a - deadzone) / (1 - deadzone);
      return Math.sign(v) * Math.pow(scaled, curve);
    };
    const air = Math.max(0.3, Math.min(2, settings.airSensitivity ?? 1));

    const keyboardThrottle = (has(THROTTLE) ? 1 : 0) - (has(BACK) ? 1 : 0);
    const keyboardSteer = (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0);
    const padThrottle = this.triggerF - this.triggerB;
    const throttle = Math.max(-1, Math.min(1, keyboardThrottle + padThrottle));
    const steer = Math.max(-1, Math.min(1, (keyboardSteer + shape(this.stickX)) * settings.sensitivity));
    const invert = settings.invertPitch ? -1 : 1;
    const keyRoll = (has([bind('airRight')]) ? 1 : 0) - (has([bind('airLeft')]) ? 1 : 0);
    const padRoll = shape(this.padRoll);

    // Ball cam and reset are edges read from the bound keys.
    if (this.pressed.has(bind('ballCam'))) this.ballCamEdge = true;
    if (this.pressed.has(bind('reset'))) this.resetEdge = true;
    if (this.pressed.has(bind('jump'))) this.pressed.add('__jumpEdge');

    return {
      throttle,
      steer,
      moveX: Math.max(-1, Math.min(1, keyboardSteer + shape(this.stickX))),
      moveY: Math.max(-1, Math.min(1, keyboardThrottle - shape(this.stickY))),
      pitch: Math.max(-1, Math.min(1, keyboardThrottle - shape(this.stickY))) * air * invert,
      yaw: steer * air,
      roll: Math.max(-1, Math.min(1, keyRoll + padRoll)) * air,
      jumpHeld: has([bind('jump')]) || this.padJumpHeld,
      jumpPressed: this.pressed.has('__jumpEdge') || this.pressed.has('__padJump'),
      boostHeld: has([bind('boost')]) || !!this.padButtons[1],
      driftHeld: has([bind('drift')]) || !!this.padButtons[2],
      ballCamPressed: false,
    };
  }

  /** Called after a simulation step: edges never survive into the next step. */
  consumeEdges(): void {
    this.pressed.clear();
    this.ballCamEdge = false;
    this.pauseEdge = false;
    this.resetEdge = false;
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
