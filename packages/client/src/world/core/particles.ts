import * as THREE from 'three';
import { G } from './globals';

export interface Spark {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  /** Seconds. */
  life: number;
  /** World pixels, 1..12. Shrinks to 1 over its life when `shrink`. */
  size?: number;
  shrink?: boolean;
  /** 0..1, above 1 it blooms. */
  color: readonly [number, number, number];
  /** Colour at the end of its life. */
  fade?: readonly [number, number, number];
  gravity?: number;
  drag?: number;
  /** 0..1, how much the wind takes it along. */
  wind?: number;
  /** Bounces on y = `floor`. */
  floor?: number;
  alpha?: number;
  /** Seconds before it appears. */
  delay?: number;
}

const MAX = 6000;

/** Square pixels that fly. One draw call, sizes are whole world pixels. */
export class Particles {
  private readonly pos = new Float32Array(MAX * 3);
  private readonly col = new Float32Array(MAX * 4);
  private readonly size = new Float32Array(MAX);
  private readonly list: (Required<Omit<Spark, 'floor'>> & { floor: number; age: number })[] = [];
  private readonly points: THREE.Points;
  private readonly geo = new THREE.BufferGeometry();

  constructor(scene: THREE.Scene) {
    const dyn = (a: Float32Array, n: number) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', dyn(this.pos, 3));
    this.geo.setAttribute('aColor', dyn(this.col, 4));
    this.geo.setAttribute('aSize', dyn(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: G,
      vertexShader:
        'in vec4 aColor; in float aSize; out vec4 vc; uniform vec2 uResolution; void main() { vc = aColor; vec4 p = projectionMatrix * viewMatrix * vec4(position, 1.); vec2 h = uResolution * .5; float odd = mod(aSize, 2.) * .5; p.xy = (floor(p.xy * h) + odd) / h; gl_Position = p; gl_PointSize = aSize; }',
      fragmentShader:
        'precision highp float; in vec4 vc; uniform sampler2D uSceneDepth; out vec4 o; void main() { if (texelFetch(uSceneDepth, ivec2(gl_FragCoord.xy), 0).r < gl_FragCoord.z - .0008) discard; o = vc; }',
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
  }

  emit(s: Spark): void {
    if (this.list.length >= MAX) return;
    this.list.push({
      vx: 0,
      vy: 0,
      vz: 0,
      size: 2,
      shrink: true,
      fade: s.color,
      gravity: 0,
      drag: 0,
      wind: 0,
      alpha: 1,
      delay: 0,
      ...s,
      floor: s.floor ?? -1e6,
      age: 0,
    });
  }
  /** `n` sparks, `make` gets the index and a random number maker. */
  burst(n: number, make: (i: number) => Spark): void {
    for (let i = 0; i < n; i++) this.emit(make(i));
  }

  update(dt: number): void {
    const w = G.uWind.value,
      l = this.list;
    let n = 0;
    for (let i = 0; i < l.length; i++) {
      const p = l[i];
      if (p.delay > 0) {
        p.delay -= dt;
        l[n++] = p;
        this.size[n - 1] = 0;
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) continue;
      const k = Math.exp(-p.drag * dt);
      p.vy -= p.gravity * dt;
      p.vx = p.vx * k + w.x * w.z * p.wind * dt * 4;
      p.vz = p.vz * k + w.y * w.z * p.wind * dt * 4;
      p.vy *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < p.floor) {
        p.y = p.floor;
        p.vy = Math.abs(p.vy) * 0.42;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      const t = p.age / p.life,
        j = n * 3,
        c = n * 4;
      this.pos[j] = p.x;
      this.pos[j + 1] = p.y;
      this.pos[j + 2] = p.z;
      for (let q = 0; q < 3; q++) this.col[c + q] = p.color[q] + (p.fade[q] - p.color[q]) * t;
      this.col[c + 3] = p.alpha * (t > 0.75 ? Math.ceil((1 - t) * 12) / 3 : 1);
      this.size[n] = p.shrink ? Math.max(1, Math.round(p.size * (1 - t * 0.85))) : p.size;
      l[n++] = p;
    }
    l.length = n;
    this.geo.setDrawRange(0, n);
    for (const k of ['position', 'aColor', 'aSize'])
      (this.geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
  }
  clear(): void {
    this.list.length = 0;
  }
  dispose(): void {
    this.points.removeFromParent();
    this.geo.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}
