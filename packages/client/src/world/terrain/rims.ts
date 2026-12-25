import * as THREE from 'three';
import { glowMaterial } from '../core/material';
import { TEXELS, type WorldLayout } from '../core/layout';
import type { TerritoryField } from '../core/field';
import type { HeightAt } from './sight';

export interface Rim {
  territory: number;
  /** closed line, the territory to its left */ points: { x: number; z: number }[];
}

/** Length of one dash and its gap, in units. */
const DASH = 0.42;
/** The line runs this far inside the border, so two chosen neighbours do not share one. */
const INSET = 0.07;

/** The outlines of all territories, holes included, smoothed from steps to a line. */
export function traceRims({ ids, cols, rows, width, depth, count }: WorldLayout): Rim[] {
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
 * Light that stands on the borders: marching dashes and a low curtain around the chosen land, a pulsing warning around
 * targets, a quiet shimmer where an attack is possible. One mesh for all; lands without a state are folded away.
 */
export function buildRims(layout: WorldLayout, heightAt: HeightAt, field: TerritoryField): THREE.Mesh {
  const pos: number[] = [],
    uv: number[] = [],
    terr: number[] = [],
    idx: number[] = [];
  for (const { territory, points } of traceRims(layout)) {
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
        y = Math.max(0.02, heightAt(p.x, p.z)) + 0.03,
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
      vec4 f = stateOf(aTerr, 1); float ally = stateOf(aTerr, 3).x, beat = .5 + .5 * sin(uTime * 4.6);
      float tall = max(max(f.x * .85, f.y * (.36 + .2 * beat)), max(f.z * .26, max(f.w * .22, ally * .16)));
      p.y += uv.y * tall; if (tall < .01) p = vec3(0., -90., 0.);`,
      fragment: /* glsl */ `
      vec4 f = flagsOf(vTerr); float ally = allyOf(vTerr), beat = .5 + .5 * sin(uTime * 4.6), v = vUv.y, grain = bayer(gl_FragCoord.xy);
      float fade = floor((1. - v) * (1. - v) * 5. + grain + .5) / 5.;
      vec3 c = vec3(1., .95, .8); float a = 0.;
      if (f.y > max(f.x, .05)) {
        c = mix(vec3(1., .22, .1), vec3(1., .62, .2), beat); float tooth = abs(fract(vUv.x) - .5) * 2.;
        a = f.y * (v < .3 + .5 * tooth ? .95 - v * .5 : fade * .35); if (v < .3 + .5 * tooth) c *= 1.15;
      } else if (f.x > .05) {
        bool dash = fract(vUv.x - uTime * 1.5) < .58; c = dash ? vec3(1.25, 1.18, .95) : vec3(1., .85, .5);
        a = f.x * (v < .16 ? (dash ? 1. : .3) : fade * .62);
      } else if (f.z > .05) { a = f.z * (v < .45 ? .9 : fade * .4); }
      else if (f.w > .05) { float breath = .5 + .5 * sin(uTime * 1.6 - vUv.x * .5); a = f.w * (.4 + .5 * breath) * (v < .4 ? 1. : fade * .5); c = vec3(1., .97, .85); }
      else { c = vec3(.55, 1., .92); a = ally * (fract(vUv.x * 2.) < .5 ? .85 : .15) * step(v, .6); }
      color = vec4(c, a);`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}
