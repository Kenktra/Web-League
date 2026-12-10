import * as THREE from 'three';
import { ARENA, CAR } from '../game/config';
import { TUNE } from '../game/tuning';
import { arenaClearance, arenaNormal } from '../game/arena';
import type { CarState, Settings } from '../game/types';

const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();
const _smoothLook = new THREE.Vector3();
const _n = new THREE.Vector3();
const _probe = new THREE.Vector3();
const _tmp = new THREE.Vector3();

/**
 * Broadcast chase camera: yaw follows the car, ball-cam turns the frame toward
 * the ball, and everything is exponentially damped so no input snaps the view.
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  mode: 'showroom' | 'chase' | 'goal' | 'orbit' = 'showroom';
  yaw = 0;
  private distance = 11;
  private height = 4.4;
  private freeYaw = 0;
  private trauma = 0;
  time = 0;
  ballCam = true;
  private lookTarget = new THREE.Vector3();
  private shakeEnabled = true;
  /** 0 = car frame, 1 = ball frame; used for a smooth camera blend. */
  private ballCamBlend = 1;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(78, aspect, 0.1, 800);
    this.camera.position.set(0, 6, -14);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  addShake(amount: number): void {
    if (!this.shakeEnabled) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  reset(car: CarState): void {
    this.ballCamBlend = this.ballCam ? 1 : 0;
    this.yaw = Math.atan2(-car.vel.x, -car.vel.z);
    if (car.speed < 2) this.yaw = car.quat ? Math.atan2(0, 1) : 0;
    this.camera.position.set(car.pos.x, car.pos.y + 5, car.pos.z - 12);
    this.lookTarget.copy(car.pos);
  }

  showroom(dt: number, car: CarState, settings: Settings, height = 1.4): void {
    this.time += dt;
    this.mode = 'showroom';
    const t = this.time * 0.18;
    const radius = 8.4;
    this.camera.position.set(
      car.pos.x + Math.sin(t) * radius,
      car.pos.y + 2.4 + Math.sin(this.time * 0.4) * 0.15,
      car.pos.z + Math.cos(t) * radius
    );
    this.lookTarget.set(car.pos.x, car.pos.y + height * 0.55, car.pos.z);
    this.camera.lookAt(this.lookTarget);
    this.camera.fov += (settings.fov * 0.72 - this.camera.fov) * Math.min(1, dt * 3);
    this.camera.updateProjectionMatrix();
  }

  chase(dt: number, car: CarState, ball: THREE.Vector3, settings: Settings, paused = false): void {
    this.time += dt;
    this.mode = 'chase';
    this.shakeEnabled = settings.cameraShake > 0;
    const speed = car.speed;
    const speed01 = Math.min(1, speed / TUNE.maxBoostSpeed);

    // Smoothly blend between the car frame and the ball frame.
    const blendTarget = this.ballCam ? 1 : 0;
    this.ballCamBlend += (blendTarget - this.ballCamBlend) * Math.min(1, dt * 8);
    if (Math.abs(this.ballCamBlend - blendTarget) < 0.002) this.ballCamBlend = blendTarget;
    const blend = this.ballCamBlend;

    // Yaw target: movement direction (fallback: car forward), blended to the ball.
    _tmp.set(0, 0, 1).applyQuaternion(car.quat);
    const carYaw = car.speed > 3 ? Math.atan2(car.vel.x, car.vel.z) : Math.atan2(_tmp.x, _tmp.z);
    let ballYaw = carYaw;
    const dx = ball.x - car.pos.x;
    const dz = ball.z - car.pos.z;
    if (Math.hypot(dx, dz) > 1.5) ballYaw = Math.atan2(dx, dz);
    let toBall = ballYaw - carYaw;
    while (toBall > Math.PI) toBall -= Math.PI * 2;
    while (toBall < -Math.PI) toBall += Math.PI * 2;
    const targetYaw = carYaw + toBall * blend;
    // shortest angular difference
    let diff = targetYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const yawRate = 1 - Math.exp(-(3.2 + speed01 * 2.2 + blend * 4.5) * dt);
    this.yaw += diff * yawRate;

    const targetDist = settings.cameraDistance + blend * 1.2 + speed01 * 1.8;
    const targetHeight = 3.9 + blend * 0.9 + speed01 * 0.5;
    this.distance += (targetDist - this.distance) * Math.min(1, dt * 4);
    this.height += (targetHeight - this.height) * Math.min(1, dt * 4);

    _desired.set(
      car.pos.x - Math.sin(this.yaw) * this.distance,
      car.pos.y + this.height,
      car.pos.z - Math.cos(this.yaw) * this.distance
    );

    // Keep the camera inside the shell (never clip through walls).
    _probe.copy(_desired);
    let clearance = arenaClearance(_probe);
    if (clearance < 1.6) {
      arenaNormal(_probe, _n);
      _desired.addScaledVector(_n, 1.6 - clearance);
    }
    _desired.y = Math.max(0.9, Math.min(ARENA.height - 1.4, _desired.y));

    // Look: ahead of the car in the car frame, toward the ball in the ball frame.
    _tmp.set(0, 0, 1).applyQuaternion(car.quat);
    _look.copy(car.pos).addScaledVector(_tmp, 6.5);
    _look.y += 1;
    _n.copy(car.pos).lerp(ball, 0.62);
    _n.y += 0.6;
    _look.lerp(_n, blend);
    _smoothLook.lerp(_look, Math.min(1, dt * (7 + blend * 5)));

    // smooth position with a spring-ish exponential
    const snappiness = paused ? 3 : 6.2;
    car.pos.equals(car.pos); // keep parameter used
    this.camera.position.lerp(_desired, Math.min(1, dt * snappiness));

    // shake: trauma decays with real time, shake = trauma², summed sines
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const shake = this.trauma * this.trauma * settings.cameraShake;
    const sx = Math.sin(this.time * 31.7) * 0.32 * shake;
    const sy = Math.sin(this.time * 43.1) * 0.24 * shake;
    this.camera.position.x += sx;
    this.camera.position.y += sy;
    const roll = Math.sin(this.time * 27.3) * 0.035 * shake;

    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(_smoothLook);
    this.camera.rotateZ(roll);

    const targetFov = settings.fov + speed01 * 6 + blend * 3 + (car.supersonic ? 4 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3.4);
    this.camera.updateProjectionMatrix();
  }

  goalOrbit(dt: number, ball: THREE.Vector3, focus: THREE.Vector3, team: 'blue' | 'orange'): void {
    this.mode = 'goal';
    this.time += dt;
    // Stand inside the field, in front of the goal that was scored, so the
    // net, the ball and the celebrating car all stay in frame.
    const side = Math.sign(ball.z) || (team === 'blue' ? -1 : 1);
    const sway = Math.sin(this.time * 0.45) * 2.4;
    _desired.set(ball.x * 0.35 + sway, 8.2, side * (ARENA.halfLength - 16));
    const clearance = arenaClearance(_desired);
    if (clearance < 1.5) {
      arenaNormal(_desired, _n);
      _desired.addScaledVector(_n, 1.5 - clearance);
    }
    this.camera.position.lerp(_desired, Math.min(1, dt * 3));
    _smoothLook.lerp(focus, Math.min(1, dt * 4));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(_smoothLook);
    this.camera.fov += (74 - this.camera.fov) * Math.min(1, dt * 2);
    this.camera.updateProjectionMatrix();
  }

  /** Menu camera: slow orbit above the field. */
  menuOrbit(dt: number, center: THREE.Vector3, radius = 34, height = 12, lookOffsetX = 0): void {
    const wasOrbit = this.mode === 'orbit';
    this.mode = 'orbit';
    this.time += dt;
    const a = this.time * 0.09;
    _desired.set(center.x + Math.sin(a) * radius, height + Math.sin(this.time * 0.3) * 0.8, center.z + Math.cos(a) * radius);
    // First frame: snap to the shot instead of flying in from the showroom.
    if (wasOrbit) this.camera.position.lerp(_desired, Math.min(1, dt * 1.5));
    else this.camera.position.copy(_desired);
    _tmp.set(center.x + lookOffsetX, center.y + 0.3, center.z);
    _smoothLook.lerp(_tmp, Math.min(1, dt * 2));
    this.camera.lookAt(_smoothLook);
    if (Math.abs(this.camera.fov - 62) > 0.1) {
      this.camera.fov += (62 - this.camera.fov) * Math.min(1, dt * 2);
      this.camera.updateProjectionMatrix();
    }
  }

  carAnchor(car: CarState, out: THREE.Vector3): THREE.Vector3 {
    return out.set(car.pos.x, car.pos.y + CAR.halfHeight + 0.6, car.pos.z);
  }
}
