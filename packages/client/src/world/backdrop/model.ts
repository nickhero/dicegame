import * as THREE from 'three';
import { rampMaterial } from '../core/material';
import { PLAYER_ROW, playerRow, rampRow } from '../core/ramps';

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw?: number;
  tilt?: number;
  roll?: number;
  scale?: number | [number, number, number];
}

const o3 = new THREE.Object3D();
export function matrixOf(p: Pose): THREE.Matrix4 {
  o3.position.set(p.x, p.y, p.z);
  o3.rotation.set(p.tilt ?? 0, p.yaw ?? 0, p.roll ?? 0, 'YXZ');
  if (Array.isArray(p.scale)) o3.scale.set(...p.scale);
  else o3.scale.setScalar(p.scale ?? 1);
  o3.updateMatrix();
  return o3.matrix.clone();
}

const SINGLES = ['aRamp', 'aBias', 'aGlow', 'aSway'] as const;

/** Everything in a scene that never moves, poured into one geometry: a whole town in one draw call. */
export class Model {
  private readonly pieces: { geo: THREE.BufferGeometry; m: THREE.Matrix4; row: number }[] = [];
  /** `owner` = player whose colour the 'owner' parts wear. */
  add(geo: THREE.BufferGeometry, pose: Pose | THREE.Matrix4, owner = 0): this {
    this.pieces.push({ geo, m: pose instanceof THREE.Matrix4 ? pose : matrixOf(pose), row: playerRow(owner) });
    return this;
  }

  build(): THREE.BufferGeometry {
    const total = this.pieces.reduce((n, p) => n + p.geo.getAttribute('position').count, 0),
      pos = new Float32Array(total * 3),
      nor = new Float32Array(total * 3);
    const one = SINGLES.map(() => new Float32Array(total)),
      v = new THREE.Vector3(),
      nm = new THREE.Matrix3();
    let k = 0;
    for (const { geo, m, row } of this.pieces) {
      const p = geo.getAttribute('position'),
        n = geo.getAttribute('normal');
      nm.getNormalMatrix(m);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i)
          .applyMatrix4(m)
          .toArray(pos, (k + i) * 3);
        v.fromBufferAttribute(n, i)
          .applyMatrix3(nm)
          .normalize()
          .toArray(nor, (k + i) * 3);
      }
      SINGLES.forEach((name, j) => {
        const a = geo.getAttribute(name).array,
          to = one[j];
        for (let i = 0; i < p.count; i++) to[k + i] = name === 'aRamp' && a[i] < 0 ? row : a[i];
      });
      k += p.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    SINGLES.forEach((name, j) => g.setAttribute(name, new THREE.BufferAttribute(one[j], 1)));
    return g;
  }
}

/**
 * Buildings, trees, ships. Windows and lanterns (glow above 0.5) wake up when night falls, not all at once;
 * by day they are dark glass. Parts of the 'owner' in moving copies wear the colour of player `aSeed`.
 */
export const propMaterial = (
  surface = '',
  extra: {
    fragment?: string;
    displace?: string;
    vertex?: string;
    uniforms?: Record<string, THREE.IUniform>;
    side?: THREE.Side;
  } = {},
): THREE.ShaderMaterial =>
  rampMaterial({
    dither: 0.25,
    ...extra,
    surface: /* glsl */ `
    s.bias += .06; if (vRow < -.5) s.row = ${PLAYER_ROW}. + floor(mod(vSeed + .5, 8.));
    if (vGlow > .5) {
      float when = hash21(floor(s.P.xz * 1.7) + floor(s.P.y * 1.3)), on = step(.06 + when * .3, uNight);
      s.glow = on * (vGlow - .08 * step(.7, fract(uTime * (.6 + when) + when * 9.)));
      if (on < .5) { s.row = ${rampRow('slate')}.; s.bias = .02; } s.line = .35;
    }
    ${surface}`,
  });

/** Copies with any pose that may move every picture. */
export class Copies {
  readonly mesh: THREE.InstancedMesh;
  private readonly seeds: THREE.InstancedBufferAttribute;
  private readonly extra: THREE.InstancedBufferAttribute;
  constructor(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    readonly max: number,
  ) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.seeds = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.extra = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    geo.setAttribute('aSeed', this.seeds);
    geo.setAttribute('aTerr', this.extra);
  }
  /** `seed` and `extra` arrive in the shader as `vSeed` and `vTerr`. */
  set(i: number, pose: Pose | THREE.Matrix4, seed?: number, extra?: number): void {
    this.mesh.setMatrixAt(i, pose instanceof THREE.Matrix4 ? pose : matrixOf(pose));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, i + 1);
    if (seed !== undefined) {
      this.seeds.setX(i, seed);
      this.seeds.needsUpdate = true;
    }
    if (extra !== undefined) {
      this.extra.setX(i, extra);
      this.extra.needsUpdate = true;
    }
  }
}

/** Frees everything that hangs on an object. */
export function freeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) (m as THREE.Material).dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
    }
  });
  root.removeFromParent();
}

/** Repeatable chance: the same scene looks the same every time. */
export function chance(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
