import * as THREE from 'three';
import { TEXELS, type WorldLayout } from './layout';
import { NEUTRAL_ROW, PLAYER_ROW } from './ramps';

const W = 128;
const ROWS = 4;

/**
 * What the graphics card knows about every territory: who owns it, who did before, how far the change has spread,
 * what is selected, what lies in fog. Ground, roofs, banners and effects read the same numbers, so a conquest
 * runs over land and houses as one wave.
 */
export class TerritoryField {
  private readonly data = new Float32Array(W * ROWS * 4);
  private readonly tex: THREE.DataTexture;
  private readonly idTex: THREE.DataTexture;
  private readonly distTex: THREE.DataTexture;
  private readonly want: { select: number; target: number; hover: number; ready: number; fog: number; ally: number }[];
  private readonly waves = new Map<number, { t: number; dur: number }>();
  readonly uniforms: Record<string, THREE.IUniform>;

  constructor(readonly layout: WorldLayout) {
    this.tex = new THREE.DataTexture(this.data, W, ROWS, THREE.RGBAFormat, THREE.FloatType);
    const n = layout.cols * layout.rows;
    const ids = new Uint8Array(n),
      dist = new Float32Array(n * 2);
    for (let k = 0; k < n; k++) {
      ids[k] = layout.ids[k] < 0 ? 255 : layout.ids[k];
      dist[k * 2] = layout.border[k];
      dist[k * 2 + 1] = layout.coast[k];
    }
    this.idTex = new THREE.DataTexture(ids, layout.cols, layout.rows, THREE.RedFormat, THREE.UnsignedByteType);
    this.idTex.unpackAlignment = 1;
    const half = new Uint16Array(dist.length);
    for (let i = 0; i < dist.length; i++) half[i] = THREE.DataUtils.toHalfFloat(dist[i]);
    this.distTex = new THREE.DataTexture(half, layout.cols, layout.rows, THREE.RGFormat, THREE.HalfFloatType);
    this.distTex.minFilter = this.distTex.magFilter = THREE.LinearFilter;
    for (const t of [this.tex, this.idTex, this.distTex]) t.needsUpdate = true;
    this.want = Array.from({ length: layout.count }, () => ({
      select: 0,
      target: 0,
      hover: 0,
      ready: 0,
      fog: 0,
      ally: 0,
    }));
    for (let i = 0; i < layout.count; i++) {
      this.set(i, 0, 0, NEUTRAL_ROW);
      this.set(i, 0, 1, NEUTRAL_ROW);
      this.set(i, 0, 2, 9);
    }
    this.uniforms = {
      uField: { value: this.tex },
      uIds: { value: this.idTex },
      uDist: { value: this.distTex },
      uMapSize: { value: new THREE.Vector2(layout.width, layout.depth) },
      uTexels: { value: TEXELS },
    };
  }

  private set(id: number, row: number, ch: number, v: number): void {
    this.data[(row * W + id) * 4 + ch] = v;
  }
  private get(id: number, row: number, ch: number): number {
    return this.data[(row * W + id) * 4 + ch];
  }

  owner(id: number): number {
    return this.get(id, 0, 0) - PLAYER_ROW;
  }

  /** Changes the owner. With `from` the new colour spreads from there over `seconds`. */
  setOwner(id: number, player: number, from?: { x: number; z: number }, seconds = 0.9): void {
    const row = player < 0 ? NEUTRAL_ROW : PLAYER_ROW + player;
    if (this.get(id, 0, 0) === row) return;
    this.set(id, 0, 1, this.get(id, 0, 0));
    this.set(id, 0, 0, row);
    const seat = this.layout.seats[id],
      at = from ?? seat;
    this.set(id, 2, 1, at.x);
    this.set(id, 2, 2, at.z);
    if (from) {
      this.set(id, 0, 2, 0);
      this.waves.set(id, { t: 0, dur: seconds });
    } else {
      this.set(id, 0, 2, 9);
      this.waves.delete(id);
    }
  }
  setFlags(
    id: number,
    f: Partial<{ select: boolean; target: boolean; hover: boolean; ready: boolean; ally: boolean }>,
  ): void {
    const w = this.want[id];
    for (const k in f) w[k as 'select'] = f[k as 'select'] ? 1 : 0;
  }
  setFog(id: number, hidden: boolean, instant = false): void {
    this.want[id].fog = hidden ? 1 : 0;
    if (instant) this.set(id, 2, 0, hidden ? 1 : 0);
  }
  /** A running conquest: where it started and how far it has come, in units. */
  waveFront(id: number): { x: number; z: number; reach: number } | null {
    return this.waves.has(id) ? { x: this.get(id, 2, 1), z: this.get(id, 2, 2), reach: this.get(id, 0, 2) } : null;
  }
  /** A short glow over the whole territory (0..1), fades by itself. */
  pulse(id: number, strength = 1): void {
    this.set(id, 2, 3, Math.max(this.get(id, 2, 3), strength));
  }

  update(dt: number): void {
    const ease = (id: number, row: number, ch: number, to: number, k: number) => {
      const v = this.get(id, row, ch);
      this.set(id, row, ch, v + (to - v) * Math.min(1, dt * k));
    };
    this.want.forEach((w, id) => {
      ease(id, 1, 0, w.select, 14);
      ease(id, 1, 1, w.target, 10);
      ease(id, 1, 2, w.hover, 18);
      ease(id, 1, 3, w.ready, 6);
      ease(id, 2, 0, w.fog, 2.5);
      ease(id, 3, 0, w.ally, 4);
      this.set(id, 2, 3, this.get(id, 2, 3) * Math.exp(-dt * 3.2));
    });
    for (const [id, w] of this.waves) {
      w.t += dt;
      this.set(id, 0, 2, (w.t / w.dur) * 5);
      if (w.t > w.dur * 1.6) {
        this.set(id, 0, 2, 9);
        this.waves.delete(id);
      }
    }
    this.tex.needsUpdate = true;
  }

  dispose(): void {
    this.tex.dispose();
    this.idTex.dispose();
    this.distTex.dispose();
  }
}

export const FIELD_GLSL = /* glsl */ `
uniform sampler2D uField, uDist; uniform sampler2D uIds; uniform vec2 uMapSize; uniform float uTexels;
/** Territory under a point, -1 = water. */
float territoryAt(vec2 xz) { vec2 uv = (xz + uMapSize * .5) / uMapSize; if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return -1.; float v = texture(uIds, uv).r * 255.; return v > 254. ? -1. : floor(v + .5); }
/** x = distance to the next border between territories, y = signed distance to the coast (+ land). Units. */
vec2 distancesAt(vec2 xz) { vec2 uv = (xz + uMapSize * .5) / uMapSize; if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return vec2(0., -8.); return texture(uDist, uv).rg; }
vec4 fieldRow(float id, int row) { return texelFetch(uField, ivec2(int(id + .5), row), 0); }
/** How far a conquest has passed a point, in units (negative = not yet there). Zero to about 0.25 is the burning edge. */
float waveOf(float id, vec2 xz) { if (id < 0.) return 9.; return fieldRow(id, 0).z - distance(xz, fieldRow(id, 2).yz); }
/** Ramp row of the owner at a point, with the running conquest. */
float ownerRow(float id, vec2 xz) { if (id < 0.) return ${NEUTRAL_ROW}.; vec4 f = fieldRow(id, 0); return waveOf(id, xz) > 0. ? f.x : f.y; }
/** x selected, y target, z hover, w may attack: each 0..1, already eased. */
vec4 flagsOf(float id) { return id < 0. ? vec4(0.) : fieldRow(id, 1); }
float fogOf(float id) { return id < 0. ? 0. : fieldRow(id, 2).x; }
float pulseOf(float id) { return id < 0. ? 0. : fieldRow(id, 2).w; }
float allyOf(float id) { return id < 0. ? 0. : fieldRow(id, 3).x; }
`;
