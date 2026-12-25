import * as THREE from 'three';
import { glowMaterial, rampMaterial } from '../../core/material';
import { noise2, type WorldLayout } from '../../core/layout';
import { Sculpt, scatter, type Placement } from '../../core/sculpt';
import type { Stage } from '../../core/stage';
import type { Mood } from '../moods';
import type { Shore } from '../sea/sea';
import { planIslets } from './places';

const rough =
  (k: number, seed: number) =>
  (v: THREE.Vector3): void => {
    v.multiplyScalar(1 + (noise2(v.x * 5 + seed, v.y * 5 + v.z * 7, seed) - 0.5) * k);
  };

function stack(seed: number): THREE.BufferGeometry {
  const s = new Sculpt();
  for (const [x, z, h, r] of seed
    ? [
        [0, 0, 0.9, 0.75],
        [0.7, 0.35, 0.45, 0.5],
      ]
    : [
        [0, 0, 1.7, 0.55],
        [-0.55, 0.3, 0.95, 0.4],
        [0.6, 0.1, 0.5, 0.42],
      ]) {
    s.add(new THREE.CylinderGeometry(r * 0.72, r, h + 0.4, 9, 4), {
      ramp: 'cliff',
      at: [x, h / 2 - 0.2, z],
      bend: rough(0.42, 3 + seed),
    });
    s.add(new THREE.SphereGeometry(r * 0.78, 9, 5, 0, 6.3, 0, 1.5), {
      ramp: 'oak',
      at: [x, h - 0.04, z],
      scale: [1, 0.45, 1],
      bend: rough(0.3, 9 + seed),
    });
  }
  if (seed)
    for (const [x, z, k] of [
      [-0.2, -0.1, 1],
      [0.15, 0.15, 0.8],
      [0.1, -0.3, 0.7],
    ])
      s.cone(0.2 * k, 0.6 * k, 6, { ramp: 'pine', at: [x, 1.15 + 0.2 * k, z], sway: 0.02 });
  return s.build();
}
function lighthouse(): THREE.BufferGeometry {
  const s = new Sculpt()
    .add(new THREE.CylinderGeometry(0.75, 1.05, 0.9, 10, 3), { ramp: 'cliff', at: [0, 0.15, 0], bend: rough(0.4, 5) })
    .add(new THREE.SphereGeometry(0.76, 9, 4, 0, 6.3, 0, 1.5), {
      ramp: 'grass',
      at: [0, 0.56, 0],
      scale: [1, 0.25, 1],
    });
  for (let i = 0; i < 4; i++)
    s.cylinder(0.21 - i * 0.025, 0.235 - i * 0.025, 0.42, 10, {
      ramp: i % 2 ? 'ember' : 'wall',
      bias: i % 2 ? -0.1 : 0.05,
      at: [0, 0.92 + i * 0.42, 0],
    });
  s.cylinder(0.2, 0.2, 0.06, 10, { ramp: 'iron', at: [0, 2.44, 0] })
    .cylinder(0.11, 0.11, 0.22, 8, { ramp: 'gold', at: [0, 2.58, 0], glow: 1 })
    .cone(0.18, 0.2, 8, { ramp: 'ember', at: [0, 2.79, 0], bias: -0.1 });
  return s
    .box(0.42, 0.24, 0.3, { ramp: 'wall', at: [0.42, 0.82, 0.15] })
    .roof(0.46, 0.2, 0.36, { ramp: 'thatch', at: [0.42, 0.94, 0.15] })
    .build();
}

const LAMP = 2.58;
const BEAM = 9;

/** Rocks in the mist around the board, one of them with a lighthouse that turns its beam at night. */
export class Islets {
  readonly shores: Shore[] = [];
  private readonly group = new THREE.Group();
  private readonly beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private readonly at: { x: number; z: number } | null = null;

  constructor(
    private readonly stage: Stage,
    layout: WorldLayout,
    random: () => number,
  ) {
    const low: Placement[] = [],
      high: Placement[] = [],
      material = rampMaterial({ dither: 0.2, surface: 'if (vGlow > .5) s.glow = max(uNight, .2);' });
    for (const { x, z } of planIslets(layout, random)) {
      if (!this.at) {
        this.at = { x, z };
        this.shores.push({ x, z, radius: 0.95 });
        continue;
      }
      const scale = 0.8 + random() * 0.6;
      (random() < 0.5 ? low : high).push({ x, y: 0, z, yaw: random() * 6, scale });
      this.shores.push({ x, z, radius: 0.85 * scale });
    }
    this.group.add(scatter(stack(1), material, low), scatter(stack(0), material, high));
    if (this.at) {
      const { x, z } = this.at;
      this.group.add(scatter(lighthouse(), material, [{ x, y: 0, z, yaw: 0.5 }]));
      const g = new THREE.BufferGeometry();
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [0, 0, 0, BEAM, -1.9, 1.5, BEAM, -1.9, -1.5, 0, 0, 0, -BEAM, -1.9, -1.5, -BEAM, -1.9, 1.5],
          3,
        ),
      );
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(18).fill(0), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 1, 1, -1, 0, 0, 1, 1, 1, -1], 2));
      this.beam = new THREE.Mesh(
        g,
        glowMaterial({
          fragment:
            'float along = length(vL.xz) / ' +
            BEAM.toFixed(1) +
            ', beside = abs(vL.z) / max(.05, abs(vL.x) * .167); float v = uNight * (1. - along) * (1.15 - beside * .8); v = floor(v * 5. + bayer(gl_FragCoord.xy) * .6 + .5) / 5.; if (v <= 0.) discard; color = vec4(vec3(1., .88, .58) * v * .5, 1.);',
        }),
      );
      this.beam.position.set(x, LAMP, z);
      this.beam.frustumCulled = false;
      stage.glow.add(this.beam);
    }
    stage.add(this.group);
  }

  update(m: Mood, time: number): void {
    if (!this.beam || !this.at) return;
    const on = m.lamps > 0.25,
      a = time * 0.42;
    this.beam.visible = on;
    this.beam.rotation.y = -a;
    if (!on) return;
    const { x, z } = this.at,
      { lamps } = this.stage;
    lamps.push({ x, z, radius: 2.2, r: 1, g: 0.8, b: 0.45, power: m.lamps });
    for (const s of [1, -1])
      lamps.push({
        x: x + Math.cos(a) * s * 6.4,
        z: z + Math.sin(a) * s * 6.4,
        radius: 1.9,
        r: 1,
        g: 0.85,
        b: 0.55,
        power: m.lamps * 0.5,
      });
  }
  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    this.group.removeFromParent();
    if (this.beam) {
      this.beam.geometry.dispose();
      this.beam.material.dispose();
      this.beam.removeFromParent();
    }
  }
}
