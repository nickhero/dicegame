import * as THREE from 'three';
import { rampMaterial } from '../core/material';
import { rampRow } from '../core/ramps';
import type { Stage } from '../core/stage';
import { Sculpt } from '../core/sculpt';
import { DIE } from './slots';

const MAX = 640;
const G = 21;

interface Shard {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  axis: THREE.Vector3;
  angle: number;
  spin: number;
  size: THREE.Vector3;
  age: number;
  life: number;
  row: number;
  near: number;
  /** Falls like paper instead of wood. */ light: boolean;
}

export interface BreakOptions {
  row: number;
  /** Push the pieces get besides flying apart. */
  vx?: number;
  vy?: number;
  vz?: number;
  /** How hard it breaks, about 1. */
  force?: number;
  pieces?: number;
  near?: number;
  size?: number;
}

/** What is left of broken dice: chunks of painted wood that fly, bounce, lie about and sink away. */
export class Shards {
  private readonly mesh: THREE.InstancedMesh;
  private readonly rows: THREE.InstancedBufferAttribute;
  private readonly nears: THREE.InstancedBufferAttribute;
  private readonly list: Shard[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  /** Drawn empty for two pictures at the start, so the shader is ready when the first die breaks. */
  private warm = 2;

  constructor(
    stage: Stage,
    private readonly floorAt: (x: number, z: number) => number,
  ) {
    const g = new Sculpt()
      .box(1, 1, 1, {
        ramp: 'owner',
        bend: (v) => {
          if (v.x > 0 && v.y > 0) v.multiplyScalar(v.z > 0 ? 0.35 : 0.75);
        },
      })
      .build();
    g.setAttribute('aSeed', (this.rows = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)));
    g.setAttribute('aTerr', (this.nears = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)));
    this.mesh = new THREE.InstancedMesh(
      g,
      rampMaterial({
        dither: 0.1,
        surface: 's.row = vSeed; s.group = 9.; s.bias = .06; if (abs(vL.x) > .49 && vL.y < 0.) { s.bias = .2; }',
        project: 'gl_Position.z += projectionMatrix[2][2] * aTerr;',
      }),
      MAX,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    stage.add(this.mesh, { mirror: false });
  }

  /** Breaks a die that is at `p` into pieces. */
  shatter(p: THREE.Vector3, o: BreakOptions): void {
    const n = o.pieces ?? 11,
      f = o.force ?? 1,
      r = Math.random;
    for (let i = 0; i < n && this.list.length < MAX; i++) {
      const x = r() - 0.5,
        y = r() - 0.4,
        z = r() - 0.5,
        big = (i < 3 ? 0.34 : 0.16 + r() * 0.12) * (o.size ?? 1);
      this.list.push({
        x: p.x + x * DIE,
        y: p.y + y * DIE,
        z: p.z + z * DIE,
        vx: x * 7 * f + (o.vx ?? 0),
        vy: (y * 4 + 3.4) * f + (o.vy ?? 0),
        vz: z * 7 * f + (o.vz ?? 0),
        axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
        angle: r() * 6,
        spin: 8 + r() * 16,
        size: new THREE.Vector3(big, big * (0.55 + r() * 0.5), big * (0.6 + r() * 0.6)),
        age: 0,
        life: 1.1 + r() * 1.1,
        row: i % 5 === 4 ? rampRow('bone') : o.row,
        near: o.near ?? 0,
        light: false,
      });
    }
  }

  /** A coloured cube that sails down. */
  confetti(x: number, y: number, z: number, row: number): void {
    if (this.list.length >= MAX - 160) return;
    const r = Math.random,
      k = 0.1 + r() * 0.07;
    this.list.push({
      x,
      y,
      z,
      vx: (r() - 0.5) * 2,
      vy: 1 + r() * 2,
      vz: (r() - 0.5) * 2,
      axis: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      angle: r() * 6,
      spin: 5 + r() * 7,
      size: new THREE.Vector3(k * 1.3, k, k * 0.6),
      age: 0,
      life: 4 + r() * 2,
      row,
      near: 0,
      light: true,
    });
  }

  update(dt: number): void {
    const l = this.list;
    let n = 0;
    for (const s of l) {
      s.age += dt;
      if (s.age >= s.life) continue;
      if (s.light) {
        const k = Math.exp(-dt * 1.8);
        s.vx = s.vx * k + Math.sin(s.angle * 0.7) * dt * 2.4;
        s.vz = s.vz * k + Math.cos(s.angle * 0.6) * dt * 2;
        s.vy = s.vy * k - 3.4 * dt;
      } else s.vy -= G * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.angle += s.spin * dt;
      s.near *= Math.exp(-dt * 0.7);
      const floor = this.floorAt(s.x, s.z) + s.size.y * 0.35;
      if (floor > 0 && s.y < floor && s.y > floor - 0.8) {
        s.y = floor;
        s.vy = Math.abs(s.vy) < 1.4 ? 0 : -s.vy * 0.38;
        s.vx *= 0.62;
        s.vz *= 0.62;
        s.spin *= 0.5;
      }
      if (s.y < -0.4) continue;
      const k = Math.min(1, (s.life - s.age) / 0.35);
      this.m.compose(
        this.p.set(s.x, s.y, s.z),
        this.q.setFromAxisAngle(s.axis, s.angle),
        this.s.copy(s.size).multiplyScalar(k),
      );
      this.mesh.setMatrixAt(n, this.m);
      this.rows.setX(n, s.row);
      this.nears.setX(n, s.near);
      l[n++] = s;
    }
    l.length = n;
    if (this.warm > 0 && !n) {
      this.warm--;
      this.mesh.setMatrixAt(n++, this.m.makeScale(0, 0, 0));
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.rows.needsUpdate = true;
      this.nears.needsUpdate = true;
    }
  }
  clear(): void {
    this.list.length = 0;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
