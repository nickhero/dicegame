import * as THREE from 'three';
import type { TerritoryView } from '../contract';
import { TEXELS, type WorldLayout } from '../core/layout';

/** Cells per unit and the distance that still counts, in units. */
const FINE = 8;
const FAR = 2;
const SECONDS = 0.7;
/** All hidden lands count as one realm of somebody unknown: borders between them tell nothing. */
const UNKNOWN = 99;

/**
 * How far every point is from the edge of the realm it belongs to. Borders between lands of the same ruler do
 * not count, so neighbouring lands of one ruler look like one country. Red = now, green = before the last change.
 */
export class Realm {
  readonly uniforms: { uRealm: THREE.IUniform<THREE.DataTexture>; uRealmMix: THREE.IUniform<number> };
  private readonly cols: number;
  private readonly rows: number;
  private readonly ids: Int16Array;
  private readonly data: Uint8Array;
  private owners = '';

  constructor(layout: WorldLayout) {
    this.cols = layout.width * FINE;
    this.rows = layout.depth * FINE;
    const q = TEXELS / FINE;
    this.ids = Int16Array.from(
      { length: this.cols * this.rows },
      (_, k) => layout.ids[((k / this.cols) | 0) * q * layout.cols + (k % this.cols) * q],
    );
    this.data = new Uint8Array(this.ids.length * 2).fill(255);
    const tex = new THREE.DataTexture(this.data, this.cols, this.rows, THREE.RGFormat, THREE.UnsignedByteType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    this.uniforms = { uRealm: { value: tex }, uRealmMix: { value: 1 } };
  }

  sync(views: readonly TerritoryView[], instant: boolean): void {
    const rulers = views.map((v) => (v.visible ? v.owner : UNKNOWN)),
      key = rulers.join();
    if (key === this.owners) return;
    const { data } = this,
      mix = this.uniforms.uRealmMix,
      far = realmDistance(this.ids, this.cols, this.rows, rulers);
    for (let k = 0; k < far.length; k++) {
      const v = Math.min(255, (far[k] / FINE / FAR) * 255);
      data[k * 2 + 1] = instant || !this.owners ? v : data[k * 2 + 1] + (data[k * 2] - data[k * 2 + 1]) * mix.value;
      data[k * 2] = v;
    }
    this.owners = key;
    mix.value = instant ? 1 : 0;
    this.uniforms.uRealm.value.needsUpdate = true;
  }
  update(dt: number): void {
    const m = this.uniforms.uRealmMix;
    if (m.value < 1) m.value = Math.min(1, m.value + dt / SECONDS);
  }
  dispose(): void {
    this.uniforms.uRealm.value.dispose();
  }
}

/** Distance in cells from every land cell to the nearest one that touches land of another ruler. `ids` -1 = water. */
export function realmDistance(
  ids: ArrayLike<number>,
  cols: number,
  rows: number,
  rulers: readonly number[],
): Float32Array {
  const d = new Float32Array(cols * rows).fill(1e6);
  for (let k = 0; k < d.length; k++) {
    if (ids[k] < 0) continue;
    const r = rulers[ids[k]],
      right = k % cols < cols - 1 ? ids[k + 1] : -1,
      below = k + cols < d.length ? ids[k + cols] : -1;
    if (right >= 0 && rulers[right] !== r) d[k] = d[k + 1] = 0;
    if (below >= 0 && rulers[below] !== r) d[k] = d[k + cols] = 0;
  }
  const near = (k: number, o: number, w: number) => {
    if (d[o] + w < d[k]) d[k] = d[o] + w;
  };
  for (let j = 1; j < rows; j++)
    for (let i = 1; i < cols - 1; i++) {
      const k = j * cols + i;
      near(k, k - 1, 1);
      near(k, k - cols, 1);
      near(k, k - cols - 1, 1.414);
      near(k, k - cols + 1, 1.414);
    }
  for (let j = rows - 2; j >= 0; j--)
    for (let i = cols - 2; i > 0; i--) {
      const k = j * cols + i;
      near(k, k + 1, 1);
      near(k, k + cols, 1);
      near(k, k + cols + 1, 1.414);
      near(k, k + cols - 1, 1.414);
    }
  return d;
}

export const REALM_GLSL = /* glsl */ `
uniform sampler2D uRealm; uniform float uRealmMix;
/** Distance to the edge of the realm in units, up to 2. */
float realmAt(vec2 xz) { vec2 r = texture(uRealm, (xz + uMapSize * .5) / uMapSize).rg * ${FAR}.; return mix(r.g, r.r, uRealmMix); }
`;
