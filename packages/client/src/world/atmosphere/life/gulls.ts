import * as THREE from 'three';
import type { Audio } from '../../contract';
import { rampMaterial } from '../../core/material';
import { Sculpt, scatter } from '../../core/sculpt';
import type { Stage } from '../../core/stage';

const MOST = 9;
interface Flock {
  age: number;
  life: number;
  from: THREE.Vector2;
  to: THREE.Vector2;
  bow: number;
  size: number;
  high: number;
  called: number;
}

function gull(): THREE.BufferGeometry {
  const s = new Sculpt()
    .ball(0.1, 1, { ramp: 'bone', scale: [2.1, 0.8, 0.8] })
    .cone(0.035, 0.12, 4, { ramp: 'gold', at: [0.25, 0, 0], rot: [0, 0, -Math.PI / 2] })
    .box(0.12, 0.015, 0.14, { ramp: 'slate', at: [-0.22, 0.01, 0] });
  for (const side of [-1, 1]) {
    const wing = new THREE.BufferGeometry(),
      z = (v: number) => v * side;
    const p = [0.1, 0, 0.03, -0.1, 0, 0.03, 0.09, 0, 0.26, -0.06, 0, 0.27, -0.09, 0, 0.52];
    wing.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        p.map((v, i) => (i % 3 === 2 ? z(v) : v)),
        3,
      ),
    );
    wing.setIndex(side > 0 ? [0, 1, 2, 1, 3, 2, 2, 3, 4] : [0, 2, 1, 1, 2, 3, 2, 4, 3]);
    s.add(wing, { ramp: 'bone', bias: 0.12 });
  }
  return s.build();
}

/** Flocks of gulls that cross the picture near the coast, with their shadows on land and water. */
export class Gulls {
  private readonly mesh: THREE.InstancedMesh;
  private flock: Flock | null = null;
  private next = 9;
  private readonly pose = new THREE.Object3D();
  constructor(
    private readonly stage: Stage,
    private readonly audio: Audio | null,
    private readonly random: () => number,
  ) {
    this.mesh = scatter(
      gull(),
      rampMaterial({
        side: THREE.DoubleSide,
        dither: 0,
        displace: /* glsl */ `
      float out_ = max(abs(p.z) - .04, 0.), beat = uTime * (6.5 + aSeed * 2.) + aSeed * 40., glide = smoothstep(-.2, .5, sin(uTime * .8 + aSeed * 25.));
      p.y += out_ * mix(.35, sin(beat - out_ * 3.) * 1.1, glide); n = normalize(vec3(0., 1., sign(p.z) * .3));`,
        surface: 's.line = .8; s.group = 9.; s.bias += .1; if (abs(vL.z) > .4) s.bias -= .55;',
      }),
      Array.from({ length: MOST }, (_, i) => ({ x: 0, y: -9, z: 0, seed: (i * 0.618) % 1 })),
    );
    this.mesh.count = 0;
    stage.add(this.mesh, { mirror: false });
  }

  /** A flock crosses the picture now. */
  launch(): void {
    if (this.flock) return;
    const { random, stage } = this,
      a = random() * Math.PI * 2,
      r = stage.rig.now,
      reach = Math.max(18, r.height * 1.05),
      off = (random() < 0.5 ? -1 : 1) * (3 + random() * 6);
    const d = new THREE.Vector2(Math.cos(a), Math.sin(a)),
      side = new THREE.Vector2(-d.y, d.x),
      mid = new THREE.Vector2(r.x, r.z).addScaledVector(side, off);
    this.flock = {
      age: 0,
      life: (reach * 2) / (2.1 + random() * 0.5),
      from: mid.clone().addScaledVector(d, -reach),
      to: mid.clone().addScaledVector(d, reach),
      bow: off * (0.3 + random() * 0.5),
      size: 4 + Math.floor(random() * (MOST - 3)),
      high: 3.6 + random() * 1.2,
      called: 0,
    };
  }

  update(dt: number, time: number, own: boolean): void {
    if (own && !this.flock && (this.next -= dt) <= 0) {
      this.next = 24 + this.random() * 26;
      this.launch();
    }
    const { flock: f, mesh, pose } = this;
    mesh.visible = !!f;
    if (!f) return;
    f.age += dt;
    const at = (t: number, out: THREE.Vector2) => {
      const dx = f.to.x - f.from.x,
        dz = f.to.y - f.from.y,
        l = Math.hypot(dx, dz),
        b = Math.sin(t * Math.PI) * f.bow;
      return out.set(f.from.x + dx * t - (dz / l) * b, f.from.y + dz * t + (dx / l) * b);
    };
    const t = f.age / f.life,
      p = at(t, new THREE.Vector2()),
      q = at(t + 0.01, new THREE.Vector2()),
      heading = Math.atan2(q.y - p.y, q.x - p.x),
      c = Math.cos(heading),
      s = Math.sin(heading);
    for (let i = 0; i < f.size; i++) {
      // a loose wedge that never holds still
      const row = Math.ceil(i / 2),
        wing = i % 2 ? 1 : -1,
        back = -row * 0.62 + Math.sin(time * 0.7 + i * 2.1) * 0.22,
        beside = wing * row * 0.55 + Math.sin(time * 0.55 + i * 1.3) * 0.25;
      pose.position.set(
        p.x + c * back - s * beside,
        f.high + Math.sin(time * 0.9 + i) * 0.18 + row * 0.08,
        p.y + s * back + c * beside,
      );
      pose.rotation.set(Math.sin(time * 0.8 + i) * 0.18, -heading, 0, 'YXZ');
      pose.scale.setScalar(0.95 + (i % 3) * 0.08);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.count = f.size;
    mesh.instanceMatrix.needsUpdate = true;
    if (this.audio && f.called < 2 && t > 0.3 + f.called * 0.25) {
      f.called++;
      const box = this.stage.canvas.getBoundingClientRect(),
        x = this.stage.project(new THREE.Vector3(p.x, f.high, p.y)).x;
      this.audio.play('gull', {
        pan: Math.max(-1, Math.min(1, ((x - box.left) / box.width) * 2 - 1)),
        gain: 0.35 + this.random() * 0.25,
        pitch: 0.9 + this.random() * 0.25,
      });
    }
    if (t >= 1) this.flock = null;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.removeFromParent();
  }
}
