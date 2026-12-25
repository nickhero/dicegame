import * as THREE from 'three';
import type { Shore } from '../atmosphere/sea/sea';
import { fbm2 } from '../core/layout';
import { rampMaterial } from '../core/material';
import { rampRow, type RampName } from '../core/ramps';

/** Turns the scene around its middle: scenes are laid out as the camera sees them, +x right and +z towards the viewer. */
export class Frame {
  private readonly c: number;
  private readonly s: number;
  constructor(readonly yaw: number) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }
  world(x: number, z: number): { x: number; z: number } {
    return { x: x * this.c + z * this.s, z: -x * this.s + z * this.c };
  }
  shore(s: Shore): Shore {
    return { ...s, ...this.world(s.x, s.z) };
  }
}

const fract = (v: number): number => v - Math.floor(v);
const hash21 = (x: number, y: number): number => {
  let a = fract(x * 0.1031),
    b = fract(y * 0.1031),
    c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
};
/** `vnoise` of the shaders, so that land made here ends exactly where the sea begins its foam. */
export function vnoise(x: number, y: number): number {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  let fx = x - ix,
    fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy),
    b = hash21(ix + 1, iy),
    c = hash21(ix, iy + 1),
    d = hash21(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}

/** Distance from the coast of some islets, positive on land. World coordinates. */
export const inland = (shores: readonly Shore[], x: number, z: number): number =>
  -shores.reduce(
    (d, s) =>
      Math.min(
        d,
        Math.hypot(x - s.x, z - s.z) -
          s.radius +
          (vnoise((x - s.x) * 1.1 + s.x, (z - s.z) * 1.1 + s.z) - 0.5) * (s.rough ?? 0.6),
      ),
    9,
  );

export interface LandOptions {
  shores: readonly Shore[];
  frame: Frame;
  /** Scene coordinates the land lies within. */
  bounds: { x0: number; x1: number; z0: number; z1: number };
  /** Height above the sea at `d` units from the coast. */
  relief: (x: number, z: number, d: number) => number;
  /** 0..1: worn ground, cobbles (above 0.5). */
  path?: (x: number, z: number) => number;
  ground?: RampName;
  tuft?: RampName;
  cliff?: RampName;
  paving?: RampName;
}

/** The ground of an islet. `heightAt` takes scene coordinates. */
export class Land {
  readonly mesh: THREE.Mesh;
  constructor(private readonly o: LandOptions) {
    const { bounds: b, path } = o,
      step = 0.22,
      nx = Math.ceil((b.x1 - b.x0) / step),
      nz = Math.ceil((b.z1 - b.z0) / step),
      w = nx + 1;
    const pos = new Float32Array(w * (nz + 1) * 3),
      way = new Float32Array(w * (nz + 1)),
      idx: number[] = [];
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const k = j * w + i,
          x = b.x0 + i * step,
          z = b.z0 + j * step;
        pos[k * 3] = x;
        pos[k * 3 + 1] = this.heightAt(x, z);
        pos[k * 3 + 2] = z;
        way[k] = path?.(x, z) ?? 0;
      }
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * w + i;
        if (Math.max(pos[k * 3 + 1], pos[(k + 1) * 3 + 1], pos[(k + w) * 3 + 1], pos[(k + w + 1) * 3 + 1]) < -0.4)
          continue;
        idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aWay', new THREE.BufferAttribute(way, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.mesh = new THREE.Mesh(
      g,
      rampMaterial({
        dither: 0.5,
        vertex: 'in float aWay; out float vWay;',
        displace: 'vWay = aWay;',
        fragment: 'in float vWay;',
        surface: /* glsl */ `
      float n = fbm(s.P.xz * 1.1), fine = vnoise(s.P.xz * 7.); s.group = 2.; s.row = ${rampRow(o.ground ?? 'grass')}.; s.bias = (n - .5) * .3 + (fine > .74 ? .1 : 0.);
      if (n > .6) s.row = ${rampRow(o.tuft ?? 'meadow')}.;
      if (s.N.y < .74) { s.row = ${rampRow(o.cliff ?? 'cliff')}.; float band = vnoise(vec2((s.P.x + s.P.z) * .6, s.P.y * 7.)); s.bias = (band - .5) * .34 - step(.8, vnoise(vec2((s.P.x - s.P.z) * 3., s.P.y * 1.2))) * .16; }
      else if (vWay + (fine - .5) * .3 > .5) { vec2 q = s.P.xz * vec2(3.2, 4.4); q.x += mod(floor(q.y), 2.) * .5; vec2 f = abs(fract(q) - .5); s.row = ${rampRow(o.paving ?? 'dirt')}.; s.bias = .06 + (hash21(floor(q)) - .5) * .16 - step(.42, max(f.x, f.y)) * .12; }
      else if (s.P.y < .3 + (fine - .5) * .14) s.row = ${rampRow('sand')}.;
      if (s.P.y < .12) s.bias -= .14;`,
      }),
    );
  }
  heightAt(x: number, z: number): number {
    const p = this.o.frame.world(x, z),
      d = inland(this.o.shores, p.x, p.z);
    if (d < -0.3) return -0.6;
    return d < 0
      ? d * 1.6
      : this.o.relief(x, z, d) * Math.min(1, d / 0.35) +
          (fbm2(p.x * 0.8 + 50, p.z * 0.8 + 50, 4) - 0.5) * 0.16 * Math.min(1, d);
  }
}
