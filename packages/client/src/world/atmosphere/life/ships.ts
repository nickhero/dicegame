import * as THREE from 'three';
import { rampMaterial } from '../../core/material';
import { rampRow } from '../../core/ramps';
import { Sculpt, scatter } from '../../core/sculpt';
import type { Stage } from '../../core/stage';
import type { Mood } from '../moods';
import type { Sea } from '../sea/sea';
import { course, sail, type Sailor } from './route';

const FLEET = 3;
interface Ship extends Sailor {
  off: number;
  side: 1 | -1;
  speed: number;
  age: number;
  stay: number;
  out: boolean;
}

function hull(): THREE.BufferGeometry {
  const s = new Sculpt(),
    shape = (v: THREE.Vector3) => {
      const t = v.x / 0.6,
        w = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.6));
      v.z *= w * (v.y < 0 ? 0.55 : 1);
      v.y += t * t * 0.13 + (v.y > 0 && t < -0.6 ? 0.06 : 0);
    };
  s.add(new THREE.BoxGeometry(1.2, 0.2, 0.4, 8, 1, 2), { ramp: 'wood', at: [0, 0.12, 0], bend: shape });
  s.add(new THREE.BoxGeometry(1.14, 0.03, 0.43, 8, 1, 2), { ramp: 'thatch', at: [0, 0.22, 0], bend: shape });
  s.box(0.2, 0.13, 0.24, { ramp: 'wood', at: [-0.42, 0.36, 0], bias: 0.08 });
  s.cylinder(0.016, 0.024, 1.15, 5, { ramp: 'wood', at: [0.06, 0.8, 0] }).cylinder(0.012, 0.012, 0.5, 4, {
    ramp: 'wood',
    at: [0.7, 0.36, 0],
    rot: [0, 0, -1.2],
  });
  // the big sail is full of wind and carries the stripes; the small one is a triangle at the bow
  const full = (v: THREE.Vector3) => {
    v.x += (1 - (v.y / 0.36) ** 2) * (1 - (v.z / 0.4) ** 2) * 0.16;
    v.z *= 1 - (v.y + 0.33) * 0.22;
  };
  s.add(new THREE.BoxGeometry(0.03, 0.66, 0.74, 1, 5, 6), {
    ramp: 'bone',
    at: [0.08, 0.92, 0],
    bend: full,
    sway: 0.03,
  });
  s.add(new THREE.ConeGeometry(0.2, 0.62, 3), {
    ramp: 'bone',
    at: [0.5, 0.66, 0],
    rot: [0, 0.5, -0.35],
    scale: [1, 1, 0.12],
    sway: 0.02,
  });
  s.box(0.16, 0.06, 0.01, { ramp: 'ember', at: [-0.02, 1.42, 0], sway: 0.14 });
  s.box(0.06, 0.08, 0.06, { ramp: 'gold', at: [-0.56, 0.5, 0], glow: 1 });
  return s.build();
}

/** Small ships that come out of the mist, follow the coast for a while and leave again. */
export class Ships {
  private readonly mesh: THREE.InstancedMesh;
  private readonly ships: Ship[] = [];
  private readonly pose = new THREE.Object3D();
  private next = 5;
  constructor(
    private readonly stage: Stage,
    private readonly random: () => number,
  ) {
    this.mesh = scatter(
      hull(),
      rampMaterial({
        dither: 0.15,
        surface: /* glsl */ `
      if (vGlow > .5) { s.glow = uNight; if (uNight < .2) s.bias = .1; }
      if (abs(vRow - ${rampRow('bone')}.) < .5 && vL.y > .55 && vL.x < .3 && mod(floor((vL.z + 1.) * 6.5), 2.) < 1.) s.row = vSeed < .3 ? ${rampRow('ember')}. - .0 : vSeed < .6 ? ${rampRow('crystal')}. : ${rampRow('gold')}.;`,
      }),
      Array.from({ length: FLEET }, (_, i) => ({ x: 0, y: -9, z: 0, seed: i / FLEET + 0.1 })),
    );
    this.mesh.count = 0;
    stage.add(this.mesh);
  }

  /** A ship sets sail now: at the rim, or where you say. */
  launch(at?: Sailor): void {
    if (this.ships.length >= FLEET) return;
    const { random } = this,
      a = random() * Math.PI * 2,
      x = Math.cos(a) * 21,
      z = Math.sin(a) * 17;
    this.ships.push({
      ...(at ?? { x, z, heading: Math.atan2(-z, -x) }),
      off: 3.1 + random() * 1.2,
      side: random() < 0.5 ? 1 : -1,
      speed: 0.55 + random() * 0.25,
      age: 0,
      stay: 45 + random() * 45,
      out: false,
    });
  }

  update(m: Mood, dt: number, time: number, sea: Sea, own: boolean): void {
    if (own && m.whitecaps < 0.5 && (this.next -= dt) <= 0) {
      this.next = 32 + this.random() * 30;
      this.launch();
    }
    const { pose, mesh, ships, stage } = this;
    for (let i = ships.length - 1; i >= 0; i--) {
      const s = ships[i],
        shore = sea.shoreAt(s.x, s.z);
      s.age += dt;
      if (s.age > s.stay) s.out = true;
      sail(
        s,
        course(s, (x, z) => sea.shoreAt(x, z), s.off, s.side, s.out),
        s.speed * (1 + m.wind * 0.4),
        dt,
        shore,
      );
      if (s.out && Math.hypot(s.x / 21, s.z / 17) > 1.12) ships.splice(i, 1);
    }
    ships.forEach((s, i) => {
      const y = sea.heightAt(s.x, s.z, time),
        c = Math.cos(s.heading),
        n = Math.sin(s.heading),
        fore = sea.heightAt(s.x + c * 0.5, s.z + n * 0.5, time) - y,
        beam = sea.heightAt(s.x - n * 0.25, s.z + c * 0.25, time) - y;
      pose.position.set(s.x, y - 0.03, s.z);
      pose.rotation.set(
        -beam * 2 + 0.08 * Math.sin(time * 1.1 + i * 2) + m.wind * 0.08,
        -s.heading,
        fore * 1.6 + 0.03 * Math.sin(time * 1.5 + i),
        'YXZ',
      );
      pose.scale.setScalar(1.05);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      sea.wakes.push({ x: s.x, z: s.z, heading: s.heading, width: 0.24, length: 3.4, strength: 0.85 });
      if (m.lamps > 0.05)
        stage.lamps.push({
          x: s.x - c * 0.55,
          z: s.z - n * 0.55,
          radius: 1.9,
          r: 1,
          g: 0.66,
          b: 0.3,
          power: m.lamps * (0.95 + 0.05 * Math.sin(time * 9 + i)),
        });
    });
    mesh.count = ships.length;
    mesh.visible = ships.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.removeFromParent();
  }
}
