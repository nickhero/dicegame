import { rampRow, type RampName } from '../core/ramps';
import { BIOMES, type Biome } from './biomes';
import { REALM_GLSL } from './realm';

const row = (name: RampName) => `${rampRow(name)}.`;
const is = (b: Biome) => `b < ${BIOMES.indexOf(b)}.5`;

const LAND_GLSL = /* glsl */ `
uniform sampler2D uLand;
/** x = landscape, y = size of the garrison, zw = seat. */
vec4 landRow(float id) { return texelFetch(uLand, ivec2(int(id + .5), 0), 0); }
`;

export const GROUND_FRAGMENT = /* glsl */ `
${REALM_GLSL}
${LAND_GLSL}
uniform sampler2D uPaint; uniform vec2 uGridSize; uniform float uDim;

/** Distance to the edge between cells of a grid of irregular stones, and a number for the stone. */
vec2 stones(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y); vec2 o = vec2(hash21(i + g), hash21(i + g + 57.)); float d = length(g + o * .8 + .1 - f);
    if (d < a) { b = a; a = d; id = hash21(i + g + 13.); } else b = min(b, d);
  }
  return vec2(b - a, id);
}

/** Broken rock: every block has its own tilt and shade, joints are dark. Lying blocks are seen from above, standing ones in courses. */
void rockFace(inout Surf s) {
  bool lying = s.N.y > .8; vec2 q = lying ? s.P.xz * 2.4 : vec2((abs(s.N.x) > abs(s.N.z) ? s.P.z : s.P.x) * 2.5, s.P.y * 3.6);
  vec2 c = stones(q); float k = c.y, j = fract(k * 7.3);
  s.bias += (k - .5) * .26 - (lying ? .06 : 0.); s.N = normalize(s.N + vec3(k - .5, .25 * j, j - .5) * (lying ? .7 : .55));
  if (c.x < .1) s.bias -= .2; else if (c.x < .24 && k > .4) s.bias += .1;
}
/** Molten rock: burns from within, so neither sun nor shadow touches it. */
void molten(inout Surf s, float heat) { s.row = ${row('ember')}; s.N = vec3(0., -1., 0.); s.bias = heat * .5 - .1; s.glow = .56; s.line = 0.; }

/** Water, or lava in the land of the fire mountains, falling over an edge. */
void falls(inout Surf s, bool hot) {
  float along = abs(s.N.x) > abs(s.N.z) ? s.P.z : s.P.x, run = vnoise(vec2(along * 17., s.P.y * 3.5 + uTime * (hot ? .7 : 3.)));
  if (hot) { molten(s, .15 + run); return; }
  s.row = ${row('water')}; s.N = vec3(0., 1., 0.); s.bias = run > .52 ? .34 : run > .34 ? .1 : -.06; s.line = .2; s.glow = 0.;
}

void landscape(float b, vec2 p, inout Surf s, float pool, float detail) {
  float big = fbm(p * .95 + 7.), mid = vnoise(p * 4.3), fleck = hash21(floor(p * 21.)), blade = hash21(floor(p * vec2(23., 11.)));
  s.bias += (big - .5) * .2;
  if (${is('meadow')}) {
    s.row = big > .56 ? ${row('meadow')} : ${row('grass')};
    if (mid > .62 && blade > .7) s.bias += .13;
    if (mid < .42 && fleck > .965) { s.row = hash21(floor(p * 2.)) > .5 ? ${row('bone')} : ${row('gold')}; s.bias += .3; }
  } else if (${is('oakwood')}) {
    s.row = ${row('grass')}; s.bias -= .05; if (mid > .55 && blade > .6) s.bias -= .13; if (big > .6) s.bias += .08;
  } else if (${is('autumn')}) {
    s.row = big > .47 ? ${row('meadow')} : ${row('autumn')}; if (fleck > .86) { s.row = ${row('maple')}; s.bias += (blade - .4) * .3; }
  } else if (${is('snow')}) {
    s.row = ${row('snow')}; s.bias -= .02; if (big < .36 && mid > .4) { s.row = ${row('pine')}; s.bias += .1; }
    if (fract(p.y * 1.7 + big * 4.) < .12) s.bias -= .1;
  } else if (${is('heath')}) {
    s.row = big > .55 ? ${row('meadow')} : ${row('heath')}; s.bias -= .03; if (big <= .55 && mid > .5 && fleck > .6) { s.row = ${row('cherry')}; s.bias -= .16; }
  } else if (${is('desert')}) {
    s.row = ${row('sand')}; s.bias -= .1; float dune = fract(p.x * 1.1 + p.y * 2.1 + big * 3.4 + mid * .3); if (dune < .14) s.bias -= .12; else if (dune < .3) s.bias += .08;
  } else if (${is('marsh')}) {
    s.row = big > .5 ? ${row('marsh')} : ${row('grass')}; s.bias -= .06; if (mid > .5 && blade > .55) s.bias += .13;
    if (big < .4 && mid < .45 && detail > .2) { s.row = ${row('water')}; s.bias = .02; s.line = 0.; }
  } else if (${is('cherry')}) {
    s.row = ${row('grass')}; s.bias += .06; if (big > .5 && fleck > .72) { s.row = ${row('cherry')}; s.bias += .12; }
  } else {
    s.row = ${row('basalt')}; s.bias += .02; vec2 c = stones(p * 1.9 + mid * .25);
    if (c.x < .07) { float heat = smoothstep(.42, .62, vnoise(p * .8 + 11.)) * detail; if (heat > .3) molten(s, heat * (.7 + .3 * sin(uTime * 1.3 + p.x * 3.))); else s.bias -= .16; }
    else s.bias += (c.y - .5) * .16;
  }
  if (pool > 0.) {
    s.line = 0.; s.N = vec3(0., 1., 0.);
    if (b > 7.5) { float crust = vnoise(p * 4. + vec2(uTime * .1, 0.)); if (crust > .6) { s.row = ${row('basalt')}; s.bias = -.1; } else molten(s, crust < .5 ? .2 + vnoise(p * 6. - uTime * .3) : .9); }
    else {
      s.row = ${row('water')}; float wave = vnoise(p * vec2(5., 11.) + vec2(uTime * .3, 0.)); s.bias = -.02 + (wave > .74 ? .3 : 0.) - smoothstep(0., .7, pool) * .14;
      if (pool < .12) s.bias += .32;
    }
  } else if (pool > -.16) { if (b > 7.5) { s.row = ${row('basalt')}; s.bias -= .1; } else { s.row = b > 2.5 && b < 3.5 ? ${row('slate')} : ${row('dirt')}; s.bias += .02; } }
}
`;

export const GROUND_SURFACE = /* glsl */ `
vec2 p = s.P.xz; float id = territoryAt(p); vec2 dist = distancesAt(p);
vec4 paint = texture(uPaint, ((p + uMapSize * .5) * 8. + .5) / uGridSize);
float road = paint.r * .6, pool = paint.g * 2. - 1., beach = paint.b, steep = s.N.y + (vnoise(p * 5.) - .5) * .14;
vec2 ragged = p + (vec2(vnoise(p * 2.6), vnoise(p * 2.6 + 31.)) - .5) * 1.1 + (vec2(vnoise(p * 9.), vnoise(p * 9. + 7.)) - .5) * .35;
float other = territoryAt(ragged); float b = id < -.5 ? -1. : landRow(other < -.5 ? id : other).x;
// before the coast the water belongs to the land behind it
float back = id < -.5 ? territoryAt(p - normalize(vec2(distancesAt(p - vec2(.06, 0.)).y - distancesAt(p + vec2(.06, 0.)).y, distancesAt(p - vec2(0., .06)).y - distancesAt(p + vec2(0., .06)).y) + 1e-5) * (.1 - dist.y)) : id, b0 = back < -.5 ? 0. : landRow(back).x;
vec4 land = id < -.5 ? vec4(0.) : landRow(id); float seat = id < -.5 ? 9. : distance(p, land.zw);
float cloud = fogOf(id), hidden = step(vnoise(p * 2.6) * .5 + .25, cloud);
s.group = 2.; s.line = 1.;
bool rock = steep < .74, fall = rock && pool > -.03;
if (id < -.5) {
  if (pool > 0. && !fall) { if (b0 > 7.5) molten(s, vnoise(p * 6. - uTime * .3)); else { s.row = ${row('water')}; s.bias = .06; s.N = vec3(0., 1., 0.); } }
  else if (beach > .5 && !rock) { s.row = ${row('sand')}; s.bias = .06 + (vnoise(p * 6.) - .5) * .12; }
  else { s.row = ${row('cliff')}; s.bias = -.03; rockFace(s); if (!rock && s.P.y > .16 && fbm(p * 1.6 + 3.) > .5) { s.row = ${row('marsh')}; s.bias = .03 + (vnoise(p * 7.) - .5) * .2; s.N = vec3(0., 1., 0.); } }
} else if (rock) {
  s.row = b > 7.5 ? ${row('basalt')} : b > 2.5 && b < 3.5 ? ${row('rock')} : ${row('cliff')}; s.bias = -.02; rockFace(s);
} else {
  landscape(b, p, s, pool, smoothstep(.8, 1.3, seat));
  float sandy = s.P.y + (vnoise(p * 3.7) - .5) * .12;
  if (pool < -.1 && dist.y < 1.1 && beach > .4 && sandy < .2) { s.row = ${row('sand')}; s.bias = .06 + (vnoise(p * 6.) - .5) * .14; s.glow = 0.; }
  if (road < .11 + (vnoise(p * 7.) - .5) * .05 && pool < -.1) { s.row = b > 2.5 && b < 3.5 ? ${row('slate')} : b > 7.5 ? ${row('rock')} : ${row('dirt')}; s.glow = 0.; s.bias = .1 + (hash21(floor(p * 12.)) - .5) * .14; if (road > .075) s.bias -= .16; }
}
if (!rock) s.bias -= .13;
if (fall) falls(s, b0 > 7.5);
if (s.P.y < .05) s.bias -= .1;
float wash = .035 + .03 * sin(uTime * .9 + vnoise(p * 1.3) * 6.); if (s.P.y < wash && s.P.y > wash - .035 && s.N.y > .3) { s.row = ${row('water')}; s.bias = .5; }

if (id > -.5 && hidden < .5) {
  float own = ownerRow(id, p), realm = realmAt(p), wave = waveOf(id, p); vec4 flags = flagsOf(id);
  float edge = min(realm, dist.y + .25);
  // the colour of the ruler lies over the land in patches: what it leaves out shows the landscape in its own colours
  float patches = smoothstep(.5, .6, fbm(p * 1.15 + 40.)) * smoothstep(.1, .6, edge);
  float tint = mix(mix(.8, .62, smoothstep(.12, .95, edge)), .3, patches) * (fall ? 0. : rock ? .5 : 1.) * (road < .11 ? .45 : 1.) * (pool > 0. ? .2 : 1.);
  tint = floor(tint * 8. + bayer(gl_FragCoord.xy) * .7 + .5) / 8.;
  s.overRow = own; s.over = s.glow > .5 ? 0. : tint;
  bool front = realm < .26;
  if (front) {
    if (dist.x < .014) { s.over = 0.; s.glow = 0.; if (rock) s.bias -= .12; else { s.row = ${row('ink')}; s.bias = .02; } }
    else if (dist.x < .1) { s.row = own; s.over = 0.; s.bias = rock ? .1 : .2; s.glow = 0.; }
  } else if (dist.x < .036 && fract((p.x - p.y) * 3.2) > .22) { s.row = own; s.over = 0.; s.bias = -.4; s.glow = 0.; }
  s.bias += flags.z * .1 + flags.x * .06 + pulseOf(id) * .35;
  // states: a glow that comes in from the border, in steps
  float rim = min(dist.x, dist.y), glowing = max(max(flags.x, flags.y), max(flags.z, flags.w * .8));
  if (glowing > .02) {
    float beat = .5 + .5 * sin(uTime * 4.6), inside = floor(clamp(1. - rim / .75, 0., 1.) * 5. + bayer(gl_FragCoord.xy) + .5) / 5.;
    s.add += vec3(.36, .25, -.06) * max(0., inside - .2) * flags.x + vec3(.16, .15, .12) * inside * flags.z;
    s.add += flags.y * (vec3(.42, .06, -.04) * inside * (.35 + .65 * beat) + (rim < .5 && fract((p.x + p.y) * 2.2 - uTime * .35) < .4 ? vec3(.2, .03, -.03) : vec3(0.)));
    float sheen = fract((p.x + p.y * .7) * .11 - uTime * .16); s.add += flags.w * (1. - flags.x) * (vec3(.12, .115, .09) * inside + (sheen < .05 ? vec3(.13, .125, .1) : vec3(0.)));
    s.add += allyOf(id) * vec3(-.02, .12, .1) * inside;
  }
  if (wave > 0. && wave < .26) { molten(s, 1.2 - wave * 3.); s.over = 0.; s.glow = .8; }
  else if (wave >= .26 && wave < 1.6) { s.bias -= .22 * (1.6 - wave); if (hash21(floor(p * 17.)) > .55 + wave * .28) { molten(s, .8 - wave * .4); s.over = 0.; } }
  else if (wave <= 0. && wave > -.3) s.bias -= .16;
} else if (id > -.5) { s.row = ${row('cloud')}; s.bias = -.16 + (fbm(p * 1.4 + uTime * .05) - .5) * .4; s.glow = 0.; s.over = 0.; }
if (id < -.5) s.bias -= .1 * uDim; else { vec4 f = flagsOf(id); s.bias -= .13 * uDim * (1. - min(1., f.x + f.y + f.z)) * step(s.glow, .5); }
// lamps paint warm pools on the ground, or they would drown in the colours of the rulers
if (s.glow < .5) {
  vec3 lantern = lamplight(s.P, s.N);
  s.add += floor(lantern * 5. + bayer(gl_FragCoord.xy) * .8 + .5) / 5. * vec3(.22, .17, .1);
  // little more than one step brighter: pale lands would burn out to white
  s.bias -= max(0., max(lantern.r, max(lantern.g, lantern.b)) * .34 - .14);
}
`;
