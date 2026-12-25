import * as THREE from 'three';
import { rampMaterial } from '../core/material';
import { rampRow } from '../core/ramps';
import type { Stage } from '../core/stage';
import { dieGeometry } from './geometry';
import { DIE } from './slots';

/** One die as it is drawn. Whoever moves dice owns these records and changes them in place. */
export interface Die {
  p: THREE.Vector3;
  q: THREE.Quaternion;
  s: THREE.Vector3;
  /** Row of the colour ramp. */
  row: number;
  /** Neighbours with different groups get a line between them. */
  group: number;
  /** Its pips shine, 0..1. */
  lit: number;
  /** The whole body flashes, 0..1. */
  flash: number;
  /** Gilded edges, 0..1. */
  gild: number;
  /** A band of light runs over it: 0 = below, 1 = above, outside of that nothing. */
  gleam: number;
  /** A borrowed die made of light (charge), 0..1. */
  ghost: number;
  /** Drawn this many units nearer to the viewer, so no tree and no roof hides a rolling die. */
  near: number;
}

export const newDie = (row = 0, group = 0): Die => ({
  p: new THREE.Vector3(),
  q: new THREE.Quaternion(),
  s: new THREE.Vector3(1, 1, 1),
  row,
  group,
  lit: 0,
  flash: 0,
  gild: 0,
  gleam: -1,
  ghost: 0,
  near: 0,
});

const H = (DIE / 2).toFixed(4);

const VERTEX = /* glsl */ `
in vec4 aLook; in vec4 aLight; flat out vec4 vLook; flat out vec4 vLight; out vec3 vLN;`;

const FRAGMENT = /* glsl */ `
flat in vec4 vLook; flat in vec4 vLight; in vec3 vLN; uniform float uUnitsPerPixel;
/** Distance to the nearest pip of a value; the face runs from -1 to 1. */
float pips(vec2 uv, int value) {
  const float o = .54; float d = 9.;
  if ((value & 1) == 1) d = length(uv);
  if (value > 1) d = min(d, min(length(uv - vec2(-o, o)), length(uv - vec2(o, -o))));
  if (value > 3) d = min(d, min(length(uv - vec2(o, o)), length(uv - vec2(-o, -o))));
  if (value == 6) d = min(d, min(length(uv - vec2(-o, 0.)), length(uv - vec2(o, 0.))));
  return d;
}`;

const SURFACE = /* glsl */ `
float lit = vLight.x, flash = vLight.y, gild = vLight.z, gleam = vLight.w, ghost = vLook.z;
bool fine = uUnitsPerPixel < .03;
vec3 a = abs(vLN); bool face = max(a.x, max(a.y, a.z)) > .985;
vec2 uv; int value;
if (a.x > a.y && a.x > a.z) { uv = vL.zy; value = vLN.x > 0. ? 2 : 5; } else if (a.y > a.z) { uv = vL.xz; value = vLN.y > 0. ? 1 : 6; } else { uv = vL.xy; value = vLN.z > 0. ? 3 : 4; }
uv /= ${H};
s.row = vLook.x; s.group = 4. + vLook.y; s.bias = -.03 - .13 * max(s.N.y, 0.);
float far = max(abs(uv.x), abs(uv.y)), px = uUnitsPerPixel / ${H};
if (!face) {
  s.bias += .1;
  if (fine && vnoise(vL.xy * 17. + vL.z * 23. + vLook.x * 5. + vLook.y * 9.) > .74) { s.row = ${rampRow('bone')}.; s.bias -= .22; }
  if (gild > .5 && s.N.y > .2) { s.row = ${rampRow('gold')}.; s.bias += .06; }
} else {
  float d = pips(uv, value), r = fine ? .2 : .22;
  if (fine) {
    s.bias += (vnoise(vec2(uv.x * 2.2 + vLook.y * 7., uv.y * 15.)) - .5) * .11;
    if (abs(far - .84) < px * .6) s.bias -= .15;
  }
  if (d < r && !fine && s.N.y < .5 && lit < .02) s.bias -= .17; // from afar only the upper side counts
  else if (d < r) {
    s.row = ${rampRow('bone')}.; s.bias = .2 - .13 * max(s.N.y, 0.);
    if (fine && d > r - px * .9 && uv.y > 0.) s.bias -= .2;
    if (lit > .02) { s.row = ${rampRow('gold')}.; s.bias = .1 + lit * .4; s.glow = max(s.glow, lit); }
  } else if (fine && d < r + px * 1.1) s.bias -= .24;
  else if (lit > .02 && d < r + .16) s.bias += lit * .16;
}
if (lit > .02) {
  // read by its own light: the same in every weather, in no shadow
  vec3 eye = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); float day = uSkyPower * (.72 + .28 * s.N.y) + uSunPower * max(dot(s.N, uSunDir), 0.);
  s.bias = mix(s.bias, s.bias * .6 + .26 + .32 * max(dot(s.N, eye), 0.) + .1 * s.N.y - day, lit); s.P.y += 60. * step(.5, lit);
}
if (gleam > -.5) { float g = abs((vL.x + vL.y - vL.z) / ${H} * .33 - (gleam * 3. - 1.5)); if (g < .22) s.bias += .3; }
if (ghost > .02) { s.row = ${rampRow('ember')}.; bool pip = face && pips(uv, value) < .22; if (pip) { s.row = ${rampRow('bone')}.; s.bias = 1.; s.glow = 1.; } else { s.bias += (lit > .5 ? -.08 : .1) + .06 * sin(uTime * 17. + vL.y * 11.); s.glow = max(s.glow, face ? 0. : .7); } }
if (flash > .02) { s.bias += flash * .6; s.glow = max(s.glow, flash * .82); }`;

/** Every die of the board in one draw call: `begin`, `put` each, `end`. */
export class DiceMesh {
  readonly mesh: THREE.InstancedMesh;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly light: THREE.InstancedBufferAttribute;
  private readonly material: THREE.ShaderMaterial;
  private readonly m = new THREE.Matrix4();
  private readonly grow = new THREE.Vector3();
  private n = 0;

  constructor(
    private readonly stage: Stage,
    private readonly capacity: number,
    private readonly fromAbove = false,
  ) {
    const g = dieGeometry(DIE, 0.075),
      dyn = () =>
        new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(
          THREE.DynamicDrawUsage,
        ) as THREE.InstancedBufferAttribute;
    g.setAttribute('aLook', (this.look = dyn()));
    g.setAttribute('aLight', (this.light = dyn()));
    this.material = rampMaterial({
      dither: 0.12,
      vertex: VERTEX,
      fragment: FRAGMENT,
      surface: SURFACE,
      uniforms: { uUnitsPerPixel: { value: 0.04 } },
      displace: 'vLook = aLook; vLight = aLight; vLN = normal;',
      project: 'gl_Position.z += projectionMatrix[2][2] * vLook.w;',
    });
    this.mesh = new THREE.InstancedMesh(g, this.material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    stage.add(this.mesh);
  }

  begin(): void {
    this.n = 0;
    this.material.uniforms.uUnitsPerPixel.value = this.stage.rig.now.height / this.stage.height;
  }
  put(d: Die): void {
    const i = this.n;
    if (i >= this.capacity || d.s.x <= 0.001) return;
    this.mesh.setMatrixAt(i, this.m.compose(d.p, d.q, d.s));
    // seen from straight above, only its size tells how high a die flies
    if (this.fromAbove) this.mesh.setMatrixAt(i, this.m.scale(this.grow.setScalar(1 + Math.max(0, d.p.y) * 0.13)));
    this.look.setXYZW(i, d.row, d.group, d.ghost, d.near);
    this.light.setXYZW(i, d.lit, d.flash, d.gild, d.gleam);
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.look.needsUpdate = true;
    this.light.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}
