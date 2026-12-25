import * as THREE from 'three';
import { rampMaterial } from '../core/material';
import { rampRow, type RampName } from '../core/ramps';
import { Sculpt } from '../core/sculpt';
import { Cloths } from './cloth';
import { Copies, matrixOf, propMaterial, type Model } from './model';
import { shipHull } from './props';
import type { Waters } from './waters';

export interface Voyage {
  player: number;
  /** Scene z of its lane. */ z: number;
  /** Units per second; below zero = to the left. */ speed: number;
  /** Where on its way it starts, 0..1. */ start: number;
  scale?: number;
}

/** Ships of the realms that pass by, or lie at anchor (speed 0: `start` is then the scene x). */
export class Fleet {
  readonly hulls: Copies;
  readonly cloths: Cloths;
  private readonly m = new THREE.Matrix4();
  constructor(
    private readonly voyages: readonly Voyage[],
    private readonly waters: Waters,
  ) {
    this.hulls = new Copies(shipHull(), propMaterial(), voyages.length);
    this.cloths = new Cloths(voyages.length * 3);
  }
  /** `from`..`to`: scene x of the window's edges. */
  update(time: number, from: number, to: number): void {
    this.voyages.forEach((v, i) => {
      const size = v.scale ?? 1,
        way = to - from + 8,
        run = (((v.start * way + time * Math.abs(v.speed)) % way) + way) % way,
        x = v.speed === 0 ? v.start : v.speed > 0 ? from - 4 + run : to + 4 - run,
        dir = v.speed < 0 ? -1 : 1;
      const y = this.waters.heightAt(x, v.z) * 2.2;
      const hull = matrixOf({
        x,
        y: y - 0.04,
        z: v.z,
        yaw: dir < 0 ? Math.PI : 0,
        roll: Math.sin(time * 1.1 + i * 2) * 0.035,
        tilt: Math.sin(time * 0.8 + i) * 0.04,
        scale: size,
      });
      this.hulls.set(i, hull, v.player);
      const cloth = (k: number, pose: Parameters<typeof matrixOf>[0], sail: number) =>
        this.cloths.set(i * 3 + k, this.m.multiplyMatrices(hull, matrixOf(pose)).clone(), v.player, sail);
      // squared to the wind, turned so far towards the viewer that the sign can be read
      const brace = dir * 0.95;
      cloth(0, { x: 0.16, y: 2.42, z: 0, yaw: brace, scale: [1.45, 1.38, 1] }, 1);
      cloth(1, { x: 1.0, y: 1.6, z: 0, yaw: dir * 0.5, scale: [0.62, 0.75, 0.6] }, 1);
      cloth(2, { x: -0.12, y: 2.98, z: 0, yaw: dir < 0 ? Math.PI : 0, scale: [0.42, 0.34, 0.8] }, 0);
      if (v.speed) this.waters.wake(x, v.z, dir, size);
    });
  }
  dispose(): void {
    this.cloths.dispose();
  }
}

/** Gulls (or crows) on slow circles. */
export class Gulls {
  readonly copies: Copies;
  constructor(
    private readonly n: number,
    private readonly middle: { x: number; y: number; z: number },
    private readonly reach: number,
    plumage: RampName = 'bone',
  ) {
    const s = new Sculpt().ball(0.09, 0, { ramp: plumage, scale: [2, 0.8, 0.8] });
    for (const q of [-1, 1])
      s.add(new THREE.PlaneGeometry(0.2, 0.42, 1, 2), {
        ramp: plumage,
        at: [0, 0.02, q * 0.24],
        rot: [-Math.PI / 2, 0, 0],
      });
    this.copies = new Copies(
      s.build(),
      rampMaterial({
        side: THREE.DoubleSide,
        dither: 0,
        displace:
          'float beat = sin(uTime * 7. + aSeed * 40.) * step(-.2, sin(uTime * .9 + aSeed * 17.)); p.y += abs(p.z) * (.25 + beat * .75);',
        surface: 's.line = .3; s.bias += .2;',
      }),
      n,
    );
  }
  update(time: number): void {
    for (let i = 0; i < this.n; i++) {
      const a = time * (0.22 + (i % 3) * 0.04) + i * 2.1,
        r = this.reach * (0.55 + ((i * 0.37) % 0.5));
      this.copies.set(
        i,
        {
          x: this.middle.x + Math.cos(a) * r,
          y: this.middle.y + Math.sin(time * 0.4 + i) * 0.8 + (i % 4) * 0.6,
          z: this.middle.z + Math.sin(a) * r * 0.7,
          yaw: -a - Math.PI / 2,
          roll: -0.25,
        },
        (i * 0.618) % 1,
      );
    }
  }
}

/** The wall of water that rises where something huge strikes the sea. `k` 0..1 over its life. */
export class Splash {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly u = { uK: { value: 0 } };
  constructor() {
    const g = new THREE.CylinderGeometry(1, 0.72, 1, 26, 10, true);
    g.translate(0, 0.5, 0);
    g.deleteAttribute('uv');
    this.mesh = new THREE.Mesh(
      g,
      rampMaterial({
        side: THREE.DoubleSide,
        dither: 0.3,
        uniforms: this.u,
        vertex: 'uniform float uK;',
        displace:
          'float rim = p.y, a = atan(p.z, p.x), finger = .55 + .45 * sin(a * 5. + 1.) * sin(a * 3. + aSeed * 9.); p.xz *= .8 + uK * (.5 + rim * rim * 1.1); p.y = rim * (.45 + .55 * finger) * 3. * uK * (1. - uK) * (1.7 - uK);',
        fragment: 'uniform float uK;',
        surface: /* glsl */ `
        float a = atan(vL.z, vL.x), n = vnoise(vec2(a * 5., vL.y * 4. - uK * 5.)) * .6 + vnoise(vec2(a * 13., vL.y * 7. - uK * 9.)) * .4;
        if (n < vL.y * .42 + uK * uK * .75 - .12) discard;
        s.row = ${rampRow('water')}.; s.bias = .3 + (n - .5) * .7 + vL.y * .2; s.line = .4; s.group = 8.;`,
      }),
    );
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }
  show(k: number, x: number, z: number, size: number): void {
    this.mesh.visible = k > 0 && k < 1;
    this.u.uK.value = k;
    this.mesh.position.set(x, 0, z);
    this.mesh.scale.set(size * 0.62, size * 1.5, size * 0.62);
  }
}

/** A rope bridge that hangs between two points: planks and lanterns to pour into a `Model`. */
export function hangingBridge(
  model: Model,
  a: THREE.Vector3,
  b: THREE.Vector3,
  sag: number,
  plank: THREE.BufferGeometry,
  lamp: THREE.BufferGeometry,
): void {
  const n = Math.round(a.distanceTo(b) / 0.24),
    yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    model.add(plank, { x: p.x, y: p.y, z: p.z, yaw, scale: [0.75, 1, 1.1] });
    if (i % 6 === 3) model.add(lamp, { x: p.x, y: p.y, z: p.z, scale: 0.8 });
  }
}

/** Water that falls: a sheet along an arc from `from` to the sea. */
export function waterfall(from: THREE.Vector3, out: THREE.Vector3, width: number, foot = 0): THREE.Mesh {
  const steps = 16,
    across = new THREE.Vector3(-out.z, 0, out.x).normalize().multiplyScalar(width / 2),
    pos: number[] = [],
    along: number[] = [],
    side: number[] = [],
    idx: number[] = [],
    fall = from.y - foot;
  let run = 0,
    last = from.clone();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      p = from.clone().addScaledVector(out, Math.sqrt(t) * 1);
    p.y = from.y - fall * t;
    run += p.distanceTo(last);
    last = p;
    for (const q of [-1, 1]) {
      pos.push(p.x + across.x * q * (1 + t * 0.35), p.y, p.z + across.z * q * (1 + t * 0.35));
      along.push(run);
      side.push(q);
    }
    if (i) {
      const k = i * 2;
      idx.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  const g = new THREE.BufferGeometry(),
    f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', f(pos, 3));
  g.setAttribute('aBias', f(along, 1));
  g.setAttribute('aGlow', f(side, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(
    g,
    rampMaterial({
      side: THREE.DoubleSide,
      dither: 0.3,
      surface: /* glsl */ `
    float lane = floor(vGlow * ${(width * 7).toFixed(1)}), edge = 1. - abs(vGlow), fast = vBias * .9 - uTime * (3.1 + hash21(vec2(lane, 1.)) * .9);
    if (edge < .12 + .2 * vnoise(vec2(vBias * 1.6 - uTime * 3., sign(vGlow)))) discard;
    float streak = vnoise(vec2(lane * 3.7, fast)) * .6 + vnoise(vec2(lane * 9.1, fast * 2.7)) * .4;
    s.row = ${rampRow('crystal')}.; s.glow = 0.; s.line = .25; s.group = 7.; s.bias = .12 + (streak - .45) * .75 + step(.7, streak) * .2 + step(vP.y, .5) * .15;`,
    }),
  );
}
