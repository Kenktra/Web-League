import { Vector3 } from 'three';
import { ARENA } from './config';

/**
 * The arena is a rounded box (every floor/wall/ceiling seam is a smooth radius)
 * with two goal tunnels cut through the end walls. Collision is analytic:
 * one signed-distance function + its gradient gives us contact points, normals
 * and the exact same shape the stadium mesh is generated from.
 */

const INNER_X = ARENA.halfWidth - ARENA.corner;
const INNER_Y = ARENA.height * 0.5 - ARENA.corner;
const INNER_Z = ARENA.halfLength - ARENA.corner;
const CY = ARENA.height * 0.5;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Negative inside the arena, zero on the shell. */
export function sdfArena(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  // Smooth funnel into the two goal mouths so posts never produce a sharp step.
  // Keep the mouth almost full width so the ball reaches the posts and the
  // bar; only the last 0.7 m rounds off.
  const goalGate =
    (1 - smoothstep(ARENA.goalHalfWidth - 0.7, ARENA.goalHalfWidth, ax)) *
    (1 - smoothstep(ARENA.goalHeight - 0.7, ARENA.goalHeight, y));
  const hz = INNER_Z + ARENA.goalDepth * goalGate;

  const qx = ax - INNER_X;
  const qy = Math.abs(y - CY) - INNER_Y;
  const qz = Math.abs(z) - hz;

  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const oz = Math.max(qz, 0);
  const outside = Math.sqrt(ox * ox + oy * oy + oz * oz);
  const inside = Math.min(Math.max(qx, Math.max(qy, qz)), 0);
  return outside + inside - ARENA.corner;
}

export function sdfPoint(p: Vector3): number {
  return sdfArena(p.x, p.y, p.z);
}

const GRAD_EPS = 0.045;

/**
 * Inward surface normal of the arena (points into the play area).
 * The SDF gradient points outward, so it is negated: a ball resting on the
 * floor gets +Y, a car on the left wall gets +X. This is the convention every
 * collision routine expects.
 */
export function arenaNormal(p: Vector3, out: Vector3): Vector3 {
  const e = GRAD_EPS;
  const dx = sdfArena(p.x + e, p.y, p.z) - sdfArena(p.x - e, p.y, p.z);
  const dy = sdfArena(p.x, p.y + e, p.z) - sdfArena(p.x, p.y - e, p.z);
  const dz = sdfArena(p.x, p.y, p.z + e) - sdfArena(p.x, p.y, p.z - e);
  const len = Math.hypot(dx, dy, dz) || 1;
  return out.set(-dx / len, -dy / len, -dz / len);
}

export function isInsideGoal(p: Vector3): boolean {
  return (
    Math.abs(p.x) < ARENA.goalHalfWidth + 0.4 &&
    p.y < ARENA.goalHeight + 0.4 &&
    Math.abs(p.z) > ARENA.halfLength - 0.6
  );
}

/** True when the ball centre crossed a goal line inside the mouth. */
export function goalScored(ballPos: Vector3, radius: number): 'blue' | 'orange' | null {
  if (Math.abs(ballPos.x) > ARENA.goalHalfWidth - 0.2) return null;
  if (ballPos.y > ARENA.goalHeight - 0.2) return null;
  if (ballPos.z - radius > ARENA.halfLength) return 'blue';
  if (ballPos.z + radius < -ARENA.halfLength) return 'orange';
  return null;
}

/** Debug/utility: distance from a point to the arena shell (positive inside). */
export function arenaClearance(p: Vector3): number {
  return -sdfPoint(p);
}

export const ARENA_INNER = { x: INNER_X, y: INNER_Y, z: INNER_Z } as const;
