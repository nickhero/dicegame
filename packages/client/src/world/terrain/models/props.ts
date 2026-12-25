import * as THREE from 'three';
import { Sculpt } from '../../core/sculpt';
import type { RampName } from '../../core/ramps';

/** Rows of ripe corn or green crops. */
export function field(v: number): Sculpt {
  const s = new Sculpt(),
    ramp: RampName = (['thatch', 'meadow', 'birch'] as const)[v],
    w = 0.92,
    d = 0.62,
    rows = 6;
  s.box(w + 0.06, 0.03, d + 0.06, { ramp: 'dirt', at: [0, 0.005, 0], bias: -0.04 });
  for (let i = 0; i < rows; i++) {
    const z = ((i + 0.5) / rows - 0.5) * d;
    s.add(new THREE.BoxGeometry(w, 0.12, (d / rows) * 0.72, 10, 1, 1), {
      ramp,
      at: [0, 0.07, z],
      bias: i % 2 ? 0.05 : -0.02,
      sway: 0.12,
      swayFrom: 0.05,
      bend: (p) => {
        if (p.y > 0) p.y += Math.sin(p.x * 23 + i * 2) * 0.018;
      },
    });
  }
  return s;
}
export function haystack(): Sculpt {
  return new Sculpt()
    .cone(0.13, 0.22, 8, { ramp: 'thatch', at: [0, 0.1, 0], bias: 0.02 })
    .cone(0.09, 0.15, 8, { ramp: 'thatch', at: [0.2, 0.07, 0.08] });
}
export function well(): Sculpt {
  const s = new Sculpt()
    .cylinder(0.1, 0.11, 0.12, 8, { ramp: 'rock', at: [0, 0.06, 0], bias: 0.05 })
    .cylinder(0.07, 0.07, 0.01, 8, { ramp: 'water', at: [0, 0.125, 0], bias: -0.1 });
  for (const x of [-1, 1]) s.box(0.025, 0.28, 0.025, { ramp: 'wood', at: [x * 0.09, 0.14, 0] });
  s.roof(0.28, 0.1, 0.2, { ramp: 'owner', at: [0, 0.27, 0] });
  return s;
}
/** Planks on posts, running out to sea along +z. */
export function jetty(): Sculpt {
  const s = new Sculpt(),
    len = 1.15;
  for (let i = 0; i < 9; i++)
    s.box(0.24, 0.03, 0.1, { ramp: 'wood', at: [0, 0.13, 0.06 + (i / 9) * len], bias: 0.05 + ((i * 5) % 3) * 0.04 });
  for (let i = 0; i < 4; i++)
    for (const x of [-1, 1])
      s.box(0.04, 0.4, 0.04, { ramp: 'wood', at: [x * 0.13, 0.04, 0.1 + i * 0.33], bias: -0.08 });
  s.box(0.24, 0.12, 0.16, { ramp: 'wood', at: [0.02, 0.2, 0.3], bias: -0.02 }).cylinder(0.05, 0.05, 0.12, 7, {
    ramp: 'wood',
    at: [-0.05, 0.2, 0.56],
    bias: 0.06,
  });
  return s
    .box(0.03, 0.34, 0.03, { ramp: 'wood', at: [0.13, 0.3, len], bias: -0.08 })
    .box(0.06, 0.07, 0.06, { ramp: 'gold', glow: 0.8, at: [0.13, 0.46, len] });
}
/** A small boat; its sail shows the ruler of the harbour. */
export function boat(v: number): Sculpt {
  const s = new Sculpt(),
    hull = (p: THREE.Vector3): void => {
      const t = p.x / 0.5;
      p.z *= 1 - t * t * 0.85;
      if (p.y < 0) {
        p.z *= 0.55;
        p.x *= 0.82;
      } else p.y += t * t * 0.07;
    };
  s.add(new THREE.BoxGeometry(0.62, 0.13, 0.24, 6, 1, 1), {
    ramp: 'wood',
    at: [0, 0.06, 0],
    bend: hull,
    bias: -0.02,
  }).add(new THREE.BoxGeometry(0.5, 0.02, 0.15, 6, 1, 1), { ramp: 'wood', at: [0, 0.135, 0], bend: hull, bias: 0.12 });
  if (v === 0) {
    s.cylinder(0.014, 0.018, 0.66, 5, { ramp: 'wood', at: [0.02, 0.44, 0], bias: -0.06 });
    const belly = (p: THREE.Vector3): void => {
      p.z += 0.09 * Math.cos(p.x * 6) * Math.cos(p.y * 4);
      p.x *= 1 - (p.y + 0.21) * 0.6;
    };
    s.add(new THREE.BoxGeometry(0.42, 0.44, 0.015, 4, 3, 1), {
      ramp: 'bone',
      at: [0.02, 0.5, 0.03],
      rot: [0, 0.35, 0],
      bias: 0.02,
      sway: 0.04,
      swayFrom: 0.2,
      bend: belly,
    });
    s.add(new THREE.BoxGeometry(0.42, 0.13, 0.03, 4, 1, 1), {
      ramp: 'owner',
      at: [0.02, 0.48, 0.03],
      rot: [0, 0.35, 0],
      sway: 0.04,
      swayFrom: 0.2,
      bend: belly,
    });
  } else
    s.box(0.05, 0.02, 0.34, { ramp: 'wood', at: [0.06, 0.16, 0], rot: [0.3, 0.3, 0], bias: 0.1 }).box(0.1, 0.07, 0.1, {
      ramp: 'thatch',
      at: [-0.14, 0.17, 0],
    });
  return s;
}
/** Two posts and two beams before the pagoda. */
export function gate(): Sculpt {
  const s = new Sculpt();
  for (const x of [-1, 1]) s.cylinder(0.028, 0.034, 0.46, 6, { ramp: 'maple', at: [x * 0.17, 0.23, 0], bias: -0.05 });
  return s
    .box(0.54, 0.05, 0.07, {
      ramp: 'maple',
      at: [0, 0.47, 0],
      bias: 0,
      bend: (p) => {
        p.y += p.x * p.x * 0.5;
      },
    })
    .box(0.4, 0.03, 0.04, { ramp: 'maple', at: [0, 0.37, 0], bias: -0.06 });
}
/** The pole of a standard; its cloth hangs from the beam at the height of `BEAM`. */
export function pole(): Sculpt {
  const s = new Sculpt()
    .cylinder(0.022, 0.03, 1.32, 6, { ramp: 'wood', at: [0, 0.66, 0], bias: -0.04 })
    .box(0.6, 0.035, 0.035, { ramp: 'wood', at: [0, 1.25, 0.02], bias: 0.02 });
  for (const x of [-0.31, 0.31]) s.ball(0.035, 0, { ramp: 'gold', at: [x, 1.25, 0.02], bias: 0.1 });
  return s
    .add(new THREE.OctahedronGeometry(0.06), { ramp: 'gold', at: [0, 1.37, 0], scale: [1, 1.5, 1], bias: 0.12 })
    .cylinder(0.07, 0.09, 0.05, 7, { ramp: 'rock', at: [0, 0.025, 0] });
}
/** A small bridge along x, bent like a cat's back. */
export function bridge(): Sculpt {
  const s = new Sculpt(),
    arch = (x: number) => 0.1 - x * x * 0.7;
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.085;
    s.box(0.075, 0.03, 0.26, { ramp: 'wood', at: [x, arch(x), 0], rot: [0, 0, -x * 1.3], bias: 0.08 + (i % 2) * 0.05 });
  }
  for (const z of [-0.13, 0.13])
    for (const x of [-0.26, 0, 0.26]) {
      s.box(0.03, 0.15, 0.03, { ramp: 'wood', at: [x, arch(x) + 0.07, z], bias: -0.04 });
      if (x < 0.2)
        s.box(0.27, 0.025, 0.025, {
          ramp: 'wood',
          at: [x + 0.13, arch(x + 0.13) + 0.13, z],
          rot: [0, 0, -(x + 0.13) * 1.3],
          bias: 0.02,
        });
    }
  return s;
}
