import * as THREE from 'three';
import { rampMaterial } from '../core/material';
import type { TerritoryField } from '../core/field';
import { NEUTRAL_ROW, PLAYER_ROW, rampRow, type RampName } from '../core/ramps';
import { PLATE_GLSL, signs, tileTexture } from '../flat/paint';
import { GRID, type Land } from './land';
import { DIM } from './objectShader';

const row = (name: RampName) => `${rampRow(name)}.`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uTiles, uSigils; uniform float uDim;
${PLATE_GLSL}
float tileAt(vec2 p) { return texture(uTiles, (p + uMapSize * .5) / uMapSize).r; }
/** Glowing embers: neither sun nor shadow touches them. */
void burn(inout Surf s, float heat) { s.row = ${row('ember')}; s.N = vec3(0., -1., 0.); s.bias = heat * .5 - .1; s.glow = .56; s.line = 0.; }
`;

/** The same signs as on the map: the face of a land in the colour of its ruler, a light edge, a dark side, one ground under a realm. */
const SURFACE = /* glsl */ `
vec2 p = s.P.xz; float id = territoryAt(p), tile = tileAt(p); vec2 dist = distancesAt(p);
vec4 flags = flagsOf(id); bool hidden = fogOf(id) > .5, side = s.N.y < .8, top = !side && tile > .5;
float own = hidden ? ${NEUTRAL_ROW}. : ownerRow(id, p), wave = hidden ? 9. : waveOf(id, p);
s.group = 2.; s.line = side ? .5 : 1.;
if (top) {
  s.row = own; s.bias = -.16;
  if (tile < .66) s.bias += .13;
  else if (!hidden) s.bias += .06 * weave(own - ${PLAYER_ROW}., p, .034);
  if (hidden) s.bias -= .16;
  s.bias += flags.z * .1 + flags.x * .06 + pulseOf(id) * .35;
  if (wave > 0. && wave < .22) burn(s, 1.2 - wave * 3.);
} else if (side) { s.row = own; s.bias = s.P.y < .2 ? -.38 : -.24; }
else {
  float plate = dist.y > .12 ? plateRow(p, .06) : -1.;
  if (plate >= 0.) { s.row = plate; s.bias = -.42; }
  else if (dist.y < .16) { s.row = ${row('sand')}; s.bias = -.02; }
  else { s.row = ${row('ink')}; s.bias = -.3; }
  float wash = .02 + .03 * sin(uTime * .9 + vnoise(p * 1.3) * 6.); if (s.P.y < wash && s.P.y > wash - .035) { s.row = ${row('water')}; s.bias = .4; }
}
if (top) {
  float rim = min(dist.x, dist.y), inside = clamp(1. - rim / .8, 0., 1.), beat = .5 + .5 * sin(uTime * 4.6);
  s.add += vec3(.2, .18, .12) * inside * (flags.x + flags.z * .7) + vec3(.2, .16, .1) * flags.y * inside * (.4 + .6 * beat) + vec3(.12, .115, .09) * flags.w * inside * (1. - flags.x);
}
s.bias -= (id < -.5 ? .1 : .24) * uDim * (1. - min(1., flags.x + flags.y + flags.z)) * step(s.glow, .5);
if (s.glow < .5) {
  vec3 lantern = lamplight(s.P, s.N);
  s.add += floor(lantern * 5. + bayer(gl_FragCoord.xy) * .8 + .5) / 5. * vec3(.22, .17, .1);
}
`;

/** The ground itself: one mesh, everything on it is painted by its shader. */
export class Ground {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly textures: THREE.Texture[];
  constructor(land: Land, field: TerritoryField) {
    const tiles = tileTexture(land.mask, land.layout),
      sigils = signs();
    this.textures = [tiles, sigils];
    this.mesh = new THREE.Mesh(
      shape(land),
      rampMaterial({
        field,
        fogged: false,
        dither: 0.12,
        fragment: FRAGMENT,
        surface: SURFACE,
        uniforms: { uTiles: { value: tiles }, uSigils: { value: sigils }, uDim: DIM },
      }),
    );
    this.mesh.frustumCulled = false;
  }
  dispose(): void {
    this.textures.forEach((t) => t.dispose());
    this.mesh.material.dispose();
    this.mesh.geometry.dispose();
    this.mesh.removeFromParent();
  }
}

function shape({ heights, cols, rows, layout }: Land): THREE.BufferGeometry {
  const at = new Int32Array(heights.length).fill(-1),
    pos: number[] = [],
    nrm: number[] = [],
    idx: number[] = [],
    n = new THREE.Vector3();
  const vertex = (k: number) => {
    if (at[k] >= 0) return at[k];
    const i = k % cols,
      j = (k / cols) | 0,
      h = (a: number, b: number) =>
        heights[Math.min(rows - 1, Math.max(0, b)) * cols + Math.min(cols - 1, Math.max(0, a))];
    n.set(h(i - 1, j) - h(i + 1, j), 2 / GRID, h(i, j - 1) - h(i, j + 1)).normalize();
    pos.push(i / GRID - layout.width / 2, heights[k], j / GRID - layout.depth / 2);
    nrm.push(n.x, n.y, n.z);
    return (at[k] = pos.length / 3 - 1);
  };
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i,
        b = a + 1,
        c = a + cols,
        d = c + 1;
      if (Math.max(heights[a], heights[b], heights[c], heights[d]) < -0.02) continue;
      const va = vertex(a),
        vb = vertex(b),
        vc = vertex(c),
        vd = vertex(d);
      // the shorter diagonal in height keeps edges clean
      if (Math.abs(heights[a] - heights[d]) < Math.abs(heights[b] - heights[c])) idx.push(va, vc, vd, va, vd, vb);
      else idx.push(va, vc, vb, vb, vc, vd);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return g;
}
