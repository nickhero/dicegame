import * as THREE from 'three';
import type { WorldLayout } from '../../core/layout';
import { landOf } from '../../terrain/land';

/** An islet: foam and shallows lie around it. `rough` bends its coast, in units. */
export interface Shore {
  x: number;
  z: number;
  radius: number;
  rough?: number;
}

const WIDTH = 44;
const DEPTH = 40;
const PER_UNIT = 8;

/**
 * How far every point of the sea is from the nearest coast: real land including its strips of sand and rock, and
 * the islets around it. Baked once per board; ships ask the same numbers the water is painted with.
 */
export class Coast {
  readonly texture: THREE.DataTexture | null = null;
  private readonly map: Float32Array | null = null;
  private readonly cols = WIDTH * PER_UNIT;
  private readonly rows = DEPTH * PER_UNIT;

  constructor(
    layout: WorldLayout | null,
    private readonly shores: readonly Shore[],
  ) {
    if (!layout) return;
    const { cols, rows } = this,
      land = landOf(layout),
      w = layout.width / 2 - 0.3,
      d = layout.depth / 2 - 0.3,
      map = (this.map = new Float32Array(cols * rows)),
      half = new Uint16Array(cols * rows * 2);
    for (let j = 0, k = 0; j < rows; j++)
      for (let i = 0; i < cols; i++, k++) {
        const x = (i + 0.5) / PER_UNIT - WIDTH / 2,
          z = (j + 0.5) / PER_UNIT - DEPTH / 2,
          cx = Math.max(-w, Math.min(w, x)),
          cz = Math.max(-d, Math.min(d, z));
        map[k] = this.around(x, z, Math.hypot(x - cx, z - cz) - land.shoreAt(cx, cz));
        half[k * 2] = THREE.DataUtils.toHalfFloat(map[k]);
        half[k * 2 + 1] = THREE.DataUtils.toHalfFloat(land.beachAt(x, z));
      }
    const t = (this.texture = new THREE.DataTexture(half, cols, rows, THREE.RGFormat, THREE.HalfFloatType));
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
  }

  private around(x: number, z: number, d: number): number {
    for (const s of this.shores) d = Math.min(d, Math.hypot(x - s.x, z - s.z) - s.radius);
    return d;
  }

  /** Distance to the coast in units, negative on land. */
  at(x: number, z: number): number {
    if (!this.map) return this.around(x, z, 8);
    const i = Math.floor((x + WIDTH / 2) * PER_UNIT),
      j = Math.floor((z + DEPTH / 2) * PER_UNIT);
    return i < 0 || j < 0 || i >= this.cols || j >= this.rows ? 8 : this.map[j * this.cols + i];
  }
  dispose(): void {
    this.texture?.dispose();
  }
}

export const MAX_SHORES = 8;
/** `vec2 coastAt(xz)`: x = distance to the coast (negative on land), y = 1 on a beach, 0 at rocks. */
export const coastGlsl = (board: boolean): string =>
  board
    ? /* glsl */ `
uniform sampler2D uCoast;
vec2 coastAt(vec2 p) { vec2 uv = p / vec2(${WIDTH}., ${DEPTH}.) + .5; return any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.))) ? vec2(8., 0.) : texture(uCoast, uv).rg; }`
    : /* glsl */ `
uniform vec4 uShores[${MAX_SHORES}]; uniform int uShoreCount;
vec2 coastAt(vec2 p) {
  float d = 8.;
  for (int i = 0; i < uShoreCount; i++) {
    vec4 s = uShores[i]; vec2 q = p - s.xy; float o = length(q) - s.z + (vnoise(q * 1.1 + s.xy) - .5) * s.w, k = max(1.6 - abs(d - o), 0.); d = min(d, o) - k * k / 6.4;
  }
  return vec2(d, .5);
}`;
