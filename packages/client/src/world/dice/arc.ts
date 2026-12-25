import * as THREE from 'three';
import { glowMaterial } from '../core/material';
import { playerRgb } from '../core/ramps';
import type { Stage } from '../core/stage';

const STEPS = 28;

/** The threat drawn in light: a bridge of arrows from the chosen tower to the one under the pointer. */
export class AttackArc {
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly pos = new Float32Array((STEPS + 1) * 2 * 3);
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private grown = 0;
  private on = false;
  private player = 0;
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
        float along = vUv.x * uLength, y = abs(vUv.y - .5) * 2., left = (uGrown - vUv.x) * uLength; if (left < 0.) discard;
        float head = step(left, .85), edge = head > .5 ? left / .85 : .5;
        if (y > edge) discard;
        float v = fract(along * 1.25 - uTime * 2.2 + y * .35); bool arrow = head > .5 || v > .45;
        float rim = .15; if (y > edge - rim) { color = vec4(uColor * .22, 1.); }
        else color = vec4(arrow ? uColor * 1.02 + step(y, (edge - rim) * .4) * .75 : uColor * .55, 1.);`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    stage.glow.add(this.mesh);
  }

  /** Points from one place to another; null takes it away. */
  aim(from: THREE.Vector3 | null, to?: THREE.Vector3, player = 0): void {
    if (!from || !to) {
      this.on = false;
      return;
    }
    if (!this.on || this.to.distanceTo(to) > 0.5) this.grown = 0;
    this.on = true;
    this.from.copy(from);
    this.to.copy(to);
    this.player = player;
  }

  private at(k: number, high: number, out: THREE.Vector3): THREE.Vector3 {
    out.lerpVectors(this.from, this.to, k);
    out.y += high * 4 * k * (1 - k);
    return out;
  }

  update(dt: number): void {
    this.grown += ((this.on ? 1 : 0) - this.grown) * Math.min(1, dt * (this.on ? 11 : 20));
    if (this.on && this.grown > 0.985) this.grown = 1;
    this.mesh.visible = this.grown > 0.03 || this.warm-- > 0;
    if (!this.mesh.visible) return;
    const span = this.from.distanceTo(this.to),
      high = 0.7 + span * 0.24,
      wide = 0.46;
    this.stage.rig.camera.getWorldDirection(this.eye);
    for (let i = 0; i <= STEPS; i++) {
      const k = i / STEPS;
      this.at(k, high, this.a);
      this.at(k + 0.01, high, this.b);
      this.side.subVectors(this.b, this.a).cross(this.eye).normalize().multiplyScalar(wide);
      this.a.addScaledVector(this.eye, -3);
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
    const u = this.mesh.material.uniforms,
      c = playerRgb(this.player, 4);
    u.uColor.value.setRGB(...c);
    u.uGrown.value = this.grown;
    u.uLength.value = span + high;
    this.at(this.grown, high, this.a);
    this.stage.lamps.push({
      x: this.to.x,
      z: this.to.z,
      radius: 1.6,
      r: c[0],
      g: c[1],
      b: c[2],
      power: 0.9 * this.grown,
    });
    if (Math.random() < dt * 24)
      this.stage.particles.emit({
        x: this.a.x,
        y: this.a.y,
        z: this.a.z,
        vx: Math.random() - 0.5,
        vy: Math.random(),
        vz: Math.random() - 0.5,
        life: 0.5,
        size: 2,
        color: c,
      });
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
