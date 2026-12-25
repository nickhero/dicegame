import * as THREE from 'three';
import { FACE, flattened, relabel, valueTowards } from '../dice/faces';
import { DIE, type Pose } from '../dice/slots';

export interface Throw {
  from: Pose;
  /** Seconds until it leaves its tower. */
  delay: number;
  /** Where it first touches the ground, and how long it flies there. */
  x: number;
  z: number;
  flight: number;
}
export interface Hit {
  t: number;
  /** 0..1 */ force: number;
  x: number;
  y: number;
  z: number;
  /** Against another die, not the ground. */ clack: boolean;
}
export interface Track {
  /** x y z, then the quaternion, per frame */ data: Float32Array;
  frames: number;
}
export interface Tumble {
  tracks: Track[];
  hits: Hit[];
  seconds: number;
}

export interface Ground {
  heightAt(x: number, z: number): number;
  /** The dice are kept around here. */ x: number;
  z: number;
  radius: number;
}

/** Frames per second of the recording, and steps of the calculation per frame. */
export const RATE = 60;
const SUB = 3;
const DT = 1 / (RATE * SUB);
const GRAVITY = 27;
const H = DIE / 2;
/** Dice push each other away like balls a little bigger than themselves. */
const BALL = 0.385;
const SETTLE = 0.24;
const STRIDE = 7;

export const seeded = (seed: number) => {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

interface Body {
  p: THREE.Vector3;
  q: THREE.Quaternion;
  v: THREE.Vector3;
  w: THREE.Vector3;
  free: boolean;
}

/**
 * Throws dice for real: rigid cubes that fall on the land, bounce on their corners, roll and knock into each other.
 * The whole fall is calculated before it is shown, so it can run at any speed and end at any moment. What the dice
 * show in the end is put on them afterwards (`relabel`): the throw is honest, only the numbers are painted on late.
 */
export function tumble(throws: readonly Throw[], seconds: number, ground: Ground, seed = 1): Tumble {
  const rnd = seeded(seed),
    frames = Math.ceil(seconds * RATE) + 1,
    hits: Hit[] = [];
  const bodies: Body[] = throws.map((t) => ({
    p: t.from.p.clone(),
    q: t.from.q.clone(),
    v: new THREE.Vector3(),
    w: new THREE.Vector3(),
    free: false,
  }));
  const tracks: Track[] = throws.map(() => ({ data: new Float32Array(frames * STRIDE), frames }));
  const r = new THREE.Vector3(),
    vc = new THREE.Vector3(),
    imp = new THREE.Vector3(),
    rn = new THREE.Vector3(),
    dq = new THREE.Quaternion(),
    n = new THREE.Vector3(),
    quiet = throws.map(() => 0);
  const invI = 6 / (DIE * DIE);

  const push = (b: Body, at: THREE.Vector3, j: THREE.Vector3) => {
    b.v.add(j);
    b.w.addScaledVector(rn.crossVectors(at, j), invI);
  };
  const step = (time: number) => {
    bodies.forEach((b, i) => {
      const t = throws[i];
      if (time < t.delay) return;
      if (!b.free) {
        b.free = true;
        const y = ground.heightAt(t.x, t.z) + H * 1.3,
          f = t.flight;
        b.v.set((t.x - b.p.x) / f, (y - b.p.y + 0.5 * GRAVITY * f * f) / f, (t.z - b.p.z) / f);
        // it rolls the way it flies, with a twist
        b.w.set(b.v.z, 0, -b.v.x).multiplyScalar(2.1 + rnd() * 1.2);
        b.w.x += (rnd() - 0.5) * 9;
        b.w.y += (rnd() - 0.5) * 11;
        b.w.z += (rnd() - 0.5) * 9;
      }
      b.v.y -= GRAVITY * DT;
      b.p.addScaledVector(b.v, DT);
      const s = b.w.length();
      if (s > 0.001) b.q.premultiply(dq.setFromAxisAngle(r.copy(b.w).divideScalar(s), s * DT)).normalize();
      const floor = Math.max(0.1, ground.heightAt(b.p.x, b.p.z));
      let deep = 0,
        hardest = 0;
      for (let c = 0; c < 8; c++) {
        r.set(c & 1 ? H : -H, c & 2 ? H : -H, c & 4 ? H : -H).applyQuaternion(b.q);
        const under = floor - (b.p.y + r.y);
        if (under <= 0) continue;
        deep = Math.max(deep, under);
        vc.crossVectors(b.w, r).add(b.v);
        if (vc.y >= 0) continue;
        const bounce = vc.y < -1.6 ? 0.36 : 0,
          k = 1 + (r.x * r.x + r.z * r.z) * invI,
          jn = (-(1 + bounce) * vc.y) / k;
        hardest = Math.max(hardest, -vc.y);
        const slide = Math.hypot(vc.x, vc.z),
          jf = Math.min(0.5 * jn, slide / (1 + r.lengthSq() * invI));
        imp.set(slide > 1e-4 ? (-vc.x / slide) * jf : 0, jn, slide > 1e-4 ? (-vc.z / slide) * jf : 0);
        push(b, r, imp);
      }
      if (deep > 0) {
        b.p.y += deep * 0.7;
        b.w.multiplyScalar(Math.exp(-DT * 5));
        b.v.x *= Math.exp(-DT * 2.2);
        b.v.z *= Math.exp(-DT * 2.2);
      }
      if (hardest > 2.2 && time > quiet[i]) {
        quiet[i] = time + 0.07;
        hits.push({ t: time, force: Math.min(1, hardest / 12), x: b.p.x, y: floor, z: b.p.z, clack: false });
      }
      // a soft fence: nobody rolls into the sea or out of sight
      const ox = ground.x - b.p.x,
        oz = ground.z - b.p.z,
        far = Math.hypot(ox, oz) - ground.radius;
      if (far > 0) {
        const k = (far * 60 * DT) / (far + ground.radius);
        b.v.x += ox * k;
        b.v.z += oz * k;
      }
    });
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i],
          b = bodies[j];
        if (!a.free || !b.free || time < throws[i].delay + 0.12 || time < throws[j].delay + 0.12) continue;
        n.subVectors(b.p, a.p);
        const d = n.length();
        if (d >= BALL * 2 || d < 1e-4) continue;
        n.divideScalar(d);
        const over = (BALL * 2 - d) / 2;
        a.p.addScaledVector(n, -over * 0.4);
        b.p.addScaledVector(n, over * 0.4);
        const vn = vc.subVectors(b.v, a.v).dot(n);
        if (vn >= 0) continue;
        const jn = -0.72 * vn;
        a.v.addScaledVector(n, -jn);
        b.v.addScaledVector(n, jn);
        r.crossVectors(n, vc).multiplyScalar(0.8);
        a.w.add(r);
        b.w.add(r);
        if (vn < -2 && time > quiet[i] && time > quiet[j]) {
          quiet[i] = quiet[j] = time + 0.06;
          hits.push({
            t: time,
            force: Math.min(1, -vn / 11),
            x: (a.p.x + b.p.x) / 2,
            y: (a.p.y + b.p.y) / 2,
            z: (a.p.z + b.p.z) / 2,
            clack: true,
          });
        }
      }
  };
  for (let f = 0; f < frames; f++) {
    bodies.forEach((b, i) => {
      b.p.toArray(tracks[i].data, f * STRIDE);
      b.q.toArray(tracks[i].data, f * STRIDE + 3);
    });
    for (let s = 0; s < SUB; s++) step(f / RATE + s * DT);
  }
  tracks.forEach((t) => layDown(t, ground));
  return { tracks, hits: hits.sort((a, b) => a.t - b.t), seconds };
}

/** Eases the end of a fall onto the nearest flat side: no die may lean when the numbers are read. */
function layDown(t: Track, ground: Ground): void {
  const last = (t.frames - 1) * STRIDE,
    q = new THREE.Quaternion().fromArray(t.data, last + 3),
    flat = flattened(q),
    n = Math.round(SETTLE * RATE),
    a = new THREE.Quaternion();
  for (let f = Math.max(0, t.frames - 1 - n); f < t.frames; f++) {
    const o = f * STRIDE,
      k = 1 - (t.frames - 1 - f) / n,
      e = k * k * (3 - 2 * k),
      y = Math.max(0.1, ground.heightAt(t.data[o], t.data[o + 2])) + H;
    a.fromArray(t.data, o + 3)
      .slerp(flat, e)
      .toArray(t.data, o + 3);
    t.data[o + 1] += (y - t.data[o + 1]) * e;
  }
}

/** Where a die is at a moment of its fall. `paint` is the turn that puts the rolled value on top (see `painted`). */
export function sample(t: Track, time: number, paint: THREE.Quaternion, out: Pose): Pose {
  const f = Math.max(0, Math.min(t.frames - 1.001, time * RATE)),
    i = Math.floor(f),
    k = f - i,
    o = i * STRIDE,
    d = t.data;
  out.p.set(d[o] + (d[o + 7] - d[o]) * k, d[o + 1] + (d[o + 8] - d[o + 1]) * k, d[o + 2] + (d[o + 9] - d[o + 2]) * k);
  A.fromArray(d, o + 3);
  B.fromArray(d, o + 10);
  out.q.slerpQuaternions(A, B, k).multiply(paint);
  return out;
}
const A = new THREE.Quaternion(),
  B = new THREE.Quaternion();

/** The turn that makes a fallen die show `value`. */
export function painted(t: Track, value: number): THREE.Quaternion {
  const end = new THREE.Quaternion().fromArray(t.data, (t.frames - 1) * STRIDE + 3);
  return relabel(valueTowards(end), Math.max(1, Math.min(FACE.length - 1, value)));
}
