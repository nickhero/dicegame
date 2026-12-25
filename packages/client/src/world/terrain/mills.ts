import * as THREE from 'three';
import { G } from '../core/globals';
import type { TerritoryField } from '../core/field';
import { scatter } from '../core/sculpt';
import { HUB, sails } from './models';
import type { Thing } from './planner';
import { objectMaterial } from './objectShader';

/** The sails of all windmills, turning with the wind. */
export class Mills {
  readonly mesh: THREE.InstancedMesh;
  private readonly spin = { value: 0 };
  constructor(things: readonly Thing[], field: TerritoryField) {
    const mills = things.filter((t) => t.kind === 'windmill'),
      [hx, hy, hz] = HUB;
    const mat = objectMaterial(field, {
      vertex: 'uniform float uSpin;',
      uniforms: { uSpin: this.spin },
      displace:
        'float turn = uSpin + aSeed * 6.; p.xy = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xy; n.xy = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * n.xy; p *= presence(aTerr);',
    });
    this.mesh = scatter(
      sails().build(),
      mat,
      mills.map((t) => {
        const c = Math.cos(t.yaw),
          s = Math.sin(t.yaw);
        return {
          x: t.x + (hx * c + hz * s) * t.scale,
          y: t.y + hy * t.scale,
          z: t.z + (hz * c - hx * s) * t.scale,
          yaw: t.yaw,
          scale: t.scale,
          territory: t.territory,
          seed: t.seed,
        };
      }),
    );
    this.mesh.visible = mills.length > 0;
  }
  update(dt: number): void {
    this.spin.value += dt * (0.5 + G.uWind.value.z * 1.6);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
}
