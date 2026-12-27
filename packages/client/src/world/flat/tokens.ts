import * as THREE from 'three';
import { G, GLSL_COMMON } from '../core/globals';
import { playerRow, rampRow } from '../core/ramps';
import type { Stage } from '../core/stage';
import { RELIC_TYPES, type RelicType } from '../dice/relics';
import { cutFor, GLYPH, GLYPH_SIZE, MARGIN, paintDigits, paintStacks, Stuff, type Cut } from './tokenArt';
import { LIFT, THICK } from './tiles';

/** How far a stack of `n` dice starts below its seat, in pixels of the dice: its middle lies on it. */
const sunk = (n: number, step: number): number => Math.floor(((n - 1) * step) / 2);

const picture = (data: Uint8Array, w: number): THREE.DataTexture => {
  const t = new THREE.DataTexture(data, w, data.length / 2 / w, THREE.RGFormat, THREE.UnsignedByteType);
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
};

/** How a token is drawn at a moment. */
export interface Look {
  count: number;
  owner: number;
  /** 0..1: how far its tile is raised. */
  lift: number;
  /** Units above it. */
  hop: number;
  /** 0..1: it steps back with its land. */
  back: number;
  /** 0..1: its dice light up. */
  flash: number;
  /** The number before this one, and how far the change has come, 0..1: the old one rolls out, the new one in. */
  was: number;
  roll: number;
  /** 0..1: where a gleam is on its way across the face, or below 0. */
  gleam: number;
  sign: { type: RelicType; there: number } | null;
}

/** The dice of every land on the map, all in one call: `begin`, `put` each, `end`. */
export class Tokens {
  private readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly spot: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly move: THREE.InstancedBufferAttribute;
  private readonly digits = picture(paintDigits(), GLYPH * 9);
  /** The stacks in every size that was needed so far. */
  private readonly sheets = new Map<number, { map: THREE.DataTexture; w: number; h: number }>();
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
    g.setAttribute('aMove', (this.move = make()));
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: {
          ...G,
          uDigits: { value: this.digits },
          uStacks: { value: null },
          uCut: { value: new THREE.Vector4() },
          uCell: { value: new THREE.Vector2() },
          uGlyph: { value: new THREE.Vector2() },
          uBack: { value: new THREE.Color() },
        },
        vertexShader: /* glsl */ `
        in vec4 aSpot; in vec4 aLook; in vec4 aMove; uniform vec4 uCut; uniform vec2 uCell, uResolution;
        out vec2 vPx; flat out vec4 vLook, vMove; flat out float vSign;
        void main() {
          vec4 c = projectionMatrix * viewMatrix * vec4(aSpot.x, .25, aSpot.y, 1.);
          vec2 corner = uv * uCell, seat = vec2(${MARGIN}., ${MARGIN}. + uCut.z + floor((aLook.x - 1.) * uCut.z * .5)) + uCut.x * .5;
          vec2 px = floor((c.xy * .5 + .5) * uResolution + .5) + vec2(0., floor(aSpot.z + .5)) + (corner - floor(seat)) * uCut.w;
          vPx = corner; vLook = aLook; vMove = aMove; vSign = aSpot.w;
          gl_Position = vec4(px / uResolution * 2. - 1., c.z, 1.);
        }`,
        fragmentShader: /* glsl */ `
        layout(location = 0) out vec4 oColor; layout(location = 1) out vec4 oInfo;
        ${GLSL_COMMON}
        uniform sampler2D uDigits, uStacks; uniform vec4 uCut; uniform vec2 uCell, uGlyph; uniform vec3 uBack;
        in vec2 vPx; flat in vec4 vLook, vMove; flat in float vSign;
        /** What a digit is made of at a pixel of the face: stuff and step. */
        vec2 digit(float n, vec2 g) {
          if (n < .5 || any(lessThan(g, vec2(-1.))) || any(greaterThan(g, uGlyph))) return vec2(0.);
          return floor(texelFetch(uDigits, ivec2(int(n + .5) * ${GLYPH} + int(g.x) + 1, int(uCut.y) * ${GLYPH} + int(g.y) + 1), 0).rg * 255. + .5);
        }
        void main() {
          float n = vLook.x, row = vLook.y, back = vLook.z, S = uCut.x, rim = uCut.y > .5 ? 2. : 1.;
          vec2 p = floor(vPx); p.y = uCell.y - 1. - p.y;
          vec2 f = p - vec2(${MARGIN}., ${MARGIN}. + (8. - n) * uCut.z); vec3 c;
          // a power-up hangs at the upper right corner of the die
          vec2 m = f - vec2(S - 6., -6.); float kind = floor(vSign), there = fract(vSign) * 2.;
          if (kind > .5 && distance(m + .5, vec2(6.5)) < 6.6 * there) {
            vec2 g = m - 3.; c = ramp(row, .06) * .7; if (distance(m + .5, vec2(6.5)) < 5.6 * there) c = vec3(.06, .08, .17);
            vec3 tone = kind < 1.5 ? vec3(.5, .86, 1.) : kind < 2.5 ? vec3(1., .82, .3) : kind < 3.5 ? vec3(1., .56, .3) : vec3(.6, .95, .45);
            if (there > .9 && all(greaterThanEqual(g, vec2(0.))) && all(lessThan(g, vec2(7.))) && texelFetch(uDigits, ivec2(int(kind) * ${GLYPH} + int(g.x) + 1, 3 * ${GLYPH} + int(g.y) + 1), 0).r > 0.) c = tone;
          } else {
            vec2 a = floor(texelFetch(uStacks, ivec2(int(n + .5) * int(uCell.x) + int(p.x), int(p.y)), 0).rg * 255. + .5);
            if (a.x < .5) discard;
            // it lights up all around, never behind the digit
            bool hollow = all(greaterThanEqual(f, vec2(rim))) && all(lessThan(f, vec2(S - rim)));
            if (!hollow && a.x < ${Stuff.ink}.) a.y = min(7., a.y + floor(vLook.w * 5. + .5));
            if (hollow) {
              vec2 g = f - floor((S - uGlyph) * .5); float way = vMove.x > n ? -1. : 1., k = floor((1. - vMove.y) * S + .5) * way;
              vec2 d = digit(n, g - vec2(0., k)); if (d.x < .5 && vMove.y < 1.) d = digit(vMove.x, g - vec2(0., k - S * way));
              if (d.x > .5) a = d;
            }
            if (vMove.z >= 0. && a.x < 3.5 && abs(f.x + f.y - (vMove.z * 2.8 - .4) * S) < S * .14) a.y = min(7., a.y + 2.);
            float tone = (a.y + .5) / 8.;
            c = a.x < ${Stuff.ruler + 0.5} || a.x > ${Stuff.ink + 0.5} ? ramp(row, tone) : a.x < ${Stuff.bone + 0.5} ? ramp(${rampRow('bone')}., tone) : a.x < ${Stuff.gold + 0.5} ? ramp(${rampRow('gold')}., tone) : ramp(row, .06) * .7;
          }
          c = mix(c, mix(vec3(dot(c, vec3(.3, .5, .2))), uBack, .6), back * .5);
          oColor = vec4(c, 1.); oInfo = vec4(.5, .5, 0., 0.);
        }`,
      }),
      capacity,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    stage.add(this.mesh, { shadow: false });
  }

  private sheet(cut: Cut) {
    let s = this.sheets.get(cut.size);
    if (!s) {
      const { data, cell } = paintStacks(cut);
      this.sheets.set(cut.size, (s = { map: picture(data, cell.w * 9), ...cell }));
    }
    return s;
  }
  begin(back: THREE.Color): void {
    this.n = 0;
    const { rig, height } = this.stage,
      c = (this.cut = cutFor(height / rig.now.height)),
      { map, w, h } = this.sheet(c),
      u = this.mesh.material.uniforms;
    u.uStacks.value = map;
    (u.uCell.value as THREE.Vector2).set(w, h);
    (u.uCut.value as THREE.Vector4).set(c.size, c.face, c.step, c.zoom);
    (u.uGlyph.value as THREE.Vector2).set(...GLYPH_SIZE[c.face]);
    (u.uBack.value as THREE.Color).copy(back);
  }
  /** From the seat of `count` dice to the upper edge of what lies there, in units. `lift` as in `Look`. */
  top(count: number, lift: number): number {
    const { rig, height } = this.stage,
      { size, step, zoom } = this.cut,
      n = Math.max(1, count),
      crown = n > 7 ? 7 : 1;
    return THICK + LIFT * lift + ((size / 2 + (n - 1) * step - sunk(n, step) + crown) * zoom * rig.now.height) / height;
  }
  /** How far north of its seat the lowest of `count` dice lies, and every further one from the one below it, in units. */
  stack(count: number, lift: number): { first: number; step: number } {
    const { rig, height } = this.stage,
      { step, zoom } = this.cut,
      px = (zoom * rig.now.height) / height;
    return { first: THICK + LIFT * lift - sunk(Math.max(1, count), step) * px, step: step * px };
  }
  /** How wide a token is, in units. */
  get width(): number {
    return (this.cut.size * this.cut.zoom * this.stage.rig.now.height) / this.stage.height;
  }
  put(x: number, z: number, { count, owner, lift, hop, back, flash, was, roll, gleam, sign }: Look): void {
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
    this.move.setXYZW(i, Math.min(8, was), roll, gleam, 0);
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.spot.needsUpdate = this.look.needsUpdate = this.move.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.digits.dispose();
    for (const s of this.sheets.values()) s.map.dispose();
    this.mesh.dispose();
  }
}
