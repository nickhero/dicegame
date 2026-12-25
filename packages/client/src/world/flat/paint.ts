import * as THREE from 'three';
import type { WorldLayout } from '../core/layout';
import { SIGILS } from '../../ui/kit/sigils';

/** What the map and the board with depth are both painted with. Needs `FIELD_GLSL` and a sampler `uSigils`. */
export const PLATE_GLSL = /* glsl */ `
/** The sign of a ruler is woven into the cloth of a land: seen, not read. px = size of its pixels. */
float weave(float who, vec2 at, float px) {
  const vec2 GRID = vec2(1.15, .8);
  float line = floor(at.y / GRID.y), shift = mod(line, 2.) * .5;
  vec2 mid = vec2((floor(at.x / GRID.x - shift) + .5 + shift) * GRID.x, (line + .5) * GRID.y);
  ivec2 p = ivec2(floor((at - mid) / px + 4.5));
  if (p.x < 0 || p.y < 0 || p.x > 8 || p.y > 8) return 0.;
  return texelFetch(uSigils, ivec2(int(who + .5) * 9 + p.x, p.y), 0).r;
}
/** How much of the ground around a point belongs to another realm, 0..1, smooth between the texels. */
float alien(vec2 q, float row) {
  vec2 t = (q + uMapSize * .5) * uTexels - .5, f = fract(t); ivec2 at = ivec2(floor(t)); float sum = 0.;
  for (int k = 0; k < 4; k++) {
    ivec2 c = ivec2(k & 1, k >> 1); float id = floor(texelFetch(uIds, at + c, 0).r * 255. + .5);
    if (id > 254.) continue;
    if (fogOf(id) > .3 || ownerRow(id, q) != row) sum += (c.x == 1 ? f.x : 1. - f.x) * (c.y == 1 ? f.y : 1. - f.y);
  }
  return sum;
}
/** The ground between two lands of one realm: the row of its ruler, or -1. Tells nothing of what lies in fog. */
float plateRow(vec2 q, float px) {
  float id = territoryAt(q); if (id < 0. || fogOf(id) > .3) return -1.;
  float row = ownerRow(id, q); bool kin = false;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * .5236; vec2 d = vec2(cos(a), sin(a));
    if (alien(q + d * .2, row) > .5) return -1.;
    float o = territoryAt(q + d * .34); if (o >= 0. && o != id && ownerRow(o, q) == row) kin = true;
  }
  return kin ? row : -1.;
}`;

function texture(data: Uint8Array, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
/** The shape of the tiles (`tileMask`), smooth between two texels. */
export function tileTexture(mask: Uint8Array, { cols, rows }: WorldLayout): THREE.DataTexture {
  const t = texture(mask, cols, rows);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
}
/** The signs of all rulers in one strip, 9 texels each. */
export function signs(): THREE.DataTexture {
  const w = 9 * SIGILS.length,
    data = new Uint8Array(w * 9);
  SIGILS.forEach((s, who) =>
    s.forEach((line, y) => [...line].forEach((c, x) => (data[y * w + who * 9 + x] = c === '#' ? 255 : 0))),
  );
  return texture(data, w, 9);
}
