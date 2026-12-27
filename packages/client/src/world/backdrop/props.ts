import * as THREE from 'three';
import { noise2 } from '../core/layout';
import type { RampName } from '../core/ramps';
import { Sculpt } from '../core/sculpt';

/** Parts of the scenes, made once per scene. The front of a house is +z, one unit is about two storeys. */

type Roof = RampName | 'owner';
const rough =
  (amount: number, f = 6) =>
  (v: THREE.Vector3): void => {
    v.multiplyScalar(1 + (noise2(v.x * f + 3, v.y * f + v.z * f * 0.7, 5) - 0.5) * amount);
  };

export function house(
  roof: Roof,
  { w = 0.8, d = 0.6, h = 0.5, timber = true, walls = 'wall' as RampName } = {},
): THREE.BufferGeometry {
  const s = new Sculpt(),
    z = d / 2 + 0.005;
  s.box(w, h, d, { ramp: walls, at: [0, h / 2, 0] }).box(w + 0.04, 0.1, d + 0.04, { ramp: 'rock', at: [0, 0.05, 0] });
  if (timber)
    for (const x of [-w / 2, w / 2])
      for (const q of [-1, 1]) s.box(0.06, h, 0.06, { ramp: 'wood', at: [x, h / 2, (q * d) / 2] });
  s.roof(w + 0.18, d * 0.75, d + 0.22, { ramp: roof, at: [0, h, 0], bias: 0.04 }).box(0.13, 0.32, 0.13, {
    ramp: 'rock',
    at: [w * 0.26, h + d * 0.55, -0.06],
  });
  s.box(0.15, 0.27, 0.03, { ramp: 'wood', at: [-w * 0.2, 0.17, z], bias: -0.2 });
  s.box(0.15, 0.14, 0.03, { ramp: 'ember', at: [w * 0.2, h * 0.58, z], glow: 0.95 })
    .box(0.03, 0.14, 0.15, { ramp: 'ember', at: [w / 2 + 0.005, h * 0.6, 0], glow: 0.95 })
    .box(0.03, 0.14, 0.15, { ramp: 'ember', at: [-w / 2 - 0.005, h * 0.6, 0], glow: 0.95 });
  if (h > 0.7) s.box(0.14, 0.14, 0.03, { ramp: 'ember', at: [-w * 0.2, h * 0.75, z], glow: 0.95 });
  return s.build();
}

export function roundTower(r: number, h: number, roof: Roof | null, stone: RampName = 'wall'): THREE.BufferGeometry {
  const s = new Sculpt()
    .cylinder(r * 0.94, r * 1.08, h, 9, { ramp: stone, at: [0, h / 2, 0] })
    .cylinder(r * 1.2, r * 1.0, 0.16, 9, { ramp: stone, at: [0, h, 0], bias: 0.05 });
  if (roof)
    s.cone(r * 1.4, r * 2.6, 9, { ramp: roof, at: [0, h + 0.08 + r * 1.3, 0] }).cylinder(0.02, 0.03, 0.35, 4, {
      ramp: 'gold',
      at: [0, h + 0.2 + r * 2.6, 0],
    });
  else
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.box(0.14, 0.18, 0.14, {
        ramp: stone,
        at: [Math.cos(a) * r * 1.06, h + 0.16, Math.sin(a) * r * 1.06],
        rot: [0, -a, 0],
      });
    }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5;
    s.box(0.1, 0.2, 0.06, {
      ramp: 'ember',
      at: [Math.sin(a) * r * 0.99, h * (0.5 + (i % 2) * 0.24), Math.cos(a) * r * 0.99],
      rot: [0, a, 0],
      glow: 1,
    });
  }
  return s.build();
}

/** A keep with four towers, about 3 units wide and 4 high. */
export function castle(): THREE.BufferGeometry {
  const s = new Sculpt(),
    wall = 'wall';
  s.box(2.3, 0.95, 2.3, { ramp: wall, at: [0, 0.47, 0] })
    .box(1.2, 2.1, 1.2, { ramp: wall, at: [-0.1, 1.05, -0.1], bias: 0.03 })
    .cone(1.05, 1.5, 4, { ramp: 'owner', at: [-0.1, 2.85, -0.1], rot: [0, Math.PI / 4, 0] });
  for (let i = -3; i <= 3; i++)
    for (const q of [-1, 1])
      s.box(0.18, 0.18, 0.12, { ramp: wall, at: [i * 0.33, 1.03, q * 1.1] }).box(0.12, 0.18, 0.18, {
        ramp: wall,
        at: [q * 1.1, 1.03, i * 0.33],
      });
  for (const [x, z, h, r] of [
    [-1.1, 1.1, 1.7, 0.32],
    [1.1, 1.1, 1.45, 0.32],
    [1.1, -1.1, 2.3, 0.36],
    [-1.1, -1.1, 2, 0.34],
  ] as const) {
    s.cylinder(r * 0.95, r * 1.08, h, 8, { ramp: wall, at: [x, h / 2, z] })
      .cylinder(r * 1.25, r, 0.18, 8, { ramp: wall, at: [x, h, z], bias: 0.05 })
      .cone(r * 1.42, r * 3, 8, { ramp: 'owner', at: [x, h + 0.09 + r * 1.5, z] });
    s.box(0.1, 0.22, 0.05, { ramp: 'ember', at: [x, h * 0.72, z + r], glow: 1 }).box(0.05, 0.22, 0.1, {
      ramp: 'ember',
      at: [x - r, h * 0.72, z],
      glow: 1,
    });
  }
  s.box(0.5, 0.66, 0.1, { ramp: 'wood', at: [0, 0.33, 1.14], bias: -0.15 }).box(0.66, 0.12, 0.14, {
    ramp: 'rock',
    at: [0, 0.72, 1.14],
  });
  for (const x of [-0.36, 0.16])
    for (const y of [1.35, 1.8])
      s.box(0.14, 0.24, 0.05, { ramp: 'ember', at: [x, y, 0.5], glow: 1 }).box(0.05, 0.24, 0.14, {
        ramp: 'ember',
        at: [-0.7, y, x],
        glow: 1,
      });
  return s.build();
}

export function lighthouse(): THREE.BufferGeometry {
  const s = new Sculpt();
  for (let i = 0; i < 5; i++)
    s.cylinder(0.4 - i * 0.045, 0.445 - i * 0.045, 0.6, 10, {
      ramp: i % 2 ? 'bone' : 'owner',
      at: [0, 0.3 + i * 0.6, 0],
    });
  s.cylinder(0.42, 0.34, 0.12, 10, { ramp: 'iron', at: [0, 3.06, 0] })
    .cylinder(0.2, 0.2, 0.42, 8, { ramp: 'ember', at: [0, 3.33, 0], glow: 1 })
    .cone(0.36, 0.42, 8, { ramp: 'owner', at: [0, 3.75, 0] });
  return s.build();
}

export function windmill(): THREE.BufferGeometry {
  return new Sculpt()
    .cylinder(0.4, 0.62, 1.5, 8, { ramp: 'bone', at: [0, 0.75, 0] })
    .cone(0.52, 0.6, 8, { ramp: 'owner', at: [0, 1.8, 0] })
    .box(0.2, 0.3, 0.05, { ramp: 'wood', at: [0, 0.2, 0.6], bias: -0.2 })
    .box(0.14, 0.16, 0.05, { ramp: 'ember', at: [0, 0.95, 0.51], glow: 1 })
    .cylinder(0.06, 0.06, 0.3, 6, { ramp: 'wood', at: [0, 1.5, 0.52], rot: [Math.PI / 2, 0, 0] })
    .build();
}
export function sailsOfMill(): THREE.BufferGeometry {
  const s = new Sculpt().ball(0.09, 1, { ramp: 'gold' });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      x = Math.cos(a),
      y = Math.sin(a);
    s.box(1.15, 0.05, 0.04, { ramp: 'wood', at: [x * 0.58, y * 0.58, 0], rot: [0, 0, a] }).box(0.8, 0.26, 0.02, {
      ramp: 'bone',
      at: [x * 0.74 - y * 0.13, y * 0.74 + x * 0.13, 0.01],
      rot: [0, 0, a],
    });
  }
  return s.build();
}

export type TreeKind = 'oak' | 'pine' | 'cherry' | 'maple' | 'birch' | 'dead';
export function tree(kind: TreeKind): THREE.BufferGeometry {
  const s = new Sculpt();
  if (kind === 'pine') {
    s.cylinder(0.05, 0.08, 0.4, 5, { ramp: 'wood', at: [0, 0.2, 0] });
    for (let i = 0; i < 4; i++)
      s.cone(0.4 - i * 0.085, 0.5, 7, {
        ramp: 'pine',
        at: [0, 0.5 + i * 0.27, 0],
        rot: [0, i, 0],
        sway: 0.03,
        swayFrom: 0.3,
        bend: rough(0.3, 9),
      });
    return s.build();
  }
  s.cylinder(0.05, 0.1, 0.6, 5, { ramp: 'wood', at: [0, 0.3, 0] });
  if (kind === 'dead') {
    for (let i = 0; i < 6; i++)
      s.cylinder(0.015, 0.045, 0.6, 4, {
        ramp: 'wood',
        at: [Math.cos(i * 2.2) * 0.2, 0.65 + i * 0.09, Math.sin(i * 2.2) * 0.2],
        rot: [Math.sin(i * 2.2) * 0.8, 0, -Math.cos(i * 2.2) * 0.8],
        sway: 0.03,
        swayFrom: 0.5,
      });
    return s.build();
  }
  for (const [x, y, z, r] of [
    [0, 0.95, 0, 0.42],
    [0.3, 0.75, 0.12, 0.28],
    [-0.29, 0.78, -0.02, 0.3],
    [0.04, 0.72, 0.28, 0.27],
    [0, 0.72, -0.28, 0.26],
  ] as const)
    s.ball(r, 1, { ramp: kind, at: [x, y, z], sway: 0.04, swayFrom: 0.3, bend: rough(0.45) });
  return s.build();
}

export const lantern = (h = 0.62): THREE.BufferGeometry =>
  new Sculpt()
    .cylinder(0.022, 0.035, h, 4, { ramp: 'wood', at: [0, h / 2, 0] })
    .box(0.11, 0.14, 0.11, { ramp: 'ember', at: [0, h + 0.05, 0], glow: 1 })
    .cone(0.11, 0.09, 4, { ramp: 'iron', at: [0, h + 0.17, 0], rot: [0, Math.PI / 4, 0] })
    .build();

/** One step of a stair that clings to a wall behind it, and the platform where the stair turns. */
export const stairStep = (): THREE.BufferGeometry =>
  new Sculpt()
    .box(0.34, 0.09, 0.5, { ramp: 'thatch', bias: 0.05 })
    .box(0.34, 0.1, 0.4, { ramp: 'wood', at: [0, -0.09, -0.04] })
    .build();
export const landing = (): THREE.BufferGeometry =>
  new Sculpt()
    .box(1.1, 0.1, 0.72, { ramp: 'thatch' })
    .box(1.0, 0.12, 0.5, { ramp: 'wood', at: [0, -0.1, -0.06] })
    .box(0.09, 0.8, 0.09, { ramp: 'wood', at: [-0.42, -0.45, 0.1], rot: [-0.5, 0, 0] })
    .box(0.09, 0.8, 0.09, { ramp: 'wood', at: [0.42, -0.45, 0.1], rot: [-0.5, 0, 0] })
    .build();

/** Planks on posts along +z, starting at the origin. */
export function pier(length: number, width = 0.7): THREE.BufferGeometry {
  const s = new Sculpt(),
    n = Math.round(length / 0.22);
  for (let i = 0; i < n; i++)
    s.box(width, 0.06, 0.18, {
      ramp: 'wood',
      at: [((i * 37) % 5) * 0.012 - 0.02, 0.36, (i + 0.5) * 0.22],
      bias: ((i * 7) % 3) * 0.05 - 0.02,
    });
  for (let z = 0.3; z < length; z += 1.1)
    for (const x of [-width / 2, width / 2])
      s.cylinder(0.05, 0.055, 0.95, 5, { ramp: 'wood', at: [x, 0.08, z], bias: -0.12 });
  return s.build();
}

/** Hull, mast and yards of a ship that is about 2.4 long and sails towards +x. Its cloth is `shipSails`. */
export function shipHull(): THREE.BufferGeometry {
  const s = new Sculpt(),
    bow = (v: THREE.Vector3): void => {
      const t = Math.max(0, v.x) / 1.1,
        a = Math.max(0, -v.x) / 1.1;
      v.z *= (1 - t * t * 0.92) * (v.y < 0 ? 0.62 : 1) * (1 - a * a * 0.25);
      v.y += t * t * 0.26 + a * a * 0.16;
    };
  s.add(boxCells(2.2, 0.46, 0.72, 8, 2, 2), { ramp: 'wood', at: [0, 0.2, 0], bend: bow })
    .add(boxCells(2.26, 0.09, 0.78, 8, 1, 2), { ramp: 'gold', at: [0, 0.4, 0], bend: bow })
    .add(boxCells(2.0, 0.05, 0.56, 8, 1, 2), { ramp: 'thatch', at: [0, 0.44, 0], bend: bow });
  s.box(0.55, 0.34, 0.6, { ramp: 'wood', at: [-0.86, 0.68, 0], bias: 0.06 })
    .box(0.62, 0.06, 0.68, { ramp: 'owner', at: [-0.86, 0.87, 0] })
    .box(0.03, 0.12, 0.34, { ramp: 'ember', at: [-1.14, 0.68, 0], glow: 1 });
  s.box(0.12, 0.12, 0.03, { ramp: 'ember', at: [-0.86, 0.7, 0.31], glow: 1 });
  s.cylinder(0.035, 0.055, 2.5, 6, { ramp: 'wood', at: [0.12, 1.65, 0] }).cylinder(0.03, 0.03, 0.9, 5, {
    ramp: 'wood',
    at: [1.28, 0.86, 0],
    rot: [0, 0, -1.1],
  });
  s.cylinder(0.026, 0.026, 1.5, 5, { ramp: 'wood', at: [0.16, 2.45, 0], rot: [Math.PI / 2, 0, 0] }).cylinder(
    0.026,
    0.026,
    1.6,
    5,
    { ramp: 'wood', at: [0.16, 1.05, 0], rot: [Math.PI / 2, 0, 0] },
  );
  s.box(0.1, 0.12, 0.1, { ramp: 'ember', at: [-1.1, 1.02, 0], glow: 1 });
  return s.build();
}

/** Tent of a war camp in the colours of its lord. */
export const tent = (): THREE.BufferGeometry =>
  new Sculpt()
    .cone(0.62, 0.62, 8, { ramp: 'owner', at: [0, 0.86, 0] })
    .cylinder(0.56, 0.62, 0.56, 8, { ramp: 'bone', at: [0, 0.28, 0] })
    .cylinder(0.6, 0.62, 0.09, 8, { ramp: 'owner', at: [0, 0.55, 0], bias: -0.1 })
    .box(0.26, 0.42, 0.06, { ramp: 'ember', at: [0, 0.22, 0.57], glow: 0.9 })
    .cylinder(0.02, 0.02, 0.4, 4, { ramp: 'gold', at: [0, 1.3, 0] })
    .build();

export function campfire(): THREE.BufferGeometry {
  const s = new Sculpt();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283;
    s.ball(0.09, 0, { ramp: 'rock', at: [Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3] });
  }
  for (let i = 0; i < 4; i++)
    s.cylinder(0.04, 0.05, 0.42, 5, { ramp: 'wood', at: [0, 0.12, 0], rot: [1.15, i * 1.57, 0] });
  return s.ball(0.13, 0, { ramp: 'ember', at: [0, 0.09, 0], glow: 1 }).build();
}
export const barrel = (): THREE.BufferGeometry =>
  new Sculpt()
    .cylinder(0.12, 0.12, 0.3, 8, { ramp: 'wood', at: [0, 0.15, 0] })
    .cylinder(0.135, 0.135, 0.05, 8, { ramp: 'iron', at: [0, 0.09, 0] })
    .cylinder(0.135, 0.135, 0.05, 8, { ramp: 'iron', at: [0, 0.22, 0] })
    .build();
export const crate = (): THREE.BufferGeometry =>
  new Sculpt()
    .box(0.28, 0.26, 0.28, { ramp: 'thatch', at: [0, 0.13, 0], bias: -0.05 })
    .box(0.3, 0.05, 0.3, { ramp: 'wood', at: [0, 0.24, 0] })
    .build();
export const rock = (ramp: RampName = 'rock'): THREE.BufferGeometry =>
  new Sculpt().ball(0.5, 1, { ramp, at: [0, 0.15, 0], scale: [1, 0.75, 0.9], bend: rough(0.7, 3) }).build();
/** A captain or a townsman, a few pixels high. */
export const figure = (): THREE.BufferGeometry =>
  new Sculpt()
    .cone(0.1, 0.3, 6, { ramp: 'owner', at: [0, 0.15, 0] })
    .ball(0.065, 1, { ramp: 'sand', at: [0, 0.33, 0], bias: 0.1 })
    .build();

const boxCells = (w: number, h: number, d: number, a: number, b: number, c: number): THREE.BufferGeometry =>
  new THREE.BoxGeometry(w, h, d, a, b, c);
