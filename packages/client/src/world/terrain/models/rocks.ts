import * as THREE from 'three';
import { noise2 } from '../../core/layout';
import type { RampName } from '../../core/ramps';
import { Sculpt } from '../../core/sculpt';
import { crag, lumpy, stone } from './shape';

const STONES: readonly RampName[] = ['rock', 'cliff', 'basalt', 'slate'];

export function boulder(v: number): Sculpt {
  const ramp = STONES[v >> 1],
    s = stone(new Sculpt(), ramp, 0.4, 0.32, v + 1);
  stone(s, ramp, 0.22, 0.17, v + 4, [0.24, 0, 0.1], 0.03);
  if (v % 2) stone(s, ramp, 0.16, 0.12, v + 6, [-0.2, 0, 0.14], -0.03);
  return s;
}
/** Pillars of rock leaning on each other. */
export function outcrop(v: number): Sculpt {
  const ramp = STONES[v],
    s = new Sculpt();
  crag(s, ramp, 0.4, 0.72, 6, 3 + v, [-0.08, 0, -0.1]);
  crag(s, ramp, 0.34, 0.5, 6, 5 + v, [0.2, 0, -0.02], 0.02);
  crag(s, ramp, 0.32, 0.34, 6, 8 + v, [-0.24, 0, 0.1], -0.02);
  stone(s, ramp, 0.26, 0.2, 9 + v, [0.08, 0, 0.24]);
  return s;
}
/** Six-sided pillars as lava leaves them. */
export function pillars(v: number): Sculpt {
  const s = new Sculpt(),
    d = 0.15;
  for (let j = -2; j <= 2; j++)
    for (let i = -2; i <= 2; i++) {
      const x = (i + (j & 1) * 0.5) * d,
        z = j * d * 0.87,
        far = Math.hypot(x, z);
      if (far > 0.34) continue;
      const h = Math.max(0.07, (0.66 - far * 1.5) * (0.6 + noise2(i * 3.1 + v * 9, j * 2.7, 4) * 0.8));
      s.cylinder(0.082, 0.082, h, 6, {
        ramp: 'basalt',
        at: [x, h / 2, z],
        bias: ((i * 7 + j * 3 + 20) % 4) * 0.045 - 0.04,
      });
    }
  return s;
}
/** A table mountain: a skirt of rubble, a sheer wall, a flat top, and a needle that broke away from it. */
export function mesa(v: number): Sculpt {
  const s = new Sculpt(),
    turn = v ? -1 : 1;
  s.add(new THREE.CylinderGeometry(0.4, 0.58, 0.2, 11, 1), {
    ramp: 'cliff',
    at: [0, 0.1, 0],
    bias: -0.06,
    bend: lumpy(0.12, 3, 5 + v),
  });
  crag(s, 'cliff', 0.84, 0.72, 8, 13 + v, [0, 0.04, 0], 0.02);
  crag(s, 'cliff', 0.62, 0.92, 7, 17 + v, [-0.1 * turn, 0.04, -0.06], 0.05);
  crag(s, 'cliff', 0.24, 0.62, 6, 4 + v, [0.52 * turn, 0, 0.1], 0.03);
  stone(s, 'cliff', 0.24, 0.18, 3 + v, [0.32 * turn, 0, 0.4], -0.02);
  return stone(s, 'cliff', 0.18, 0.13, 6 + v, [-0.4 * turn, 0, 0.36], -0.02);
}
/** A mountain with a white head. */
export function peak(v: number): Sculpt {
  const s = new Sculpt(),
    ridge =
      (seed: number, amount: number) =>
      (p: THREE.Vector3): void => {
        const a = Math.atan2(p.z, p.x),
          k = 1 + (noise2(Math.cos(a) * 2 + seed, Math.sin(a) * 2 + p.y * 1.3, seed) - 0.5) * amount;
        p.x *= k;
        p.z *= k;
        p.y += (noise2(p.x * 4 + seed, p.z * 4, 3) - 0.5) * 0.12;
      };
  const mount = (x: number, z: number, r: number, h: number, seed: number) => {
    s.add(new THREE.ConeGeometry(r, h, 9, 4), {
      ramp: 'rock',
      at: [x, h / 2 - 0.03, z],
      bend: ridge(seed, 0.8),
      bias: -0.03,
    });
    s.add(new THREE.ConeGeometry(r * 0.58, h * 0.56, 9, 3), {
      ramp: 'snow',
      at: [x, h * 0.745, z],
      bend: ridge(seed, 0.8),
      bias: 0.02,
    });
  };
  mount(-0.1, -0.05, 0.56, 1.42, 3 + v);
  mount(0.36, 0.06, 0.36, 0.84, 6 + v);
  mount(-0.46, 0.14, 0.27, 0.56, 9 + v);
  return s;
}
export const CRATER = { y: 0.72, r: 0.24 };
/** A glow of this strength marks the flanks of a volcano: the shader lets lava run down them. */
const FLANK_GLOW = 0.3;
/** A small fire mountain. The lava in its mouth shines by itself, the rim is broken towards the viewer. */
export function volcano(): Sculpt {
  const s = new Sculpt(),
    slope = (p: THREE.Vector3): void => {
      const t = 0.5 - p.y / 0.84,
        a = Math.atan2(p.z, p.x),
        front = Math.max(0, Math.sin(a)),
        k = (1 - t * (1 - t) * 0.7) * (1 + (noise2(Math.cos(a) * 2 + 9, Math.sin(a) * 2 + p.y * 2, 5) - 0.5) * 0.4);
      p.x *= k;
      p.z *= k;
      if (p.y > 0.4) p.y += (noise2(a * 2, 4, 2) - 0.5) * 0.12 - front * front * 0.13;
    };
  s.add(new THREE.CylinderGeometry(0.29, 0.66, 0.84, 15, 6, true), {
    ramp: 'basalt',
    at: [0, 0.42, 0],
    bias: 0.03,
    glow: FLANK_GLOW,
    bend: slope,
  });
  return s
    .add(new THREE.CylinderGeometry(0.27, 0.12, 0.3, 13, 1, true).scale(-1, 1, 1), {
      ramp: 'basalt',
      at: [0, 0.7, 0],
      bias: -0.1,
    })
    .cylinder(0.23, 0.23, 0.02, 12, { ramp: 'ember', at: [0, 0.68, 0], glow: 1 });
}
/** A needle of rock in the sea with a green head, and the skerries around it. */
export function seaStack(v: number): Sculpt {
  const s = new Sculpt(),
    h = [1.0, 0.62, 0.42][v],
    w = [0.5, 0.58, 0.7][v];
  crag(s, 'cliff', w * 1.15, h * 0.4, 8, 3 + v, [0, -0.12, 0], -0.05);
  crag(s, 'cliff', w * 0.92, h * 0.85, 8, 5 + v, [0.02, 0, 0]);
  s.add(new THREE.IcosahedronGeometry(w * 0.37, 1), {
    ramp: 'grass',
    at: [0.02, h * 0.86, 0],
    scale: [1.1, 0.34, 1.1],
    bias: 0.02,
  });
  stone(s, 'cliff', 0.26, 0.2, 2 + v, [w * 0.7, -0.05, 0.16], -0.04);
  stone(s, 'cliff', 0.18, 0.13, 6 + v, [-w * 0.72, -0.04, 0.2], -0.04);
  return s;
}
/** Rocks the sea washes over. */
export function skerry(v: number): Sculpt {
  const s = stone(new Sculpt(), 'cliff', 0.42, 0.26, v + 2, [0, -0.07, 0], -0.04);
  stone(s, 'cliff', 0.24, 0.17, v + 5, [0.32, -0.06, 0.1], -0.06);
  if (v) stone(s, 'cliff', 0.18, 0.12, v + 7, [-0.28, -0.05, 0.16], -0.06);
  return s;
}
export function standingStones(): Sculpt {
  const s = new Sculpt();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + 0.2,
      h = 0.36 + ((i * 5) % 4) * 0.05;
    if (i === 5) continue;
    s.box(0.12, h, 0.09, {
      ramp: 'rock',
      at: [Math.cos(a) * 0.36, h / 2, Math.sin(a) * 0.36],
      rot: [0.06 * (i % 3) - 0.06, -a + Math.PI / 2, 0.05],
      bias: (i % 3) * 0.04,
      bend: (p) => {
        if (p.y > 0) {
          p.x *= 0.8;
          p.y += p.x * 0.4;
        }
      },
    });
  }
  return s
    .box(0.42, 0.08, 0.11, { ramp: 'rock', at: [0.02, 0.47, -0.36], rot: [0, 0.06, 0.03], bias: 0.05 })
    .box(0.24, 0.07, 0.16, { ramp: 'rock', at: [0, 0.035, 0.02], bias: 0.06 });
}
/** What is left of somebody else's hall. */
export function ruin(v: number): Sculpt {
  const s = new Sculpt(),
    col = (x: number, z: number, h: number) =>
      s
        .cylinder(0.055, 0.06, h, 7, { ramp: 'wall', at: [x, h / 2, z] })
        .box(0.16, 0.05, 0.16, { ramp: 'wall', at: [x, 0.025, z], bias: 0.05 });
  s.box(0.86, 0.05, 0.56, { ramp: 'wall', at: [0, 0.02, 0], bias: -0.05 });
  col(-0.32, -0.18, 0.62);
  col(0, -0.18, 0.62);
  col(0.32, -0.18, 0.4);
  col(-0.32, 0.18, 0.3);
  if (v) col(0.32, 0.18, 0.18);
  s.box(0.5, 0.08, 0.15, { ramp: 'wall', at: [-0.16, 0.66, -0.18], bias: 0.06 });
  return s.cylinder(0.055, 0.055, 0.3, 7, {
    ramp: 'wall',
    at: [0.12, 0.08, 0.14],
    rot: [0, 0.5, Math.PI / 2],
    bias: 0.03,
  });
}
