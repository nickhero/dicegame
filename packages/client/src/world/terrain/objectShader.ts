import { rampRow, type RampName } from '../core/ramps';
import { rampMaterial } from '../core/material';
import type { TerritoryField } from '../core/field';
import type * as THREE from 'three';

const row = (name: RampName) => `${rampRow(name)}.`;
const among = (a: RampName, b: RampName) => `(s.row > ${rampRow(a)}. - .5 && s.row < ${rampRow(b)}. + .5)`;

/**
 * Vertex part shared by everything that stands on the land. `presence` is 0 while fog hides the territory and
 * 1 in clear view; `hop` lets things jump when a conquest or a pulse runs through under them. Thin things that
 * sway far get almost no outline, or they would be nothing but outline.
 */
const STANDING_GLSL = /* glsl */ `
uniform sampler2D uField;
vec4 standing(float id, int line) { return texelFetch(uField, ivec2(int(id + .5), line), 0); }
float frontAt(float id, vec2 xz) { return id < -.5 ? 9. : standing(id, 0).z - distance(xz, standing(id, 2).yz); }
float presence(float id) { return id < -.5 ? 1. : 1. - smoothstep(.2, .7, standing(id, 2).x); }
float hop(float id, vec2 xz) { if (id < -.5) return 0.; float w = frontAt(id, xz); return (w > 0. && w < 2. ? sin(w * 1.5708) * .3 : 0.) + standing(id, 2).w * .12; }
`;

const SURFACE = /* glsl */ `
if (${among('oak', 'pine')}) {
  vec3 q = s.P * 9.; float a = vnoise(q.xy + q.z * .8), b = vnoise(q.zy * 1.1 + 9.);
  s.N = normalize(s.N + vec3(a - .5, (b - .5) * .8, .5 - b) * .9); s.bias += (a - .5) * .16;
} else if (${among('rock', 'cliff')}) {
  float grain = vnoise(vec2(s.P.x * 3. - s.P.z * 3., s.P.y * 13.)); s.bias += (grain - .5) * .18;
  // moss on top of grey stones
  if (s.N.y > .72 && abs(s.row - ${row('rock')}) < .5 && vnoise(s.P.xz * 7.) > .5) { s.row = ${row('grass')}; s.bias = -.04; }
}
vec3 lantern = lamplight(s.P, s.N);
s.add += floor(lantern * 4. + .5) / 4. * vec3(.14, .12, .09) * step(s.glow, .5) * (1. - smoothstep(.2, .8, s.N.y) * .8);
if (s.P.y < .05) s.bias -= .12;
// a shade darker than the dice: they and their numbers come first
vec4 state = flagsOf(vTerr); s.bias += -.06 + .05 * min(1., state.x + state.z) - .2 * uDim * (1. - min(1., state.x + state.y + state.z));
s.line *= vFine > .5 ? .25 : .9;
`;

/** 1 while a land is chosen: everything that cannot be a target steps back into half shade. */
export const DIM: THREE.IUniform<number> = { value: 0 };

export function objectMaterial(field: TerritoryField, o: { displace: string; surface?: string }): THREE.ShaderMaterial {
  return rampMaterial({
    field,
    fogged: false,
    dither: 0.2,
    fragment: 'uniform float uDim; in float vFine;',
    vertex: `${STANDING_GLSL} out float vFine;`,
    displace: `vFine = step(.2, aSway); vec3 foot = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz; ${o.displace}`,
    surface: SURFACE + (o.surface ?? ''),
    uniforms: { uDim: DIM },
  });
}
