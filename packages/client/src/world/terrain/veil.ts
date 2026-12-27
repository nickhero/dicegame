import * as THREE from 'three';
import type { TerritoryView } from '../contract';
import type { WorldLayout } from '../core/layout';
import type { TerritoryField } from '../core/field';
import { rampRow } from '../core/ramps';
import { scatter, type Placement } from '../core/sculpt';
import { lumpy } from './models/shape';
import { objectMaterial } from './objectShader';
import { lerp, rngOf } from './random';
import type { HeightAt } from './sight';

/** Two layers: a dense one that hides the ground and a few great clouds that ride on it. */
const LAYERS = [
  { step: 0.56, size: 0.78, y: 0, keep: 1, room: 0.2 },
  { step: 1.1, size: 1.3, y: 0.1, keep: 0.8, room: 0.62 },
] as const;

/** Where the clouds over the hidden lands lie: loose grids that fill every territory. */
function planClouds(layout: WorldLayout, heightAt: HeightAt): Placement[] {
  const rng = rngOf(layout.seed + 77),
    out: Placement[] = [];
  for (const { step, size, y, keep, room: least } of LAYERS)
    for (let z = -layout.depth / 2; z < layout.depth / 2; z += step)
      for (let x = -layout.width / 2; x < layout.width / 2; x += step) {
        const px = x + (rng() - 0.5) * step * 0.8,
          pz = z + (rng() - 0.5) * step * 0.8,
          large = rng(),
          seed = rng(),
          territory = layout.territoryAt(px, pz);
        if (territory < 0 || rng() > keep) continue;
        // they lie on their own land like foam in a cup and leave its edge free
        const room = Math.min(layout.borderAt(px, pz), layout.coastAt(px, pz));
        if (room < least) continue;
        const r = size * lerp(0.45, 1, Math.min(1, room / 0.7)) * (0.8 + large * 0.4);
        out.push({
          x: px,
          y: heightAt(px, pz) + y + seed * 0.08,
          z: pz,
          yaw: large * 6.283,
          scale: [r * 1.2, r * 0.5, r],
          territory,
          seed,
        });
      }
  return out;
}

/**
 * Fog of war: a low blanket of slowly turning grey clouds over every hidden land. It tears open from the middle when
 * the land comes into view and closes again when it is lost.
 */
export class Veil {
  readonly mesh: THREE.InstancedMesh;
  private wait = 0;

  constructor(layout: WorldLayout, heightAt: HeightAt, field: TerritoryField) {
    const puff = new THREE.IcosahedronGeometry(0.62, 3),
      v = new THREE.Vector3(),
      swell = lumpy(0.2, 2.4, 5),
      pos = puff.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      swell(v);
      if (v.y < -0.2) v.y = -0.2 + (v.y + 0.2) * 0.3;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    const mat = objectMaterial(field, {
      displace: /* glsl */ `
        float veiled = standing(aTerr, 2).x, grown = smoothstep(aSeed * .55, aSeed * .55 + .45, veiled);
        float t = uTime * (.22 + aSeed * .16) + aSeed * 40.; n = normalize(position);
        p *= grown * (1. + .09 * sin(t * 1.7)); p.x += sin(t) * .16; p.z += cos(t * .8) * .13; p.y += sin(t * 1.3) * .06 + (1. - grown) * .7;`,
      surface: /* glsl */ `
        float a = vnoise(s.P.xz * 3.6 + s.P.y * 2.4 + uTime * .08), b = vnoise(s.P.zy * 4.4 - uTime * .06);
        s.N = normalize(s.N * .7 + vec3(a - .5, 1.1 + b, .5 - a) * .6); s.row = ${rampRow('slate')}.; s.bias = -.22 - .1 * uNight + (a - .5) * .16; s.P.y += 4.; s.glow = 0.; s.line = .12; s.group = 4.;`,
    });
    this.mesh = scatter(puff, mat, planClouds(layout, heightAt));
    this.mesh.visible = false;
  }
  sync(views: readonly TerritoryView[]): void {
    if (views.some((v) => !v.visible)) {
      this.mesh.visible = true;
      this.wait = Infinity;
    } else if (this.wait === Infinity) this.wait = 4;
  }
  update(dt: number): void {
    if (this.mesh.visible && this.wait !== Infinity && (this.wait -= dt) <= 0) this.mesh.visible = false;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
}
