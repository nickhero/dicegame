import * as THREE from 'three';
import { G, GLSL_COMMON } from '../core/globals';
import { playerRow, rampRow } from '../core/ramps';
import type { Stage } from '../core/stage';
import { LARGE, SMALL } from '../dice/plates';
import { RELIC_TYPES, type RelicType } from '../dice/relics';
import { LIFT, THICK } from './tiles';

/** 1 to 8, ten wide and fourteen high: the loudest thing on the board. */
const HUGE = [
  '',
  '...####... ..#####... .######... .######... ...####... ...####... ...####... ...####... ...####... ...####... ...####... .########. .########. .########.',
  '..######.. .########. ########## ####..#### ......#### .....##### ....#####. ...#####.. ..#####... .#####.... #####..... ########## ########## ##########',
  '..######.. .########. ########## ###...#### ......#### ...######. ...#####.. ...######. ......#### ###...#### ####..#### ########## .########. ..######..',
  '.....####. ....#####. ...######. ..#######. ..###.###. .####.###. .###..###. ####..###. ###...###. ########## ########## ########## ......###. ......###.',
  '########## ########## ########## ####...... ########.. #########. ########## ......#### ......#### ###...#### ####..#### ########## .########. ..######..',
  '...#####.. ..######.. .#####.... .####..... ####...... ########.. #########. ########## ####..#### ####..#### ####..#### ########## .########. ..######..',
  '########## ########## ########## ......#### .....####. .....####. ....####.. ....####.. ...####... ...####... ...####... ..####.... ..####.... ..####....',
  '..######.. .########. ####..#### ####..#### ####..#### .########. ..######.. .########. ####..#### ####..#### ####..#### ########## .########. ..######..',
].map((d) => d.split(' '));
const CELL = 14;

/** A die on the board: how wide, which digits, how much each further die adds below it. Pixels of the picture. */
export interface Cut {
  size: number;
  face: 0 | 1 | 2;
  step: number;
  /** Pixels of the picture per pixel of the die. */
  zoom: number;
}
/** What fits where a unit has `n` pixels. Coming nearer gives room to the land, not to the dice: they grow much more slowly. Always whole pixels. */
export function cutFor(n: number): Cut {
  const zoom = n < 96 ? 1 : 2,
    size = Math.max(11, Math.min(27, Math.round(4.1 * (n / zoom) ** 0.42)));
  if (size >= 20) return { size, face: 2, step: 2, zoom };
  if (size >= 15) return { size, face: 1, step: 1, zoom };
  return { size, face: 0, step: 1, zoom };
}

/** Signs of the power-ups in the order of `RELIC_TYPES`: a shield, a bolt, a hammer, a plus. */
const POWERS = [
  '####### ####### ####### .#####. .#####. ..###.. ...#...',
  '...###. ..###.. .###... ####### ...###. ..###.. .##....',
  '####### ####### ####### ..###.. ...#... ...#... ...#...',
  '..###.. ..###.. ####### ####### ####### ..###.. ..###..',
].map((d) => d.split(' '));

const atlas = (): THREE.DataTexture => {
  const data = new Uint8Array(CELL * 9 * CELL * 4);
  [SMALL, LARGE, HUGE, ['', ...POWERS]].forEach((set, row) =>
    set.slice(0, 9).forEach((glyph, n) => {
      if (n)
        [...glyph].forEach((line, y) =>
          [...line].forEach((c, x) => {
            if (c === '#') data[(row * CELL + y) * CELL * 9 + n * CELL + x] = 255;
          }),
        );
    }),
  );
  const t = new THREE.DataTexture(data, CELL * 9, CELL * 4, THREE.RedFormat, THREE.UnsignedByteType);
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
};
const GLYPH: readonly (readonly [w: number, h: number])[] = [
  [6, 8],
  [8, 11],
  [10, 14],
];

/** One die per land, its number on top, the dice below it as a stack. Drawn in one call: `begin`, `put` each, `end`. */
export class Tokens {
  private readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly spot: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly digits = atlas();
  private n = 0;
  cut: Cut = cutFor(30);

  constructor(
    private readonly stage: Stage,
    private readonly capacity: number,
  ) {
    const g = new THREE.PlaneGeometry(1, 1),
      make = () =>
        new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
          THREE.DynamicDrawUsage,
        ) as THREE.InstancedBufferAttribute;
    g.setAttribute('aSpot', (this.spot = make()));
    g.setAttribute('aLook', (this.look = make()));
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: {
          ...G,
          uDigits: { value: this.digits },
          uCut: { value: new THREE.Vector4() },
          uGlyph: { value: new THREE.Vector2() },
          uBack: { value: new THREE.Color() },
        },
        vertexShader: /* glsl */ `
        in vec4 aSpot; in vec4 aLook; uniform vec4 uCut; uniform vec2 uResolution; out vec2 vPx; flat out vec4 vLook; flat out float vSign;
        void main() {
          vec4 c = projectionMatrix * viewMatrix * vec4(aSpot.x, .25, aSpot.y, 1.);
          vec2 box = vec2(uCut.x + 24., uCut.x + 8. * uCut.z + 18.), corner = uv * box;
          vec2 px = floor((c.xy * .5 + .5) * uResolution + .5) + vec2(0., floor(aSpot.z + .5)) + (corner - vec2(floor(uCut.x * .5) + 12., floor(uCut.x * .5) + 5.)) * uCut.w;
          vPx = corner; vLook = aLook; vSign = aSpot.w;
          gl_Position = vec4(px / uResolution * 2. - 1., c.z, 1.);
        }`,
        fragmentShader: /* glsl */ `
        layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oInfo;
        ${GLSL_COMMON}
        uniform sampler2D uDigits; uniform vec4 uCut; uniform vec2 uGlyph; uniform vec3 uBack; in vec2 vPx; flat in vec4 vLook; flat in float vSign;
        /** Rounded box from its lower left. */
        bool box(vec2 p, vec2 size, float r) { vec2 d = max(vec2(0.), max(r - p - .5, p + .5 + r - size)); return all(greaterThanEqual(p, vec2(0.))) && all(lessThan(p, size)) && d.x + d.y <= r - .5; }
        void main() {
          float n = vLook.x, row = vLook.y, back = vLook.z, flash = vLook.w, S = uCut.x, stack = (n - 1.) * uCut.z + 2.;
          vec2 p = floor(vPx) - vec2(12., 3.); vec3 c; float dim = back;
          // a power-up hangs at the upper right corner of the die
          vec2 m = p - vec2(S - 5., S + stack - 7.); float kind = floor(vSign), there = fract(vSign) * 2.;
          bool badge = kind > .5 && distance(m + .5, vec2(6.5)) < 6.6 * there;
          if (badge) {
            vec2 g = m - 3.; c = ramp(row, .06) * .7; if (distance(m + .5, vec2(6.5)) < 5.6 * there) c = vec3(.06, .08, .17);
            vec3 tone = kind < 1.5 ? vec3(.5, .86, 1.) : kind < 2.5 ? vec3(1., .82, .3) : kind < 3.5 ? vec3(1., .56, .3) : vec3(.6, .95, .45);
            if (there > .9 && all(greaterThanEqual(g, vec2(0.))) && all(lessThan(g, vec2(7.))) && texelFetch(uDigits, ivec2(int(kind) * ${CELL} + int(g.x), 3 * ${CELL} + int(6. - g.y)), 0).r > .5) c = tone;
          } else if (box(p - vec2(0., stack), vec2(S), 2.)) {
            vec2 f = p - vec2(0., stack); c = ramp(row, .95);
            if (f.y > S - 1.5) c = vec3(1.); else if (f.y < 1.) c = ramp(row, .82);
            // engraved: the digit in the darkest shade of its ruler
            vec2 g = f - floor((vec2(S) - uGlyph) * .5); ivec2 cell = ivec2(int(n + .5) * ${CELL}, (int(uCut.y) + 0) * ${CELL});
            if (all(greaterThanEqual(g, vec2(0.))) && all(lessThan(g, uGlyph)) && texelFetch(uDigits, cell + ivec2(int(g.x), int(uGlyph.y - 1. - g.y)), 0).r > .5) c = ramp(row, .06) * .8;
            c = mix(c, vec3(1.3, 1.25, 1.1), flash);
          } else if (box(p, vec2(S, S + stack), 2.)) {
            // the dice below: one line each
            float l = mod(p.y, uCut.z); c = ramp(row, uCut.z > 1.5 ? (l < 1. ? .56 : .82) : (mod(p.y, 2.) < 1. ? .69 : .82)); if (p.y < 1.) c = ramp(row, .44);
          } else if (box(p + 1., vec2(S + 2., S + stack + 2.), 3.)) c = ramp(row, .06) * .7;
          else if (n > 7.5 && p.y >= S + stack + 1.) {
            // a full garrison wears a crown
            vec2 k = p - vec2(floor(S * .5), S + stack + 1.); float x = abs(k.x); float top = mod(x, 4.) < 1. ? 5. : mod(x, 4.) < 2. || mod(x, 4.) > 2.5 ? 3. : 2.;
            if (x > 5. || k.y > top) discard; c = x > 4.5 || k.y < 1. ? ramp(${rampRow('bone')}., .56) : ramp(${rampRow('bone')}., .95);
          } else discard;
          c = mix(c, mix(vec3(dot(c, vec3(.3, .5, .2))), uBack, .6), dim * .5);
          oColor = vec4(c, 1.); oInfo = vec4(.5, .5, 0., 0.);
        }`,
      }),
      capacity,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    stage.add(this.mesh, { shadow: false });
  }

  begin(back: THREE.Color): void {
    this.n = 0;
    const { rig, height } = this.stage,
      c = (this.cut = cutFor(height / rig.now.height)),
      u = this.mesh.material.uniforms;
    (u.uCut.value as THREE.Vector4).set(c.size, c.face, c.step, c.zoom);
    (u.uGlyph.value as THREE.Vector2).set(...GLYPH[c.face]);
    (u.uBack.value as THREE.Color).copy(back);
  }
  /** From the place of `count` dice to the upper edge of what lies there, in units. `lift` as in `put`. */
  top(count: number, lift: number): number {
    const { rig, height } = this.stage,
      { size, step, zoom } = this.cut,
      crown = count > 7 ? 6 : 1;
    return THICK + LIFT * lift + ((size / 2 + Math.max(0, count - 1) * step + crown) * zoom * rig.now.height) / height;
  }
  /** `lift` 0..1: how far its tile is raised; `hop`: units above it; `back` 0..1: it steps back with its land. */
  put(
    x: number,
    z: number,
    count: number,
    owner: number,
    lift: number,
    hop: number,
    back: number,
    flash: number,
    sign: { type: RelicType; there: number } | null = null,
  ): void {
    if (this.n >= this.capacity || count < 1) return;
    const i = this.n++,
      px = this.stage.height / this.stage.rig.now.height;
    this.spot.setXYZW(
      i,
      x,
      z,
      Math.round((THICK + LIFT * lift) * px) + Math.round(hop * px),
      sign ? 1 + RELIC_TYPES.indexOf(sign.type) + Math.min(0.5, sign.there * 0.5) : 0,
    );
    this.look.setXYZW(i, Math.min(8, count), playerRow(owner), back, flash);
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.spot.needsUpdate = this.look.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.digits.dispose();
    this.mesh.dispose();
  }
}
