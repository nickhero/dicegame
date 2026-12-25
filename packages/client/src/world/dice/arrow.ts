import * as THREE from 'three';
import { glowMaterial } from '../core/material';
import { rampRgb } from '../core/ramps';
import type { Stage } from '../core/stage';

const STEPS = 12;
/** Half the length and half the width of the arrow, in units, and the air it leaves around the dice. */
const LONG = 0.8,
  WIDE = 0.32,
  AIR = 0.9;
const GOLD = rampRgb('gold', 5);

/** Where the attack would go: a short arrow over the border, clear of the dice on both sides. */
export class AttackArrow {
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly pos = new Float32Array((STEPS + 1) * 2 * 3);
  private readonly at = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private long = LONG;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private grown = 0;
  private on = false;
  private warm = 2;

  constructor(private readonly stage: Stage) {
    const g = new THREE.BufferGeometry(),
      uv: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= STEPS; i++) {
      uv.push(i / STEPS, 0, i / STEPS, 1);
      if (i < STEPS) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.pos.length), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      glowMaterial({
        additive: false,
        uniforms: { uColor: { value: new THREE.Color() }, uGrown: { value: 0 }, uLength: { value: 3 } },
        declarations: 'uniform vec3 uColor; uniform float uGrown, uLength;',
        fragment: /* glsl */ `
        float y = abs(vUv.y - .5) * 2., left = (uGrown - vUv.x) * uLength; if (left < 0.) discard;
        float head = step(left, .72), edge = head > .5 ? left / .72 : .42, rim = .2;
        if (y > edge) discard;
        bool line = y > edge - rim || vUv.x * uLength < .07 || (head > .5 && left > .65 && y > .42 - rim);
        color = vec4(line ? vec3(.1, .06, .12) : uColor, 1.);`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    stage.glow.add(this.mesh);
  }

  /** `at`: the middle of the border; `nx`, `nz`: straight across it; `room`: from there to the nearer dice. Null takes it away. */
  aim(at: { x: number; y: number; z: number; nx: number; nz: number; room: number } | null): void {
    if (!at) {
      this.on = false;
      return;
    }
    if (!this.on || this.at.distanceTo(this.a.set(at.x, at.y, at.z)) > 0.1) this.grown = 0;
    this.on = true;
    this.long = Math.max(0.45, Math.min(LONG, at.room - AIR));
    this.at.set(at.x, at.y, at.z);
    this.to.set(at.nx, 0, at.nz);
  }

  update(dt: number): void {
    this.grown += ((this.on ? 1 : 0) - this.grown) * Math.min(1, dt * (this.on ? 14 : 24));
    if (this.on && this.grown > 0.985) this.grown = 1;
    this.mesh.visible = this.grown > 0.03 || this.warm-- > 0;
    if (!this.mesh.visible) return;
    // it nudges towards its goal
    const push = this.stage.options.calm ? 0 : Math.max(0, Math.sin(this.stage.time * 5)) * 0.09;
    this.stage.rig.camera.getWorldDirection(this.eye);
    this.side.copy(this.to).cross(this.eye).normalize().multiplyScalar(WIDE);
    for (let i = 0; i <= STEPS; i++) {
      this.a
        .copy(this.at)
        .addScaledVector(this.to, ((i / STEPS) * 2 - 1) * this.long + push)
        .addScaledVector(this.eye, -3);
      this.b
        .copy(this.a)
        .add(this.side)
        .toArray(this.pos, i * 6);
      this.b
        .copy(this.a)
        .sub(this.side)
        .toArray(this.pos, i * 6 + 3);
    }
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
    const u = this.mesh.material.uniforms;
    u.uColor.value.setRGB(...GOLD);
    u.uGrown.value = this.grown;
    u.uLength.value = this.long * 2;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
