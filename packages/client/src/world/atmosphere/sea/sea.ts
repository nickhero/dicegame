import * as THREE from 'three';
import { G } from '../../core/globals';
import type { TerritoryField } from '../../core/field';
import type { Stage } from '../../core/stage';
import type { Mood } from '../moods';
import { swell } from './swell';
import { Coast, MAX_SHORES, type Shore } from './coast';
import { MAX_RINGS, MAX_WAKES, seaFragment, seaVertex } from './water';

export type { Shore };

/** Something that moves through the water this picture. `heading` is the angle of `dx = cos, dz = sin`. */
export interface Wake {
  x: number;
  z: number;
  heading: number;
  /** Half width of the hull and length of the trail, units. */ width: number;
  length: number;
  /** 0..1 */ strength: number;
}
interface Ring {
  x: number;
  z: number;
  age: number;
  life: number;
  reach: number;
}

const SIZE = 120;
const vec4s = (n: number) => Array.from({ length: n }, () => new THREE.Vector4());

/** The water. One plane; everything on it is painted by its shader. */
export class Sea {
  /** Push every frame, like lamps. */
  readonly wakes: Wake[] = [];
  private readonly rings: Ring[] = [];
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly u: Record<string, THREE.IUniform>;
  private readonly coast: Coast;
  private height = 0;

  constructor(
    private readonly stage: Stage,
    field: TerritoryField | null,
    shores: readonly Shore[],
  ) {
    this.coast = new Coast(field?.layout ?? null, shores);
    const n = field ? 160 : 100,
      g = new THREE.PlaneGeometry(SIZE, SIZE, n, n);
    g.rotateX(-Math.PI / 2);
    this.u = {
      uSea: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) },
      uGlint: { value: new THREE.Vector3() },
      uRoad: { value: new THREE.Vector4() },
      uMiddle: { value: new THREE.Vector2() },
      uPx: { value: 0.04 },
      uSwell: { value: 0 },
      uWhitecaps: { value: 0 },
      uRain: { value: 0 },
      uStars: { value: 0 },
      uCaustics: { value: 0 },
      uMirror: { value: 0 },
      uWakes: { value: vec4s(MAX_WAKES) },
      uWakeForm: { value: vec4s(MAX_WAKES) },
      uWakeCount: { value: 0 },
      uRings: { value: vec4s(MAX_RINGS) },
      uBolt: { value: new THREE.Vector4() },
      uWhale: { value: new THREE.Vector4() },
      uShores: { value: vec4s(MAX_SHORES) },
      uShoreCount: { value: Math.min(MAX_SHORES, shores.length) },
      uCoast: { value: this.coast.texture },
    };
    shores.slice(0, MAX_SHORES).forEach((s, i) => this.u.uShores.value[i].set(s.x, s.z, s.radius, s.rough ?? 0.6));
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: seaVertex(!!field),
        fragmentShader: seaFragment(!!field),
        uniforms: { ...G, ...this.u },
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    stage.add(this.mesh, { shadow: false, mirror: false });
  }

  /** Distance to the nearest coast in units, up to 8; negative on land. */
  shoreAt(x: number, z: number): number {
    return this.coast.at(x, z);
  }
  /** Height of the water at a point, in units. */
  heightAt(x: number, z: number, time: number): number {
    const k = Math.min(1, Math.max(0, (this.shoreAt(x, z) - 0.2) / 2.3));
    return swell(x, z, time) * this.height * k * k * (3 - 2 * k);
  }
  /** A ring that runs out from a point. */
  ring(x: number, z: number, reach: number, life = 1.8): void {
    if (this.rings.length >= MAX_RINGS) this.rings.shift();
    this.rings.push({ x, z, age: 0, life, reach });
  }
  /** Lightning over the water: where, and how bright (0..1). */
  bolt(x: number, z: number, power: number): void {
    this.u.uBolt.value.set(x, z, 0, power);
  }
  /** A big dark back under the surface; `depth` 1 = just below it, 0 = gone. */
  shadowOf(x: number, z: number, heading: number, depth: number): void {
    this.u.uWhale.value.set(x, z, heading, depth);
  }

  update(m: Mood, dt: number): void {
    const { u, stage } = this,
      rig = stage.rig.now,
      yaw = THREE.MathUtils.degToRad(m.roadYaw);
    this.height = m.swell;
    m.sea.forEach((c, i) => u.uSea.value[i].set(...c));
    u.uGlint.value.set(...m.glint);
    u.uRoad.value.set(Math.sin(yaw), -Math.cos(yaw), m.road, m.sunPower);
    u.uMiddle.value.set(rig.x, rig.z);
    u.uPx.value = rig.height / stage.height;
    u.uSwell.value = m.swell;
    u.uWhitecaps.value = m.whitecaps;
    u.uRain.value = m.rain;
    u.uStars.value = m.stars;
    u.uCaustics.value = m.caustics;
    u.uMirror.value = stage.options.reflections ? 1 : 0;
    const n = Math.min(MAX_WAKES, this.wakes.length);
    u.uWakeCount.value = n;
    for (let i = 0; i < n; i++) {
      const w = this.wakes[i];
      u.uWakes.value[i].set(w.x, w.z, Math.cos(w.heading), Math.sin(w.heading));
      u.uWakeForm.value[i].set(w.length, w.width, w.strength, 0);
    }
    this.wakes.length = 0;
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = this.rings[i],
        v = u.uRings.value[i] as THREE.Vector4;
      if (!r) {
        v.w = 0;
        continue;
      }
      r.age += dt;
      const k = r.age / r.life;
      v.set(r.x, r.z, r.reach * Math.sqrt(k), 1 - k);
    }
    while (this.rings.length && this.rings[0].age >= this.rings[0].life) this.rings.shift();
  }
  dispose(): void {
    this.coast.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
