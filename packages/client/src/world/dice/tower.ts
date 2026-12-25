import * as THREE from 'three';
import { playerRow } from '../core/ramps';
import { newDie, type Die } from './mesh';
import { lying } from './faces';
import { DIE, chance, restPose, splitOf, type Pose } from './slots';

/** A die on its way into the tower: thrown from a pose, it falls into its slot. */
interface Flight {
  t: number;
  dur: number;
  g: number;
  from: Pose;
  axis: THREE.Vector3;
  turns: number;
  landed: boolean;
  size: number;
  /** How far in front of everything it starts. */
  near: number;
  /** It can be seen where it is until it leaves. */
  waits: boolean;
}

export interface Arrival {
  from: Pose;
  /** seconds until it leaves */ delay: number;
  dur: number;
  /** units per second², decides how high the arc is */ g: number;
  turns: number;
  /** it lies somewhere, this far in front of everything, and flies from there; without it, it comes out of nowhere */
  near?: number;
  /** how big it is when it leaves; it lands in the size of the tower */ size?: number;
}

/** From one die to the next in front of it, in sizes: none reaches so far, however it is turned and wherever it is on its way. */
const LAYER = 3.4 * DIE;

const REST: Pose = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
/** What the uppermost die of a token shows when it gets up. */
const TOPS_FLAT = [6, 5, 3];
const Q = new THREE.Quaternion();
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Height above the slot after touching down, and how flat the die is pressed: two short hops, then rest. */
export function touchdown(t: number): { y: number; press: number } {
  const hop = (at: number, len: number, h: number) => {
    const k = (t - at) / len;
    return k > 0 && k < 1 ? h * 4 * k * (1 - k) : 0;
  };
  return {
    y: hop(0.03, 0.17, 0.17) + hop(0.2, 0.09, 0.04),
    press: t < 0.5 ? Math.exp(-t * 16) * Math.cos(t * 34) * 0.24 : 0,
  };
}

/** The dice of one territory: where each stands, and everything that moves them while they stand there. */
export class Tower {
  owner = -1;
  count = 0;
  /** Out in the open: fights and effects move these dice, `sync` leaves the tower alone. */
  held = false;
  visible = true;
  /** The winner's dice are gilded. */
  honoured = false;
  hover = false;
  selected = false;
  ready = false;
  target = false;
  readonly dice: Die[];
  private readonly flights: (Flight | null)[] = Array.from({ length: 8 }, () => null);
  private split = 0;
  private lift = 0;
  /** Two springs: the whole tower pressed together, and leaning over. */
  private press = 0;
  private pressV = 0;
  private leanX = 0;
  private leanZ = 0;
  private leanVx = 0;
  private leanVz = 0;
  private gleamAt = 9;
  /** 0..1, how far the crown of a full garrison has grown. */
  crown = 0;
  /** On the flat board: how large its dice are drawn, and how far north of the seat the lowest and every further one lies. */
  readonly stackUp = { size: 1, first: 0, step: 0 };

  constructor(
    readonly id: number,
    readonly base: THREE.Vector3,
    /** Size of its dice, 1 = `DIE`. */ readonly size = 1,
    /** On the flat board all dice of a land are one token: they come and go at its seat. */ readonly flat = false,
  ) {
    this.dice = Array.from({ length: 8 }, (_, i) => newDie(0, (i % 2) + (i > 3 ? 2 : 0)));
  }

  /** All dice in place at once. */
  set(owner: number, count: number): void {
    this.owner = owner;
    this.count = count;
    this.split = splitOf(count);
    this.flights.fill(null);
    this.press = this.pressV = 0;
    this.crown = count >= 8 ? 1 : 0;
    this.honoured = false;
  }
  /** Dice that come flying and take the next free slots. */
  receive(owner: number, arrivals: readonly Arrival[]): void {
    this.owner = owner;
    arrivals.forEach((a, k) => {
      if (this.count >= 8) return;
      const i = this.count++,
        r = Math.sin(i * 7.7 + this.id * 3.1),
        size = a.size ?? this.size,
        waits = a.near !== undefined,
        // who comes later flies in front: dice that meet on their way never cut into each other
        near = (a.near ?? 0) + (waits || this.flat ? k * LAYER * size : 0);
      this.flights[i] = {
        t: -a.delay,
        dur: a.dur,
        g: a.g,
        from: a.from,
        axis: new THREE.Vector3(r, 0.35, Math.cos(i * 5.3 + this.id)).normalize(),
        turns: a.turns,
        landed: false,
        size,
        near,
        waits,
      };
      this.dice[i].near = near;
    });
  }
  /** Takes the upper `n` dice away and says where they were. */
  take(n = this.count): Pose[] {
    const out: Pose[] = [];
    for (let i = this.count - n; i < this.count; i++) {
      out.push({ p: this.dice[i].p.clone(), q: this.dice[i].q.clone() });
      this.flights[i] = null;
    }
    this.count -= n;
    return out;
  }

  /** A blow from above (0..1) and a push to the side. */
  hit(force: number, x = 0, z = 0): void {
    this.pressV -= force * 5;
    this.leanVx += x;
    this.leanVz += z;
  }
  /** Jumps for joy. */
  leap(): void {
    this.pressV += 9;
    this.gleam();
  }
  gleam(delay = 0): void {
    this.gleamAt = -delay;
  }
  /** Dice that lie here and are not in the air. */
  get resting(): number {
    let n = this.count;
    for (let i = 0; i < this.count; i++) if (this.flights[i] && !this.flights[i]!.landed) n--;
    return n;
  }
  airborne(i: number): boolean {
    const f = this.flights[i];
    return f !== null && !f.landed && (f.t >= 0 || f.waits);
  }
  get busy(): boolean {
    for (let i = 0; i < this.count; i++) if (this.flights[i]) return true;
    return false;
  }
  get height(): number {
    if (this.flat) return 0.3;
    return (Math.min(4, Math.max(1, this.count)) + (this.crown > 0 ? 0.6 : 0)) * DIE * this.size + this.lift;
  }
  /** Height of one of its two halves (0, 1), without dice that are still in the air. */
  stack(half: number): number {
    let n = 0;
    for (let i = half * 4; i < Math.min(this.count, half * 4 + 4); i++)
      if (!this.flights[i] || this.flights[i]!.landed) n++;
    return n ? n * DIE * this.size + this.lift : 0;
  }
  /** How far its two halves stand apart, 0..1. */
  get spread(): number {
    return this.split;
  }

  update(dt: number, time: number, calm: boolean, landed: (tower: Tower, die: Die, first: boolean) => void): void {
    this.split += (splitOf(this.count) - this.split) * Math.min(1, dt * 12);
    this.lift += ((this.selected ? 0.2 : this.hover ? 0.11 : 0) - this.lift) * Math.min(1, dt * 16);
    for (let k = 0, h = dt / 2; k < 2; k++) {
      this.pressV += (-this.press * 1100 - this.pressV * 17) * h;
      this.press = Math.max(-0.3, this.press + this.pressV * h);
      this.leanVx += (-this.leanX * 700 - this.leanVx * 13) * h;
      this.leanX += this.leanVx * h;
      this.leanVz += (-this.leanZ * 700 - this.leanVz * 13) * h;
      this.leanZ += this.leanVz * h;
    }
    this.gleamAt += dt * 1.7;
    const full = this.count >= 8 && !this.busy;
    this.crown += ((full ? 1 : 0) - this.crown) * Math.min(1, dt * (full ? 9 : 30));
    if (this.crown < 0.02) this.crown = 0;
    const breath = this.ready && !this.selected && !calm ? Math.sin(time * 2.6 + this.id) * 0.014 + 0.01 : 0;
    const shiver =
      this.target && !calm ? 0.022 * Math.sin(time * 61 + this.id) * (0.6 + 0.4 * Math.sin(time * 5.1 + this.id)) : 0;
    const size = this.size,
      tall = size * (1 + this.press + breath),
      wide = size * (1 - this.press * 0.45 - breath * 0.5);
    for (let i = 0; i < this.count; i++) {
      const d = this.dice[i],
        h = (i % 4) + 0.5;
      restPose(this.id, i, this.flat ? 0 : this.split, REST);
      if (this.flat) {
        const { first, step } = this.stackUp;
        REST.p.set((chance(this.id, i, 7) - 0.5) * 0.03, DIE / 2, -first - step * i);
        // a token lies straight
        REST.q.copy(lying(TOPS_FLAT[(this.id + i) % 3], Math.round(chance(this.id, i, 8) * 4) * (Math.PI / 2)));
      }
      const bend = (h / 4) ** 2;
      d.p.set(
        this.base.x + REST.p.x * size + this.leanX * bend + shiver * bend,
        this.base.y + REST.p.y * tall + this.lift,
        this.base.z + REST.p.z * size + this.leanZ * bend,
      );
      d.q.copy(REST.q);
      d.s.set(wide, tall, wide);
      d.row = playerRow(this.owner);
      d.gild = this.crown > 0.4 || this.honoured ? 1 : 0;
      d.flash *= Math.exp(-dt * 9);
      if (d.flash < 0.02) d.flash = 0;
      const g = this.gleamAt * 1.25 - (h - 0.5) * 0.16;
      d.gleam = g > 0 && g < 1 ? g : -1;
      const f = this.flights[i];
      if (f) this.fly(d, f, dt, landed, i);
    }
  }

  private fly(
    d: Die,
    f: Flight,
    dt: number,
    landed: (tower: Tower, die: Die, first: boolean) => void,
    i: number,
  ): void {
    f.t += dt;
    if (f.t < f.dur) {
      const t = Math.max(0, f.t),
        k = t / f.dur,
        to = d.p,
        v = (to.y - f.from.p.y + 0.5 * f.g * f.dur * f.dur) / f.dur;
      d.p.set(
        f.from.p.x + (to.x - f.from.p.x) * k,
        f.from.p.y + v * t - 0.5 * f.g * t * t,
        f.from.p.z + (to.z - f.from.p.z) * k,
      );
      d.q
        .copy(f.from.q)
        .slerp(REST.q, smooth(k))
        .premultiply(Q.setFromAxisAngle(f.axis, f.turns * Math.PI * 2 * k));
      // seen from above nothing tells who is in front but this, up to the end
      d.near = f.near * (this.flat ? 1 : 1 - k ** 3);
      d.s.setScalar(f.size + ((this.flat ? this.stackUp.size : this.size) - f.size) * k);
      return;
    }
    if (!f.landed) {
      f.landed = true;
      this.hit(0.55, f.axis.x * 0.5, f.axis.z * 0.5);
      landed(this, d, i % 4 === 0);
    }
    const t = f.t - f.dur,
      e = touchdown(t);
    d.p.y += e.y * this.size;
    d.s.y *= 1 - e.press;
    d.s.x = d.s.z = d.s.x * (1 + e.press * 0.5);
    d.near = 0;
    if (t > 0.5) this.flights[i] = null;
  }
}
