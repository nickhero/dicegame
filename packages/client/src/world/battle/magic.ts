import * as THREE from 'three';
import { glowMaterial } from '../core/material';
import type { Stage } from '../core/stage';

export type Rgb = readonly [number, number, number];
const KINDS = ['ring', 'star', 'orb', 'dome', 'bolt', 'pillar', 'arena', 'scorch', 'blossom'] as const;
export type MagicKind = (typeof KINDS)[number];

export interface Spell {
  kind: MagicKind;
  x: number;
  y: number;
  z: number;
  /** Half width in units; `tall` is the height of bolts and pillars. */
  size: number;
  tall?: number;
  /** Width against height of an arena. */
  wide?: number;
  /** Seconds. Without it the spell stays until `end` and `age` is set from outside. */
  life?: number;
  delay?: number;
  a: Rgb;
  b?: Rgb;
  /** 0..1 strength. */
  power?: number;
  /** Turn of an orb: the side of colour `b`. */
  angle?: number;
  age?: number;
  /** How far in front of everything it is drawn, in units. */
  near?: number;
  /** 0..1, any variation; for an arena the direction from side `a` to side `b`. */
  seed?: number;
}

const MAX = 48;
const GLSL = /* glsl */ `
flat in vec4 vKind; flat in vec3 vA; flat in vec3 vB;
float grain(vec2 p, float n) { return vnoise(floor(p * n) / n * 7. + vKind.z * 31.); }
/** How many pixels a point lies inside a rectangle whose corners are cut in three steps, given the pixels to its sides. Below 0 = outside. */
float depthIn(vec2 rest) {
  float in_ = min(rest.x, rest.y); for (int i = 0; i < 3; i++) { vec2 cut = vec2(float(3 - i), float(i + 1)) * 9.; in_ = min(in_, max(rest.x - cut.x, rest.y - cut.y)); }
  return in_;
}`;

/** One quad per spell; all colours have hard steps, light that fades does so in a dither. */
const FRAG = /* glsl */ `
vec2 q = vUv * 2. - 1.; float t = vKind.y, power = vKind.w, r = length(q), an = atan(q.y, q.x), dith = bayer(gl_FragCoord.xy) + .5; int kind = int(vKind.x + .5);
vec3 c = vec3(0.); float solid = 0.;
if (kind == 0) {
  float e = 1. - pow(1. - t, 3.), front = e * .97, thick = .2 * (1. - t) + .015, rough = (vnoise(vec2(an * 5., vKind.z * 9.)) - .5) * .09;
  float d = front - r + rough; if (d < 0. || r > 1.) discard;
  if (d < thick) { c = d < thick * .4 ? vA * .6 + .9 : vA * 1.15; solid = 1.; if (t > .55 && dith < (t - .55) * 2.2) discard; }
  else { float f = (1. - t) * .42 * (r / max(front, .01)); if (dith > f) discard; c = vA * .8; solid = .5; }
} else if (kind == 1) {
  float k = 1. - t, rays = 13., slot = (an + 3.14159 + vKind.z * 6.) / 6.28318 * rays, ray = floor(slot), tri = 1. - abs(fract(slot) - .5) * 2.;
  float len = .34 + .66 * hash21(vec2(mod(ray, rays), vKind.z * 57.)), grow = (.45 + .55 * sqrt(t)) * min(1., k * 1.6), rim = (.2 + (len - .2) * pow(tri, 3.2)) * grow; if (r > rim) discard;
  float d = r / rim; c = r < .17 * grow || d < .5 ? vec3(2.3) : d < .78 ? vA * 1.7 : vB * 1.1; solid = 1.;
} else if (kind == 2) {
  float s = power * (.6 + .05 * sin(uTime * 31.)), bolts = pow(vnoise(vec2(an * 3.4 + floor(uTime * 20.) * 3.7, 4.)), 5.) * 1.1 * power, w = r - bolts * .55 + (vnoise(vec2(an * 3. + uTime * 11., uTime * 6.)) - .5) * .1; if (w > s) discard;
  float side = q.x + sin(q.y * 9. + uTime * 17.) * .16 + (vnoise(q * 6. + uTime * 5.) - .5) * .3; vec3 m = side < 0. ? vA : vB;
  c = w < s * .42 ? vec3(2.4) : w < s * .66 ? m * 1.1 + .6 : w < s * .88 ? m * 1.3 : m * .4; solid = 1.;
} else if (kind == 3) {
  if (r > 1.) discard; float h = sqrt(1. - r * r), k = smoothstep(0., .12, t) * (1. - .55 * smoothstep(.2, .4, t)) * (1. - smoothstep(.72, 1., t)); vec2 g = q * (1.35 - .5 * h) * 4.6; g.x *= 1.1547; g.y += mod(floor(g.x), 2.) * .5;
  vec2 f = abs(fract(g) - .5); float cell = abs(max(f.x * 1.5 + f.y, f.y * 2.) - 1.), wave = abs(r - fract(t * 2.2)) ;
  bool line = cell < .16, rim = r > .93; if (q.y < -.55 && !rim) discard;
  if (rim) { c = t < .3 ? vA * .6 + .7 : vA * 1.1; solid = 1.; } else if (line) { c = vA * (.95 + step(wave, .12) * 1.2); solid = .5 + step(wave, .12) * .4; } else { c = vA * .7; solid = .08 + step(wave, .1) * .3; }
  if (dith > k * 1.1) discard;
} else if (kind == 4) {
  float y = vUv.y, slot = floor(uTime * 22.) + vKind.z * 17.; float bend = (vnoise(vec2(y * 6., slot)) - .5) * .9 + (vnoise(vec2(y * 19., slot + 5.)) - .5) * .38; bend *= smoothstep(0., .12, y);
  float d = abs(q.x - bend), fork = abs(q.x - bend - (y - .55) * 1.5 * sign(sin(slot * 7.))) + step(y, .2) + step(.62, y); float w = .2 * (1. - t * .6);
  if (min(d, fork * 1.6) > w) discard; c = min(d, fork * 2.6) < w * .45 ? vec3(2.6) : vA * 1.5; solid = 1.; if (t > .5 && dith < (t - .5) * 2.) discard;
} else if (kind == 5) {
  float w = (1. - t) * (1. - t * .4), y = vUv.y; if (abs(q.x) > w) discard; float core = step(abs(q.x), w * .45), streak = step(.5, vnoise(vec2(floor(q.x * 9.) * 3.1, y * 5. - uTime * 6.)));
  float f = (1. - y) * (.55 + .45 * core) + streak * .15; if (dith > f * power * 1.3) discard; c = core > .5 ? vA * .7 + .75 : vA * 1.1; solid = .85;
} else if (kind == 6) {
  // a frame of hewn blocks in whole pixels: its corners are three steps, its light comes from above
  vec2 px = floor(q / fwidth(q)), rest = floor(1. / fwidth(q)) - abs(px + .5); float in_ = depthIn(rest); if (in_ < 0. || dith > power * (in_ < 9. ? 1. : 1.3)) discard;
  vec3 own = dot(q, vec2(cos(vKind.z), sin(vKind.z))) < 0. ? vA : vB; bool joint = mod((rest.x < rest.y ? px.y : px.x) + 8., 16.) < 1.;
  bool lit = rest.x < rest.y ? q.x < 0. : q.y > 0.;
  if (in_ < 1. || (in_ >= 8. && in_ < 9.)) { c = vec3(.03, .025, .06); solid = 1.; }
  else if (in_ < 8.) { float face = in_ < 3. ? (lit ? 1.3 : .72) : in_ < 6. ? 1. : (lit ? .5 : 1.12); c = own * (joint ? .28 : face) + (in_ < 3. && lit && !joint ? .16 : 0.); solid = 1.; }
  else { c = own * .05 + vec3(.022, .018, .05); solid = in_ < 13. ? .92 : .8; }
} else if (kind == 8) {
  vec2 g = q; g.y += t * t * .38; float rr = length(g), aa = atan(g.y, g.x), out_ = 1. - pow(1. - t, 2.6); bool hit = false;
  for (int j = 0; j < 3; j++) {
    float rays = 10. + float(j) * 5., slot = aa / 6.28318 * rays + vKind.z * 17. + float(j) * .37, len = (.4 + .27 * float(j)) * (.86 + .14 * hash21(vec2(mod(floor(slot), rays), float(j) + vKind.z)));
    float head = len * out_, tail = head - len * (.5 * (1. - t) + .08), off = abs(fract(slot) - .5) / rays * 6.28318 * rr, wide = .021 * (1. - t * .45);
    if (rr < head && rr > tail && off < wide) { hit = true; float k = (rr - tail) / (head - tail); c = k > .82 ? vec3(1.9) : k > .45 ? vA * 1.35 : vB * 1.1; }
  }
  if (!hit || (t > .55 && hash21(floor(gl_FragCoord.xy / 2.) + floor(uTime * 14.)) < (t - .55) * 2.3)) discard; solid = 1.;
} else {
  float n = r + (grain(q, 12.) - .5) * .5 + (vnoise(vec2(an * 3., vKind.z * 5.)) - .5) * .35, k = 1. - smoothstep(.55, 1., t); if (n > .82) discard; if (dith > k * (n < .55 ? 1.2 : .7)) discard;
  float vein = abs(vnoise(q * 4.5 + vKind.z * 9.) - .5), hot = max(0., 1. - t * 6.); c = vec3(.1, .07, .13); solid = .6; if (vein < .05 && n < .6 && hot > 0.) { c = mix(vec3(.5, .1, .08), vA * 1.8, hot); solid = 1.; }
}
color = vec4(c, solid);`;

/** Light that is there for a moment: shock waves, flashes, domes, lightning. All of it in one draw call, none while nothing happens. */
export class Magic {
  private readonly mesh: THREE.InstancedMesh;
  private readonly kind: THREE.InstancedBufferAttribute;
  private readonly colA: THREE.InstancedBufferAttribute;
  private readonly colB: THREE.InstancedBufferAttribute;
  private readonly list: (Spell & { age: number; seed: number })[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private warm = 2;

  constructor(private readonly stage: Stage) {
    const g = new THREE.PlaneGeometry(2, 2),
      at = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n);
    g.setAttribute('aKind', (this.kind = at(4)));
    g.setAttribute('aA', (this.colA = at(3)));
    g.setAttribute('aB', (this.colB = at(3)));
    const mat = glowMaterial({
      vertex: 'in vec4 aKind; in vec3 aA; in vec3 aB; flat out vec4 vKind; flat out vec3 vA; flat out vec3 vB;',
      displace: 'vKind = aKind; vA = aA; vB = aB;',
      declarations: GLSL,
      fragment: FRAG,
      additive: false,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 5;
    stage.glow.add(this.mesh);
  }

  /** Starts a spell. The returned record may be changed while it runs. */
  cast(s: Spell): Spell {
    const e = { ...s, age: s.age ?? 0, seed: s.seed ?? Math.random() };
    if (this.list.length < MAX) this.list.push(e);
    return e;
  }
  end(s: Spell): void {
    const i = this.list.indexOf(s as (typeof this.list)[number]);
    if (i >= 0) this.list.splice(i, 1);
  }
  clear(): void {
    this.list.length = 0;
  }

  update(dt: number): void {
    const e = this.stage.rig.camera.matrixWorld.elements;
    this.right.set(e[0], e[1], e[2]);
    this.up.set(e[4], e[5], e[6]);
    this.dir.set(e[8], e[9], e[10]);
    let n = 0,
      keep = 0;
    const { m, right, up, dir } = this;
    for (const s of this.list) {
      if (s.delay && s.delay > 0) {
        s.delay -= dt;
        this.list[keep++] = s;
        continue;
      }
      if (s.life) {
        s.age += dt / s.life;
        if (s.age >= 1) continue;
      }
      this.list[keep++] = s;
      const w = s.size,
        near = s.near ?? 2.5;
      let x = s.x,
        y = s.y,
        z = s.z;
      if (s.kind === 'ring' || s.kind === 'scorch') {
        m.set(w, 0, 0, x, 0, 0, 1, y + 0.08, 0, -w, 0, z, 0, 0, 0, 1);
      } else {
        const h = s.tall ? s.tall / 2 : w,
          c = Math.cos(s.angle ?? 0),
          k = Math.sin(s.angle ?? 0);
        if (s.tall) y += h;
        x += dir.x * near;
        y += dir.y * near;
        z += dir.z * near;
        const ux = s.tall ? 0 : up.x,
          uy = s.tall ? 1 : up.y,
          uz = s.tall ? 0 : up.z;
        const ax = right.x * c + ux * k,
          ay = right.y * c + uy * k,
          az = right.z * c + uz * k,
          bx = ux * c - right.x * k,
          by = uy * c - right.y * k,
          bz = uz * c - right.z * k;
        const v = w * (s.wide ?? 1);
        m.set(ax * v, bx * h, dir.x, x, ay * v, by * h, dir.y, y, az * v, bz * h, dir.z, z, 0, 0, 0, 1);
      }
      this.mesh.setMatrixAt(n, m);
      this.kind.setXYZW(n, KINDS.indexOf(s.kind), s.age, s.seed, s.power ?? 1);
      this.colA.setXYZ(n, ...s.a);
      this.colB.setXYZ(n++, ...(s.b ?? s.a));
    }
    this.list.length = keep;
    // one empty picture at the start, so the shader is ready before the first fight
    if (this.warm > 0) {
      this.warm--;
      if (!n) {
        m.makeScale(0, 0, 0);
        this.mesh.setMatrixAt(n++, m);
      }
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n) for (const a of [this.mesh.instanceMatrix, this.kind, this.colA, this.colB]) a.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
