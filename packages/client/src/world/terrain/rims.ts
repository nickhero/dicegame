import * as THREE from 'three';
import { glowMaterial } from '../core/material';
import { TEXELS, type WorldLayout } from '../core/layout';
import type { TerritoryField } from '../core/field';
import type { Land } from './land';

export interface Rim {
  territory: number;
  /** closed line, the territory to its left */ points: { x: number; z: number }[];
}

/** Length of one dash and its gap, in units. */
const DASH = 0.34;
/** The line runs this far inside the edge. */
const INSET = 0.05;

/** The outlines of all tables, holes included, smoothed from steps to a line. */
export function traceRims({ cols, rows, width, depth, count, ids: all }: WorldLayout, mask: Uint8Array): Rim[] {
  const ids = all.map((id, k) => (mask[k] > 127 ? id : -1));
  const next: Map<number, number[]>[] = Array.from({ length: count }, () => new Map()),
    w = cols + 1;
  const edge = (id: number, from: number, to: number) => {
    const m = next[id],
      l = m.get(from);
    if (l) l.push(to);
    else m.set(from, [to]);
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * cols + i,
        id = ids[k];
      if (id < 0) continue;
      const a = j * w + i,
        b = a + 1,
        c = a + w,
        d = c + 1;
      if (j === 0 || ids[k - cols] !== id) edge(id, a, b);
      if (i === cols - 1 || ids[k + 1] !== id) edge(id, b, d);
      if (j === rows - 1 || ids[k + cols] !== id) edge(id, d, c);
      if (i === 0 || ids[k - 1] !== id) edge(id, c, a);
    }
  const rims: Rim[] = [];
  next.forEach((edges, territory) => {
    for (const start of [...edges.keys()]) {
      const loop: number[] = [];
      let at = start;
      for (let to = edges.get(at)?.pop(); to !== undefined; to = edges.get(at)?.pop()) {
        loop.push(at);
        at = to;
        if (at === start) break;
      }
      if (loop.length < 16) continue;
      const n = loop.length,
        points: Rim['points'] = [];
      for (let i = 0; i < n; i += 2) {
        let x = 0,
          z = 0;
        for (let q = -3; q <= 3; q++) {
          const k = loop[(i + q + n) % n];
          x += k % w;
          z += (k / w) | 0;
        }
        points.push({ x: x / 7 / TEXELS - width / 2, z: z / 7 / TEXELS - depth / 2 });
      }
      rims.push({ territory, points });
    }
  });
  return rims;
}

/**
 * The same lines as on the map: a full one around the chosen land, running dashes around its targets, a breath of light
 * where an attack is possible. One mesh for all; lands without a state are folded away.
 */
export function buildRims({ layout, mask, levels }: Land, field: TerritoryField): THREE.Mesh {
  const pos: number[] = [],
    uv: number[] = [],
    terr: number[] = [],
    idx: number[] = [];
  for (const { territory, points } of traceRims(layout, mask)) {
    const n = points.length,
      line = points.map((p, i) => {
        const a = points[(i + n - 1) % n],
          b = points[(i + 1) % n],
          dx = b.x - a.x,
          dz = b.z - a.z,
          l = Math.hypot(dx, dz) || 1;
        return { x: p.x - (dz / l) * INSET, z: p.z + (dx / l) * INSET };
      });
    const step = line.map((p, i) => Math.hypot(line[(i + 1) % n].x - p.x, line[(i + 1) % n].z - p.z)),
      whole = step.reduce((a, b) => a + b, 0),
      dashes = Math.max(3, Math.round(whole / DASH)),
      first = pos.length / 3;
    let run = 0;
    for (let i = 0; i <= n; i++) {
      const p = line[i % n],
        y = levels[territory] + 0.03,
        u = (run / whole) * dashes;
      pos.push(p.x, y, p.z, p.x, y, p.z);
      uv.push(u, 0, u, 1);
      terr.push(territory, territory);
      if (i < n) {
        const k = first + i * 2;
        idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
        run += step[i];
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aTerr', new THREE.Float32BufferAttribute(terr, 1));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(
    g,
    glowMaterial({
      field,
      additive: false,
      vertex:
        'uniform sampler2D uField; vec4 stateOf(float id, int line) { return texelFetch(uField, ivec2(int(id + .5), line), 0); }',
      displace: /* glsl */ `
      vec4 f = stateOf(aTerr, 1); float ally = stateOf(aTerr, 3).x;
      float tall = max(max(f.x * .13, f.y * .13), max(f.z * .11, max(f.w * .08, ally * .08)));
      p.y += uv.y * tall; if (tall < .01) p = vec3(0., -90., 0.);`,
      fragment: /* glsl */ `
      vec4 f = flagsOf(vTerr); vec3 c = vec3(1., .965, .87); float a;
      if (f.x > .05) a = f.x;
      else if (f.y > .05) { bool dash = fract(vUv.x - uTime * 1.2) < .55; if (!dash) c = vec3(.1, .08, .14); a = f.y * (dash ? 1. : .55); }
      else if (f.z > .05) a = f.z * .8;
      else if (f.w > .05) a = f.w * (.35 + .25 * sin(uTime * 2.6 + vTerr));
      else a = allyOf(vTerr) * step(fract(vUv.x * 2.), .5) * .9;
      color = vec4(c, a);`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}
