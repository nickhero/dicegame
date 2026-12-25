import * as THREE from 'three';
import { createRampTexture } from './ramps';

/** Uniforms every material shares by reference: written once per picture by the stage and the atmosphere. */
export const G = {
  uTime: { value: 0 },
  uRamps: { value: createRampTexture() as THREE.Texture },
  /** Direction TO the sun (or moon). */
  uSunDir: { value: new THREE.Vector3(-0.5, 0.75, 0.35).normalize() },
  /** How far sunlight lifts a surface along its ramp, 0..1. */
  uSunPower: { value: 0.62 },
  /** How far the open sky lifts it, 0..1. */
  uSkyPower: { value: 0.3 },
  /** Tints for lit and shaded parts, around 1. */
  uSunTint: { value: new THREE.Color(1.06, 1.0, 0.92) },
  uShadeTint: { value: new THREE.Color(0.86, 0.9, 1.08) },
  /** Extra light on everything, for lightning. */
  uFlash: { value: 0 },
  uShadowMap: { value: null as THREE.Texture | null },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowTexel: { value: 1 / 2048 },
  /** How bright windows, lanterns and fires burn, 0 at noon .. 1 at night. */
  uNight: { value: 0 },
  /** Drifting shadows of clouds: strength 0..1, offset in units. */
  uCloudShade: { value: 0.35 },
  uCloudDrift: { value: new THREE.Vector2() },
  /** Lamps, fires, spells: a picture of all lights from above. */
  uLights: { value: null as THREE.Texture | null },
  uLightsSpan: { value: new THREE.Vector2(44, 44) },
  uReflection: { value: null as THREE.Texture | null },
  uReflectionMatrix: { value: new THREE.Matrix4() },
  /** Everything below this height is cut away (used while drawing the reflection). */
  uClipY: { value: -1000 },
  /** Low-resolution pixel the picture starts at, so dithering sticks to the world when the camera pans. */
  uPixelOrigin: { value: new THREE.Vector2() },
  /** Wind: direction in xz, strength 0..1 in z of the vector. */
  uWind: { value: new THREE.Vector3(1, 0.3, 0.4) },
  /** Depth of what is already drawn, for effects drawn afterwards. */
  uSceneDepth: { value: null as THREE.Texture | null },
  /** And what it is: `line` in blue, `group / 16` in alpha. */
  uSceneInfo: { value: null as THREE.Texture | null },
  uResolution: { value: new THREE.Vector2(960, 540) },
};

export const GLSL_COMMON = /* glsl */ `
precision highp float;
precision highp int;
uniform float uTime, uSunPower, uSkyPower, uFlash, uShadowTexel, uCloudShade, uClipY, uNight;
uniform sampler2D uRamps, uShadowMap, uLights;
uniform vec3 uSunDir, uSunTint, uShadeTint, uWind;
uniform mat4 uShadowMatrix;
uniform vec2 uCloudDrift, uLightsSpan, uPixelOrigin, uResolution;

float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return vnoise(p) * .55 + vnoise(p * 2.03 + 17.) * .29 + vnoise(p * 4.1 + 41.) * .16; }
/** 4x4 ordered dither, -0.5..0.5, fixed to the world. */
float bayer(vec2 fragCoord) {
  ivec2 p = ivec2(mod(floor(fragCoord) + uPixelOrigin, 4.));
  int i = p.x + p.y * 4;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i]) + .5) / 16. - .5;
}
/** Step of a ramp for a brightness of 0..1. */
vec3 ramp(float row, float v) { return texelFetch(uRamps, ivec2(clamp(int(floor(v * 8.)), 0, 7), int(row + .5)), 0).rgb; }
float cloudShade(vec2 xz) { return smoothstep(.5, .62, fbm(xz * .16 + uCloudDrift)) * uCloudShade; }
float sunlight(vec3 p, vec3 n) {
  vec4 s = uShadowMatrix * vec4(p + n * .05, 1.);
  vec3 c = s.xyz / s.w;
  if (any(lessThan(c, vec3(0.))) || any(greaterThan(c, vec3(1.)))) return 1.;
  float lit = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1) - .5;
    lit += step(c.z - .0016, texture(uShadowMap, c.xy + o * uShadowTexel).r);
  }
  return lit * .25;
}
/** Light of lamps and spells at a point, coloured. However many lamps stand together, it stays below 1.5. */
vec3 lamplight(vec3 p, vec3 n) {
  // the picture of the lamps has north at its top
  vec2 uv = (p.xz + n.xz * .35) * vec2(1., -1.) / uLightsSpan + .5;
  vec3 l = texture(uLights, uv).rgb * exp(-max(p.y - .8, 0.) * .45);
  return l * 1.5 / (1. + max(l.r, max(l.g, l.b)));
}
`;
