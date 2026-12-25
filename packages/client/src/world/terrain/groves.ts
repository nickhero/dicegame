import * as THREE from 'three';
import type { TerritoryField } from '../core/field';
import { noise2 } from '../core/layout';
import { scatter, type Placement } from '../core/sculpt';
import type { Land } from './land';
import { MODELS, shapeOf, type Kind } from './models';
import { objectMaterial } from './objectShader';
import { rngOf } from './random';
import { disturbsDice, FREE } from './sight';

export interface Plant extends Placement {
  kind: Kind;
  variant: number;
}

/** What grows from north to south, and what else is found there. */
const BELTS: readonly (readonly Kind[])[] = [
  ['pine', 'boulder'],
  ['oak', 'boulder'],
  ['oak', 'pine'],
  ['palm', 'boulder'],
];
/** Plants keep this far from the edge of their land. */
const EDGE = 0.34;

/** One small grove on every land that has room for it, off to the side: the only thing that stands there besides the dice. */
export function planGroves(land: Land): Plant[] {
  const { layout } = land,
    { seats, seed, depth } = layout,
    rng = rngOf(seed + 303),
    out: Plant[] = [];
  seats.forEach((s, id) => {
    const warm = ((s.z + depth / 2) / depth) * 2.6 - 0.8 + noise2(s.x * 0.3 + 9, s.z * 0.3, seed) * 2.2,
      belt = BELTS[Math.max(0, Math.min(3, Math.floor(warm)))],
      kind = belt[rng() < 0.75 ? 0 : 1],
      m = MODELS[kind],
      grove: Plant[] = [];
    for (let i = 0; i < 90 && grove.length < 4; i++) {
      const first = grove[0],
        a = rng() * 6.283,
        d = first ? 0.3 + rng() * 0.32 : FREE + rng() * 1.6,
        x = (first ?? s).x + Math.cos(a) * d,
        z = (first ?? s).z + Math.sin(a) * d,
        scale = (grove.length ? 0.38 : 0.46) + rng() * 0.06,
        r = m.r * scale;
      if (
        layout.territoryAt(x, z) !== id ||
        layout.borderAt(x, z) < EDGE + r * 0.6 ||
        layout.coastAt(x, z) < EDGE + r * 0.6
      )
        continue;
      if (disturbsDice(layout, land.heightAt, x, z, r, m.h * scale)) continue;
      if (grove.some((g) => Math.hypot(g.x - x, g.z - z) < r * 1.7)) continue;
      grove.push({
        kind,
        variant: Math.floor(rng() * m.variants),
        x,
        y: land.heightAt(x, z),
        z,
        yaw: rng() * 6.283,
        scale,
        territory: id,
        seed: rng(),
      });
    }
    out.push(...grove);
  });
  return out;
}

export class Groves {
  readonly group = new THREE.Group();
  private readonly material: THREE.ShaderMaterial;
  constructor(land: Land, field: TerritoryField) {
    this.material = objectMaterial(field, {
      displace: 'float here = presence(aTerr); p *= here; p.y *= 1. + hop(aTerr, foot.xz);',
    });
    const kinds = new Map<string, Plant[]>();
    for (const p of planGroves(land)) {
      const key = `${p.kind}${p.variant}`;
      kinds.set(key, [...(kinds.get(key) ?? []), p]);
    }
    for (const list of kinds.values())
      this.group.add(scatter(shapeOf(list[0].kind, list[0].variant).clone(), this.material, list));
  }
  dispose(): void {
    for (const m of this.group.children as THREE.InstancedMesh[]) {
      m.geometry.dispose();
      m.dispose();
    }
    this.material.dispose();
    this.group.removeFromParent();
  }
}
