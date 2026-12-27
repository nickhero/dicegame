import * as THREE from 'three';
import { noise2 } from '../../core/layout';
import type { Sculpt } from '../../core/sculpt';
import type { RampName } from '../../core/ramps';

/** Pushes vertices in and out, so that round things look grown and stones look broken. */
export const lumpy =
  (amount: number, freq: number, seed: number) =>
  (v: THREE.Vector3): void => {
    const l = v.length() || 1,
      x = (v.x / l) * freq + seed * 3.7,
      y = (v.y / l) * freq + seed,
      z = (v.z / l) * freq;
    v.multiplyScalar(1 + (noise2(x + z * 0.7, y + z * 1.3, seed) - 0.5) * 2 * amount);
  };

/** A broken stone standing on the ground: wide `w`, high `h`. */
export function stone(
  s: Sculpt,
  ramp: RampName,
  w: number,
  h: number,
  seed: number,
  at: [number, number, number] = [0, 0, 0],
  bias = 0,
): Sculpt {
  const rough = lumpy(0.34, 1.7, seed);
  return s.add(new THREE.IcosahedronGeometry(0.5, 1), {
    ramp,
    bias,
    at: [at[0], at[1] + h * 0.36, at[2]],
    rot: [0, seed * 2.4, 0],
    scale: [w, h, w * (0.8 + (seed % 3) * 0.12)],
    bend: (v) => {
      rough(v);
      if (v.y > 0.34) v.y = 0.34 + (v.y - 0.34) * 0.3;
      if (v.y < -0.36) v.y = -0.36;
    },
  });
}
