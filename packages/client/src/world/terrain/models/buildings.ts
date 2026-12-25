import * as THREE from 'three';
import { Sculpt, type PartOptions } from '../../core/sculpt';
import type { RampName } from '../../core/ramps';

/**
 * Houses and strongholds. Fronts look along +z. Roofs and cloth take the colour of the ruler ('owner'), so a
 * conquest repaints them. A glow of 0.8 marks windows: dark glass by day, warm light at night.
 */
export const WINDOW_GLOW = 0.8;

const window_ = (s: Sculpt, x: number, y: number, z: number, w = 0.055, h = 0.075, turn = 0): Sculpt =>
  s.box(w * 1.35, h * 1.3, 0.025, { ramp: 'gold', glow: WINDOW_GLOW, at: [x, y, z], rot: [0, turn, 0], bias: 0.1 });
const door = (s: Sculpt, x: number, z: number, w = 0.075, h = 0.12): Sculpt =>
  s.box(w, h, 0.02, { ramp: 'wood', at: [x, h / 2, z], bias: -0.14 });
/** Corner posts and a beam, dark on light plaster. */
const timber = (s: Sculpt, w: number, h: number, d: number): Sculpt => {
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      s.box(0.035, h, 0.035, { ramp: 'wood', at: [(x * w) / 2, h / 2, (z * d) / 2], bias: -0.08 });
  return s.box(w + 0.02, 0.028, d + 0.02, { ramp: 'wood', at: [0, h * 0.95, 0], bias: -0.08 });
};
/** Teeth on top of a wall that runs around a square or a circle. */
const battlements = (s: Sculpt, r: number, y: number, n: number, round: boolean, ramp: RampName = 'wall'): Sculpt => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      k = round ? 1 : 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    s.box(0.07, 0.08, 0.07, {
      ramp,
      at: [Math.cos(a) * r * k, y + 0.03, Math.sin(a) * r * k],
      rot: [0, round ? -a : 0, 0],
      bias: 0.08,
    });
  }
  return s;
};
const roofTop = (
  s: Sculpt,
  r: number,
  h: number,
  sides: number,
  at: [number, number, number],
  o: Partial<PartOptions> = {},
): Sculpt =>
  s
    .cone(r, h, sides, { ramp: 'owner', at: [at[0], at[1] + h / 2, at[2]], ...o })
    .box(0.025, 0.09, 0.025, { ramp: 'gold', at: [at[0], at[1] + h + 0.03, at[2]], bias: 0.1 });

export function cottage(v: number): Sculpt {
  const s = new Sculpt();
  if (v === 0) {
    s.box(0.36, 0.2, 0.26, { ramp: 'wall', at: [0, 0.1, 0] });
    timber(s, 0.36, 0.2, 0.26);
    s.roof(0.46, 0.22, 0.4, { ramp: 'owner', at: [0, 0.18, 0] });
    s.box(0.07, 0.2, 0.07, { ramp: 'rock', at: [0.12, 0.38, -0.05] });
    door(s, -0.06, 0.135);
    window_(s, 0.09, 0.11, 0.135);
    window_(s, 0.185, 0.11, 0, 0.055, 0.075, Math.PI / 2);
  } else {
    s.box(0.26, 0.3, 0.3, { ramp: 'wall', at: [0, 0.15, 0], bias: 0.03 });
    timber(s, 0.26, 0.3, 0.3);
    s.roof(0.4, 0.26, 0.36, { ramp: 'owner', at: [0, 0.27, 0], rot: [0, Math.PI / 2, 0] });
    s.box(0.2, 0.13, 0.2, { ramp: 'wood', at: [0.2, 0.065, -0.02] });
    s.roof(0.26, 0.09, 0.24, { ramp: 'thatch', at: [0.21, 0.12, -0.02] });
    door(s, 0.02, 0.155);
    window_(s, -0.06, 0.2, 0.155, 0.05, 0.07);
    window_(s, 0.07, 0.2, 0.155, 0.05, 0.07);
  }
  return s;
}

/** The great tower: battlements, a turret with a pointed roof, a gate. */
export function keep(): Sculpt {
  const s = new Sculpt();
  s.box(0.5, 0.62, 0.46, { ramp: 'wall', at: [0, 0.31, 0] })
    .box(0.58, 0.1, 0.54, { ramp: 'rock', at: [0, 0.05, 0], bias: -0.04 })
    .box(0.56, 0.07, 0.52, { ramp: 'wall', at: [0, 0.62, 0], bias: 0.05 });
  battlements(s, 0.25, 0.68, 12, false);
  s.cylinder(0.15, 0.16, 0.98, 8, { ramp: 'wall', at: [-0.2, 0.49, -0.1], bias: 0.02 }).cylinder(0.18, 0.18, 0.07, 8, {
    ramp: 'wall',
    at: [-0.2, 0.96, -0.1],
    bias: 0.07,
  });
  roofTop(s, 0.22, 0.36, 8, [-0.2, 0.98, -0.1]);
  s.cylinder(0.09, 0.1, 0.5, 7, { ramp: 'wall', at: [0.27, 0.25, 0.24], bias: 0.03 });
  roofTop(s, 0.14, 0.24, 7, [0.27, 0.5, 0.24]);
  s.box(0.16, 0.24, 0.03, { ramp: 'ink', at: [0.02, 0.13, 0.235] }).box(0.2, 0.05, 0.05, {
    ramp: 'rock',
    at: [0.02, 0.27, 0.24],
    bias: 0.08,
  });
  s.box(0.13, 0.26, 0.015, { ramp: 'owner', at: [0.02, 0.45, 0.24], bias: 0.05 });
  window_(s, -0.2, 0.78, 0.06, 0.05, 0.09);
  return window_(s, 0.258, 0.4, -0.05, 0.05, 0.09, Math.PI / 2);
}

/** Where the sails of the mill turn, relative to its foot. */
export const HUB: readonly [number, number, number] = [0, 0.66, 0.235];
export function windmill(): Sculpt {
  const s = new Sculpt()
    .cylinder(0.17, 0.26, 0.62, 8, { ramp: 'wall', at: [0, 0.31, 0], bias: 0.05 })
    .cylinder(0.29, 0.31, 0.08, 8, { ramp: 'rock', at: [0, 0.04, 0] })
    .cylinder(0.2, 0.2, 0.04, 8, { ramp: 'wood', at: [0, 0.61, 0] });
  roofTop(s, 0.23, 0.3, 8, [0, 0.62, 0]);
  s.box(0.05, 0.05, 0.16, { ramp: 'wood', at: [0, 0.66, 0.16] });
  door(s, 0, 0.24, 0.09, 0.14);
  window_(s, 0, 0.38, 0.215);
  return window_(s, 0.215, 0.3, 0, 0.05, 0.07, Math.PI / 2);
}
/** Four arms with cloth, around the origin, in the xy plane. */
export function sails(): Sculpt {
  const s = new Sculpt().box(0.07, 0.07, 0.05, { ramp: 'wood', bias: -0.05 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      c = Math.cos(a),
      n = Math.sin(a),
      put = (x: number, y: number): [number, number, number] => [x * c - y * n, x * n + y * c, 0];
    s.box(0.025, 0.46, 0.02, { ramp: 'wood', at: put(0, 0.23), rot: [0, 0, a], bias: -0.08 });
    s.box(0.13, 0.32, 0.012, { ramp: 'bone', at: put(0.07, 0.29), rot: [0, 0, a], bias: 0.04 }).box(0.13, 0.05, 0.014, {
      ramp: 'owner',
      at: put(0.07, 0.43),
      rot: [0, 0, a],
    });
  }
  return s;
}

export function watchtower(): Sculpt {
  const s = new Sculpt();
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      s.box(0.045, 0.66, 0.045, {
        ramp: 'wood',
        at: [x * 0.13, 0.33, z * 0.13],
        rot: [z * 0.1, 0, -x * 0.1],
        bias: -0.03,
      });
  s.box(0.3, 0.03, 0.02, { ramp: 'wood', at: [0, 0.3, 0.15], rot: [0, 0, 0.7] }).box(0.3, 0.03, 0.02, {
    ramp: 'wood',
    at: [0, 0.3, 0.15],
    rot: [0, 0, -0.7],
  });
  s.box(0.36, 0.045, 0.36, { ramp: 'wood', at: [0, 0.64, 0], bias: 0.06 });
  for (const [x, z, w, d] of [
    [0, 0.17, 0.36, 0.02],
    [0, -0.17, 0.36, 0.02],
    [0.17, 0, 0.02, 0.36],
    [-0.17, 0, 0.02, 0.36],
  ] as const)
    s.box(w, 0.09, d, { ramp: 'wood', at: [x, 0.71, z], bias: -0.02 });
  for (const x of [-1, 1])
    for (const z of [-1, 1]) s.box(0.028, 0.22, 0.028, { ramp: 'wood', at: [x * 0.15, 0.78, z * 0.15] });
  roofTop(s, 0.31, 0.26, 4, [0, 0.88, 0], { rot: [0, Math.PI / 4, 0] });
  return s.box(0.07, 0.07, 0.07, { ramp: 'gold', glow: WINDOW_GLOW, at: [0, 0.76, 0] });
}

/** The camp of a warlord: one large tent, two small ones, a fire. */
export function camp(): Sculpt {
  const s = new Sculpt(),
    tent = (x: number, z: number, r: number, h: number) => {
      s.cylinder(r * 0.86, r, h * 0.34, 8, { ramp: 'bone', at: [x, h * 0.17, z], bias: -0.02 });
      s.cone(r * 1.12, h * 0.62, 8, { ramp: 'owner', at: [x, h * 0.62, z] });
      s.cylinder(r * 1.1, r * 1.06, 0.03, 8, { ramp: 'gold', at: [x, h * 0.33, z], bias: 0.04 })
        .box(0.02, 0.16, 0.02, { ramp: 'wood', at: [x, h * 0.96, z] })
        .cone(r * 0.26, h * 0.32, 3, { ramp: 'ink', at: [x, h * 0.16, z + r * 0.86], rot: [-0.12, 0, 0], bias: 0.05 });
    };
  tent(-0.06, -0.06, 0.28, 0.6);
  tent(0.33, 0.12, 0.15, 0.32);
  tent(-0.36, 0.2, 0.14, 0.3);
  return s
    .box(0.09, 0.05, 0.09, { ramp: 'ember', glow: 0.95, at: [0.06, 0.03, 0.32], rot: [0, 0.6, 0] })
    .box(0.16, 0.03, 0.03, { ramp: 'wood', at: [0.06, 0.02, 0.32], bias: -0.1 });
}

/** Two storeys with swung roofs over red posts. */
export function pagoda(): Sculpt {
  const s = new Sculpt().box(0.52, 0.07, 0.48, { ramp: 'rock', at: [0, 0.035, 0], bias: 0.05 }),
    swung = (r: number, h: number, y: number) =>
      s.add(new THREE.ConeGeometry(r, h, 4, 3), {
        ramp: 'owner',
        at: [0, y + h / 2, 0],
        rot: [0, Math.PI / 4, 0],
        bend: (p) => {
          const t = 0.5 - p.y / h;
          p.y += t > 0.9 ? 0.05 : -0.035 * Math.sin(t * 3.14);
        },
      });
  s.box(0.34, 0.22, 0.3, { ramp: 'bone', at: [0, 0.18, 0] });
  for (const x of [-1, 1])
    for (const z of [-1, 1]) s.box(0.04, 0.24, 0.04, { ramp: 'maple', at: [x * 0.19, 0.19, z * 0.17], bias: -0.08 });
  swung(0.42, 0.24, 0.27);
  s.box(0.22, 0.18, 0.2, { ramp: 'bone', at: [0, 0.52, 0], bias: 0.03 });
  swung(0.31, 0.26, 0.58);
  s.box(0.03, 0.14, 0.03, { ramp: 'gold', at: [0, 0.9, 0], bias: 0.1 });
  door(s, 0, 0.155, 0.1, 0.17);
  window_(s, 0, 0.52, 0.105, 0.09, 0.06);
  return window_(s, 0.175, 0.2, 0, 0.09, 0.07, Math.PI / 2);
}

/** A hut on posts over wet ground, with a boardwalk. */
export function stiltHut(): Sculpt {
  const s = new Sculpt();
  for (const x of [-1, 0, 1])
    for (const z of [-1, 1]) s.box(0.04, 0.24, 0.04, { ramp: 'wood', at: [x * 0.19, 0.12, z * 0.15], bias: -0.1 });
  s.box(0.5, 0.04, 0.42, { ramp: 'wood', at: [0, 0.23, 0.03], bias: 0.06 }).box(0.34, 0.2, 0.24, {
    ramp: 'thatch',
    at: [0, 0.34, -0.03],
    bias: -0.14,
  });
  s.roof(0.5, 0.25, 0.44, { ramp: 'owner', at: [0, 0.42, -0.03] });
  s.box(0.12, 0.03, 0.34, { ramp: 'wood', at: [-0.1, 0.12, 0.36], rot: [0.62, 0, 0], bias: 0.03 }).box(
    0.06,
    0.07,
    0.06,
    { ramp: 'gold', glow: WINDOW_GLOW, at: [0.21, 0.37, 0.2] },
  );
  window_(s, 0.09, 0.35, 0.095);
  return door(s, -0.08, 0.1, 0.08, 0.32);
}

/** A steep roof down to the ground, with snow on its ridge. */
export function lodge(): Sculpt {
  const s = new Sculpt().box(0.44, 0.14, 0.34, { ramp: 'wood', at: [0, 0.07, 0] });
  s.roof(0.52, 0.56, 0.54, { ramp: 'owner', at: [0, 0.06, 0], rot: [0, Math.PI / 2, 0] });
  s.roof(0.55, 0.2, 0.21, { ramp: 'snow', at: [0, 0.445, 0], rot: [0, Math.PI / 2, 0] });
  s.roof(0.02, 0.44, 0.4, { ramp: 'wood', at: [0, 0.07, 0.262], rot: [0, Math.PI / 2, 0], bias: 0.06 });
  s.box(0.08, 0.3, 0.08, { ramp: 'rock', at: [0.16, 0.48, -0.14] }).box(0.1, 0.04, 0.1, {
    ramp: 'snow',
    at: [0.16, 0.64, -0.14],
  });
  door(s, 0, 0.28, 0.09, 0.15);
  return window_(s, 0, 0.27, 0.28, 0.07, 0.07);
}

/** A smithy in black stone that never goes out. */
export function forge(): Sculpt {
  const s = new Sculpt()
    .cylinder(0.2, 0.27, 0.6, 6, { ramp: 'basalt', at: [-0.04, 0.3, 0], bias: 0.05 })
    .cylinder(0.24, 0.22, 0.07, 6, { ramp: 'basalt', at: [-0.04, 0.62, 0], bias: 0.12 });
  roofTop(s, 0.28, 0.34, 6, [-0.04, 0.65, 0]);
  s.box(0.28, 0.22, 0.3, { ramp: 'basalt', at: [0.26, 0.11, 0.02] });
  s.roof(0.36, 0.14, 0.38, { ramp: 'owner', at: [0.27, 0.21, 0.02] });
  s.cylinder(0.05, 0.07, 0.42, 6, { ramp: 'basalt', at: [0.32, 0.36, -0.1], bias: 0.06 });
  s.box(0.13, 0.13, 0.02, { ramp: 'ember', glow: 1, at: [0.27, 0.09, 0.175] });
  window_(s, -0.04, 0.42, 0.205, 0.06, 0.1);
  return door(s, -0.04, 0.235, 0.09, 0.15);
}

/** Nave and bell tower. */
export function chapel(): Sculpt {
  const s = new Sculpt().box(0.5, 0.28, 0.3, { ramp: 'wall', at: [0.08, 0.14, 0], bias: 0.02 });
  s.roof(0.58, 0.28, 0.42, { ramp: 'owner', at: [0.08, 0.26, 0] });
  s.box(0.22, 0.68, 0.22, { ramp: 'wall', at: [-0.24, 0.34, 0.02], bias: 0.05 }).box(0.26, 0.05, 0.26, {
    ramp: 'rock',
    at: [-0.24, 0.68, 0.02],
    bias: 0.08,
  });
  roofTop(s, 0.21, 0.42, 4, [-0.24, 0.7, 0.02], { rot: [0, Math.PI / 4, 0] });
  for (const x of [0, 0.15, 0.28]) window_(s, x, 0.16, 0.155, 0.05, 0.11);
  window_(s, -0.24, 0.52, 0.135, 0.06, 0.1);
  return door(s, -0.24, 0.135, 0.1, 0.17);
}
