import { PIPS } from './figures';
import type { Brush } from './paint';

type V = readonly [number, number, number];
const rotX =
  (a: number) =>
  ([x, y, z]: V): V => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
const rotY =
  (a: number) =>
  ([x, y, z]: V): V => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const LAMP: V = [-0.42, 0.74, 0.52];
/** Which number lies on the sides +x -x +y -y +z -z. Opposite sides add up to seven. */
const SIDES = [3, 4, 5, 2, 1, 6];

/**
 * Draws a real die, turned by the two angles, into a square of `size` pixels. `ramp` = eight colours from shade to light.
 * Every pixel sends a ray through the turned cube, so any pose is right and stays pixel art.
 */
export function drawCube(
  b: Brush,
  o: {
    size: number;
    tilt: number;
    turn: number;
    ramp: readonly string[];
    pip: string;
    line: string;
    x?: number;
    y?: number;
    edge?: number;
  },
): void {
  const { size, tilt, turn, ramp } = o,
    half = o.edge ?? size * 0.31,
    back = (v: V) => rotY(-turn)(rotX(-tilt)(v)),
    dir = back([0, 0, -1]),
    lamp = back(LAMP),
    hit: number[] = [];
  const at = (px: number, py: number): number => {
    const p = back([px + 0.5 - size / 2, size / 2 - py - 0.5, size * 2]);
    let near = -1e9,
      far = 1e9,
      axis = 0;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(dir[i]) < 1e-6) {
        if (Math.abs(p[i]) > half) return -1;
        continue;
      }
      const a = (-half * Math.sign(dir[i]) - p[i]) / dir[i],
        c = (half * Math.sign(dir[i]) - p[i]) / dir[i];
      if (a > near) {
        near = a;
        axis = i;
      }
      far = Math.min(far, c);
    }
    if (near > far) return -1;
    const s = -Math.sign(dir[axis]),
      side = axis * 2 + (s > 0 ? 0 : 1),
      q = [0, 1, 2].filter((i) => i !== axis).map((i) => (p[i] + dir[i] * near) / half);
    const light = Math.max(0, s * lamp[axis]),
      edge = Math.max(Math.abs(q[0]), Math.abs(q[1])) > 1 - 1.3 / half;
    if (
      PIPS[SIDES[side]].some(
        ([u, v]) => Math.hypot(q[0] - (u - 1) * 0.52, q[1] - (v - 1) * 0.52) < Math.max(0.17, 0.85 / half),
      )
    )
      return 100;
    return Math.max(1, Math.min(7, Math.round(2 + light * 4.2) + (edge ? 1 : 0)));
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) hit.push(at(x, y));
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : hit[y * size + x]),
    ox = o.x ?? 0,
    oy = o.y ?? 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const v = get(x, y);
      if (v >= 0) b.px(ox + x, oy + y, v === 100 ? o.pip : ramp[v]);
      else if (get(x - 1, y) >= 0 || get(x + 1, y) >= 0 || get(x, y - 1) >= 0 || get(x, y + 1) >= 0)
        b.px(ox + x, oy + y, o.line);
    }
}
