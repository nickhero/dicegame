import type * as THREE from 'three';
import { rampRgb } from '../core/ramps';
import type { Stage } from '../core/stage';

type Rgb = readonly [number, number, number];
const EARTH = rampRgb('sand', 5),
  SHADE = rampRgb('dirt', 5);
const r = () => Math.random() - 0.5;

/** Colour above 1 blooms. */
export const bright = (c: Rgb, k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];

/** Where a sound comes from: -1 at the left edge of the picture, 1 at the right. */
export function panOf(stage: Stage, p: { x: number; z: number }): number {
  const n = stage.rig.now,
    u = (p.x - n.x) * Math.cos(n.yaw) - (p.z - n.z) * Math.sin(n.yaw);
  return Math.max(-1, Math.min(1, (u / (n.height * stage.rig.aspect * 0.5)) * 0.8));
}

/** Dust driven out from under something heavy. */
export function dust(stage: Stage, p: THREE.Vector3, force: number, n = 10): void {
  stage.particles.burst(Math.round(n * force), () => {
    const a = Math.random() * Math.PI * 2,
      v = (0.8 + Math.random() * 1.4) * (0.6 + force * 0.6);
    return {
      x: p.x + Math.cos(a) * 0.3,
      y: p.y + 0.04,
      z: p.z + Math.sin(a) * 0.3,
      vx: Math.cos(a) * v,
      vy: 0.4 + Math.random() * 0.9,
      vz: Math.sin(a) * v,
      life: 0.3 + Math.random() * 0.4,
      size: 3 + Math.floor(Math.random() * 3),
      color: EARTH,
      fade: SHADE,
      alpha: 0.75,
      drag: 3.5,
      wind: 0.3,
    };
  });
}

/** Sparks that fly out from a point in all directions. */
export function sparks(
  stage: Stage,
  p: THREE.Vector3,
  color: Rgb,
  n: number,
  speed: number,
  o: { life?: number; size?: number; gravity?: number; up?: number; fade?: Rgb } = {},
): void {
  stage.particles.burst(n, () => {
    const x = r(),
      y = r(),
      z = r(),
      l = (speed * (0.35 + Math.random() * 0.8)) / (Math.hypot(x, y, z) || 1);
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      vx: x * l,
      vy: y * l + (o.up ?? 0),
      vz: z * l,
      life: (o.life ?? 0.5) * (0.5 + Math.random() * 0.8),
      size: o.size ?? 2,
      color,
      fade: o.fade ?? color,
      gravity: o.gravity ?? 5,
      drag: 1.6,
    };
  });
}
