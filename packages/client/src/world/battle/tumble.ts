import * as THREE from 'three';
import { FACE, flattened, relabel, valueTowards } from '../dice/faces';
import { DIE, type Pose } from '../dice/slots';
import { extent, overlap, touch, turnAxes, type Cube } from './cubes';

export interface Throw {
  from: Pose;
  /** Seconds until it leaves its tower. */
  delay: number;
  /** Where it first touches the ground, and how long it flies there. */
  x: number;
  z: number;
  flight: number;
  /** How large it is at a moment and a height, 1 = `DIE`. */
  size?: (time: number, y: number) => number;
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
  /** Half the sides of a tray around that place: its rim holds the dice instead of the radius. */
  tray?: { u: number; v: number };
}

/** Frames per second of the recording, and steps of the calculation per frame. */
const RATE = 120;
const SUB = 2;
const DT = 1 / (RATE * SUB);
const GRAVITY = 27;
const H = DIE / 2;
/** How fast even the highest die still leaves upwards. */
const RISE = 1.5;
/** And how fast the ground or another die may send one up again. */
const HOP = 4.4;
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

interface Body extends Cube {
  q: THREE.Quaternion;
  v: THREE.Vector3;
  w: THREE.Vector3;
  /** It has left. */ free: boolean;
  /** It has been on the ground. */ down: boolean;
  /** It is inside the tray, whose rim holds it from now on. */ inside: boolean;
  /** What pulls it down on its way: whoever starts high and has little time falls faster. */ g: number;
  /** The fastest it may be over the ground: a hard blow from above must not shoot it away. */ most: number;
  /** How it lay when it began to come to rest, and how it will lie. */ lean: THREE.Quaternion | null;
  flat: THREE.Quaternion;
}

/**
 * Throws dice for real: rigid cubes that fall on the land, bounce on their corners, roll and knock into each other.
 * No die is ever inside another one, from the tower to the last turn. The whole fall is calculated before it is shown,
 * so it can run at any speed and end at any moment. What the dice show in the end is put on them afterwards (`relabel`):
 * the throw is honest, only the numbers are painted on late.
 */
export function tumble(throws: readonly Throw[], seconds: number, ground: Ground, seed = 1): Tumble {
  const rnd = seeded(seed),
    frames = Math.ceil(seconds * RATE) + 1,
    end = (frames - 1) / RATE,
    settle = Math.min(SETTLE, end * 0.32),
    calm = end - settle,
    hits: Hit[] = [];
  const sizeOf = (i: number, t: number, y: number) => H * (throws[i].size?.(t, y) ?? 1);
  const bodies: Body[] = throws.map((t, i) => ({
    p: t.from.p.clone(),
    q: t.from.q.clone(),
    v: new THREE.Vector3(),
    w: new THREE.Vector3(),
    axes: new Float64Array(9),
    h: sizeOf(i, 0, t.from.p.y),
    free: false,
    down: false,
    inside: false,
    g: GRAVITY,
    most: 0,
    lean: null,
    flat: new THREE.Quaternion(),
  }));
  for (const b of bodies) turnAxes(b.axes, b.q);
  const tracks: Track[] = throws.map(() => ({ data: new Float32Array(frames * STRIDE), frames }));
  const r = new THREE.Vector3(),
    rb = new THREE.Vector3(),
    vc = new THREE.Vector3(),
    imp = new THREE.Vector3(),
    rn = new THREE.Vector3(),
    dq = new THREE.Quaternion(),
    n = new THREE.Vector3(),
    at = new THREE.Vector3(),
    quiet = throws.map(() => 0);
  const lazy = (b: Body) => 1.5 / (b.h * b.h),
    floorAt = (b: Body) => Math.max(0.1, ground.heightAt(b.p.x, b.p.z));
  const push = (b: Body, arm: THREE.Vector3, j: THREE.Vector3) => {
    b.v.add(j);
    b.w.addScaledVector(rn.crossVectors(arm, j), lazy(b));
  };

  const launch = (b: Body, t: Throw) => {
    b.free = true;
    const f = t.flight,
      drop = b.p.y - (ground.heightAt(t.x, t.z) + H * 1.3);
    b.g = Math.max(GRAVITY, (2 * (drop + RISE * f)) / (f * f));
    b.v.set((t.x - b.p.x) / f, 0.5 * b.g * f - drop / f, (t.z - b.p.z) / f);
    b.most = 4 + 1.1 * Math.hypot(b.v.x, b.v.z);
    // it rolls the way it flies, with a twist
    b.w.set(b.v.z, 0, -b.v.x).multiplyScalar(0.8 + rnd() * 0.6);
    const l = b.w.length();
    if (l > 21) b.w.multiplyScalar(21 / l);
    b.w.x += (rnd() - 0.5) * 9;
    b.w.y += (rnd() - 0.5) * 11;
    b.w.z += (rnd() - 0.5) * 9;
  };
  /** Bounces off the ground with every corner that is below it. */
  const land = (b: Body, i: number, time: number) => {
    const floor = floorAt(b),
      { h, axes: m } = b;
    let deep = 0,
      hardest = 0;
    for (let c = 0; c < 8; c++) {
      const u = c & 1 ? h : -h,
        v = c & 2 ? h : -h,
        w = c & 4 ? h : -h;
      r.set(m[0] * u + m[3] * v + m[6] * w, m[1] * u + m[4] * v + m[7] * w, m[2] * u + m[5] * v + m[8] * w);
      const under = floor - (b.p.y + r.y);
      if (under <= 0) continue;
      deep = Math.max(deep, under);
      if (!b.down) {
        b.down = true;
        b.g = GRAVITY;
        // the first blow takes half of the speed
        b.v.set(b.v.x * 0.5, Math.max(b.v.y, -9), b.v.z * 0.5);
        b.w.multiplyScalar(0.7);
      }
      vc.crossVectors(b.w, r).add(b.v);
      if (vc.y >= 0) continue;
      const bounce = vc.y < -1.6 ? 0.36 : 0,
        k = 1 + (r.x * r.x + r.z * r.z) * lazy(b),
        jn = (-(1 + bounce) * vc.y) / k;
      hardest = Math.max(hardest, -vc.y);
      const slide = Math.hypot(vc.x, vc.z),
        jf = Math.min(0.5 * jn, slide / (1 + r.lengthSq() * lazy(b)));
      imp.set(slide > 1e-4 ? (-vc.x / slide) * jf : 0, jn, slide > 1e-4 ? (-vc.z / slide) * jf : 0);
      push(b, r, imp);
    }
    if (deep > 0) {
      b.p.y += deep * 0.7;
      b.w.multiplyScalar(Math.exp(-DT * 5));
      b.v.x *= Math.exp(-DT * 2.8);
      b.v.z *= Math.exp(-DT * 2.8);
    }
    if (hardest > 2.2 && time > quiet[i]) {
      quiet[i] = time + 0.07;
      hits.push({ t: time, force: Math.min(1, hardest / 12), x: b.p.x, y: floor, z: b.p.z, clack: false });
    }
  };
  /** Nobody rolls into the sea or out of the tray. */
  const hold = (b: Body, first: boolean) => {
    const { tray } = ground;
    if (!tray) {
      const ox = ground.x - b.p.x,
        oz = ground.z - b.p.z,
        far = Math.hypot(ox, oz) - ground.radius;
      if (far <= 0 || !b.down) return;
      const k = (far * 60 * DT) / (far + ground.radius);
      b.v.x += ox * k;
      b.v.z += oz * k;
      return;
    }
    const x = b.p.x - ground.x,
      z = b.p.z - ground.z,
      ox = Math.abs(x) - tray.u + extent(b, 0),
      oz = Math.abs(z) - tray.v + extent(b, 2);
    b.inside ||= ox <= 0 && oz <= 0;
    // one that has come down outside is drawn in, not snatched
    const most = b.inside ? Infinity : b.down && first ? 9 * DT : 0;
    if (!most) return;
    if (ox > 0) {
      b.p.x -= Math.sign(x) * Math.min(ox, most);
      if (b.v.x * x > 0) b.v.x *= -0.4;
      b.w.multiplyScalar(0.97);
    }
    if (oz > 0) {
      b.p.z -= Math.sign(z) * Math.min(oz, most);
      if (b.v.z * z > 0) b.v.z *= -0.4;
      b.w.multiplyScalar(0.97);
    }
  };
  /** Eases a die onto the nearest flat side: none may lean when the numbers are read. */
  const rest = (b: Body, time: number) => {
    if (!b.lean) {
      b.lean = b.q.clone();
      b.flat = flattened(b.q);
      b.g = GRAVITY * 6;
      b.down = true;
    }
    const k = Math.min(1, (time + DT - calm) / (settle * 0.8));
    b.q.slerpQuaternions(b.lean, b.flat, k * k * (3 - 2 * k));
    b.w.set(0, 0, 0);
    b.v.x *= Math.exp(-DT * 15);
    b.v.z *= Math.exp(-DT * 15);
  };
  /** Pushes two dice apart that would be inside each other, and lets them bounce off if this is the first look at them. */
  const part = (i: number, j: number, time: number, first: boolean): boolean => {
    const a = bodies[i],
      b = bodies[j];
    if (!a.free && !b.free) return false;
    const deep = overlap(a, b, n);
    if (deep <= 0) return false;
    // a die that still waits in its tower does not give way
    const ma = a.free ? 1 : 0,
      mb = b.free ? 1 : 0,
      k = (deep + 1e-3) / (ma + mb);
    if (first && !a.lean) {
      touch(a, b, n, at);
      r.subVectors(at, a.p);
      rb.subVectors(at, b.p);
      vc.crossVectors(b.w, rb).add(b.v).sub(imp.crossVectors(a.w, r).add(a.v));
      const vn = vc.dot(n);
      if (vn < 0) {
        const ka = ma * (1 + rn.crossVectors(r, n).lengthSq() * lazy(a)),
          kb = mb * (1 + rn.crossVectors(rb, n).lengthSq() * lazy(b)),
          jn = (-(1 + (vn < -1.5 ? 0.35 : 0)) * vn) / (ka + kb);
        vc.addScaledVector(n, -vn);
        const slide = vc.length(),
          jf = Math.min(0.25 * jn, slide / (ka + kb));
        imp.copy(n).multiplyScalar(jn);
        if (slide > 1e-4) imp.addScaledVector(vc, -jf / slide);
        if (mb) push(b, rb, imp);
        if (ma) push(a, r, imp.negate());
        if (vn < -2 && time > quiet[i] && time > quiet[j]) {
          quiet[i] = quiet[j] = time + 0.06;
          hits.push({ t: time, force: Math.min(1, -vn / 11), x: at.x, y: at.y, z: at.z, clack: true });
        }
      }
    }
    a.p.addScaledVector(n, -k * ma);
    b.p.addScaledVector(n, k * mb);
    // dice are slippery: none stays on top of another
    if (first && Math.abs(n.y) > 0.5 && a.down && b.down) {
      const x = b.p.x - a.p.x,
        z = b.p.z - a.p.z,
        l = Math.hypot(x, z),
        s = (a.lean ? 14 : 7) * DT,
        ux = l > 0.02 ? x / l : Math.cos(i * 2.4 + j),
        uz = l > 0.02 ? z / l : Math.sin(i * 2.4 + j);
      a.p.x -= ux * s;
      a.p.z -= uz * s;
      b.p.x += ux * s;
      b.p.z += uz * s;
    }
    return true;
  };

  const step = (time: number) => {
    const resting = time >= calm;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i],
        t = throws[i];
      if (time < t.delay) continue;
      if (!b.free) launch(b, t);
      b.h = sizeOf(i, time, b.p.y);
      if (!b.down) {
        // knocked off its way in the air it still comes down where it should
        const left = t.delay + t.flight - time;
        if (left > 0.1) {
          b.v.x += ((t.x - b.p.x) / left - b.v.x) * 9 * DT;
          b.v.z += ((t.z - b.p.z) / left - b.v.z) * 9 * DT;
        } else if (left < 0) b.down = true; // it has come down on another die
      }
      const over = Math.hypot(b.v.x, b.v.z) / b.most;
      if (over > 1) {
        b.v.x /= over;
        b.v.z /= over;
      }
      b.v.y -= b.g * DT;
      b.p.addScaledVector(b.v, DT);
      if (resting) rest(b, time);
      else {
        // it starts to turn when it is out of its tower
        const s = b.w.length(),
          free = Math.min(1, (time - t.delay) / 0.08);
        if (s > 0.001) b.q.premultiply(dq.setFromAxisAngle(r.copy(b.w).divideScalar(s), s * free * DT)).normalize();
      }
      turnAxes(b.axes, b.q);
      // on its first way up it has nothing to do with the ground
      if (!resting && (b.down || time > t.delay + t.flight * 0.5)) land(b, i, time);
      // no hop is so high that it would not be over in time
      if (b.down) b.v.y = Math.min(b.v.y, HOP, Math.max(0, (calm - time) * GRAVITY * 0.5));
    }
    for (let round = 0; round < 9; round++) {
      let busy = false;
      for (let i = 0; i < bodies.length; i++)
        for (let j = i + 1; j < bodies.length; j++) busy = part(i, j, time, round === 0) || busy;
      for (const b of bodies) {
        if (!b.free) continue;
        hold(b, round === 0);
        if (!resting) continue;
        const low = floorAt(b) + extent(b, 1);
        if (b.p.y < low) {
          b.p.y = low;
          b.v.y = 0;
        }
      }
      if (!busy) break;
    }
  };
  for (let f = 0; f < frames; f++) {
    bodies.forEach((b, i) => {
      b.p.toArray(tracks[i].data, f * STRIDE);
      b.q.toArray(tracks[i].data, f * STRIDE + 3);
    });
    if (f < frames - 1) for (let s = 0; s < SUB; s++) step(f / RATE + s * DT);
  }
  return { tracks, hits: hits.sort((a, b) => a.t - b.t), seconds };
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
