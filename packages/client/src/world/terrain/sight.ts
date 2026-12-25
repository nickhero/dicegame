import type { WorldLayout } from '../core/layout';
import { PITCH, YAW } from '../core/view';

/** Radius around every seat that belongs to the dice. */
export const FREE = 0.8;
/** Half the width of two towers side by side, as the camera sees them, and how far they stand out to the front. */
const DICE_HALF = 0.6;
const DICE_FRONT = 0.3;

/** Position on the ground as the camera sees it: `u` to the right, `w` towards the viewer. */
export const toView = (dx: number, dz: number): { u: number; w: number } => ({
  u: dx * Math.cos(YAW) - dz * Math.sin(YAW),
  w: dx * Math.sin(YAW) + dz * Math.cos(YAW),
});
export type HeightAt = (x: number, z: number) => number;

/**
 * Would a thing of radius `r` and height `h` at this point stand in the free ground of a seat,
 * or stick up in front of its dice?
 */
export function disturbsDice(
  layout: WorldLayout,
  heightAt: HeightAt,
  x: number,
  z: number,
  r: number,
  h: number,
): boolean {
  const y = heightAt(x, z);
  for (const s of layout.seats) {
    const dx = x - s.x,
      dz = z - s.z,
      d = Math.hypot(dx, dz);
    if (d > 5) continue;
    if (d < FREE + r * 0.75) return true;
    const { u, w } = toView(dx, dz);
    if (w <= 0 || Math.abs(u) > DICE_HALF + r * 0.8) continue;
    const top = (y + h - heightAt(s.x, s.z)) * Math.cos(PITCH) - (w - r * 0.35) * Math.sin(PITCH);
    if (top > -DICE_FRONT * Math.sin(PITCH) + 0.04) return true;
  }
  return false;
}
