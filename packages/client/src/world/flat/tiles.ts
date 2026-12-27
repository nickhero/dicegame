import * as THREE from 'three';
import type { BoardContext, BoardFocus, TerritoryView, Tick, WorldPart } from '../contract';
import type { Mood, Rgb } from '../atmosphere/moods';
import { FIELD_GLSL } from '../core/field';
import { G, GLSL_COMMON } from '../core/globals';
import { NEUTRAL_ROW, PLAYER_ROW } from '../core/ramps';
import { PLATE_GLSL, signs, tileTexture } from './paint';
import { SHORE, tileMask } from './tileShape';

/** Height of a tile and how far a chosen one is lifted, in units: they show as a side below it. */
export const THICK = 0.14;
export const LIFT = 0.14;
/** The deal at the start: seconds until every tile lies. */
const DEAL = 1.5;

const mix = (a: Rgb, b: Rgb, k: number): Rgb => a.map((v, i) => v + (b[i] - v) * k) as Rgb;
const NIGHT_INK: Rgb = [0.035, 0.05, 0.13];

const FRAGMENT = /* glsl */ `
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oInfo;
in vec3 vP;
${GLSL_COMMON}
${FIELD_GLSL}
uniform sampler2D uTiles;
uniform float uPx, uDim, uDeal;
uniform vec3 uDeep, uMid, uShoal, uFoam, uInk;
uniform sampler2D uSigils;
${PLATE_GLSL}
const vec3 IVORY = vec3(1., .965, .87);

/** Is there a tile? A tile grows out of its seat when it is dealt. What lies under its face ('least' above .5) must not peep out beside it. */
bool tile(vec2 p, float least, out float id) {
  vec2 uv = (p + uMapSize * .5) / uMapSize;
  if (texture(uTiles, uv).r <= least) return false;
  id = territoryAt(p); if (id < 0.) return false;
  if (uDeal > 9.) return true;
  vec2 seat = fieldRow(id, 2).yz; float t = uDeal - hash21(vec2(id, 3.)) * .3 - length(seat) * .045;
  return distance(p, seat) < t * 9.;
}
bool tile(vec2 p) { float id; return tile(p, .5, id); }
float tall(float id) { vec4 f = flagsOf(id); return floor((${THICK} + ${LIFT} * f.x + .06 * f.z + .05 * pulseOf(id)) / uPx + .5); }

vec3 water(vec2 q, float out_) {
  float swell = sin(uTime * .7 + vnoise(q * .5) * 6.) * .03;
  vec3 c = uDeep;
  float d = out_ + swell;
  if (d < .34) c = uShoal; else if (d < .34 + uPx * 1.2) c = uFoam; else if (d < .85) c = mix(uMid, uShoal, .35);
  else if (d < .85 + uPx) c = mix(uMid, uFoam, .35); else if (d < 1.7) c = uMid; else if (d < 1.7 + uPx) c = mix(uMid, uFoam, .13);
  if (d > 2.) {
    // a few strokes of waves that come and go
    vec2 cell = floor(q / vec2(1.9, .9)), in_ = q - cell * vec2(1.9, .9); float r = hash21(cell), t = fract(uTime * .07 + r);
    if (r > .62) {
      float x = in_.x - .5 - r * .5, w = .34 * sin(t * 3.14159), y = in_.y - .45 - abs(fract(x * 3.) - .5) * .09;
      if (abs(x) < w && abs(y) < uPx * .6) c = mix(uDeep, uFoam, .3);
    }
  }
  return c;
}

vec3 ground(vec2 q) { float row = plateRow(q, uPx); return row < 0. ? uInk : ramp(row, .2); }

void main() {
  vec2 q = vP.xz; float coast = distancesAt(q).y - ${SHORE}, id = -1., under = 0.; vec2 at = q; bool face = false;
  int most = int((${(THICK + LIFT + 0.12).toFixed(2)}) / uPx) + 1;
  // the ground is seen from above and a little from the south: what lies further south and is tall enough covers it
  if (coast > -.7) for (int k = min(most, 24); k >= 0; k--) {
    vec2 p = q + vec2(0., float(k) * uPx); float who;
    if (!tile(p, .5, who)) continue;
    float h = tall(who); if (float(k) > h || (float(k) < h && !tile(p, .54, who))) continue;
    id = who; at = p; face = float(k) == h; under = h - float(k); break;
  }
  vec3 c; float shade = cloudShade(q) * .3;
  if (id < 0.) {
    c = coast > 0. ? ground(q) : water(q, -coast);
    if (tile(q - vec2(uPx, 3. * uPx))) c *= .62;
    if (coast <= 0.) c *= 1. - shade * .35;
    c = mix(c, c * .8, uDim * step(0., coast));
  } else {
    vec4 f = flagsOf(id); float row = ownerRow(id, at), fog = fogOf(id), pulse = pulseOf(id), wave = waveOf(id, at);
    if (fog > .5) row = ${NEUTRAL_ROW}.;
    if (!face) c = ramp(row, under > tall(id) - 1.5 ? .2 : .32);
    else {
      c = ramp(row, .56);
      bool up = !tile(at - vec2(0., uPx)), left = !tile(at - vec2(uPx, 0.)), right = !tile(at + vec2(uPx, 0.)), down = !tile(at + vec2(0., uPx)), rim = up || left || right || down;
      if (fog > .5) {
        ivec2 p = ivec2(floor(at * 16.)); float drift = fbm(at * .8 + uTime * .05);
        c = ramp(row, .2); if (((p.x + p.y) & 7) < 2) c = ramp(row, .32); c = mix(c, ramp(row, .44), .3 * smoothstep(.4, .62, drift));
        if (up) c = ramp(row, .44);
      } else {
        c = mix(c, ramp(row, .69), .34 * weave(row - ${PLAYER_ROW}., at, uPx));
        if (up) c = ramp(row, .82); else if (left) c = ramp(row, .69); else if (!tile(at - vec2(0., 2. * uPx))) c = ramp(row, .69);
        if (down) c = ramp(row, .44);
        float sun = sunlight(vec3(at.x, ${THICK}, at.y), vec3(0., 1., 0.));
        c = mix(ramp(row, .32), c, .35 + .65 * sun);
        if (wave < .3 && wave > -.06) c = mix(IVORY, ramp(row, .95), smoothstep(0., .3, wave));
      }
      float edge = max(f.x, f.y), wide = rim || !tile(at - vec2(0., 2. * uPx)) || !tile(at + vec2(0., 2. * uPx)) || !tile(at - vec2(2. * uPx, 0.)) || !tile(at + vec2(2. * uPx, 0.)) ? 1. : 0.;
      c = mix(c, ramp(row, .69), .25 * f.z + .22 * f.y);
      if (rim) c = mix(c, IVORY, f.w * (1. - uDim) * (.5 + .22 * sin(uTime * 2.6 + id)));
      if (rim) c = mix(c, IVORY, f.z * .6);
      if (rim && allyOf(id) > .5 && mod(floor((at.x - at.y) * 8.), 2.) < 1.) c = ramp(row, .95);
      if (wide > .5 && f.x > .5) c = IVORY;
      if (wide > .5 && f.y > .5) c = mod(floor((at.x + at.y) / uPx / 4. - uTime * 5.), 2.) < 1. ? IVORY : ramp(row, .32);
    }
    c = mix(c, vec3(1.15, 1.1, .95), min(.75, pulse * .55));
    float back = uDim * (1. - min(1., max(max(f.x, f.y), f.z)));
    c = mix(c, mix(vec3(dot(c, vec3(.3, .5, .2))), uMid, .72), back * .52);
  }
  c *= 1. + lamplight(vec3(q.x, 0., q.y), vec3(0., 1., 0.)) * .8;
  oColor = vec4(c + uFlash * .15, 1.);
  oInfo = vec4(.5, .5, 0., 0.);
}`;

/** The board as a game on the table: every land a tile, seen from straight above. Takes the place of `Terrain`. */
export class Tiles implements WorldPart {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly mask: THREE.DataTexture;
  private readonly sigils = signs();
  private dimmed = false;
  private deal = 0;

  constructor(
    private readonly ctx: BoardContext,
    private readonly mood: () => Mood,
  ) {
    const { stage, field, layout } = ctx,
      t = (this.mask = tileTexture(tileMask(layout), layout));
    const color = () => ({ value: new THREE.Color() });
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms: {
          ...G,
          ...field.uniforms,
          uTiles: { value: t },
          uPx: { value: 0.03 },
          uDim: { value: 0 },
          uDeal: { value: 0 },
          uDeep: color(),
          uMid: color(),
          uShoal: color(),
          uFoam: color(),
          uInk: color(),
          uSigils: { value: this.sigils },
        },
        vertexShader:
          'out vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
        fragmentShader: FRAGMENT,
      }),
    );
    this.mesh.frustumCulled = false;
    stage.add(this.mesh, { shadow: false });
  }

  /** Lays the tiles out one after the other, as at the start of a match. */
  lay(): void {
    this.deal = 0;
  }
  sync(_views: readonly TerritoryView[], _instant: boolean): void {
    /* the field has said it all */
  }
  setFocus(f: BoardFocus): void {
    this.dimmed = f.selectedId !== null || f.fortifyFrom !== null;
  }

  /** What steps back sinks into this colour. */
  get back(): THREE.Color {
    return this.mesh.material.uniforms.uMid.value as THREE.Color;
  }
  /** How much of the picture steps back while a land is chosen, 0..1. */
  get dim(): number {
    return this.mesh.material.uniforms.uDim.value as number;
  }

  update({ dt }: Tick): void {
    const u = this.mesh.material.uniforms,
      { rig, height, options } = this.ctx.stage,
      { sea } = this.mood();
    this.deal += options.calm ? 99 : dt;
    u.uDeal.value = this.deal > DEAL ? 99 : this.deal;
    u.uPx.value = rig.now.height / height;
    u.uDim.value += ((this.dimmed ? 1 : 0) - u.uDim.value) * Math.min(1, dt * 9);
    // the sea keeps the hour, but stays the quietest thing in the picture
    (u.uDeep.value as THREE.Color).setRGB(...mix(sea[0], NIGHT_INK, 0.5));
    (u.uMid.value as THREE.Color).setRGB(...mix(sea[1], NIGHT_INK, 0.4));
    (u.uShoal.value as THREE.Color).setRGB(...mix(sea[2], NIGHT_INK, 0.25));
    (u.uFoam.value as THREE.Color).setRGB(...mix(sea[5], NIGHT_INK, 0.2));
    (u.uInk.value as THREE.Color).setRGB(...mix(mix(sea[0], NIGHT_INK, 0.6), [0, 0, 0], 0.42));
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mask.dispose();
    this.sigils.dispose();
  }
}
