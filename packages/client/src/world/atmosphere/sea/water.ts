import { GLSL_COMMON } from '../../core/globals';
import { coastGlsl } from './coast';
import { SWELL_GLSL } from './swell';

export const MAX_WAKES = 6;
export const MAX_RINGS = 8;

export const seaVertex = (board: boolean): string => /* glsl */ `
${GLSL_COMMON}
${coastGlsl(board)}
${SWELL_GLSL}
uniform float uSwell; out vec3 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.);
  w.y += swell(w.xz, uTime).x * uSwell * smoothstep(.2, 2.5, coastAt(w.xz).x);
  vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;

/**
 * The water, painted in flat tones: what lies below it (depth, reefs), what moves over it (swell, wavelets),
 * what lies on it (foam, reflection, light). `tone` counts through the eight colours of the mood.
 */
export const seaFragment = (board: boolean): string => /* glsl */ `
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oInfo;
in vec3 vP;
${GLSL_COMMON}
${coastGlsl(board)}
${SWELL_GLSL}
uniform sampler2D uReflection; uniform mat4 uReflectionMatrix;
uniform vec3 uSea[8], uGlint; uniform vec4 uRoad; uniform vec2 uMiddle;
uniform float uPx, uSwell, uWhitecaps, uRain, uStars, uCaustics, uMirror;
uniform vec4 uWakes[${MAX_WAKES}]; uniform vec4 uWakeForm[${MAX_WAKES}]; uniform int uWakeCount;
uniform vec4 uRings[${MAX_RINGS}]; uniform vec4 uBolt; uniform vec4 uWhale;

vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 seaColor(float tone) { float t = clamp(tone, 0., 7.); int i = int(t); return mix(uSea[i], uSea[min(i + 1, 7)], fract(t)); }
/** Pixels from a point given on the picture plane, whole numbers. */
vec2 pixelsFrom(vec2 view, vec2 at) { return floor((view - at) / uPx + .5); }

/** Short curved strokes that swell and fade, one in each cell: x = light line, y = dark line under it. */
vec2 wavelets(vec2 view, float size, float share, float t) {
  vec2 cell = vec2(size, size * .42), q = view / cell; q.x += floor(q.y) * .37; vec2 id = floor(q);
  vec2 r = hash22(id + size * 7.); float life = fract(t * (.1 + r.x * .06) + r.y), on = sin(life * 3.1416);
  if (hash21(id + floor(t * (.1 + r.x * .06) + r.y) * 3.7 + 5.) > share) return vec2(0.);
  vec2 l = (fract(q) - vec2(.5, .5 + (r.x - .5) * .3)) * cell; l.x += (life - .5) * size * .25;
  float half_ = size * .34 * on, bend = l.x * l.x / size * 1.1; if (abs(l.x) > half_) return vec2(0.);
  float y = floor((l.y + bend) / uPx + .5), thick = abs(l.x) < half_ * .45 ? 1. : 0.;
  return vec2(y == 0. || y == thick ? 1. : 0., y == -1. || y == -2. * thick ? 1. : 0.);
}

/** Foam at the coast: waves come in, break along a ragged front, and draw back leaving lace. */
float surf(vec2 p, float shore, float beach, float t) {
  if (shore > 2.4) return 0.;
  float along = vnoise(p * .21 + 3.) * 1.5 + vnoise(p * .8) * .16, lace = fbm(p * 3.1 + vec2(t * .05, -t * .04)), foam = 0.;
  for (int i = 0; i < 2; i++) {
    float cycle = t * .085 + along + float(i) * .5, turn = floor(cycle), f = fract(cycle);
    float there = smoothstep(.36, .62, vnoise(p * .62 + turn * 7.3 + float(i) * 31.));
    float front = f < .7 ? mix(1.6, .04, pow(f / .7, .8)) : .04 + (.16 + .3 * beach) * sin((f - .7) / .3 * 3.1416);
    float width = f < .7 ? .012 + .1 * f * (1.3 - .5 * beach) : .07 * (1. - f), off = shore - front + (lace - .5) * .2;
    foam = max(foam, step(abs(off), width * there) * step(.1, f));
    // lace left behind the front, thinning out
    float trail = f < .7 ? smoothstep(.75, 0., off) * step(0., off) * smoothstep(.2, .6, f) : smoothstep(.34, 0., shore) * (1. - (f - .7) / .3);
    float holes = lace - .5 * smoothstep(.12, .03, abs(vnoise(p * 3.1 + vec2(t * .1, 9.)) - .5));
    foam = max(foam, step(.72 - trail * .2 * there, holes) * step(.02, trail) * .8);
  }
  return max(foam, step(shore, .055 + .05 * sin(t * .9 + along * 6.)));
}

/** Light on the bed of shallow water: two nets of light that slide over each other. */
float caustics(vec2 p, float t) {
  vec2 q = p * 2.3 + vec2(vnoise(p * 1.7 + t * .12), vnoise(p * 1.7 + 9. - t * .1)) * 1.1;
  float a = abs(vnoise(q + t * .16) - .5), b = abs(vnoise(q * 1.31 - t * .13 + 40.) - .5);
  return smoothstep(.075, .02, min(a, b) + .3 * max(a, b));
}

void main() {
  vec2 p = vP.xz, R = vec2(viewMatrix[0][0], viewMatrix[2][0]); vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 coast = coastAt(p); float shore = coast.x; if (shore < -.5) discard;
  float t = uTime; vec2 view = vec2(dot(p, R), dot(p, up.xz));
  vec3 wave = swell(p, t); float open = smoothstep(.6, 3.2, shore), grain = vnoise(vec2(view.x * 2.6, view.y * 10.) + vec2(t * .25, 0.)) - .5;
  vec3 N = normalize(vec3(-wave.y * uSwell * 2.2, 1., -wave.z * uSwell * 2.2));

  // the deep: broad calm shapes, reefs in the shallows
  float broad = fbm(p * .105 + vec2(t * .006, 7.)), near = max(shore + (vnoise(p * .8 + 11.) - .5) * .7 * smoothstep(0., 1.2, shore), 0.);
  float tone = .7 + 4.7 * exp(-near * .52) + (broad - .5) * 3.4 * open;
  vec2 bent = p + vec2(vnoise(p * 2.2 + t * .22), vnoise(p * 2.2 - t * .2 + 5.)) * .16;
  float reef = vnoise(bent * 1.25 + 60.) * .65 + vnoise(bent * 3.4) * .35;
  tone -= smoothstep(.56, .62, reef) * 1.1 * smoothstep(.25, .6, shore) * smoothstep(3.6, 1.6, shore);
  tone += caustics(p, t) * uCaustics * .9 * smoothstep(.1, .4, shore) * smoothstep(2.6, .5, shore);

  // the swell: light on the flanks that face the sun
  float ridge = wave.x + (vnoise(vec2(view.x * .55, view.y * 1.7) + vec2(t * .1, 0.)) - .5) * 1.1;
  tone += (smoothstep(.32, .4, ridge) * .5 - smoothstep(-.3, -.42, ridge) * .5) * open;

  float lit = sunlight(vP, vec3(0., 1., 0.)) * (1. - cloudShade(p));
  tone -= (1. - lit) * 1.25 * smoothstep(.0, .2, uSunPower);
  if (uWhale.w > 0.) { vec2 q = p - uWhale.xy; vec2 d = vec2(cos(uWhale.z), sin(uWhale.z)); q = vec2(dot(q, d), dot(q, vec2(-d.y, d.x))); tone -= step(length(q * vec2(.62, 1.7) + (bent - p) * .8), 1.) * uWhale.w * 1.2; }
  tone = floor(tone * 2. + .5 + grain * 1.3) * .5;

  float lively = vnoise(p * .3 + 20. + t * .02);
  vec2 line = max(wavelets(view + vec2(t * .05, 0.), .8, smoothstep(.35, .8, lively) * .7, t), wavelets(view + vec2(t * .08, 3.), 1.7, smoothstep(.2, .8, lively) * .7, t * .8)) * smoothstep(.5, 1.4, shore);
  tone += line.x * (1.9 - .8 * uStars) - line.y * .5;
  vec3 c = seaColor(tone);

  // what stands at the shore, upside down and torn by the waves
  float dash = vnoise(vec2(view.x * 1.6 + 3., view.y * 7. - t * .9));
  if (uMirror > 0.) {
    vec4 rp = uReflectionMatrix * vec4(vP.x, 0., vP.z, 1.);
    rp.x += floor(sin(view.y * 9. + t * 1.7 + vnoise(p * 2.) * 5.) * 1.4 + (dash - .5) * 5. + .5) / uResolution.x;
    vec4 rc = texture(uReflection, rp.xy);
    float k = rc.a * uMirror * (dash > .64 ? .12 : .5) * smoothstep(-.05, .12, shore);
    c = mix(c, min(rc.rgb, 1.) * mix(uSea[3] * 1.5 + .15, vec3(1.), .55), k * .8) + max(rc.rgb - .92, 0.) * k * 1.6;
  }

  // the light on the water: a road towards sun or moon, and sparks everywhere
  vec2 from = p - uMiddle; float ahead = dot(from, uRoad.xy), aside = abs(dot(from, vec2(-uRoad.y, uRoad.x))) + (vnoise(p * .7 + t * .1) - .5) * 3.;
  float road = smoothstep(3., 15., ahead) * smoothstep(1., .25, aside / (2.2 + max(ahead, 0.) * .26)) * uRoad.z * lit;
  float shimmer = vnoise(vec2(view.x * 1.5, view.y * 8. - t * .7)) * .55 + vnoise(vec2(view.x * 4.2 + t * .3, view.y * 17. + t * .9)) * .45;
  float glare = smoothstep(.08, 1., road) * .55;
  if (shimmer > .99 - glare) c = mix(c, uGlint, .5); if (shimmer > 1.07 - glare) c = uGlint * 1.04;
  vec2 cell = floor(view / .42), r = hash22(cell), at = (cell + .2 + r * .6) * .42; float beat = fract(t * (.16 + r.x * .2) + r.y * 7.);
  float spark = step(1. - (.05 + road * .5 + uRoad.w * .06) * lit, hash21(cell + floor(t * (.16 + r.x * .2) + r.y * 7.) * 1.7));
  vec2 d = abs(pixelsFrom(view, at)); float flare = beat < .1 || beat > .32 ? 0. : beat < .15 || beat > .27 ? 1. : 2.;
  if (spark * flare > 0. && shore > .3 && (d.x + d.y < 1. || (flare > 1. && min(d.x, d.y) < 1. && d.x + d.y < 2.))) c = uGlint * (flare > 1. ? 1.25 : 1.);

  // stars look into the night sea
  if (uStars > 0.) {
    vec2 q = view / .8, sc = floor(q), sr = hash22(sc + 90.); vec2 sp = (sc + .15 + sr * .7) * .8 + vec2(sin(t * .7 + sr.x * 20.) * uPx * 1.2, 0.);
    vec2 sd = abs(pixelsFrom(view, sp)); float twinkle = sin(t * (1. + sr.y * 2.) + sr.x * 40.), big = step(.93, hash21(sc + 3.));
    if (hash21(sc + 8.) < .42 && shore > .5 && lit > .5 && (sd.x + sd.y < 1. || (big > 0. && twinkle > .3 && min(sd.x, sd.y) < 1. && sd.x + sd.y < 2.))) c = mix(c, vec3(.86, .93, 1.) * (big > 0. ? 1.15 : 1.), uStars * (.55 + .4 * twinkle));
  }

  // lamps on the shore lie on the water as torn streaks
  vec3 lamp = lamplight(vec3(p.x, .2, p.y), vec3(0.));
  lamp = max(lamp, max(lamplight(vec3(p + up.xz * .9, .2).xzy, vec3(0.)) * .75, lamplight(vec3(p + up.xz * 1.9, .2).xzy, vec3(0.)) * .45));
  c += floor(lamp * (dash > .58 ? 7. : 2.6) + .5) / 7. * mix(vec3(.55), c + .25, .5);

  // foam: surf, whitecaps, wakes, rings
  float foam = surf(p, shore, coast.y, t);
  if (uWhitecaps > 0.) {
    vec2 w = normalize(uWind.xy), q = vec2(dot(p, w), dot(p, vec2(-w.y, w.x)));
    vec2 roll = vec2(q.x * 1.9 - t * 1.1, q.y * .7 + sin(q.x * .5) * .7);
    float crest = vnoise(roll) + wave.x * .1, ahead = vnoise(roll + vec2(.2, 0.)) + wave.x * .1, tear = vnoise(p * 6. - w * t * 1.2);
    // a ragged front, torn foam behind it, then only streaks
    float over = crest - 1.02 + uWhitecaps * .3, cap = step(0., over) * step(ahead - 1.02 + uWhitecaps * .3, -.03 * tear), torn = step(0., over) * step(.62 + over * .4, tear);
    float spill = step(-.12, over) * step(.74, vnoise(vec2(q.x * 1.6 - t * .3, q.y * 11.)));
    foam = max(foam, max(max(cap, torn), spill * .55) * step(.6, shore) * step(.03, uWhitecaps));
  }
  for (int i = 0; i < uWakeCount; i++) {
    vec4 k = uWakes[i], form = uWakeForm[i]; vec2 q = p - k.xy; float behind = -dot(q, k.zw), side = abs(dot(q, vec2(-k.w, k.z))), len = form.x;
    if (behind < -form.y * 2.2 || behind > len || side > form.y + len * .5) continue;
    float back = max(behind, 0.), fade = (1. - back / len) * form.z, ragged = vnoise(p * 5. + float(i)), arm = form.y * .85 + .4 * pow(back, .8) + (ragged - .5) * .16 * min(back, 1.);
    float bow = step(abs(side - arm), .012 + .05 * fade * vnoise(p * 9.)) * step(vnoise(p * 2.7 + 7. * float(i)), fade * 1.15) * step(-form.y, behind);
    float churn = step(side, form.y * (.7 + back * .25)) * step(0., behind) * step(1.04 - fade * .58, ragged * .5 + vnoise(vec2(behind * 3.5, side * 11.)) * .6);
    foam = max(foam, max(bow, churn * .8));
  }
  for (int i = 0; i < ${MAX_RINGS}; i++) {
    vec4 k = uRings[i]; if (k.w <= 0.) continue; float dist = length(p - k.xy) + (vnoise(p * 4.) - .5) * .08;
    float width = uPx * .7 + .025 * k.w; if (abs(dist - k.z) < width || (abs(dist - k.z * .6) < width * .6 && k.w > .4)) foam = max(foam, step(vnoise(p * 7. + 3.), k.w * 1.3) * .85);
  }
  if (uRain > 0.) {
    for (int i = 0; i < 2; i++) {
      vec2 q = p / .55 + float(i) * 13.7, ic = floor(q); float life = t * 1.5 + hash21(ic) * 9.; vec2 rr = hash22(ic + floor(life) * 5.1); life = fract(life);
      float dist = length(fract(q) - .3 - rr * .4) * .55; if (rr.x < uRain * .8 && abs(dist - life * .16) < uPx * .7 * (1. - life)) tone += 1., foam = max(foam, .35);
    }
  }
  float shade = mix(.62, 1., lit); vec3 white = mix(seaColor(5.6), uSea[7], step(.7, foam)) * mix(uSea[5] + .25, vec3(1.), shade);
  c = mix(c, white, step(.01, foam) * (foam < .5 ? .45 : 1.));

  if (uBolt.w > 0.) { vec2 q = p - uBolt.xy; float glow = uBolt.w * exp(-dot(q, q) * .05); c += vec3(.4, .5, .85) * floor(glow * smoothstep(.35, .75, shimmer) * 5. + .5) / 5.; }
  c *= 1. + uFlash * .8;
  oColor = vec4(c, 1.);
  oInfo = vec4(normalize(mat3(viewMatrix) * N).xy * .5 + .5, 0., 1. / 16.);
}`;
