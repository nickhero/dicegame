import * as THREE from 'three';
import { noise2 } from '../../core/layout';
import type { RampName } from '../../core/ramps';
import { Sculpt } from '../../core/sculpt';
import { lumpy } from './shape';

type Lump = readonly [x: number, y: number, z: number, r: number, bias?: number];

function crown(s: Sculpt, ramp: RampName, lumps: readonly Lump[], seed: number, sway = 0.05, flat = 1): Sculpt {
  lumps.forEach(([x, y, z, r, bias = 0], i) =>
    s.add(new THREE.IcosahedronGeometry(r, 1), {
      ramp,
      smooth: false,
      at: [x, y, z],
      rot: [i, i * 2 + seed, 0],
      scale: [1, flat, 1],
      bias,
      sway,
      swayFrom: 0.25,
      bend: lumpy(0.16, 2.6, seed + i * 7),
    }),
  );
  return s;
}
const trunk = (s: Sculpt, ramp: RampName, h: number, r: number, lean = 0): Sculpt =>
  s.cylinder(r * 0.6, r, h, 6, { ramp, at: [lean * 0.5, h / 2, 0], rot: [0, 0, -lean], bias: -0.04 });
const branch = (
  s: Sculpt,
  ramp: RampName,
  x: number,
  y: number,
  z: number,
  tilt: number,
  turn: number,
  len: number,
  r = 0.028,
): Sculpt =>
  s.add(new THREE.CylinderGeometry(r * 0.5, r, len, 5).translate(0, len / 2, 0), {
    ramp,
    at: [x, y, z],
    rot: [0, turn, tilt],
  });

export function oak(v: number): Sculpt {
  const s = trunk(new Sculpt(), 'wood', 0.46, 0.085, v ? 0.12 : -0.06);
  branch(s, 'wood', 0, 0.26, 0, 0.8, 0.3, 0.26);
  branch(s, 'wood', 0, 0.3, 0, -0.85, 0, 0.24);
  const lumps: Lump[] = v
    ? [
        [0, 0.72, -0.04, 0.33],
        [0.27, 0.6, 0.04, 0.24, -0.03],
        [-0.26, 0.55, 0.06, 0.23, -0.05],
        [0.05, 0.52, 0.24, 0.2, -0.06],
        [0.08, 0.93, 0, 0.21, 0.04],
      ]
    : [
        [0, 0.68, 0, 0.32],
        [0.24, 0.54, 0.1, 0.22, -0.05],
        [-0.28, 0.62, 0, 0.25, -0.02],
        [-0.06, 0.5, 0.22, 0.2, -0.07],
        [-0.1, 0.88, 0.02, 0.24, 0.04],
        [0.14, 0.8, -0.1, 0.2, 0.02],
      ];
  return crown(s, 'oak', lumps, 3 + v);
}
/** Storeys of branches with a ragged hem; with snow the storeys wear caps. */
export function pine(v: number): Sculpt {
  const snow = v >= 2,
    tall = v % 2 ? 1.18 : 1,
    s = trunk(new Sculpt(), 'wood', 0.25, 0.055);
  const hem =
    (seed: number) =>
    (p: THREE.Vector3): void => {
      if (p.y > 0) return;
      const a = Math.round((Math.atan2(p.z, p.x) / Math.PI) * 5);
      const k = a % 2 ? 1.1 : 0.8;
      p.x *= k;
      p.z *= k;
      p.y += a % 2 ? -0.035 : 0.045;
      p.y += (noise2(a, seed) - 0.5) * 0.03;
    };
  (
    [
      [0.31, 0.38, 0.33, -0.06],
      [0.25, 0.36, 0.55, -0.02],
      [0.19, 0.34, 0.76, 0.02],
      [0.115, 0.28, 0.97, 0.06],
    ] as const
  ).forEach(([r, h, y, bias], i) => {
    s.cone(r, h, 10, {
      ramp: 'pine',
      at: [0, y * tall, 0],
      rot: [0, i * 1.3, 0],
      bias,
      sway: 0.05,
      swayFrom: 0.25,
      bend: hem(i),
    });
    if (snow)
      s.cone(r * 0.8, h * 0.72, 10, {
        ramp: 'snow',
        at: [0, y * tall + 0.075, 0],
        rot: [0, i * 1.3 + 0.3, 0],
        sway: 0.05,
        swayFrom: 0.25,
        bend: hem(i + 5),
      });
  });
  return s;
}
export function palm(v: number): Sculpt {
  const s = new Sculpt(),
    lean = v ? -0.28 : 0.24;
  s.add(new THREE.CylinderGeometry(0.035, 0.06, 0.78, 6, 4), {
    ramp: 'cliff',
    at: [0, 0.39, 0],
    bend: (p) => {
      const t = p.y / 0.78 + 0.5;
      p.x += lean * t * t;
    },
  });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283;
    s.add(new THREE.ConeGeometry(0.075, 0.42, 4, 3).rotateZ(-Math.PI / 2).translate(0.2, 0, 0), {
      ramp: 'oak',
      at: [lean, 0.78, 0],
      rot: [0, a, 0],
      bias: 0.05 + (i % 2) * 0.05,
      sway: 0.09,
      bend: (p) => {
        p.z *= 0.9;
        p.y = p.y * 0.35 + 0.05 - (p.x - 0.12) ** 2 * 1.6;
      },
    });
  }
  return s.ball(0.045, 0, { ramp: 'dirt', at: [lean + 0.04, 0.74, 0.05] });
}
