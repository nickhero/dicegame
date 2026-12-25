import { rampRow, type RampName } from '../core/ramps';
import { rampMaterial } from '../core/material';
import type { TerritoryField } from '../core/field';
import type * as THREE from 'three';

const row = (name: RampName) => `${rampRow(name)}.`;
const among = (a: RampName, b: RampName) => `(s.row > ${rampRow(a)}. - .5 && s.row < ${rampRow(b)}. + .5)`;

/**
 * Vertex part shared by everything that stands on the land. `presence` is 0 while fog hides the territory and
 * 1 in clear view; `hop` lets things jump when a conquest or a pulse runs through under them. Thin things that
 * sway far (reeds, corn) get almost no outline, or they would be nothing but outline.
 */
const STANDING_GLSL = /* glsl */ `
uniform sampler2D uField;
vec4 standing(float id, int line) { return texelFetch(uField, ivec2(int(id + .5), line), 0); }
float frontAt(float id, vec2 xz) { return id < -.5 ? 9. : standing(id, 0).z - distance(xz, standing(id, 2).yz); }
float presence(float id) { return id < -.5 ? 1. : 1. - smoothstep(.2, .7, standing(id, 2).x); }
float hop(float id, vec2 xz) { if (id < -.5) return 0.; float w = frontAt(id, xz); return (w > 0. && w < 2. ? sin(w * 1.5708) * .3 : 0.) + standing(id, 2).w * .12; }
`;

const SURFACE = /* glsl */ `
bool owned = vRow < -.5;
if (${among('oak', 'cherry')} || ${among('marsh', 'marsh')} || ${among('grass', 'autumn')}) {
  vec3 q = s.P * 9.; float a = vnoise(q.xy + q.z * .8), b = vnoise(q.zy * 1.1 + 9.);
  s.N = normalize(s.N + vec3(a - .5, (b - .5) * .8, .5 - b) * .9); s.bias += (a - .5) * .16;
} else if (${among('rock', 'basalt')} || ${among('slate', 'slate')}) {
  float grain = vnoise(vec2(s.P.x * 3. - s.P.z * 3., s.P.y * 13.)); s.bias += (grain - .5) * .18;
  if (s.N.y > .72 && (vTerr < -.5 || abs(s.row - ${rampRow('basalt')}.) > .5 && abs(s.row - ${rampRow('cliff')}.) > .5) && vnoise(s.P.xz * 7.) > .5) { s.row = ${row('grass')}; s.bias = -.04; }
} else if (owned) {
  s.bias -= .09;
  if (abs(s.N.y) < .95 && s.N.y > .15 && fract(s.P.y * 12.) < .26) s.bias -= .1;
  float w = waveOf(vTerr, s.P.xz); if (w > 0. && w < .45) { s.row = ${row('ember')}; s.glow = 1.; }
} else if (${among('wall', 'wall')}) {
  s.bias += .05;
  float course = floor(s.P.y * 11.); if (hash21(vec2(floor((s.P.x + s.P.z) * 9. + course * .5), course)) > .78) s.bias -= .1;
}
if (vGlow > .25 && vGlow < .35) {
  vec3 q = s.P - vFoot; float turn = atan(q.x, q.z), h = clamp(q.y / .8, 0., 1.), run = abs(sin(turn * 1.5 + .7 + sin(h * 5.) * .25 + (vnoise(vec2(turn * 2., h * 4.)) - .5) * .8));
  s.glow = 0.; if (run < .09 + .3 * h * h && h > .1) { s.row = ${row('ember')}; s.glow = 1.; }
}
vec3 lantern = lamplight(s.P, s.N); float lit = max(lantern.r, max(lantern.g, lantern.b)) * .34, roof = smoothstep(.2, .8, s.N.y);
// lanterns hang low: roofs and battlements get little of their light
s.bias -= lit * .8 * roof;
if (vGlow > .75 && vGlow < .85) {
  s.glow = smoothstep(.12, .5, uNight) * .66;
  // the same amber however many lamps stand around
  if (s.glow < .3) { s.row = ${row('water')}; s.bias = -.2; } else { s.N = vec3(0., -1., 0.); s.bias = .16 - lit - uSkyPower * .44; }
}
if (s.P.y < .05) s.bias -= .12;
// a shade darker than the dice: they and their numbers come first
vec4 state = flagsOf(vTerr); s.bias += -.06 + .05 * min(1., state.x + state.z) - .11 * uDim * (1. - min(1., state.x + state.y + state.z));
if (${among('ember', 'ember')} && s.glow > .55) { s.N = vec3(0., -1., 0.); s.bias = .24 + (vnoise(s.P.xz * 9. + s.P.y * 6. - uTime * .4) - .5) * .5; s.glow = .58; s.line = 0.; }
s.add += floor(lantern * 4. + .5) / 4. * vec3(.14, .12, .09) * step(s.glow, .5) * (1. - roof * .8);
s.line *= vFine > .5 ? .25 : .9;
`;

/** 1 while a land is chosen: everything that cannot be a target steps back into half shade. */
export const DIM: THREE.IUniform<number> = { value: 0 };

export function objectMaterial(
  field: TerritoryField,
  o: {
    vertex?: string;
    fragment?: string;
    /** GLSL that sets `vFoot`, the place a thing stands on; default: origin of the instance */ foot?: string;
    displace: string;
    surface?: string;
    uniforms?: Record<string, THREE.IUniform>;
  },
): THREE.ShaderMaterial {
  return rampMaterial({
    field,
    fogged: false,
    dither: 0.2,
    fragment: `uniform float uDim; in float vFine; in vec3 vFoot; ${o.fragment ?? ''}`,
    vertex: `${STANDING_GLSL} out float vFine; out vec3 vFoot; ${o.vertex ?? ''}`,
    displace: `vFine = step(.2, aSway); ${o.foot ?? 'vFoot = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;'} ${o.displace}`,
    surface: SURFACE + (o.surface ?? ''),
    uniforms: { uDim: DIM, ...o.uniforms },
  });
}
