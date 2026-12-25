import * as THREE from 'three';
import type { RampName } from '../core/ramps';
import { Sculpt } from '../core/sculpt';
import type { Stage } from '../core/stage';
import { Copies, chance, propMaterial, type Model } from './model';

/** Things people gather around: the tavern, the table, fires, lantern strings, and the people themselves. */

/** The Broken Die: an inn on the waterfront, about 5 wide and 5 high. The front is +z. */
export function tavern(): THREE.BufferGeometry {
  const s = new Sculpt(),
    lit = (w: number, h: number, x: number, y: number, z: number, side = false): void => {
      s.box(side ? 0.06 : w + 0.12, h + 0.12, side ? w + 0.12 : 0.06, { ramp: 'wood', at: [x, y, z], bias: -0.08 }).box(
        side ? 0.08 : w,
        h,
        side ? w : 0.08,
        { ramp: 'ember', at: [x, y, z], glow: 1 },
      );
      s.box(side ? 0.1 : 0.05, h, side ? 0.05 : 0.1, { ramp: 'wood', at: [x, y, z] }).box(
        side ? 0.1 : w,
        0.05,
        side ? w : 0.1,
        { ramp: 'wood', at: [x, y, z] },
      );
    };
  s.box(4.6, 1.3, 2.8, { ramp: 'rock', at: [0, 0.65, 0], bias: 0.04 }).box(5, 1.35, 3.2, {
    ramp: 'wall',
    at: [0, 1.98, 0.05],
  });
  for (let i = 0; i <= 5; i++) s.box(0.12, 1.35, 0.1, { ramp: 'wood', at: [-2.45 + i * 0.98, 1.98, 1.67], bias: -0.1 });
  for (const y of [1.34, 2.62]) s.box(5.1, 0.13, 3.32, { ramp: 'wood', at: [0, y, 0.05], bias: -0.05 });
  for (let i = 0; i < 5; i++)
    s.box(0.09, 0.95, 0.08, {
      ramp: 'wood',
      at: [-1.96 + i * 0.98, 2.0, 1.68],
      rot: [0, 0, i % 2 ? 0.8 : -0.8],
      bias: -0.1,
    });
  s.roof(5.5, 1.75, 3.9, { ramp: 'slate', at: [0, 2.66, 0.05], bias: 0.05 }).box(5.55, 0.12, 0.16, {
    ramp: 'wood',
    at: [0, 4.4, 0.05],
  });
  // two dormers and a wing
  for (const x of [-1.35, 1.35]) {
    s.box(0.8, 0.8, 1.1, { ramp: 'wall', at: [x, 3.15, 1.15] }).roof(1.3, 0.55, 1.0, {
      ramp: 'slate',
      at: [x, 3.53, 1.15],
      rot: [0, Math.PI / 2, 0],
      bias: 0.08,
    });
    lit(0.42, 0.42, x, 3.2, 1.72);
  }
  s.box(1.9, 1.7, 2.2, { ramp: 'wall', at: [-3.1, 0.85, -0.1], bias: -0.02 }).roof(2.4, 1.1, 2.6, {
    ramp: 'thatch',
    at: [-3.1, 1.7, -0.1],
  });
  lit(0.45, 0.5, -3.3, 0.95, 1.02);
  lit(0.5, 0.5, -4.06, 0.95, -0.1, true);
  for (const x of [-1.7, 1.6]) lit(0.62, 0.62, x, 0.78, 1.42);
  for (const x of [-1.96, -0.98, 0, 0.98, 1.96]) lit(0.44, 0.52, x, 1.98, 1.7);
  lit(0.5, 0.52, -2.52, 1.98, 0.3, true);
  lit(0.5, 0.6, -2.32, 0.78, 0.9, true);
  s.box(0.85, 1.02, 0.12, { ramp: 'wood', at: [0, 0.52, 1.42], bias: -0.15 })
    .box(0.5, 0.75, 0.08, { ramp: 'ember', at: [0, 0.45, 1.47], glow: 0.9 })
    .box(1.7, 0.1, 0.8, { ramp: 'wood', at: [0, 1.22, 1.8], rot: [0.25, 0, 0] });
  s.box(0.55, 2.3, 0.55, { ramp: 'rock', at: [1.9, 3.7, -0.7] }).box(0.66, 0.14, 0.66, {
    ramp: 'rock',
    at: [1.9, 4.86, -0.7],
    bias: 0.08,
  });
  // the sign: a die on its corner
  s.box(0.08, 0.08, 1.05, { ramp: 'wood', at: [2.2, 1.62, 2.1], bias: -0.1 })
    .box(0.03, 0.24, 0.03, { ramp: 'iron', at: [2.2, 1.48, 2.45] })
    .box(0.56, 0.56, 0.56, { ramp: 'gold', at: [2.2, 1.1, 2.45], rot: [0, 0.6, 0], bias: 0.08 });
  for (const q of [-1, 0, 1]) {
    const f = q * 0.15;
    for (const [u, v, d] of [
      [f, f, 0],
      [f, -f, 1],
    ] as const)
      if (q || d) {
        const a = 0.6 + (d * Math.PI) / 2;
        s.box(0.11, 0.11, 0.03, {
          ramp: 'ink',
          at: [2.2 + Math.sin(a) * 0.28 + Math.cos(a) * u, 1.1 + v, 2.45 + Math.cos(a) * 0.28 - Math.sin(a) * u],
          rot: [0, a, 0],
        });
      }
  }
  return s.build();
}

/** Round table with a chart on it; its top is at 0.72. */
export function warTable(): THREE.BufferGeometry {
  const s = new Sculpt()
    .cylinder(1.45, 1.38, 0.13, 14, { ramp: 'wood', at: [0, 0.66, 0], bias: 0.08 })
    .cylinder(1.5, 1.5, 0.05, 14, { ramp: 'gold', at: [0, 0.6, 0], bias: -0.1 })
    .box(1.7, 0.02, 1.25, { ramp: 'bone', at: [0.05, 0.735, 0], rot: [0, 0.3, 0] });
  for (const [x, z, r] of [
    [-0.3, 0.1, 0.32],
    [0.25, -0.15, 0.4],
    [0.1, 0.3, 0.2],
  ] as const)
    s.cylinder(r, r, 0.015, 7, { ramp: 'grass', at: [x, 0.75, z] });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.09;
    s.box(0.2, 0.62, 0.2, {
      ramp: 'wood',
      at: [Math.cos(a) * 0.8, 0.3, Math.sin(a) * 0.8],
      rot: [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2],
    });
  }
  return s.build();
}
export const bench = (): THREE.BufferGeometry =>
  new Sculpt()
    .box(1.2, 0.08, 0.34, { ramp: 'wood', at: [0, 0.36, 0], bias: 0.05 })
    .box(0.1, 0.36, 0.3, { ramp: 'wood', at: [-0.45, 0.18, 0] })
    .box(0.1, 0.36, 0.3, { ramp: 'wood', at: [0.45, 0.18, 0] })
    .build();

/** A lord in cloak and helmet, 1 unit high, looking towards +z. */
export function captain(): THREE.BufferGeometry {
  return new Sculpt()
    .cylinder(0.12, 0.27, 0.62, 8, { ramp: 'owner', at: [0, 0.33, 0] })
    .cylinder(0.2, 0.16, 0.13, 8, { ramp: 'bone', at: [0, 0.64, 0], bias: -0.05 })
    .box(0.17, 0.3, 0.06, { ramp: 'iron', at: [0, 0.45, 0.15], rot: [-0.18, 0, 0], bias: -0.1 })
    .ball(0.13, 1, { ramp: 'sand', at: [0, 0.79, 0.02], bias: 0.08, smooth: true })
    .cylinder(0.06, 0.155, 0.14, 8, { ramp: 'iron', at: [0, 0.9, 0], bias: 0.1 })
    .cone(0.05, 0.24, 5, { ramp: 'owner', at: [0, 1.04, -0.03], bias: 0.15 })
    .box(0.07, 0.07, 0.24, { ramp: 'wood', at: [0.24, 0.48, 0.12] })
    .build();
}

/** People that breathe, turn a little, and now and then throw up their arms (`joy` 0..1 lets them jump). */
export class Crowd {
  readonly copies: Copies;
  constructor(
    private readonly people: readonly {
      x: number;
      y: number;
      z: number;
      yaw: number;
      player: number;
      scale?: number;
    }[],
    private readonly joy = 0,
  ) {
    this.copies = new Copies(captain(), propMaterial(), people.length);
  }
  update(time: number): void {
    this.people.forEach((p, i) => {
      const s = p.scale ?? 1,
        jump = this.joy * Math.max(0, Math.sin(time * (4.2 + (i % 5) * 0.4) + i * 1.9)) * 0.22,
        breath = 1 + Math.sin(time * 1.7 + i) * 0.018;
      this.copies.set(
        i,
        {
          x: p.x,
          y: p.y + jump * s,
          z: p.z,
          yaw: p.yaw + Math.sin(time * 0.4 + i * 2.3) * 0.22,
          roll: Math.sin(time * 0.9 + i) * 0.03,
          scale: [s, s * breath, s],
        },
        p.player,
      );
    });
  }
}

/** Lanterns on a rope between two points; every one in another colour. */
export function lanternString(
  model: Model,
  bead: (color: RampName) => THREE.BufferGeometry,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  sag: number,
): void {
  const from = new THREE.Vector3(...a),
    to = new THREE.Vector3(...b),
    n = Math.round(from.distanceTo(to) / 0.62),
    colors: RampName[] = ['ember', 'gold', 'cherry', 'crystal'];
  for (let i = 1; i < n; i++) {
    const t = i / n,
      p = from.clone().lerp(to, t);
    model.add(bead(colors[i % 4]), { x: p.x, y: p.y - Math.sin(t * Math.PI) * sag, z: p.z, scale: 1 });
  }
}
export const bead = (color: RampName): THREE.BufferGeometry =>
  new Sculpt()
    .box(0.13, 0.16, 0.13, { ramp: color, glow: 0.58 })
    .box(0.16, 0.04, 0.16, { ramp: 'wood', at: [0, 0.1, 0] })
    .cylinder(0.012, 0.012, 0.16, 3, { ramp: 'wood', at: [0, 0.18, 0] })
    .build();

const HOT = [1.6, 1.25, 0.6] as const,
  FLAME = [1.35, 0.62, 0.2] as const,
  COAL = [0.55, 0.12, 0.1] as const;
/** Flames, sparks and smoke of a fire. World coordinates; `size` 1 = a campfire. */
export class Flame {
  private readonly rnd = chance(3);
  private due = 0;
  constructor(
    private readonly stage: Stage,
    private readonly at: { x: number; y: number; z: number },
    private readonly size = 1,
    private readonly smoke: readonly [number, number, number] = [0.34, 0.28, 0.4],
  ) {}
  update(dt: number): void {
    const { stage, at, size, rnd } = this;
    this.due += dt * 46 * Math.min(1.6, size);
    for (; this.due > 1; this.due--) {
      const kind = rnd(),
        dx = (rnd() - 0.5) * 0.36 * size,
        dz = (rnd() - 0.5) * 0.36 * size;
      if (kind < 0.82)
        stage.particles.emit({
          x: at.x + dx,
          y: at.y + rnd() * 0.12,
          z: at.z + dz,
          vx: -dx * 1.1,
          vz: -dz * 1.1,
          vy: (1 + rnd() * 1.1) * size,
          life: 0.32 + rnd() * 0.32,
          size: Math.round(3 + rnd() * 4 * size),
          color: kind < 0.4 ? HOT : FLAME,
          fade: COAL,
          wind: 0.15,
        });
      else if (kind < 0.93)
        stage.particles.emit({
          x: at.x + dx,
          y: at.y + 0.4,
          z: at.z + dz,
          vx: (rnd() - 0.5) * 0.6,
          vz: (rnd() - 0.5) * 0.6,
          vy: 1.4 + rnd() * 1.6,
          life: 1 + rnd() * 1.4,
          size: 1,
          shrink: false,
          color: FLAME,
          fade: COAL,
          wind: 0.5,
          drag: 0.4,
        });
      else
        stage.particles.emit({
          x: at.x + dx,
          y: at.y + 0.9 * size,
          z: at.z + dz,
          vy: 0.7 + rnd() * 0.4,
          life: 2.4 + rnd() * 1.5,
          size: 4 + Math.floor(rnd() * 4),
          color: this.smoke,
          fade: [this.smoke[0] * 0.6, this.smoke[1] * 0.6, this.smoke[2] * 0.8],
          alpha: 0.4,
          wind: 0.5,
          drag: 0.2,
        });
    }
  }
}
