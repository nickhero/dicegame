import * as THREE from 'three';
import { G, GLSL_COMMON } from '../../core/globals';
import { FIELD_GLSL, type TerritoryField } from '../../core/field';
import { rampRgb, type RampName } from '../../core/ramps';
import type { Stage } from '../../core/stage';
import type { Mood } from '../moods';

const COUNT = 380;
const SPAN = 34;
const palette = (ramp: RampName, ...steps: number[]): THREE.Vector3[] =>
  steps.map((s) => new THREE.Vector3(...rampRgb(ramp, s)));

/** Petals, leaves and pollen on the wind, fireflies over the land: one cloud of points that lives on the graphics card. */
export class Motes {
  private readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly u = {
    uDrift: { value: new THREE.Vector2() },
    uMiddle: { value: new THREE.Vector2() },
    uShare: { value: new THREE.Vector3() },
    uGlowColor: { value: new THREE.Vector3() },
    uPetal: { value: palette('cherry', 5, 6, 7) },
    uLeaf: { value: palette('maple', 4, 5, 6) },
  };

  constructor(
    private readonly stage: Stage,
    field: TerritoryField | null,
  ) {
    const seeds = new Float32Array(COUNT * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = (Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.abs(seeds[i]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    g.setAttribute('aSeeds', new THREE.BufferAttribute(seeds, 4));
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...G, ...(field?.uniforms ?? {}), ...this.u },
        vertexShader: /* glsl */ `
        ${GLSL_COMMON}
        ${field ? FIELD_GLSL : ''}
        in vec4 aSeeds; uniform vec2 uDrift, uMiddle; uniform vec3 uShare; uniform vec3 uGlowColor, uPetal[3], uLeaf[3]; out vec4 vc; flat out float vHalo;
        void main() {
          vec4 s = aSeeds; float t = uTime, size = 0.; vc = vec4(0.); vHalo = 0.; vec3 p;
          bool fly = s.w > .44; float share = fly ? uShare.z : max(uShare.x, uShare.y);
          if (fract(s.w * 17.3) < share) {
            if (fly) {
              p.xz = (s.xy - .5) * ${field ? 'uMapSize' : 'vec2(20.)'} + vec2(sin(t * .31 + s.z * 40.), cos(t * .27 + s.x * 50.)) * .7; p.y = 1.35 + s.z * 1.1 + sin(t * .8 + s.y * 30.) * .18;
              float beat = smoothstep(.35, .95, sin(t * (.9 + s.z) + s.x * 60.)); size = beat > .55 ? 7. : beat > .15 ? 2. : 1.; vHalo = beat > .55 ? size : 0.;
              vc = vec4(uGlowColor * (.65 + beat * .4), .3 + .7 * beat) * step(.02, beat); ${field ? 'if (distancesAt(p.xz).y < .25) vc.a = 0.;' : ''}
            } else {
              vec2 at = s.xy * ${SPAN}. + uDrift * (.6 + s.z * .8) + vec2(sin(t * .7 + s.z * 30.), cos(t * .55 + s.x * 30.)) * .5;
              p.xz = mod(at - uMiddle + ${SPAN / 2}., ${SPAN}.) + uMiddle - ${SPAN / 2}.; p.y = .9 + mod(s.z * 7. - t * .22 + sin(t * .9 + s.x * 20.) * .3, 5.);
              bool leaf = fract(s.w * 41.7) * (uShare.x + uShare.y) < uShare.y; float turn = sin(t * (2. + s.z * 3.) + s.y * 20.); int tone = int(1.5 + turn);
              vc = vec4(leaf ? uLeaf[tone] : uPetal[tone], 1.); size = leaf ? (abs(turn) > .35 ? 3. : 2.) : (abs(turn) > .5 ? 2. : 1.);
            }
          }
          vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.); vec2 h = uResolution * .5; c.xy = (floor(c.xy * h) + mod(size, 2.) * .5) / h;
          gl_Position = vc.a > 0. ? c : vec4(9.); gl_PointSize = size;
        }`,
        fragmentShader:
          'precision highp float; in vec4 vc; flat in float vHalo; uniform sampler2D uSceneDepth; out vec4 o; void main() { if (texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r < gl_FragCoord.z - .0008) discard; vec2 q = abs(gl_PointCoord - .5); if (vHalo > 0.) { float far = length(q) * vHalo; if (far > 3.3) discard; o = far < 1.2 ? vc : vec4(vc.rgb * vec3(.8, 1., .8), far < 2.3 ? .34 : .16); return; } if (vc.a > .6 && q.x > .34 && q.y > .34) discard; o = vc; }',
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 9;
    stage.glow.add(this.points);
  }

  update(m: Mood, dt: number, wind: THREE.Vector3): void {
    const { u, stage } = this,
      speed = (0.35 + 1.9 * m.wind) * dt;
    u.uDrift.value.x += wind.x * speed;
    u.uDrift.value.y += wind.y * speed;
    u.uMiddle.value.set(stage.rig.now.x, stage.rig.now.z);
    u.uShare.value.set(m.petals, m.leaves, m.fireflies);
    u.uGlowColor.value.set(0.95, 0.98, 0.16);
    this.points.visible = m.petals + m.leaves + m.fireflies > 0.02;
  }
  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.points.removeFromParent();
  }
}
