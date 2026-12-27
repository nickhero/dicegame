import * as THREE from 'three';
import type { Audio, BoardContext, TerritoryView } from '../contract';
import { glowMaterial, rampMaterial } from '../core/material';
import { playerRow } from '../core/ramps';
import { Sculpt } from '../core/sculpt';
import { YAW } from '../core/view';
import { crowdSize } from './slots';
import { panOf, sparks } from './sparks';

export type RelicType = NonNullable<TerritoryView['powerUp']>;
export const RELIC_TYPES: readonly RelicType[] = ['shield', 'charge', 'fortify', 'reinforce'];
export const RELIC_LIGHT: Record<RelicType, readonly [number, number, number]> = {
  shield: [0.4, 0.85, 1.15],
  charge: [1.2, 0.95, 0.3],
  fortify: [1.2, 0.5, 0.25],
  reinforce: [0.5, 1.15, 0.4],
};
const CAPACITY = 12,
  HOVER = 1.05,
  SPAWN = 0.55,
  LEAVE = 0.4;

const slab = (shape: THREE.Shape, depth: number): THREE.BufferGeometry => {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 1,
    curveSegments: 4,
  });
  g.translate(0, 0, -depth / 2);
  return g;
};
const outline = (pts: readonly (readonly [number, number])[], k = 1) =>
  new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * k, y * k)));

const SHIELD = [
  [-0.3, 0.32],
  [0, 0.4],
  [0.3, 0.32],
  [0.3, 0],
  [0.2, -0.24],
  [0, -0.42],
  [-0.2, -0.24],
  [-0.3, 0],
] as const;
const BOLT = [
  [0.1, 0.46],
  [-0.24, 0.02],
  [-0.03, 0.02],
  [-0.13, -0.46],
  [0.25, 0.1],
  [0.04, 0.1],
  [0.24, 0.46],
] as const;

const MODELS: Record<RelicType, () => THREE.BufferGeometry> = {
  shield: () => {
    const s = new Sculpt()
      .add(slab(outline(SHIELD), 0.1), { ramp: 'gold' })
      .add(slab(outline(SHIELD, 0.8), 0.17), { ramp: 'crystal', bias: 0.05 });
    return s
      .box(0.09, 0.56, 0.24, { ramp: 'bone', at: [0, 0.01, 0], bias: 0.1 })
      .box(0.4, 0.09, 0.24, { ramp: 'bone', at: [0, 0.12, 0], bias: 0.1 })
      .build();
  },
  charge: () =>
    new Sculpt()
      .add(slab(outline(BOLT), 0.14), { ramp: 'gold', bias: 0.16 })
      .add(slab(outline(BOLT, 1.2), 0.07), { ramp: 'ember', bias: -0.12 })
      .build(),
  // a war hammer
  fortify: () => {
    const s = new Sculpt()
      .cylinder(0.055, 0.065, 0.78, 6, { ramp: 'wood', at: [0, -0.12, 0], bias: 0.05 })
      .ball(0.1, 0, { ramp: 'gold', at: [0, -0.53, 0], bias: 0.05 })
      .cylinder(0.09, 0.09, 0.08, 6, { ramp: 'gold', at: [0, -0.05, 0] });
    s.box(0.44, 0.3, 0.3, { ramp: 'iron', at: [0, 0.28, 0], bias: 0.08 }).cone(0.09, 0.18, 4, {
      ramp: 'gold',
      at: [0, 0.51, 0],
    });
    for (const x of [-0.27, 0.27]) s.box(0.12, 0.38, 0.38, { ramp: 'ember', at: [x, 0.28, 0], bias: -0.08 });
    return s.box(0.1, 0.33, 0.33, { ramp: 'gold', at: [0, 0.28, 0], bias: 0.05 }).build();
  },
  // a die with a plus on every side; 'owner' is the green of growth here
  reinforce: () => {
    const s = new Sculpt().box(0.5, 0.5, 0.5, { ramp: 'bone', bias: 0.02 });
    for (const r of [
      [0, 0, 0],
      [0, Math.PI / 2, 0],
      [Math.PI / 2, 0, 0],
    ] as [number, number, number][])
      s.box(0.36, 0.13, 0.55, { ramp: 'owner', rot: r }).box(0.13, 0.36, 0.55, { ramp: 'owner', rot: r });
    return s.build();
  },
};

/** Flat things only swing, so their outline can always be read. */
const FLAT: ReadonlySet<RelicType> = new Set(['shield', 'charge']);

interface Relic {
  type: RelicType;
  at: THREE.Vector3;
  /** time since it appeared */ age: number;
  /** time since it was used, -1 = still there */ gone: number;
  quiet: boolean;
}

/** The power-ups lying in the territories: relics that hover beside the towers in their own light. */
export class Relics {
  private readonly meshes = new Map<RelicType, THREE.InstancedMesh>();
  private readonly halo: THREE.InstancedMesh;
  private readonly tint: THREE.InstancedBufferAttribute;
  private readonly here = new Map<number, Relic>();
  private readonly o = new THREE.Object3D();
  private readonly spots: THREE.Vector3[];
  private warm = 2;
  private readonly size: number;

  constructor(
    private readonly ctx: BoardContext,
    private readonly audio: Audio | null,
    /** On the flat board they are signs at the dice (`Tokens`): only their sparks are left here. */
    private readonly flat = false,
  ) {
    this.size = crowdSize(ctx.layout.seats);
    const { stage, layout } = ctx,
      mat = rampMaterial({
        dither: 0.12,
        surface: /* glsl */ `
      s.group = vRow < -.5 ? 13. : 12.; if (vRow < -.5) s.row = ${playerRow(2)}.;
      // lit for itself, so its own glare does not bleach it
      vec3 eye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); float day = uSkyPower * (.72 + .28 * s.N.y) + uSunPower * max(dot(s.N, uSunDir), 0.);
      s.bias += .3 + .3 * max(dot(s.N, eye), 0.) + .16 * s.N.y - day; s.P.y += 60.;`,
      });
    for (const type of RELIC_TYPES) {
      const m = new THREE.InstancedMesh(MODELS[type](), mat, CAPACITY);
      m.frustumCulled = false;
      m.count = 0;
      m.visible = false;
      this.meshes.set(type, stage.add(m));
    }
    const g = new THREE.CylinderGeometry(0.44, 0.44, 0.7, 12, 1, true).toNonIndexed(),
      disc = new THREE.CircleGeometry(0.62, 16).toNonIndexed();
    g.translate(0, 0.38, 0);
    disc.rotateX(-Math.PI / 2);
    disc.translate(0, 0.05, 0);
    const join = (k: string, n: number) =>
        new THREE.Float32BufferAttribute(
          [...(g.getAttribute(k).array as Float32Array), ...(disc.getAttribute(k).array as Float32Array)],
          n,
        ),
      both = new THREE.BufferGeometry();
    both.setAttribute('position', join('position', 3));
    both.setAttribute('normal', join('normal', 3));
    both.setAttribute('uv', join('uv', 2));
    both.setAttribute('aTint', (this.tint = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 16), 4)));
    this.halo = new THREE.InstancedMesh(
      both,
      glowMaterial({
        vertex: 'in vec4 aTint; flat out vec4 vTint;',
        displace: 'vTint = aTint;',
        declarations: 'flat in vec4 vTint;',
        fragment: /* glsl */ `
        float k = min(1., vTint.a);
        if (vN.y > .5) {
          float r = length(vL.xz) / .62, wave = fract(uTime * .55 + vSeed) * .8;
          if (abs(r - .86) < .1) color = vec4(vTint.rgb * 1.05, k); else if (abs(r - wave) < .07) color = vec4(vTint.rgb, k * (1. - wave)); else color = vec4(vTint.rgb * .12, r < .8 ? .42 * k : 0.);
        } else {
          float h = vL.y / .7, streak = step(.66, vnoise(vec2(atan(vL.x, vL.z) * 4., vL.y * 3. - uTime * 2.6)));
          color = vec4(vTint.rgb * 1.1, streak * k * step(h, bayer(gl_FragCoord.xy) + .6) * .8);
        }`,
        additive: false,
      }),
      CAPACITY * 4,
    );
    this.halo.frustumCulled = false;
    this.halo.count = 0;
    this.halo.visible = false;
    stage.glow.add(this.halo);
    this.spots = layout.seats.map((_, id) => this.findSpot(id));
  }

  /** Beside the tower as the camera sees it, on the same ground and away from its border. */
  private findSpot(id: number): THREE.Vector3 {
    const { layout, heightAt } = this.ctx,
      s = layout.seats[id];
    if (this.flat) return new THREE.Vector3(s.x + 0.4, 0, s.z - 0.4);
    let best = -1e9,
      spot = new THREE.Vector3(s.x + 1.1, 0, s.z);
    for (let i = 0; i < 16; i++)
      for (const r of [1.12 * this.size, 1.3 * this.size]) {
        const a = (i / 16) * Math.PI * 2,
          x = s.x + Math.sin(a + YAW) * r,
          z = s.z + Math.cos(a + YAW) * r,
          front = Math.cos(a),
          aside = Math.abs(Math.sin(a));
        const other = layout.seats.reduce((m, q, k) => (k === id ? m : Math.min(m, Math.hypot(q.x - x, q.z - z))), 3);
        const score =
          (layout.territoryAt(x, z) === id ? 1.5 : 0) +
          Math.min(0.6, layout.borderAt(x, z)) +
          Math.min(0.6, layout.coastAt(x, z)) +
          aside * 0.8 +
          front * 0.25 +
          Math.min(1.6, other) * 0.7;
        if (score > best) {
          best = score;
          spot = new THREE.Vector3(x, 0, z);
        }
      }
    spot.y = Math.max(0.3, heightAt(spot.x, spot.z));
    return spot;
  }

  /** The ground below every relic on the board. */
  get places(): THREE.Vector3[] {
    return [...this.here.values()].map((r) => r.at);
  }
  /** Where the relic of a territory hovers. */
  spot(id: number): THREE.Vector3 {
    return this.spots[id].clone().setY(this.spots[id].y + (this.flat ? 0.3 : HOVER));
  }
  /** What lies in a territory, and how far it is there: 0 = just coming or gone, 1 = there. */
  sign(id: number): { type: RelicType; there: number } | null {
    const r = this.here.get(id);
    if (!r) return null;
    return { type: r.type, there: r.gone < 0 ? Math.min(1, r.age / SPAWN) : 1 - r.gone / LEAVE };
  }

  sync(views: readonly TerritoryView[], instant: boolean): void {
    views.forEach((v, id) => {
      const type = v.visible ? v.powerUp : undefined,
        r = this.here.get(id);
      if (r && r.gone < 0 && r.type === type) return;
      if (r && instant) this.here.delete(id);
      else if (r && r.gone < 0) this.consume(id);
      if (type) {
        this.here.set(id, { type, at: this.spots[id], age: instant ? SPAWN : 0, gone: -1, quiet: instant });
        if (!instant) this.audio?.play('power.spawn', { pan: panOf(this.ctx.stage, this.spots[id]) });
      }
    });
  }
  /** The relic burns up. Harmless when there is none. */
  consume(id: number): void {
    const r = this.here.get(id);
    if (!r || r.gone >= 0) return;
    r.gone = 0;
    sparks(this.ctx.stage, this.spot(id), RELIC_LIGHT[r.type], 26, 3.4, { size: 3 });
  }
  has(id: number, type: RelicType): boolean {
    const r = this.here.get(id);
    return !!r && r.gone < 0 && r.type === type;
  }

  update(dt: number, time: number): void {
    const { stage } = this.ctx,
      count = new Map<RelicType, number>();
    let h = 0;
    const { o } = this;
    for (const [id, r] of this.here) {
      r.age += dt;
      if (r.gone >= 0) {
        r.gone += dt;
        if (r.gone > LEAVE) {
          this.here.delete(id);
          continue;
        }
      }
      if (this.flat) {
        if (!r.quiet && r.age > SPAWN) {
          r.quiet = true;
          sparks(stage, this.spot(id), RELIC_LIGHT[r.type], 20, 3, { size: 3 });
          this.ctx.field.pulse(id, 0.6);
        }
        continue;
      }
      const k = Math.min(1, r.age / SPAWN),
        c = RELIC_LIGHT[r.type],
        bob = Math.sin(time * 1.9 + id * 2.1) * 0.07,
        fall = (1 - k * k) * 5,
        out = r.gone < 0 ? 0 : r.gone / LEAVE;
      o.position.set(r.at.x, r.at.y + HOVER + bob + fall + out * 0.7, r.at.z);
      o.rotation.set(
        0,
        (FLAT.has(r.type) ? YAW + Math.sin(time * 1.2 + id) * 0.75 : time * 1.3 + id) + out * out * 14,
        0,
      );
      o.scale.setScalar(1.45 * this.size * (1 - out * out) * (k < 1 ? 0.8 : 1));
      o.updateMatrix();
      const n = count.get(r.type) ?? 0;
      if (n < CAPACITY) {
        this.meshes.get(r.type)!.setMatrixAt(n, o.matrix);
        count.set(r.type, n + 1);
      }
      if (k < 1)
        stage.particles.emit({
          x: o.position.x,
          y: o.position.y,
          z: o.position.z,
          vx: Math.random() - 0.5,
          vy: 2,
          vz: Math.random() - 0.5,
          life: 0.4,
          size: 4,
          color: c,
        });
      else if (!r.quiet) {
        r.quiet = true;
        sparks(stage, o.position, c, 30, 4, { size: 3 });
        this.ctx.field.pulse(id, 0.6);
      }
      if (k >= 1 && r.gone < 0 && Math.random() < dt * 5)
        stage.particles.emit({
          x: r.at.x + (Math.random() - 0.5) * 0.7,
          y: r.at.y + 0.1,
          z: r.at.z + (Math.random() - 0.5) * 0.7,
          vy: 0.5 + Math.random() * 0.5,
          life: 1.3,
          size: 2,
          color: c,
        });
      const lamp = (0.55 + Math.sin(time * 3.3 + id) * 0.1) * (1 + out * 2) * k;
      stage.lamps.push({ x: r.at.x, z: r.at.z, radius: 1.9, r: c[0], g: c[1], b: c[2], power: lamp });
      if (h < CAPACITY * 4) {
        o.position.set(r.at.x, r.at.y, r.at.z);
        o.rotation.set(0, 0, 0);
        o.scale.set(1, 1 + out, 1);
        o.updateMatrix();
        this.halo.setMatrixAt(h, o.matrix);
        this.tint.setXYZW(h++, c[0], c[1], c[2], k * (1 - out) * 0.9 + out * 0.8 * (1 - out));
      }
    }
    if (this.warm > 0 && !this.here.size && !this.flat) {
      this.warm--;
      o.scale.setScalar(0);
      o.updateMatrix();
      this.meshes.get('shield')!.setMatrixAt(0, o.matrix);
      count.set('shield', 1);
      this.halo.setMatrixAt(h++, o.matrix);
    }
    for (const [type, m] of this.meshes) {
      m.count = count.get(type) ?? 0;
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = m.visible;
    }
    this.halo.count = h;
    this.halo.visible = h > 0;
    this.halo.instanceMatrix.needsUpdate = this.tint.needsUpdate = h > 0;
  }
  dispose(): void {
    for (const m of [...this.meshes.values(), this.halo]) {
      m.removeFromParent();
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.dispose();
    }
  }
}
