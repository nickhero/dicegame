import * as THREE from 'three';
import { rampMaterial } from '../core/material';
import { playerRow } from '../core/ramps';
import { Sculpt } from '../core/sculpt';
import type { Stage } from '../core/stage';
import { DIE, slotOf } from './slots';
import type { Tower } from './tower';

/** The sign of a full garrison of eight: a crown on the taller tower. */
export class Crowns {
  private readonly mesh: THREE.InstancedMesh;
  private readonly owner: THREE.InstancedBufferAttribute;
  private readonly o = new THREE.Object3D();
  private n = 0;

  constructor(
    private readonly stage: Stage,
    count: number,
  ) {
    const s = new Sculpt(),
      [lx, , lz] = slotOf(3, 1),
      y = 4 * DIE;
    s.cylinder(0.25, 0.22, 0.13, 8, { ramp: 'gold', at: [lx, y + 0.1, lz], bias: 0.02 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2,
        tall = i % 2 ? 0.2 : 0.3;
      s.cone(0.085, tall, 4, {
        ramp: 'gold',
        at: [lx + Math.cos(a) * 0.2, y + 0.16 + tall / 2, lz + Math.sin(a) * 0.2],
        bias: 0.08,
      });
    }
    s.ball(0.13, 1, { ramp: 'owner', at: [lx, y + 0.2, lz], bias: 0.1, smooth: true });
    const g = s.build();
    g.setAttribute('aSeed', (this.owner = new THREE.InstancedBufferAttribute(new Float32Array(count), 1)));
    const mat = rampMaterial({
      dither: 0.15,
      surface: 'if (vRow < -.5) s.row = vSeed; s.group = 8.;',
    });
    this.mesh = new THREE.InstancedMesh(g, mat, Math.max(1, count));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.stage.add(this.mesh);
  }

  begin(): void {
    this.n = 0;
  }
  put(t: Tower): void {
    if (t.crown <= 0) return;
    const k = t.crown,
      pop = k * (1 + Math.sin(k * Math.PI) * 0.35);
    this.o.position.copy(t.base);
    this.o.position.y += t.height - 4.6 * DIE * t.size + (1 - k) * 0.7;
    this.o.scale.set(pop, 1, pop).multiplyScalar(t.size);
    this.o.updateMatrix();
    this.mesh.setMatrixAt(this.n, this.o.matrix);
    this.owner.setX(this.n++, playerRow(t.owner));
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.owner.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
