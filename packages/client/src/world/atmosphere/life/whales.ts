import * as THREE from 'three';
import { rampMaterial } from '../../core/material';
import { rampRow } from '../../core/ramps';
import { Sculpt, scatter } from '../../core/sculpt';
import type { Stage } from '../../core/stage';
import type { Mood } from '../moods';
import type { Sea } from '../sea/sea';

/** Bends a body lying along x onto a circle around the origin, so it can slide through the surface like a wheel. */
const onto =
  (radius: number) =>
  (v: THREE.Vector3): void => {
    const a = v.x / radius,
      r = radius + v.y;
    v.x = Math.sin(a) * r;
    v.y = Math.cos(a) * r;
  };
const along = (radius: number, a: number, r = radius): [number, number, number] => [
  Math.sin(a) * r,
  Math.cos(a) * r,
  0,
];

const WHALE_R = 1.7;
const DOLPHIN_R = 0.72;
function whale(): THREE.BufferGeometry {
  const s = new Sculpt(),
    R = WHALE_R,
    body = onto(R),
    slim = (t: number) => (t < 0 ? 1 - t * t * 0.86 : 1 - t * t * t * 0.25);
  s.add(new THREE.SphereGeometry(1, 16, 10), {
    ramp: 'slate',
    smooth: true,
    bias: -0.36,
    bend: (v) => {
      const t = v.x;
      v.set(t * 1.35, v.y * 0.4 * slim(t), v.z * 0.46 * slim(t));
      body(v);
    },
  });
  s.add(new THREE.ConeGeometry(0.1, 0.2, 4), {
    ramp: 'slate',
    at: along(R, -0.36, R + 0.34),
    rot: [0, 0, 0.75],
    scale: [1.2, 1, 0.35],
    bias: -0.34,
  });
  for (const side of [-1, 1]) {
    // half of the fluke, and a long fin
    s.add(new THREE.BoxGeometry(0.34, 0.05, 0.62, 2, 1, 3), {
      ramp: 'slate',
      bias: -0.36,
      bend: (v) => {
        const t = Math.abs(v.z + side * 0.31) / 0.62;
        v.x = v.x * (1 - t * 0.75) - t * 0.2 - 1.42;
        v.z = side * t * 0.62;
        v.y += t * 0.1;
        body(v);
      },
    });
    s.add(new THREE.BoxGeometry(0.26, 0.05, 0.6, 1, 1, 2), {
      ramp: 'slate',
      bias: -0.28,
      bend: (v) => {
        const t = Math.abs(v.z + side * 0.3) / 0.6;
        v.x = v.x * (1 - t * 0.6) + 0.5 - t * 0.35;
        v.z = side * (0.4 + t * 0.55);
        v.y = v.y - 0.14 - t * 0.12;
        body(v);
      },
    });
  }
  return s.build();
}
function dolphin(): THREE.BufferGeometry {
  const s = new Sculpt(),
    R = DOLPHIN_R,
    body = onto(R);
  s.add(new THREE.SphereGeometry(1, 10, 6), {
    ramp: 'slate',
    smooth: true,
    bias: -0.2,
    bend: (v) => {
      const t = v.x,
        w = t < 0 ? 1 - t * t * 0.8 : t > 0.65 ? 1 - (t - 0.65) * 1.6 : 1;
      v.set(t * 0.42, v.y * 0.115 * w, v.z * 0.1 * w);
      body(v);
    },
  });
  s.cone(0.05, 0.13, 3, { ramp: 'slate', at: along(R, -0.08, R + 0.14), rot: [0, 0, 0.5], scale: [1, 1, 0.4] });
  s.box(0.1, 0.02, 0.26, { ramp: 'slate', at: along(R, -0.62), rot: [0, 0, 0.6] });
  return s.build();
}

interface Visit {
  x: number;
  z: number;
  heading: number;
  age: number;
  blown: boolean;
  rounds: number;
}

/** The rarest guests: a whale that rises, blows and shows its tail; dolphins that leap past. */
export class Whales {
  private readonly big: THREE.InstancedMesh;
  private readonly small: THREE.InstancedMesh;
  private whale: Visit | null = null;
  private pod: Visit | null = null;
  private next = 22;
  private readonly pose = new THREE.Object3D();
  private readonly splashed = [0, 0, 0];
  constructor(
    private readonly stage: Stage,
    private readonly random: () => number,
  ) {
    // a pale belly with grooves
    const skin = (radius: number, belly: number) => ({
      dither: 0.15,
      surface: `float r = length(vL.xy) - ${radius}; if (r < ${belly}) { s.row = ${rampRow('bone')}.; s.bias = -.05 - .2 * step(.5, fract(vL.z * 9.)); }`,
    });
    this.big = scatter(whale(), rampMaterial(skin(WHALE_R, -0.12)), [{ x: 0, y: -9, z: 0 }]);
    this.small = scatter(
      dolphin(),
      rampMaterial(skin(DOLPHIN_R, -0.025)),
      [0, 1, 2].map(() => ({ x: 0, y: -9, z: 0 })),
    );
    this.big.visible = this.small.visible = false;
    stage.add(this.big);
    stage.add(this.small);
  }

  /** Open water inside the picture, or null when there is none. */
  private place(sea: Sea, room: number): Visit | null {
    const { random } = this,
      r = this.stage.rig,
      half = r.now.height / 2,
      c = Math.cos(r.now.yaw),
      s = Math.sin(r.now.yaw);
    for (let i = 0; i < 60; i++) {
      const u = (random() * 2 - 1) * half * r.aspect * 0.9,
        v = ((random() * 2 - 1) * half * 0.88) / Math.sin(r.now.pitch),
        x = r.now.x + u * c + v * s,
        z = r.now.z - u * s + v * c,
        heading = random() * Math.PI * 2;
      if ([0, 1.2, 2.4].every((d) => sea.shoreAt(x + Math.cos(heading) * d, z + Math.sin(heading) * d) > room))
        return { x, z, heading, age: 0, blown: false, rounds: 0 };
    }
    return null;
  }
  launch(kind: 'whale' | 'dolphins', sea: Sea, at?: { x: number; z: number; heading: number }): void {
    const v = at ? { ...at, age: 0, blown: false, rounds: 0 } : this.place(sea, kind === 'whale' ? 1.9 : 1.2);
    if (!v) return;
    if (kind === 'whale') this.whale ??= v;
    else if (!this.pod) {
      this.pod = v;
      this.splashed.fill(0);
    }
  }

  private splash(x: number, z: number, force: number): void {
    const { random } = this;
    this.stage.particles.burst(Math.round(14 * force), () => {
      const a = random() * 6.28,
        v = (0.3 + random() * 0.9) * force;
      return {
        x: x + Math.cos(a) * 0.15 * force,
        y: 0.05,
        z: z + Math.sin(a) * 0.15 * force,
        vx: Math.cos(a) * v,
        vz: Math.sin(a) * v,
        vy: (1.2 + random() * 1.8) * Math.sqrt(force),
        gravity: 5,
        life: 0.5 + random() * 0.5,
        size: 1 + Math.round(random() * 1.5),
        color: [0.95, 1, 1],
        fade: [0.55, 0.8, 0.9],
        floor: 0,
      };
    });
  }

  update(m: Mood, dt: number, sea: Sea, own: boolean): void {
    if (own && m.whitecaps < 0.5 && (this.next -= dt) <= 0) {
      this.next = 50 + this.random() * 60;
      this.launch(m.stars > 0.5 || this.random() < 0.5 ? 'whale' : 'dolphins', sea);
    }
    this.moveWhale(dt, sea);
    this.movePod(dt, sea);
  }

  private moveWhale(dt: number, sea: Sea): void {
    const w = this.whale;
    this.big.visible = false;
    if (!w) {
      sea.shadowOf(0, 0, 0, 0);
      return;
    }
    w.age += dt;
    const c = Math.cos(w.heading),
      s = Math.sin(w.heading),
      speed = 0.34;
    w.x += c * speed * dt;
    w.z += s * speed * dt;
    // two seconds as a shadow, then the slow wheel out of the water and back
    const rise = Math.min(1, w.age / 2.5),
      turn = (w.age - 1.6) / 6.2,
      a = 1.45 - turn * 3.1;
    sea.shadowOf(w.x, w.z, w.heading, Math.min(rise, Math.max(0, (11 - w.age) / 2.5)));
    if (turn > 0 && turn < 1) {
      const { pose } = this;
      pose.position.set(w.x, -WHALE_R + 0.02, w.z);
      pose.rotation.set(0, -w.heading, -(0.95 - turn * 2.35), 'YXZ');
      pose.scale.setScalar(1);
      pose.updateMatrix();
      this.big.setMatrixAt(0, pose.matrix);
      this.big.instanceMatrix.needsUpdate = true;
      this.big.visible = true;
      sea.wakes.push({
        x: w.x + c * 0.8,
        z: w.z + s * 0.8,
        heading: w.heading,
        width: 0.4,
        length: 2.6,
        strength: 0.8 * Math.sin(turn * Math.PI),
      });
      if (!w.blown && turn > 0.24) {
        w.blown = true;
        const { random } = this,
          x = w.x + c * 0.75,
          z = w.z + s * 0.75;
        this.stage.particles.burst(46, (i) => ({
          x,
          y: 0.4,
          z,
          vx: (random() - 0.5) * 0.5,
          vz: (random() - 0.5) * 0.5,
          vy: 2.3 + random() * 1.5,
          gravity: 3.4,
          drag: 0.7,
          wind: 0.5,
          life: 0.9 + random() * 0.8,
          delay: i * 0.012,
          size: 2 + Math.round(random() * 2),
          color: [1, 1, 1],
          fade: [0.65, 0.85, 0.95],
          alpha: 0.85,
        }));
      }
    }
    if (w.rounds === 0 && turn > 0.12) {
      w.rounds = 1;
      sea.ring(w.x + c, w.z + s, 1.8, 2.4);
      this.splash(w.x + c, w.z + s, 1);
    }
    if (w.rounds === 1 && a < -1.35) {
      w.rounds = 2;
      sea.ring(w.x - c * 0.6, w.z - s * 0.6, 2.4, 3);
      this.splash(w.x - c * 0.6, w.z - s * 0.6, 1.7);
    }
    if (w.age > 11) {
      this.whale = null;
      sea.shadowOf(0, 0, 0, 0);
    }
  }

  private movePod(dt: number, sea: Sea): void {
    const p = this.pod,
      { pose, small } = this;
    small.visible = !!p;
    if (!p) return;
    p.age += dt;
    const c = Math.cos(p.heading),
      s = Math.sin(p.heading);
    let gone = 0;
    for (let i = 0; i < 3; i++) {
      const t = p.age - i * 0.34,
        leap = Math.floor(t / 1.7),
        f = (t - leap * 1.7) / 1.05,
        on = t > 0 && leap < 3 && f < 1,
        far = (Math.max(0, leap) + Math.min(1, Math.max(0, f))) * 1.15 - i * 0.25,
        x = p.x + c * far - s * (i - 1) * 0.42,
        z = p.z + s * far + c * (i - 1) * 0.42;
      if (leap >= 3) gone++;
      pose.position.set(x, on ? -DOLPHIN_R + 0.42 : -9, z);
      pose.rotation.set(0, -p.heading, on ? 1.75 - f * 3.5 : 0, 'YXZ');
      pose.scale.setScalar(1);
      pose.updateMatrix();
      small.setMatrixAt(i, pose.matrix);
      // once on the way out, once on the way in
      const step = leap * 2 + (f > 0.92 ? 2 : f > 0.12 ? 1 : 0);
      if (t > 0 && leap < 3 && step > this.splashed[i]) {
        this.splashed[i] = step;
        const d = step % 2 ? -0.55 : 0.55;
        this.splash(x + c * d, z + s * d, 0.6);
        if (step % 2 === 0) sea.ring(x + c * d, z + s * d, 0.8, 1.3);
      }
    }
    small.instanceMatrix.needsUpdate = true;
    if (gone === 3) this.pod = null;
  }
  dispose(): void {
    for (const m of [this.big, this.small]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.removeFromParent();
    }
  }
}
