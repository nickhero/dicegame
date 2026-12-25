import * as THREE from 'three';
import type { TerritoryField } from '../core/field';
import { shapeOf } from './models';
import type { House, Plan } from './plan';
import type { Thing } from './planner';
import { objectMaterial } from './objectShader';
import { clamp } from './random';
import { FACING } from './sight';

const FLOATS = ['aRamp', 'aBias', 'aGlow', 'aSway'] as const;

/** Many different things in one mesh, so all plants, rocks and strongholds cost one draw call. A seed above 1 floats on the water. */
function mergeThings(
  list: readonly {
    geometry: THREE.BufferGeometry;
    x: number;
    y: number;
    z: number;
    yaw: number;
    scale: number;
    territory: number;
    seed: number;
  }[],
): THREE.BufferGeometry {
  const total = list.reduce((n, t) => n + t.geometry.getAttribute('position').count, 0);
  const pos = new Float32Array(total * 3),
    nrm = new Float32Array(total * 3),
    base = new Float32Array(total * 3),
    terr = new Float32Array(total),
    seed = new Float32Array(total);
  const rest = FLOATS.map(() => new Float32Array(total));
  let at = 0;
  for (const t of list) {
    const p = t.geometry.getAttribute('position').array,
      n = t.geometry.getAttribute('normal').array,
      count = p.length / 3,
      c = Math.cos(t.yaw),
      s = Math.sin(t.yaw),
      o = at * 3;
    for (let i = 0; i < p.length; i += 3) {
      pos[o + i] = t.x + (p[i] * c + p[i + 2] * s) * t.scale;
      pos[o + i + 1] = t.y + p[i + 1] * t.scale;
      pos[o + i + 2] = t.z + (p[i + 2] * c - p[i] * s) * t.scale;
      nrm[o + i] = n[i] * c + n[i + 2] * s;
      nrm[o + i + 1] = n[i + 1];
      nrm[o + i + 2] = n[i + 2] * c - n[i] * s;
      base[o + i] = t.x;
      base[o + i + 1] = t.y;
      base[o + i + 2] = t.z;
    }
    FLOATS.forEach((k, q) => rest[q].set(t.geometry.getAttribute(k).array, at));
    terr.fill(t.territory, at, at + count);
    seed.fill(t.seed, at, at + count);
    at += count;
  }
  const g = new THREE.BufferGeometry(),
    set = (k: string, a: Float32Array, n: number) => g.setAttribute(k, new THREE.BufferAttribute(a, n));
  set('position', pos, 3);
  set('normal', nrm, 3);
  set('aBase', base, 3);
  set('aTerr', terr, 1);
  set('aSeed', seed, 1);
  FLOATS.forEach((k, q) => set(k, rest[q], 1));
  return g;
}

const STAND = /* glsl */ `
  float here = presence(aTerr); p.y = aBase.y + (p.y - aBase.y) * here * (1. + hop(aTerr, aBase.xz)); p.xz = mix(aBase.xz, p.xz, here);
  if (aSeed > 1.) { float roll = sin(uTime * 1.4 + aSeed * 40.); p.y += .02 + roll * .022 + (p.x - aBase.x) * cos(uTime * 1.1 + aSeed * 23.) * .07; p.x += (p.y - aBase.y) * roll * .06; }`;

export function buildThings({ things, harbours, standards }: Plan, field: TerritoryField): THREE.Mesh {
  const all: Parameters<typeof mergeThings>[0][number][] = things.map((t: Thing) => ({
    ...t,
    geometry: shapeOf(t.kind, t.variant),
  }));
  for (const s of standards) all.push({ ...s, yaw: FACING, scale: 1, seed: 0.5, geometry: shapeOf('pole', 0) });
  for (const h of harbours) {
    all.push({ ...h, y: 0, scale: 1, seed: 0.5, geometry: shapeOf('jetty', 0) });
    h.boats.forEach((b, i) =>
      all.push({
        ...b,
        y: 0,
        scale: 1,
        territory: h.territory,
        seed: 1.1 + ((((h.x * 7 + i * 3.3) % 1) + 1) % 1) * 0.8,
        geometry: shapeOf('boat', b.variant),
      }),
    );
  }
  const mesh = new THREE.Mesh(
    mergeThings(all),
    objectMaterial(field, { vertex: 'in vec3 aBase;', foot: 'vFoot = aBase;', displace: STAND }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

/** Cottages: the more dice a garrison has, the larger its village. They rise and sink one after the other. */
export class Village {
  readonly group = new THREE.Group();
  private readonly sets: { mesh: THREE.InstancedMesh; houses: House[]; size: Float32Array }[];
  private readonly dummy = new THREE.Object3D();
  /** Dice per territory as the houses see them; 0 where fog hides them. */
  readonly garrison: Float32Array;

  constructor(
    houses: readonly House[],
    count: number,
    private readonly field: TerritoryField,
  ) {
    this.garrison = new Float32Array(count);
    const mat = objectMaterial(field, { displace: 'p.y *= 1. + hop(aTerr, vFoot.xz);' });
    this.sets = [0, 1].map((variant) => {
      const own = houses.filter((h) => h.variant === variant),
        g = shapeOf('cottage', variant).clone();
      const mesh = new THREE.InstancedMesh(g, mat, Math.max(1, own.length));
      mesh.count = own.length;
      mesh.frustumCulled = false;
      g.setAttribute(
        'aTerr',
        new THREE.InstancedBufferAttribute(
          Float32Array.from(own, (h) => h.territory),
          1,
        ),
      );
      g.setAttribute(
        'aSeed',
        new THREE.InstancedBufferAttribute(
          Float32Array.from(own, (h) => h.seed),
          1,
        ),
      );
      this.group.add(mesh);
      return { mesh, houses: own, size: new Float32Array(own.length).fill(-1) };
    });
  }
  /** `dt` Infinity = at once. */
  update(dt: number): void {
    const o = this.dummy;
    for (const { mesh, houses, size } of this.sets) {
      let moved = false;
      houses.forEach((h, i) => {
        const want = this.garrison[h.territory] >= h.need ? 1 : 0;
        if (size[i] === want) return;
        size[i] =
          dt === Infinity || size[i] < 0
            ? want
            : want
              ? Math.min(1, size[i] + dt * 2.6)
              : Math.max(0, size[i] - dt * 3.5);
        moved = true;
        const s = size[i],
          up = s <= 0 ? 0 : s >= 1 ? 1 : 1 + 2.7 * (s - 1) ** 3 + 1.7 * (s - 1) ** 2;
        o.position.set(h.x, h.y, h.z);
        o.rotation.set(0, h.yaw, 0);
        o.scale.set(h.scale * clamp(up, 0, 1), h.scale * up, h.scale * clamp(up, 0, 1));
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      if (moved) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  /** Houses that stand right now. */
  standing(): House[] {
    return this.sets.flatMap(({ houses, size }) => houses.filter((_, i) => size[i] >= 1));
  }
  dispose(): void {
    for (const { mesh } of this.sets) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    (this.sets[0].mesh.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}
