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
export function maple(v: number): Sculpt {
  const s = trunk(new Sculpt(), 'wood', 0.42, 0.075, 0.05);
  branch(s, 'wood', 0, 0.24, 0, 0.7, 0, 0.24);
  return crown(
    s,
    v === 1 ? 'birch' : 'maple',
    [
      [0, 0.6, 0, 0.32, -0.02],
      [0.2, 0.52, 0.12, 0.2, -0.06],
      [-0.22, 0.5, 0.1, 0.2, -0.06],
      [0.04, 0.84, 0, 0.24, 0.04],
      [0, 1.0, 0, 0.14, 0.06],
    ],
    11 + v,
  );
}
export function birch(v: number): Sculpt {
  const s = new Sculpt().cylinder(0.022, 0.04, 0.78, 5, {
    ramp: 'bone',
    at: [0.01, 0.39, 0],
    rot: [0, 0, 0.05 - v * 0.1],
    bias: 0.06,
  });
  s.box(0.06, 0.03, 0.06, { ramp: 'ink', at: [0.02, 0.2, 0] }).box(0.055, 0.02, 0.055, {
    ramp: 'ink',
    at: [0.015, 0.34, 0],
  });
  return crown(
    s,
    v ? 'birch' : 'grass',
    [
      [0, 0.62, 0, 0.2, -0.04],
      [0.1, 0.78, 0.04, 0.17],
      [-0.09, 0.84, 0, 0.17],
      [0.02, 1, 0, 0.14, 0.05],
    ],
    21 + v,
    0.09,
    1.25,
  );
}
export function poplar(v: number): Sculpt {
  const s = trunk(new Sculpt(), 'wood', 0.2, 0.045);
  return s.add(new THREE.IcosahedronGeometry(0.17, 2), {
    ramp: 'pine',
    at: [0, 0.62, 0],
    scale: [1, 3.1, 1],
    bias: 0.07,
    sway: 0.08,
    swayFrom: 0.3,
    bend: lumpy(0.2, 3.2, 31 + v),
  });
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
export function cherry(v: number): Sculpt {
  const s = new Sculpt().add(new THREE.CylinderGeometry(0.045, 0.085, 0.46, 6, 3), {
    ramp: 'wood',
    at: [0, 0.23, 0],
    bias: -0.08,
    bend: (p) => {
      p.x += Math.sin((p.y + 0.23) * 6) * (v ? -0.07 : 0.07);
    },
  });
  branch(s, 'wood', 0, 0.36, 0, 1, 0.2, 0.32);
  branch(s, 'wood', 0, 0.36, 0, -1, -0.3, 0.32);
  branch(s, 'wood', 0, 0.34, 0, 0.9, -1.4, 0.26);
  return crown(
    s,
    'cherry',
    [
      [0, 0.7, 0, 0.29, 0.02],
      [0.32, 0.6, 0.05, 0.23],
      [-0.32, 0.62, 0, 0.24],
      [0.08, 0.58, 0.28, 0.21, -0.04],
      [-0.14, 0.6, -0.24, 0.21],
      [0.16, 0.8, -0.08, 0.2, 0.05],
    ],
    41 + v,
    0.05,
    0.72,
  );
}
export function willow(v: number): Sculpt {
  const s = trunk(new Sculpt(), 'wood', 0.42, 0.09, v ? 0.15 : -0.12);
  crown(
    s,
    'oak',
    [
      [0, 0.6, 0, 0.3, 0.06],
      [0.2, 0.55, 0.05, 0.22, 0.04],
      [-0.2, 0.56, 0, 0.22, 0.04],
    ],
    51 + v,
  );
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.283,
      r = 0.33 + (i % 3) * 0.04,
      len = 0.34 + ((i * 7) % 4) * 0.04;
    s.cone(0.08, len, 4, {
      ramp: i % 3 ? 'oak' : 'marsh',
      at: [Math.cos(a) * r, 0.52 - len / 2, Math.sin(a) * r],
      rot: [Math.PI, a, 0],
      bias: (i % 2) * 0.1 - 0.02,
      sway: 0.1,
    });
  }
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
export function cactus(v: number): Sculpt {
  const s = new Sculpt().cylinder(0.055, 0.065, 0.46, 6, { ramp: 'oak', at: [0, 0.23, 0], bias: 0.02 });
  const arm = (x: number, y: number, h: number) =>
    s
      .box(Math.abs(x) + 0.04, 0.06, 0.06, { ramp: 'oak', at: [x / 2, y, 0] })
      .cylinder(0.035, 0.04, h, 5, { ramp: 'oak', at: [x, y + h / 2, 0], bias: 0.05 });
  arm(0.14, 0.2, 0.18);
  if (v) arm(-0.13, 0.27, 0.13);
  return s.ball(0.035, 0, { ramp: 'cherry', at: [0, 0.48, 0], bias: 0.15 });
}
export function deadTree(v: number): Sculpt {
  const s = new Sculpt().cylinder(0.03, 0.075, 0.5, 5, {
    ramp: 'ink',
    at: [0, 0.25, 0],
    rot: [0, 0, v ? 0.12 : -0.1],
    bias: 0.12,
  });
  branch(s, 'ink', 0, 0.3, 0, 0.9, 0.2, 0.3);
  branch(s, 'ink', 0, 0.42, 0, -0.7, 0.5, 0.3);
  branch(s, 'ink', 0, 0.45, 0, 0.35, 1.8, 0.28);
  branch(s, 'ink', 0, 0.36, 0, -1.1, 2.4, 0.22);
  return s;
}
export function bush(v: number): Sculpt {
  const ramp = (['oak', 'maple', 'cherry', 'pine', 'marsh', 'heath'] as const)[v];
  return crown(
    new Sculpt(),
    ramp,
    [
      [0, 0.1, 0, 0.14],
      [0.12, 0.07, 0.04, 0.1, -0.03],
      [-0.11, 0.08, 0.03, 0.11, 0.03],
    ],
    61 + v,
    0.03,
  );
}
export function reeds(v: number): Sculpt {
  const s = new Sculpt();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      r = 0.03 + (i % 4) * 0.035,
      h = 0.2 + ((i * 5 + v * 3) % 5) * 0.035,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    s.cone(0.018, h, 3, {
      ramp: v ? 'thatch' : 'marsh',
      at: [x, h / 2, z],
      rot: [Math.sin(a) * 0.16, a, -Math.cos(a) * 0.16],
      sway: 0.25,
      swayFrom: 0,
      bias: (i % 3) * 0.07,
    });
    if (i % 3 === 0) s.box(0.034, 0.07, 0.034, { ramp: 'wood', at: [x, h, z], sway: 0.25, swayFrom: 0 });
  }
  return s;
}
export function mushrooms(): Sculpt {
  const s = new Sculpt();
  (
    [
      [0, 0, 0.3, 0.14],
      [0.15, 0.06, 0.18, 0.09],
      [-0.12, 0.08, 0.14, 0.07],
    ] as const
  ).forEach(([x, z, h, r]) => {
    s.cylinder(r * 0.28, r * 0.36, h, 6, { ramp: 'bone', at: [x, h / 2, z] }).add(
      new THREE.SphereGeometry(r, 9, 5, 0, 6.284, 0, 1.6),
      { ramp: 'ember', at: [x, h - r * 0.2, z], scale: [1, 0.85, 1], bias: -0.18 },
    );
    for (let i = 0; i < 4; i++)
      s.box(0.03, 0.03, 0.03, {
        ramp: 'bone',
        at: [x + Math.cos(i * 1.6 + 0.5) * r * 0.62, h + r * 0.42, z + Math.sin(i * 1.6 + 0.5) * r * 0.62],
        bias: 0.2,
      });
  });
  return s;
}
