import * as THREE from 'three';
import { G, GLSL_COMMON } from './globals';
import { FIELD_GLSL, type TerritoryField } from './field';
import { PLAYER_ROW } from './ramps';

/**
 * The one material of solid things. A surface says which ramp it is made of; light chooses the step.
 *
 * Attributes (all optional, 0 when missing), usually made by `Sculpt`:
 *   aRamp  row of the ramp; -1 = colour of whoever owns the territory `aTerr`
 *   aBias  moves the step, -1..1 (0.125 = one step)
 *   aGlow  0..1 shines by itself (windows, lava); above 0.5 it blooms
 *   aSway  how far the wind moves it, in units
 *   aTerr  (per instance) territory id, for owner colours and fog of war
 *   aSeed  (per instance) 0..1, any variation
 *
 * `surface` is GLSL that may change `s` before it is lit:
 *   struct Surf { float row; float bias; vec3 N; vec3 P; float glow; float line; float group; vec3 add; }
 *   line = how dark the outline is (0..1), group = two surfaces with different groups always get a line between them,
 *   add = colour laid on top of the finished surface. `discard` works.
 *   over, overRow = a second ramp laid over the first (0..1), lit in the same step: tinted ground
 */
export interface RampMaterialOptions {
  surface?: string;
  /** Extra declarations for the fragment shader (uniforms, functions, varyings). */
  fragment?: string;
  /** Extra declarations for the vertex shader. */
  vertex?: string;
  /** GLSL that may change `vec3 p` (local), `vec3 n`; after it `vec4 world` is made. */
  displace?: string;
  /** GLSL that may change `gl_Position` (after the wind), e.g. to draw a thing in front of what surrounds it. */
  project?: string;
  uniforms?: Record<string, THREE.IUniform>;
  field?: TerritoryField;
  side?: THREE.Side;
  /** Strength of dithering between two steps, 0..1. */
  dither?: number;
  /** Needs `field`. False: things stay fully visible in fog of war. */
  fogged?: boolean;
}

const VERT = (o: RampMaterialOptions) => /* glsl */ `
#ifndef USE_INSTANCING_ATTR
#endif
in float aRamp; in float aBias; in float aGlow; in float aSway; in float aTerr; in float aSeed;
out vec3 vP; out vec3 vN; out vec3 vL; out float vRow; out float vBias; out float vGlow; flat out float vTerr; flat out float vSeed;
uniform float uTime; uniform vec3 uWind;
${o.vertex ?? ''}
void main() {
  vec3 p = position; vec3 n = normal;
  vRow = aRamp; vBias = aBias; vGlow = aGlow; vTerr = aTerr; vSeed = aSeed; vL = position;
  ${o.displace ?? ''}
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
  m = m * instanceMatrix;
  #endif
  vec4 world = m * vec4(p, 1.);
  float gust = sin(uTime * 1.7 + world.x * .9 + world.z * .7) * .6 + sin(uTime * 3.1 + world.x * 2.3 - world.z) * .25 + .5;
  world.xz += uWind.xy * uWind.z * aSway * gust;
  vP = world.xyz; vN = normalize(mat3(m) * n);
  gl_Position = projectionMatrix * viewMatrix * world;
  ${o.project ?? ''}
}`;

const FRAG = (o: RampMaterialOptions) => /* glsl */ `
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oInfo;
in vec3 vP; in vec3 vN; in vec3 vL; in float vRow; in float vBias; in float vGlow; flat in float vTerr; flat in float vSeed;
uniform float uDither;
${GLSL_COMMON}
${o.field ? FIELD_GLSL : ''}
struct Surf { float row; float bias; vec3 N; vec3 P; float glow; float line; float group; vec3 add; float over; float overRow; };
${o.fragment ?? ''}
void main() {
  if (vP.y < uClipY) discard;
  Surf s = Surf(vRow, vBias, normalize(vN) * (gl_FrontFacing ? 1. : -1.), vP, vGlow, 1., 1., vec3(0.), 0., 0.);
  float veil = 0.;
  ${o.field ? `if (s.row < -.5) s.row = ownerRow(vTerr, s.P.xz);${o.fogged === false ? '' : ' veil = fogOf(vTerr);'}` : `if (s.row < -.5) s.row = ${PLAYER_ROW}.;`}
  ${o.surface ?? ''}
  float ndl = dot(s.N, uSunDir);
  float sun = ndl > 0. ? sunlight(s.P, s.N) * (1. - cloudShade(s.P.xz)) : 0.;
  float direct = max(ndl, 0.) * sun;
  vec3 lamp = lamplight(s.P, s.N);
  float lampV = max(lamp.r, max(lamp.g, lamp.b));
  float v = uSkyPower * (.72 + .28 * s.N.y) + uSunPower * direct + lampV * .34 + uFlash * .5 + s.bias;
  v += bayer(gl_FragCoord.xy) * uDither * .125;
  v = mix(v, max(v, .86), s.glow);
  vec3 c = ramp(s.row, v);
  if (s.over > 0.) c = mix(c, ramp(s.overRow, v), s.over);
  c *= mix(mix(uShadeTint, uSunTint, smoothstep(.05, .5, direct)), vec3(1.), s.glow);
  c *= 1. + floor(lamp * 6. + .5) / 6. * .5;
  // only what shines by itself may bloom
  c = mix(min(c, vec3(.96)), c, step(.5, s.glow));
  c *= 1. + max(s.glow - .5, 0.) * 2.4;
  c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(.42, .46, .62), veil * .85);
  c += s.add;
  oColor = vec4(c, 1.);
  oInfo = vec4(normalize(mat3(viewMatrix) * s.N).xy * .5 + .5, s.line, s.group / 16.);
}`;

export function rampMaterial(o: RampMaterialOptions = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VERT(o),
    fragmentShader: FRAG(o),
    side: o.side ?? THREE.FrontSide,
    uniforms: { ...G, ...(o.field?.uniforms ?? {}), uDither: { value: o.dither ?? 0.3 }, ...(o.uniforms ?? {}) },
  });
}

/**
 * Material for light, magic, smoke: drawn after the solid world, without outlines, hidden behind solid things.
 * `fragment` must set `vec4 color` (rgb may go above 1: that part blooms) from `vP` (world), `vUv`, `vL` (local), `vSeed`.
 */
export function glowMaterial(o: {
  fragment: string;
  declarations?: string;
  vertex?: string;
  displace?: string;
  uniforms?: Record<string, THREE.IUniform>;
  additive?: boolean;
  side?: THREE.Side;
  field?: TerritoryField;
  soft?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    side: o.side ?? THREE.DoubleSide,
    uniforms: { ...G, ...(o.field?.uniforms ?? {}), ...(o.uniforms ?? {}) },
    vertexShader: /* glsl */ `
      in float aSeed; in float aTerr; out vec3 vP; out vec3 vL; out vec3 vN; out vec2 vUv; flat out float vSeed; flat out float vTerr;
      uniform float uTime; uniform vec3 uWind;
      ${o.vertex ?? ''}
      void main() {
        vec3 p = position; vec3 n = normal; vUv = uv; vL = position; vSeed = aSeed; vTerr = aTerr;
        ${o.displace ?? ''}
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
        m = m * instanceMatrix;
        #endif
        vec4 world = m * vec4(p, 1.); vP = world.xyz; vN = normalize(mat3(m) * n);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      layout(location = 0) out vec4 oColor;
      in vec3 vP; in vec3 vL; in vec3 vN; in vec2 vUv; flat in float vSeed; flat in float vTerr;
      ${GLSL_COMMON}
      uniform sampler2D uSceneDepth;
      ${o.field ? FIELD_GLSL : ''}
      ${o.declarations ?? ''}
      void main() {
        float behind = texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r - gl_FragCoord.z;
        if (behind < 0.) discard;
        vec4 color = vec4(0.);
        ${o.fragment}
        ${o.soft ? `color.a *= clamp(behind * ${(140 / o.soft).toFixed(1)}, 0., 1.);` : ''}
        oColor = color;
      }`,
  });
}

/** Depth only, for the shadow map. */
export function shadowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `void main() { mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
      m = m * instanceMatrix;
      #endif
      gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.); }`,
    fragmentShader: 'precision highp float; out vec4 o; void main() { o = vec4(1.); }',
  });
}
