import * as THREE from 'three';
import { G } from '../../core/globals';
import type { Stage } from '../../core/stage';

/** Lines exactly one pixel wide, for wind and lightning. `fragment` gets `vAlong` (0..1) and `vKey` and sets `vec4 color`. */
function lineMaterial(
  vertex: string,
  fragment: string,
  uniforms: Record<string, THREE.IUniform>,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { ...G, ...uniforms },
    vertexShader: /* glsl */ `in float aAlong; in float aKey; out float vAlong; flat out float vKey; uniform float uTime; uniform vec2 uResolution;
      ${vertex}
      void main() { vAlong = aAlong; vKey = aKey; vec3 p = position; vec2 push = vec2(0.); place(p, push); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position.xy += push * 2. / uResolution; }`,
    fragmentShader: /* glsl */ `precision highp float; in float vAlong; flat in float vKey; out vec4 o; uniform sampler2D uSceneDepth; uniform float uTime;
      ${fragment}
      void main() { if (texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r < gl_FragCoord.z) discard; vec4 color = vec4(0.); paint(color); if (color.a <= 0.) discard; o = color; }`,
  });
}
function lineGeometry(vertices: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [k, n] of [
    ['position', 3],
    ['aAlong', 1],
    ['aKey', 1],
  ] as const)
    g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(vertices * n), n));
  return g;
}

const GUSTS = 7;
const STEPS = 56;

/** Gusts one can see: thin lines that run with the wind and sometimes turn a loop. */
export class Gusts {
  private readonly lines: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly u = {
    uPower: { value: 0 },
    uAt: { value: new THREE.Vector3() },
    uDir: { value: new THREE.Vector2(1, 0) },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
  };
  constructor(private readonly stage: Stage) {
    const g = lineGeometry(GUSTS * STEPS * 2),
      along = g.getAttribute('aAlong') as THREE.BufferAttribute,
      key = g.getAttribute('aKey') as THREE.BufferAttribute;
    let n = 0;
    for (let i = 0; i < GUSTS; i++)
      for (let s = 0; s < STEPS; s++)
        for (const e of [s, s + 1]) {
          along.setX(n, e / STEPS);
          key.setX(n++, i);
        }
    this.lines = new THREE.LineSegments(
      g,
      lineMaterial(
        /* glsl */ `
      uniform vec3 uAt; uniform vec2 uDir; float h1(float n) { return fract(sin(n * 91.7) * 4375.5); }
      void place(inout vec3 p, inout vec2 push) {
        float s = aAlong, turn = floor(uTime / 5.5 + aKey * .37), a = h1(aKey * 3.1 + turn), b = h1(aKey * 7.7 + turn * 1.3), c = step(.45, h1(aKey + turn * 5.1));
        vec2 side = vec2(-uDir.y, uDir.x); float l = clamp((s - .55) / .22, 0., 1.), x = (s - .5) * 13., y = sin(s * 7. + a * 6.) * .3;
        // one full circle in the middle of its way
        float r = .5 * c; x += -sin(l * 6.2832) * r; y += (1. - cos(l * 6.2832)) * r;
        p = uAt + vec3(uDir.x * (x + (a - .5) * 16.) + side.x * (b - .5) * 26., 2.2 + b * 1.6, uDir.y * (x + (a - .5) * 16.) + side.y * (b - .5) * 26.);
        p.y += y; p.xz += side * y * .4;
      }`,
        /* glsl */ `
      uniform float uPower; uniform vec3 uTint; float h1(float n) { return fract(sin(n * 91.7) * 4375.5); }
      void paint(inout vec4 color) {
        float cycle = uTime / 5.5 + vKey * .37, f = fract(cycle); if (h1(vKey * 1.9 + floor(cycle) * 2.3) > uPower) return;
        float head = f * 2.2, tail = head - .42, a = smoothstep(tail, head, vAlong) * step(vAlong, head) * smoothstep(1., .85, vAlong) * smoothstep(0., .1, vAlong);
        color = vec4(uTint, floor(a * 4. + .4) / 4. * .6);
      }`,
        this.u,
      ),
    );
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 8;
    stage.glow.add(this.lines);
  }
  update(power: number, tint: readonly [number, number, number], wind: THREE.Vector3): void {
    const r = this.stage.rig.now;
    this.u.uPower.value = power;
    this.u.uAt.value.set(r.x, 0, r.z);
    this.u.uDir.value.set(wind.x, wind.y).normalize();
    this.u.uTint.value.set(...tint).lerp(new THREE.Vector3(1, 1, 1), 0.6);
    this.lines.visible = power > 0.02;
  }
  dispose(): void {
    this.lines.geometry.dispose();
    this.lines.material.dispose();
    this.lines.removeFromParent();
  }
}

const BOLT = 900;

/** One stroke of lightning with its branches. */
export class Bolt {
  private readonly lines: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly u = { uAge: { value: 9 } };
  constructor(stage: Stage) {
    this.lines = new THREE.LineSegments(
      lineGeometry(BOLT),
      lineMaterial(
        'void place(inout vec3 p, inout vec2 push) { push.x = floor(aKey * .25) - 2.; }',
        /* glsl */ `
      uniform float uAge;
      void paint(inout vec4 color) {
        float branch = mod(vKey, 4.), grow = uAge / .07; if (vAlong > grow) return;
        float flicker = uAge < .1 ? 1. : uAge < .15 ? .25 : uAge < .24 ? 1. : max(0., 1. - (uAge - .24) / .3);
        float a = flicker * (branch > .5 ? .7 * step(uAge, .3) : 1.); float off = abs(floor(vKey * .25) - 2.); bool core = branch < .5 && off < 1.5; color = vec4(core ? vec3(2.4) : vec3(.6, .55, 1.4), step(.12, a) * (branch > .5 ? .9 : core ? 1. : .75 * a));
      }`,
        this.u,
      ),
    );
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 31;
    this.lines.visible = false;
    stage.glow.add(this.lines);
  }
  /** Strikes the water at a point; `random` gives 0..1. */
  strike(x: number, z: number, random: () => number): void {
    const g = this.lines.geometry,
      pos = g.getAttribute('position') as THREE.BufferAttribute,
      along = g.getAttribute('aAlong') as THREE.BufferAttribute,
      key = g.getAttribute('aKey') as THREE.BufferAttribute;
    let n = 0;
    const run = (px: number, py: number, pz: number, a: number, branch: number, down: number) => {
      let kick = (random() - 0.5) * 2;
      while (py > 0 && n < BOLT - 6 && (branch === 0 || random() > 0.07)) {
        const h = 0.25 + random() * 0.5;
        kick = -kick * 0.6 + (random() - 0.5) * 1.3;
        const nx = px + kick * h * (branch ? 1.5 : 1) + (branch ? (branch > 1 ? h : -h) * 0.8 : 0),
          ny = Math.max(0, py - h * down),
          nz = pz + (random() - 0.5) * h * 0.6,
          b = a + (h * down) / 15;
        for (const thick of branch ? [2] : [0, 4, 1, 3, 2]) {
          pos.setXYZ(n, px, py, pz);
          along.setX(n, a);
          key.setX(n++, branch + thick * 4);
          pos.setXYZ(n, nx, ny, nz);
          along.setX(n, b);
          key.setX(n++, branch + thick * 4);
        }
        if (!branch && random() < 0.22) run(nx, ny, nz, b, 1 + Math.floor(random() * 2), 0.75);
        px = nx;
        py = ny;
        pz = nz;
        a = b;
      }
    };
    run(x + (random() - 0.5) * 3, 15, z, 0, 0, 1);
    g.setDrawRange(0, n);
    pos.needsUpdate = along.needsUpdate = key.needsUpdate = true;
    this.u.uAge.value = 0;
    this.lines.visible = true;
  }
  update(dt: number): void {
    this.u.uAge.value += dt;
    if (this.u.uAge.value > 0.6) this.lines.visible = false;
  }
  dispose(): void {
    this.lines.geometry.dispose();
    this.lines.material.dispose();
    this.lines.removeFromParent();
  }
}
