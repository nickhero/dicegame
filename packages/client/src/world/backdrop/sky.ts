import * as THREE from 'three';
import type { MoodName } from '../contract';
import type { Stage } from '../core/stage';
import { glowMaterial } from '../core/material';
import { G } from '../core/globals';
import { MOODS, type Mood } from '../atmosphere/moods';

/**
 * The sky from the horizon to the zenith, and where sun or moon stand in it: units above the horizon, and across from
 * the middle in parts of the window (`null` = where the light lies on the water).
 * `light`: where it comes from, degrees to the left of the viewer and above the ground. These scenes live from light
 * that grazes from the side or from behind, so that windows, pips and lanterns can shine.
 */
interface SkyLook {
  stops: string[];
  sun: number;
  disc: number;
  halo: number;
  across: number | null;
  moon: number;
  light: [number, number];
}
export type SkyName = MoodName | 'grief';
const SKIES: Record<SkyName, SkyLook> = {
  // the storm goes, and far out the day begins again
  grief: {
    stops: ['#fff0c4', '#f3c79a', '#a98a93', '#66648a', '#414a72', '#2c3459', '#1d2344'],
    sun: 0.6,
    disc: 0,
    halo: 0.75,
    across: 0.2,
    moon: -4,
    light: [-112, 18],
  },
  dawn: {
    stops: ['#fff1cf', '#ffdcb6', '#fbbcb2', '#e09dbe', '#ac8ecd', '#7e8ad0', '#5c7fc6'],
    sun: 1,
    disc: 0,
    halo: 1,
    across: 0.5,
    moon: -4,
    light: [-66, 22],
  },
  day: {
    stops: ['#eefbe6', '#c9f1ec', '#97deec', '#62c3e8', '#3ca3e2', '#2b84d5', '#2067c2'],
    sun: 12,
    disc: 0,
    halo: 0.3,
    across: -0.2,
    moon: -4,
    light: [42, 48],
  },
  golden: {
    stops: ['#fff3bd', '#ffd97f', '#ffb060', '#f58560', '#c96085', '#7f4f9c', '#454390'],
    sun: 1.8,
    disc: 1,
    halo: 1,
    across: null,
    moon: -4,
    light: [114, 27],
  },
  dusk: {
    stops: ['#ffd0a0', '#ff9c80', '#ea6287', '#a94596', '#653896', '#392c78', '#211f56'],
    sun: 0.1,
    disc: 1,
    halo: 1,
    across: null,
    moon: -4,
    light: [122, 20],
  },
  night: {
    stops: ['#477db4', '#305d9a', '#224583', '#19336c', '#122657', '#0d1b43', '#081132'],
    sun: -5,
    disc: 0,
    halo: 0,
    across: 0,
    moon: 6,
    light: [-98, 36],
  },
  storm: {
    stops: ['#b3c1b8', '#8ea1a8', '#6b8092', '#50647d', '#3c4d69', '#2b3956', '#1c2644'],
    sun: 6,
    disc: 0,
    halo: 0.3,
    across: -0.1,
    moon: -4,
    light: [36, 52],
  },
};

const rgb = (hex: string): THREE.Vector3 =>
  new THREE.Vector3(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));
const NUMBERS = ['sun', 'disc', 'halo', 'across', 'shift', 'moon'] as const;
type Mixed = { stops: THREE.Vector3[]; light: [number, number]; mood: MoodName } & Record<
  (typeof NUMBERS)[number],
  number
>;
const mixed = (name: SkyName): Mixed => {
  const s = SKIES[name];
  return {
    ...s,
    mood: name === 'grief' ? 'storm' : name,
    stops: s.stops.map(rgb),
    across: s.across ?? 0,
    shift: s.across === null ? 1 : 0,
  };
};

/**
 * The sky behind a scene seen from low above the water: a painted wall that always faces the camera. Whatever lies
 * farther away than the wall is hidden by it, so where it cuts the sea is the horizon, straight in every view.
 */
export class Sky {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private now = mixed('golden');
  private from = this.now;
  private goal = this.now;
  private t = 1;
  private secs = 1;
  private readonly u: Record<string, THREE.IUniform>;

  /** `distance`: units from the middle of the scene to the horizon. */
  constructor(
    private readonly stage: Stage,
    private readonly distance: number,
    name: SkyName,
  ) {
    this.now = this.from = this.goal = mixed(name);
    this.u = {
      uStops: { value: this.now.stops.map((s) => s.clone()) },
      uHorizon: { value: 0 },
      uUnit: { value: 18 },
      uLit: { value: new THREE.Vector3() },
      uDark: { value: new THREE.Vector3() },
      uSunAt: { value: new THREE.Vector4() },
      uMoonAt: { value: new THREE.Vector2() },
      uClouds: { value: 0.8 },
      uStarry: { value: 0 },
      uTurn: { value: 0 },
      uGlare: { value: new THREE.Vector3() },
    };
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      glowMaterial({ additive: false, uniforms: this.u, declarations: DECLARATIONS, fragment: FRAGMENT }),
    );
    this.mesh.renderOrder = -100;
    this.mesh.frustumCulled = false;
    stage.glow.add(this.mesh);
  }

  /** Follows the light of the day over the same time. */
  setMood(name: MoodName, seconds: number): void {
    this.from = { ...this.now, stops: this.now.stops.map((s) => s.clone()) };
    this.goal = mixed(name);
    this.t = seconds > 0 ? 0 : 1;
    this.secs = Math.max(0.01, seconds);
    if (seconds <= 0) this.now = mixed(name);
  }

  update(dt: number, m: Mood, target: THREE.Vector3): void {
    if (this.t < 1) {
      this.t = Math.min(1, this.t + dt / this.secs);
      const k = this.t * this.t * (3 - 2 * this.t);
      for (const n of NUMBERS) this.now[n] = this.from[n] + (this.goal[n] - this.from[n]) * k;
      this.now.stops.forEach((s, i) => s.lerpVectors(this.from.stops[i], this.goal.stops[i], k));
    }
    const { stage, u, now } = this,
      { rig } = stage,
      { yaw, pitch, height } = rig.now,
      unit = stage.height / height;
    const back = new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(pitch),
      -Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    );
    this.mesh.position.copy(target).addScaledVector(back, this.distance * Math.cos(pitch) + target.y * Math.sin(pitch));
    this.mesh.rotation.set(-pitch, yaw, 0, 'YXZ');
    this.mesh.scale.set(height * rig.aspect * 1.4, height * 1.4, 1);
    now.stops.forEach((s, i) => (u.uStops.value[i] as THREE.Vector3).copy(s));
    // the sea meets the wall this far above the middle of the picture
    const rise = this.distance * Math.sin(pitch) - target.y * Math.cos(pitch),
      wide = height * rig.aspect;
    u.uHorizon.value = Math.round(stage.height / 2 + rise * unit);
    u.uUnit.value = unit;
    u.uTurn.value = Math.round(yaw * 26 * unit);
    const road = THREE.MathUtils.degToRad(m.roadYaw),
      side = Math.sin(road) * Math.cos(yaw) + Math.cos(road) * Math.sin(yaw),
      ahead = -(Math.sin(road) * Math.sin(yaw) - Math.cos(road) * Math.cos(yaw));
    const lane = Math.max(-0.45, Math.min(0.45, ahead > 0.3 ? ((side / ahead) * this.distance) / wide : -0.2));
    u.uSunAt.value.set((lane * now.shift + now.across * (1 - now.shift)) * wide, now.sun, now.disc, now.halo);
    this.shine(yaw);
    u.uMoonAt.value.set(wide * 0.27, Math.min(now.moon, height / 2 - rise - 1.6));
    u.uLit.value.set(...m.cloudLit);
    u.uDark.value.set(...m.cloudDark);
    u.uGlare.value.set(...m.glint);
    u.uClouds.value = m.clouds;
    u.uStarry.value = m.stars;
  }
  /** Turns the light of the mood for this scene. The old one sinks before the new one rises. */
  private shine(yaw: number): void {
    const { t, from, goal } = this,
      turn = goal.light[0] - from.light[0],
      k = t * t * (3 - 2 * t),
      near = Math.abs(turn) <= 60,
      side = near || k >= 0.5 ? goal : from,
      up = near ? 1 : Math.abs(k * 2 - 1);
    const a = THREE.MathUtils.degToRad(near ? from.light[0] + turn * k : side.light[0]),
      h = THREE.MathUtils.degToRad(
        near ? from.light[1] + (goal.light[1] - from.light[1]) * k : 8 + (side.light[1] - 8) * up,
      ),
      x = -Math.sin(a) * Math.cos(h),
      z = Math.cos(a) * Math.cos(h);
    G.uSunDir.value
      .set(x * Math.cos(yaw) + z * Math.sin(yaw), Math.sin(h), -x * Math.sin(yaw) + z * Math.cos(yaw))
      .normalize();
    G.uSunPower.value = near
      ? MOODS[from.mood].sunPower + (MOODS[goal.mood].sunPower - MOODS[from.mood].sunPower) * k
      : MOODS[side.mood].sunPower * up;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}

const DECLARATIONS = /* glsl */ `
uniform vec3 uStops[7], uLit, uDark, uGlare; uniform vec4 uSunAt; uniform vec2 uMoonAt; uniform float uHorizon, uUnit, uClouds, uStarry, uTurn;
vec3 skyAt(float y) { float t = clamp(pow(max(y, 0.) / 13., .72) * 6., 0., 6.); int i = int(t); return mix(uStops[i], uStops[min(i + 1, 6)], fract(t)); }

/** A heap of round clouds with a flat foot, lit like balls; it leaves the sun free. x = how lit, y = 1 inside, z = height in the heap. */
vec3 heap(vec2 p, vec2 sun, float cell, float seed, float share, float size) {
  float best = -1.; vec3 o = vec3(0.); if (p.y < 0.) return o;
  for (int c = -1; c <= 1; c++) {
    float id = floor(p.x / cell) + float(c), h = hash21(vec2(id, seed)); if (h > share) continue;
    float grow = size * (.55 + .75 * hash21(vec2(id, seed + 3.))), mid = (id + .3 + .4 * hash21(vec2(id, seed + 1.))) * cell;
    grow *= mix(1., smoothstep(.8, 3.6, distance(vec2(mid, grow * .5), sun) - grow * 1.15), uSunAt.z); if (grow < size * .12) continue;
    for (int k = 0; k < 18; k++) {
      vec2 r = vec2(hash21(vec2(id * 9.1 + float(k), seed + 5.)), hash21(vec2(id * 7.3 + float(k), seed + 7.)));
      float s = r.x * 2. - 1., rad = grow * mix(.5, .2, abs(s)) * (.65 + .6 * r.y); vec2 at = vec2(mid + s * grow * 1.75, (1. - s * s) * grow * 1.05 * fract(r.y * 7.) + rad * .4), d = p - at;
      d += vec2(vnoise(p * 5. / size + seed), vnoise(p * 5. / size + seed + 40.)) * rad * .3 - rad * .15; float q = dot(d, d); if (q > rad * rad) continue;
      float z = sqrt(rad * rad - q) + r.y * rad * .5; if (z < best) continue; best = z;
      vec3 n = vec3(d + (vnoise(p * 7. / size) - .5) * rad * .7, sqrt(rad * rad - q)) / rad; vec2 to = normalize(sun + vec2(0., 5.) - at); vec2 whole = (p - vec2(mid, grow * .5)) / (grow * 1.3); o = vec3(dot(n, normalize(vec3(to * 1.15, .45))) * .5 + .5, 1., dot(whole, to) * .5 + .5);
    }
  }
  return o;
}`;

const FRAGMENT = /* glsl */ `
  vec2 px = floor(gl_FragCoord.xy); float dith = bayer(gl_FragCoord.xy), y = (px.y - uHorizon) / uUnit, x = (px.x - floor(uResolution.x * .5)) / uUnit, wx = x - uTurn / uUnit;
  float slow = floor(uTime * .16 * uUnit) / uUnit, slower = floor(uTime * .07 * uUnit) / uUnit;
  // broad brush strokes: every step of the sky has a torn edge
  float stroke = (vnoise(vec2(wx * .16, y * 1.5)) - .5) * 1.1 + (vnoise(vec2(wx * .5 + 7., y * 4.2)) - .5) * .4;
  vec3 c = skyAt(floor((y + stroke) * 2.6 + dith * .5 + .5) / 2.6);
  vec2 toSun = vec2(x, y) - uSunAt.xy; float far = length(toSun * vec2(.62, 1.));
  float halo = floor(clamp(1.25 - far / 7.5, 0., 1.) * 6. + dith * .7) / 6.; c = mix(c, uGlare, halo * .42 * uSunAt.w);

  // stars, and now and then one that falls
  if (uStarry > .02) {
    vec2 g = vec2(px.x - uTurn, px.y) / 13., cell = floor(g), r = vec2(hash21(cell), hash21(cell + 31.)); vec2 at = floor((cell + .15 + r * .7) * 13.), d = abs(vec2(px.x - uTurn, px.y) - at);
    float pick = hash21(cell + 77.), tw = .6 + .4 * sin(uTime * (1. + r.x * 2.) + r.y * 40.), big = step(.94, pick);
    if (pick > .52 && y > .8 && (d.x + d.y < 1. || (big > 0. && tw > .5 && min(d.x, d.y) < 1. && d.x + d.y < 2.5))) c = mix(c, vec3(.9, .95, 1.) * (.75 + big * .5), uStarry * tw * smoothstep(.8, 4., y));
    float milky = fbm(vec2(wx * .22 + y * .3, y * .5 - wx * .16)); c += uStops[1] * floor(smoothstep(.52, .78, milky) * 4. + dith) / 4. * .16 * uStarry * smoothstep(1., 6., y);
    float turn = floor(uTime / 11.), go = fract(uTime / 11.) * 9.; vec2 s = vec2((hash21(vec2(turn, 3.)) - .3) * 26. - go * 9., 11. - go * 3.6), q = vec2(x, y) - s; float along = dot(q, vec2(.928, .371));
    if (go < 1.2 && along > 0. && along < 3. && abs(dot(q, vec2(-.371, .928))) * uUnit < .8) c = mix(c, vec3(1.), (1. - along / 3.) * uStarry);
  }
  // the moon
  vec2 m = floor((vec2(x, y) - uMoonAt) * uUnit + .5) / uUnit; float md = length(m);
  c += uStops[0] * floor(clamp(1. - md / 5.5, 0., 1.) * 5. + dith) / 5. * .5 * smoothstep(-2., 2., uMoonAt.y);
  if (md < 1.15) { float sea = vnoise(m * 2.1 + 4.) + (dot(m, vec2(.6, -.6))) * .16; c = sea > .62 ? vec3(.72, .8, .92) : sea > .5 ? vec3(.88, .93, .97) : vec3(1.12, 1.12, 1.04); }
  // the sun, cut by thin bars of cloud
  vec2 sd = floor(toSun * uUnit + .5) / uUnit; float bar = step(.6, vnoise(vec2(wx * .35 + slower, y * 5.)));

  // feathers high up
  float feather = fbm(vec2(wx * .13 + slower * .4 + y * .1, y * .85 + vnoise(vec2(wx * .3, 1.)) * .8)); feather = smoothstep(.55, .72, feather) * smoothstep(3., 7., y) * uClouds;
  c = mix(c, uLit, floor(feather * 4. + dith) / 4. * .5);
  // rows of heaps: a great one that sails, a small one far out
  for (int row = 2; row >= 0; row--) {
    if (row == 0 && length(sd) < 2.1 && uSunAt.z > .02) c = mix(c, mix(vec3(1.62, 1.36, .92), uGlare * vec3(1.5, 1.2, 1.1), step(1.76, length(sd))), smoothstep(0., .4, uSunAt.z) * (1. - bar * .32));
    vec2 p = row == 0 ? vec2(wx * 1.02 + slower * .5 - 3., y - 1.35) : row == 1 ? vec2(wx + slow * .55 + 40., y - .75) : vec2(wx * .98 + slower * .5 + 11., y - .3);
    vec2 sun = uSunAt.xy + p - vec2(x, y); vec3 h = row == 0 ? heap(p, sun, 13., 3., uClouds * .85, 3.1) : row == 1 ? heap(p, sun, 8.5, 11., uClouds * .75, 1.5) : heap(p, sun, 4.6, 19., uClouds * .8, .62);
    if (h.y < .5) continue;
    float lit = floor((h.x * .5 + h.z * .55) * 5. + dith * .3) / 5.; vec3 cloud = mix(uDark, uLit, clamp(lit * 1.5 - .4, 0., 1.)); cloud *= 1. + .12 * step(.75, lit);
    float air = (row == 0 ? .16 : row == 1 ? .3 : .55) + smoothstep(1.2, 0., p.y) * .2; float foot = smoothstep(.0, .85, p.y + (vnoise(p * vec2(1.4, 5.)) - .5) * .6); air = 1. - (1. - air) * floor(foot * 4. + dith) / 4.; c = mix(cloud, c, clamp(air, 0., 1.)); c += uFlash * (.25 + .5 * h.x) * vec3(.8, .9, 1.);
  }
  c = mix(c, uStops[0], floor(smoothstep(.9, 0., y) * 4. + dith) / 4. * .6) + uFlash * .12;
  color = vec4(min(c, vec3(1.35)), 1.);`;
