import * as THREE from 'three';
import type { BattleAnimationData } from '../../controllers/GameController';
import type { Audio, BattleBeat, BattleOptions, BoardContext } from '../contract';
import type { Director } from '../atmosphere/director';
import { trayPlace } from './tray';
import { playerRgb, playerRow, rampRgb } from '../core/ramps';
import type { DiceTowers } from '../dice/dice';
import { lying, showing } from '../dice/faces';
import { newDie, type Die } from '../dice/mesh';
import { DIE, restPose, splitOf, type Pose } from '../dice/slots';
import { bright, dust, panOf, sparks } from '../dice/sparks';
import type { Arrival } from '../dice/tower';
import type { Magic, Spell } from './magic';
import { overlap, turnAxes, type Cube } from './cubes';
import { ranks, rowsOf, type Cell, type Ranks } from './ranks';
import { beats, bonusOf, timing, type Timing } from './script';
import { deal, field } from './throws';
import { painted, sample, tumble, type Track, type Throw } from './tumble';

export interface FightDeps {
  ctx: BoardContext;
  dice: DiceTowers;
  director: Director;
  audio: Audio | null;
  magic: Magic;
  beat: (b: BattleBeat) => void;
  tray?: (at: THREE.Vector3) => void;
}

type Side = 'attacker' | 'defender';
interface Fighter {
  die: Die;
  side: Side;
  track: Track;
  paint: THREE.Quaternion;
  cell: Cell;
  value: number;
  counted: number;
  ghost: boolean;
  broken: boolean;
  pose: Pose;
  /** How large it is on its way, at a moment of the throw and a height. */
  size: (time: number, y: number) => number;
}
interface Start {
  from: Pose;
  ghost: boolean;
  side: Side;
}

const clamp = (k: number) => Math.max(0, Math.min(1, k));
const smooth = (k: number) => k * k * (3 - 2 * k);
const back = (k: number) => 1 + 2.3 * (k - 1) ** 3 + 1.3 * (k - 1) ** 2;
/** A point seen from `by`, `k` times as far away. */
const grown = (p: { x: number; y: number; z: number }, by: Place, k: number) =>
  new THREE.Vector3(by.x + (p.x - by.x) * k, by.y + (p.y - by.y) * k, by.z + (p.z - by.z) * k);
const newPose = (): Pose => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() });
const IVORY = rampRgb('bone', 7),
  EMBER = rampRgb('ember', 5);
/** The dark behind the dice of a fight stands this far in front of everything else. */
const VEIL = 8;
/** A die takes this long into its rank. */
const RISE = 0.26;

interface Place {
  x: number;
  y: number;
  z: number;
  /** The direction of the attack. */ nx: number;
  nz: number;
}
/** Air around the ranks in the tray, in units, and the room for the banner above it, in pixels. */
const RIM = { u: 1.1, v: 0.95 },
  HEAD = 34,
  BANNER = 256;
/** The tray hangs this much above the ground. */
const HANG = 0.8;

/** One fight from the leap out of the towers to the last die in its place. Everything follows from its clock `t`. */
export class Fight {
  readonly plan: Timing;
  done = false;
  private t = 0;
  private readonly fighters: Fighter[] = [];
  private readonly events: { at: number; run: () => void }[] = [];
  private readonly layout: Ranks;
  /** Where the two lands meet. */
  private readonly front: Place;
  /** Where the dice roll and line up: a quick fight over the front, one that is watched in a tray beside the two lands, attacker on the left. */
  private readonly pit: Place;
  /** The middle of the upper edge of the tray. */
  private head: THREE.Vector3 | null = null;
  private readonly large: number;
  /**
   * How far in front of everything else, seen along the view: the ground of the tray, the ranks, how much farther a die
   * starts its way into them, and what belongs in front of all dice. So no die on its way cuts into another one.
   */
  private readonly near: { pit: number; rank: number; arc: number; front: number };
  private readonly player: Record<Side, number>;
  private readonly rgb: Record<Side, [number, number, number]>;
  private readonly right = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly away = new THREE.Vector3();
  private readonly aim = new THREE.Quaternion();
  private readonly tilt = new THREE.Quaternion();
  private readonly to = new THREE.Vector3();
  private orb: Spell | null = null;
  private veil: Spell | null = null;
  private slowed = false;
  private glare = 0;
  /** Dice of the attacker that are really there, without borrowed ones. */
  private army = 1;

  constructor(
    private readonly d: FightDeps,
    private readonly data: BattleAnimationData,
    private readonly o: BattleOptions,
    colorIndex: (color: number) => number,
  ) {
    const { layout, heightAt } = d.ctx,
      { attackerId: a, defenderId: b } = data,
      f = layout.front(a, b);
    this.front = { ...f, y: Math.max(0.15, heightAt(f.x, f.z)) };
    const who = (color: number, given: number | undefined, id: number) => {
      const i = colorIndex(color);
      return i >= 0 ? i : (given ?? Math.max(0, d.dice.towers[id].owner));
    };
    this.player = {
      attacker: who(o.attackerColor, data.attackerPlayerIndex, a),
      defender: who(o.defenderColor, data.defenderPlayerIndex, b),
    };
    this.rgb = { attacker: playerRgb(this.player.attacker, 4), defender: playerRgb(this.player.defender, 4) };
    const bonus = bonusOf(data.attackerTotal, data.attackerDice) + bonusOf(data.defenderTotal, data.defenderDice) > 0;
    this.plan = timing(data.attackerDice.length, data.defenderDice.length, o.spotlight, bonus);
    this.view();
    const show = o.spotlight;
    this.layout = ranks(
      data.attackerDice.length,
      data.defenderDice.length,
      show ? 1 : f.nx * this.right.x + f.nz * this.right.z,
      show ? 0 : (f.nx * this.away.x + f.nz * this.away.z) * this.eye.y,
    );
    this.large = Math.max(show ? 0.9 : 0.75, Math.min(2, d.director.free.deep / (show ? 13.5 : 16)));
    this.pit = show ? this.beside(a, b) : this.front;
    this.near = this.planes();
    const charged = d.dice.relics.has(a, 'charge'),
      throws = [...this.muster('attacker', a, charged), ...this.muster('defender', b, false)];
    this.throwDice(throws);
    this.compose();
    d.dice.hush = show;
  }

  /** A free place for the tray, so that neither both lands nor their towers are hidden. */
  private beside(a: number, b: number): Place {
    const { director, dice, ctx } = this.d,
      { rig, height } = ctx.stage,
      { free, corner } = director,
      { u, v } = this.half(),
      sin = this.eye.y,
      // seen aslant, what stands upright covers more of the ground, and what lies higher is seen farther north
      lift = (y: number) => (y * Math.sqrt(1 - sin * sin)) / sin,
      seen = (p: { x: number; y: number; z: number }) => ({ x: p.x, z: p.z - lift(p.y) }),
      y = this.front.y,
      h = (v * this.large) / sin,
      px = rig.goal.height / height;
    const at = trayPlace({
      seats: [seen(dice.towers[a].base), seen(dice.towers[b].base)],
      front: this.front,
      // the banner on top may be wider than the tray: both keep the same middle
      w: Math.max(u * this.large, (BANNER / 2) * px),
      h,
      head: (HEAD * px) / sin,
      north: dice.flat ? 1.1 : 1.6,
      south: dice.flat ? 1.2 : 0.8,
      free,
      corner,
    });
    const z = at.z + lift(y + HANG);
    this.head = new THREE.Vector3(at.x, y + HANG, z - h);
    return { x: at.x, y, z, nx: 1, nz: 0 };
  }
  /** Half the size of what the ranks take, with air around them. */
  private half(): Cell {
    const all = [...this.layout.attacker, ...this.layout.defender];
    return {
      u: Math.max(...all.map((k) => Math.abs(k.u))) + RIM.u,
      v: Math.max(...all.map((k) => Math.abs(k.v))) + RIM.v,
    };
  }

  /** The axes of the picture, from where the camera is going to look. */
  private view(): void {
    const n = this.d.ctx.stage.rig.now,
      s = Math.sin(n.yaw),
      c = Math.cos(n.yaw),
      sp = Math.sin(n.pitch),
      cp = Math.cos(n.pitch);
    this.right.set(c, 0, -s);
    this.away.set(-s, 0, -c);
    this.eye.set(s * cp, sp, c * cp);
    this.up.crossVectors(this.eye, this.right);
  }

  private planes(): Fight['near'] {
    const { plan: p, large: k, eye } = this,
      // the tray lies aslant: its far edge is behind its middle, its near edge in front
      slope = ((this.half().v * k) / eye.y) * Math.hypot(eye.x, eye.z),
      gap = (at: readonly number[]) => (at.length > 1 ? at[1] - at[0] : RISE),
      pit = VEIL + 0.8 * eye.y + slope + 0.6 * k,
      rank = pit + slope + 1.8 * k,
      arc = Math.min(24, (1.5 * k * RISE) / Math.min(gap(p.attacker), gap(p.defender)));
    return { pit, rank, arc, front: rank + arc + 2.4 * k };
  }

  /** Takes the dice of a side out of its tower. More dice than stand there are borrowed ones: they come out of the relic. */
  private muster(side: Side, id: number, charged: boolean): Start[] {
    const { dice } = this.d,
      t = dice.towers[id],
      n = this.data[side === 'attacker' ? 'attackerDice' : 'defenderDice'].length,
      standing = dice.lend(id),
      extra = charged ? Math.min(2, n) : Math.max(0, n - 8);
    const own = n - extra;
    if (side === 'attacker') this.army = own;
    if (charged) dice.relics.consume(id);
    const out: Start[] = Array.from({ length: own }, (_, i) => {
      const p = standing[i] ?? restPose(id, i, splitOf(own));
      if (!standing[i]) p.p.multiplyScalar(t.size).add(t.base);
      return { from: p, ghost: false, side };
    });
    if (!extra) return out;
    // borrowed dice come into being beside the relic, on the far side of the tower, where nothing stands yet
    const p = dice.relics.spot(id),
      x = p.x - t.base.x,
      z = p.z - t.base.z,
      l = Math.hypot(x, z),
      far = l > 0.05 ? { x: x / l, z: z / l } : { x: 1, z: 0 },
      cube = (from: Pose): Cube => {
        const axes = new Float64Array(9);
        turnAxes(axes, from.q);
        return { p: from.p, axes, h: (DIE / 2) * dice.worn * 1.05 };
      };
    for (let i = 0; i < extra; i++) {
      const from = { p: p.clone().setY(p.y + 0.3), q: lying(1 + (i % 6), i) },
        me = cube(from);
      for (let k = 0; k < 40 && out.some((o) => overlap(cube(o.from), me, this.to) > 0); k++) {
        from.p.x += far.x * 0.06;
        from.p.z += far.z * 0.06;
      }
      out.push({ from, ghost: true, side });
    }
    return out;
  }

  private throwDice(all: Start[]): void {
    const { plan, pit: f, large, data, d } = this,
      show = this.o.spotlight,
      throws: Throw[] = [],
      sizes: Fighter['size'][] = [],
      flight = show ? 0.42 : 0.27,
      small = d.dice.worn;
    for (const side of ['attacker', 'defender'] as const) {
      const mine = all.filter((x) => x.side === side),
        s = side === 'attacker' ? -1 : 1,
        // large dice roll as if everything else were small
        from = mine.map((x) => ({ p: grown(x.from.p, f, 1 / large), q: x.from.q })),
        places = (show ? field(mine.length, rowsOf(mine.length).length) : field(mine.length, 4, 0.8)).map((c) => ({
          x: f.x + f.nx * s * c.u - f.nz * c.v,
          z: f.z + f.nz * s * c.u + f.nx * c.v,
        }));
      deal(
        from.map((x) => x.p),
        places,
      ).forEach(({ turn, x, z }, i) => {
        const delay = turn * (show ? 0.024 : 0.014) + (s > 0 && show ? 0.06 : 0),
          // it grows on its way, not in its tower: there is no room for that
          size: Fighter['size'] = (time, y) => {
            const k = smooth(clamp((time - delay) / (flight * 0.9)));
            return (
              (small + (large - small) * k) *
              (1 + (d.dice.loom(y) - 1) * k) *
              (mine[i].ghost ? Math.max(0.02, clamp((time + plan.leap) * 7)) : 1)
            );
          };
        sizes.push(size);
        throws.push({
          from: from[i],
          delay,
          flight,
          x,
          z,
          size: (time, y) => size(time, f.y + (y - f.y) * large) / large,
        });
      });
    }
    const { u, v } = this.half(),
      fall = tumble(
        throws,
        plan.settled - plan.leap,
        {
          heightAt: this.head ? () => f.y : d.ctx.heightAt,
          x: f.x,
          z: f.z,
          radius: 1.9,
          tray: this.head ? { u: u - 0.14, v: v - 0.14 } : undefined,
        },
        data.attackerId * 97 + data.defenderId * 31 + data.attackerTotal,
      );
    for (const { data: at } of fall.tracks)
      for (let k = 0; k < at.length; k += 7) {
        at[k] = f.x + (at[k] - f.x) * large;
        at[k + 1] = f.y + (at[k + 1] - f.y) * large;
        at[k + 2] = f.z + (at[k + 2] - f.z) * large;
      }
    // every die takes the free place in its rank nearest to where it lies, and with it the value rolled for that place
    for (const side of ['attacker', 'defender'] as const) {
      const mine = all.map((x, i) => ({ ...x, track: fall.tracks[i], size: sizes[i] })).filter((x) => x.side === side),
        cells = this.layout[side],
        values = side === 'attacker' ? data.attackerDice : data.defenderDice;
      cells.forEach((cell, i) => {
        const at = this.place(cell, 0, new THREE.Vector3());
        let best = 0,
          least = 1e9;
        mine.forEach((m, k) => {
          const o = (m.track.frames - 1) * 7,
            l = Math.hypot(m.track.data[o] - at.x, m.track.data[o + 2] - at.z);
          if (l < least) {
            least = l;
            best = k;
          }
        });
        const [m] = mine.splice(best, 1),
          die = newDie(playerRow(this.player[side]), i % 4);
        die.ghost = m.ghost ? 1 : 0;
        d.dice.loose.add(die);
        this.fighters.push({
          die,
          side,
          track: m.track,
          paint: painted(m.track, values[i]),
          cell,
          value: values[i],
          counted: plan[side][i],
          ghost: m.ghost,
          broken: false,
          pose: newPose(),
          size: m.size,
        });
      });
    }
    for (const h of fall.hits)
      this.at(plan.leap + h.t, () => {
        const p = grown(h, f, large),
          pan = panOf(d.ctx.stage, p);
        d.audio?.play('dice.hit', { force: h.force, pan, pitch: h.clack ? 1.25 : 1 });
        if (h.clack) sparks(d.ctx.stage, p, IVORY, Math.round(4 + h.force * 6), 3, { life: 0.25 });
        else {
          dust(d.ctx.stage, p, 0.35 + h.force * 0.8, 9);
          if (h.force > 0.55 && this.o.spotlight) d.ctx.stage.rig.shake(h.force * 0.13);
        }
      });
  }

  private at(at: number, run: () => void): void {
    this.events.push({ at, run });
  }

  /** Everything that happens at one moment. */
  private compose(): void {
    const { plan: p, data, d } = this,
      { stage, field } = d.ctx,
      { attackerId: a, defenderId: b } = data,
      show = this.o.spotlight,
      mid = new THREE.Vector3(this.front.x, this.front.y, this.front.z);
    for (const { at, beat } of beats(data, p)) if (beat.type !== 'end') this.at(at, () => d.beat(beat));
    this.at(0, () => {
      d.audio?.play('battle.start', { pan: panOf(stage, mid), gain: show ? 1 : 0.5 });
      if (show) d.audio?.play('dice.grab', { pan: panOf(stage, d.dice.towers[a].base) });
      field.pulse(a, 0.7);
      field.pulse(b, 0.5);
      const ghosts = this.fighters.filter((f) => f.ghost);
      if (!ghosts.length) return;
      const s = d.dice.relics.spot(a);
      d.audio?.play('power.charge', { pan: panOf(stage, s) });
      d.magic.cast({ kind: 'bolt', x: s.x, y: s.y, z: s.z, size: 0.9, tall: 9, life: 0.4, a: [1.2, 0.95, 0.4] });
      d.magic.cast({ kind: 'star', x: s.x, y: s.y, z: s.z, size: 1.8, life: 0.3, a: [1.2, 0.9, 0.3], b: EMBER });
      if (!stage.options.calm) stage.rig.shake(0.3);
    });
    this.at(p.leap, () => {
      d.audio?.play('dice.throw', { pan: panOf(stage, d.dice.towers[a].base) });
      this.kick(a);
    });
    this.at(p.leap + 0.07, () => {
      d.audio?.play('dice.throw', { pan: panOf(stage, d.dice.towers[b].base), pitch: 0.92 });
      this.kick(b);
    });
    this.at(p.settled - 0.05, () => d.audio?.play('dice.settle', { pan: panOf(stage, mid) }));
    this.fighters.forEach((f) =>
      this.at(f.counted, () => {
        const i =
          data[f.side === 'attacker' ? 'attackerDice' : 'defenderDice'].length > 1
            ? plan01(this.plan[f.side], f.counted)
            : 0;
        f.die.flash = stage.options.calm ? 0.35 : 1;
        if (show) {
          d.audio?.play('dice.count', {
            pitch: (f.side === 'attacker' ? 1 : 0.94) * (1 + i * 0.55),
            pan: panOf(stage, f.die.p),
            gain: 0.8,
          });
          sparks(stage, this.close(f.die.p), bright(this.rgb[f.side], 1.5), 7, 3.4, { life: 0.35 });
        }
      }),
    );
    for (const side of ['attacker', 'defender'] as const)
      if (
        bonusOf(
          side === 'attacker' ? data.attackerTotal : data.defenderTotal,
          side === 'attacker' ? data.attackerDice : data.defenderDice,
        )
      )
        this.at(p.bonus, () => this.shield(side, side === 'attacker' ? a : b));
    if (show)
      this.at(p.charge, () => {
        const c = this.meet(new THREE.Vector3());
        this.orb = d.magic.cast({
          kind: 'orb',
          x: c.x,
          y: c.y,
          z: c.z,
          size: 1,
          power: 0,
          a: this.rgb.attacker,
          b: this.rgb.defender,
          near: this.near.front + 0.6,
        });
      });
    this.at(p.verdict, () => this.verdict());
    this.at(p.march, () => this.march());
    if (show) this.at(p.march + 0.3, () => (d.dice.hush = false));
    this.events.sort((x, y) => x.at - y.at);
  }
  /** The empty place a tower leaves behind. */
  private kick(id: number): void {
    const t = this.d.dice.towers[id];
    dust(this.d.ctx.stage, t.base, 1.4, 12);
  }

  private shield(side: Side, id: number): void {
    const { magic, audio, dice, ctx } = this.d,
      to = this.layout[side === 'attacker' ? 'from' : 'to'],
      c = this.place(to, 0.7, new THREE.Vector3()),
      blue = [0.45, 0.85, 1.15] as const;
    dice.relics.consume(id);
    if (this.o.spotlight)
      magic.cast({ kind: 'dome', x: c.x, y: c.y, z: c.z, size: 2.1, life: 1.1, a: blue, near: this.near.front + 0.8 });
    else {
      const b = dice.towers[id].base;
      magic.cast({ kind: 'dome', x: b.x, y: b.y + 0.7, z: b.z, size: 1.4, life: 0.5, a: blue });
    }
    audio?.play('power.shield', { pan: panOf(ctx.stage, c) });
    for (const f of this.fighters) if (f.side === side) f.die.flash = 0.5;
  }

  /** Where a place of a rank is in the world: flat above the ground, spread as the camera sees it. */
  private place(c: Cell, height: number, out: THREE.Vector3): THREE.Vector3 {
    const f = this.pit,
      k = this.large;
    return out
      .set(f.x, f.y + height, f.z)
      .addScaledVector(this.right, c.u * k)
      .addScaledVector(this.away, (c.v * k) / Math.max(0.35, this.eye.y));
  }
  private meet(out: THREE.Vector3): THREE.Vector3 {
    return this.place({ u: 0, v: 0 }, 0.8, out);
  }
  /** The same spot on the screen, but in front of the veil: sparks belong to the ranks. */
  private close(p: THREE.Vector3): THREE.Vector3 {
    return p
      .clone()
      .addScaledVector(this.eye, this.o.spotlight && this.t > this.plan.settled ? this.near.front + 0.6 : 0.6);
  }

  private verdict(): void {
    const { d, data, o } = this,
      { stage, field } = d.ctx,
      lost: Side = data.attackerWon ? 'defender' : 'attacker',
      won: Side = data.attackerWon ? 'attacker' : 'defender',
      show = o.spotlight,
      calm = stage.options.calm;
    const c = show ? this.meet(new THREE.Vector3()) : new THREE.Vector3(this.front.x, this.front.y + 0.4, this.front.z),
      near = show ? this.near.front + 1 : 2.5,
      pan = panOf(stage, c),
      win = this.rgb[won],
      k = show ? 1 : 0.6,
      wide = d.dice.flat ? 0.5 : 1;
    if (this.orb) {
      d.magic.end(this.orb);
      this.orb = null;
    }
    d.audio?.play('battle.clash', { pan, force: show ? 1 : 0.5 });
    if (o.own)
      d.audio?.play(o.own === won ? 'battle.won' : 'battle.lost', { pan, delay: 0.1 / o.speed, gain: show ? 1 : 0.5 });
    d.audio?.play('dice.shatter', { pan, delay: 0.03, gain: show ? 1 : 0.6 });
    d.magic.cast({
      kind: 'ring',
      x: this.front.x,
      y: this.front.y,
      z: this.front.z,
      size: 5.2 * k * wide,
      life: 0.7,
      a: win,
    });
    d.magic.cast({
      kind: 'scorch',
      x: this.front.x,
      y: this.front.y,
      z: this.front.z,
      size: 1.5 * k * wide,
      life: d.dice.flat ? 1.2 : 7,
      a: EMBER,
    });
    if (!calm) {
      d.magic.cast({
        kind: 'star',
        x: c.x,
        y: c.y,
        z: c.z,
        size: 4.2 * k,
        life: 0.34,
        a: win,
        b: bright(win, 0.6),
        near,
      });
      stage.rig.shake(show ? 0.8 : 0.28);
      this.glare = k;
    }
    sparks(stage, this.close(c), bright(win, 1.6), Math.round(60 * k), 8, { life: 0.7, size: 3, up: 1.5 });
    sparks(stage, this.close(c), [1.6, 1.4, 1], Math.round(26 * k), 11, { life: 0.4, size: 2 });
    field.pulse(data.defenderId, show ? 0.8 : 0.45);
    const losers = this.fighters
        .filter((f) => f.side === lost)
        .sort((x, y) => x.die.p.distanceTo(c) - y.die.p.distanceTo(c)),
      home = lost === 'attacker' ? losers.filter((f) => !f.ghost).pop() : undefined,
      s = lost === 'defender' ? 1 : -1;
    losers
      .filter((f) => f !== home)
      .forEach((f, i) =>
        this.later(i * 0.014, () => {
          f.broken = true;
          d.dice.loose.delete(f.die);
          const p = f.die.p.clone(),
            { nx, nz } = this.pit;
          if (f.ghost) sparks(stage, this.close(p), bright(EMBER, 1.4), 26, 5, { size: 3 });
          else
            d.dice.shards.shatter(p, {
              row: f.die.row,
              pieces: show ? 12 : 7,
              force: show ? 1.15 : 0.8,
              vx: nx * s * 3.4,
              vz: nz * s * 3.4,
              vy: 1.4,
              near: show ? this.near.front : 1.5,
            });
          sparks(stage, this.close(p), bright(this.rgb[lost], 1.3), show ? 9 : 4, 5, { life: 0.5, size: 3 });
        }),
      );
  }
  private later(seconds: number, run: () => void): void {
    const at = this.t + seconds;
    let i = this.events.findIndex((e) => e.at > at);
    if (i < 0) i = this.events.length;
    this.events.splice(i, 0, { at, run });
  }

  /** The winners move into the land they have won or go home; what is left of beaten attackers limps back. */
  private march(): void {
    const { d, data, o } = this,
      { attackerId: a, defenderId: b } = data,
      { stage, field, layout } = d.ctx,
      order = (x: Fighter, y: Fighter) => x.die.p.y - y.die.p.y,
      left = this.fighters.filter((f) => !f.broken);
    for (const f of left) {
      d.dice.loose.delete(f.die);
      if (f.ghost) sparks(stage, this.close(f.die.p), bright(EMBER, 1.5), 24, 4, { size: 3, up: 2 });
    }
    const real = (side: Side) => left.filter((f) => f.side === side && !f.ghost).sort(order),
      dur = (o.spotlight ? 0.44 : 0.32) / o.speed;
    // every die flies in a layer of its own; the one that goes home alone leaves first, behind all others
    const near = Math.max(...left.map((f) => f.die.near));
    const go = (list: Fighter[], step: number, before = 0): Arrival[] =>
      list.map((f, i) => ({
        from: { p: f.die.p.clone(), q: f.die.q.clone() },
        delay: (i * step) / o.speed,
        dur,
        g: 26 * o.speed * o.speed,
        turns: 1,
        near: near + before * 2 * this.large,
        size: f.die.s.x / d.dice.loom(f.die.p.y),
      }));
    const men = real('attacker'),
      guard = real('defender');
    this.fighters.length = 0;
    if (data.attackerWon) {
      const [home, ...rest] = men;
      if (home) d.dice.towers[a].receive(this.player.attacker, go([home], 0));
      d.dice.towers[b].receive(this.player.attacker, go(rest, 0.034, 1));
      d.audio?.play('dice.throw', { pan: panOf(stage, this.front), pitch: 1.1 });
      this.later(dur * o.speed, () => {
        const s = d.dice.towers[b].base;
        field.setOwner(b, this.player.attacker, layout.seats[b]);
        if (o.own === 'attacker') d.audio?.play('land.captured', { pan: panOf(stage, s) });
        else d.audio?.play('land.wave', { pan: panOf(stage, s), gain: 0.65 });
        d.magic.cast({ kind: 'ring', x: s.x, y: s.y, z: s.z, size: 2.6, life: 0.55, a: this.rgb.attacker });
        if (o.spotlight) stage.rig.shake(0.25);
      });
    } else {
      d.dice.towers[a].receive(this.player.attacker, go(men.slice(0, 1), 0));
      d.dice.towers[b].receive(this.player.defender, go(guard, 0.034, 1));
    }
  }

  update(dt: number): void {
    if (this.done) return;
    const { stage } = this.d.ctx,
      p = this.plan,
      was = this.t;
    this.t += dt * this.o.speed;
    this.view();
    if (this.head) this.d.tray?.(this.head);
    while (this.events.length && this.events[0].at <= this.t) {
      const now = this.t;
      this.t = Math.max(was, this.events[0].at);
      this.events.shift()!.run();
      this.t = now;
    }
    const slow = this.o.spotlight && !stage.options.calm && this.t >= p.verdict && this.t < p.verdict + 0.075;
    if (slow !== this.slowed) {
      this.slowed = slow;
      stage.timeScale = slow ? 0.24 : 1;
    }
    for (const f of this.fighters) if (!f.broken) this.move(f, dt);
    this.lightUp(dt);
    if (this.t >= p.end) this.done = true;
  }

  private lightUp(dt: number): void {
    const { plan: p, t, d } = this,
      { stage } = d.ctx,
      show = this.o.spotlight,
      // a tray is there before the dice are
      dark = show ? smooth(clamp((t - (p.leap - 0.1)) / 0.3)) * (1 - clamp((t - p.verdict - 0.12) / 0.3)) : 0;
    const c = this.meet(this.to);
    if (dark > 0) {
      if (!this.veil) {
        const l = this.layout,
          { u, v } = this.half();
        this.veil = d.magic.cast({
          kind: 'arena',
          x: 0,
          y: 0,
          z: 0,
          size: v * this.large,
          wide: u / v,
          a: this.rgb.attacker,
          b: this.rgb.defender,
          near: VEIL,
          seed: Math.atan2(l.to.v - l.from.v, l.to.u - l.from.u),
        });
      }
      Object.assign(this.veil, { x: c.x, y: c.y, z: c.z, power: dark });
    } else if (this.veil) {
      d.magic.end(this.veil);
      this.veil = null;
    }
    const k = clamp((t - p.charge) / (p.verdict - p.charge));
    if (this.orb) {
      const jump = 1 + Math.sin(t * 47) * 0.07;
      Object.assign(this.orb, {
        x: c.x,
        y: c.y,
        z: c.z,
        size: 1.15 * this.large * (0.25 + 0.75 * k) * jump,
        power: Math.min(0.95, 0.4 + k),
        angle: 0,
      });
      this.orb.angle = Math.atan2(this.layout.to.v, this.layout.to.u);
      stage.lamps.push({ x: c.x, z: c.z, radius: 4, r: 1.1, g: 1, b: 0.9, power: k * 1.4 });
      if (k < 0.85) this.stream(c, dt, k);
    }
    this.glare *= Math.exp(-dt * 9);
    if (this.glare > 0.03)
      stage.lamps.push({
        x: this.front.x,
        z: this.front.z,
        radius: 7,
        r: 1.3,
        g: 1.15,
        b: 0.9,
        power: 1.7 * this.glare,
      });
  }
  /** Sparks run from every die to the point where the two sides meet. */
  private stream(c: THREE.Vector3, dt: number, k: number): void {
    const target = this.close(c);
    for (const f of this.fighters)
      if (Math.random() < dt * (18 + 40 * k)) {
        const p = this.close(f.die.p),
          life = 0.16 + Math.random() * 0.12;
        this.d.ctx.stage.particles.emit({
          x: p.x,
          y: p.y,
          z: p.z,
          vx: (target.x - p.x) / life,
          vy: (target.y - p.y) / life,
          vz: (target.z - p.z) / life,
          life,
          size: 3,
          color: bright(this.rgb[f.side], 1.6),
          fade: [1.7, 1.6, 1.4],
        });
      }
  }

  private move(f: Fighter, dt: number): void {
    const { plan: p, t } = this,
      die = f.die,
      s = f.side === 'attacker' ? 1 : -1;
    die.flash *= Math.exp(-dt * 14);
    if (die.flash < 0.02) die.flash = 0;
    if (t >= f.counted) die.lit += (1 - die.lit) * Math.min(1, dt * 20);
    sample(f.track, t - p.leap, f.paint, f.pose);
    die.p.copy(f.pose.p);
    die.q.copy(f.pose.q);
    const crouch = t < p.leap ? Math.sin((t / p.leap) * Math.PI) * 0.16 : 0;
    // all dice of the throw come forward together, so each stays as far from the others as it is
    die.near = (this.o.spotlight ? this.near.pit : 2.2) * smooth(clamp((t - p.leap) / 0.12));
    die.s.setScalar(f.size(t - p.leap, die.p.y));
    die.s.y *= 1 - crouch;
    const push = this.surge(s);
    if (!this.o.spotlight) {
      // the attackers strike over the defenders, not through them
      if (s > 0 && t > p.settled) die.near += 2 * this.large;
      die.p.x += this.pit.nx * push * s * 0.6;
      die.p.z += this.pit.nz * push * s * 0.6;
      die.p.y += Math.max(0, push) * 0.3;
      return;
    }
    const k = clamp((t - f.counted) / RISE + 0.5);
    if (k <= 0) return;
    const e = back(k),
      calm = this.d.ctx.stage.options.calm;
    this.place(f.cell, 0.75 + Math.sin(t * 4.2 + f.cell.u * 2) * 0.03, this.to);
    const c = clamp((t - p.charge) / (p.verdict - p.charge)),
      jitter = calm || t > p.verdict ? 0 : c * 0.035;
    this.to.x += this.pit.nx * push * s + (Math.random() - 0.5) * jitter;
    this.to.z += this.pit.nz * push * s + (Math.random() - 0.5) * jitter;
    const l = this.layout,
      far = Math.hypot(l.to.u, l.to.v) || 1;
    showing(f.value, this.eye, this.right, this.aim);
    this.aim
      .premultiply(this.tilt.setFromAxisAngle(this.up, (0.3 * s * l.to.u) / far))
      .premultiply(this.tilt.setFromAxisAngle(this.right, -0.16 - (0.16 * s * l.to.v) / far));
    die.p.lerp(this.to, e);
    die.p.y += 0.45 * 4 * k * (1 - k);
    die.q.slerp(this.aim, smooth(k));
    die.s.setScalar((1 + 0.14 * k + die.flash * 0.16) * this.large * this.d.dice.loom(die.p.y));
    die.near =
      this.near.rank +
      this.near.arc * (1 - k) +
      // it joins the others when it lies like them; and the winners strike over those they beat
      1.4 *
        this.large *
        (Math.min(1, (1 - k) * 60) + (t > p.verdict - 0.1 && this.data.attackerWon === s > 0 ? 1 : 0)) -
      (die.p.x - this.pit.x) * this.eye.x -
      (die.p.y - this.pit.y) * this.eye.y -
      (die.p.z - this.pit.z) * this.eye.z;
  }
  /** How far a side leans in: back to gather strength, then forward into the blow; the winners go through. */
  private surge(s: number): number {
    const { plan: p, t } = this,
      c = clamp((t - p.charge) / (p.verdict - p.charge));
    if (t < p.charge) return 0;
    if (c < 0.8) return -0.42 * smooth(c / 0.8);
    if (t < p.verdict) return -0.42 + 0.95 * ((c - 0.8) / 0.2) ** 2;
    const won = this.data.attackerWon === s > 0;
    return won ? 0.53 + 0.9 * (1 - Math.exp(-(t - p.verdict) * 16)) : 0.4;
  }

  /** Leaves the board as the fight has decided it, whatever moment it is. */
  finish(): void {
    const { d, data } = this,
      { attackerId: a, defenderId: b } = data,
      stage = d.ctx.stage,
      early = !this.done;
    this.done = true;
    if (this.slowed) {
      this.slowed = false;
      stage.timeScale = 1;
    }
    d.dice.hush = false;
    for (const f of this.fighters) d.dice.loose.delete(f.die);
    for (const s of [this.orb, this.veil]) if (s) d.magic.end(s);
    this.orb = this.veil = null;
    if (early) {
      d.dice.towers[a].set(this.player.attacker, 1);
      if (data.attackerWon) d.dice.towers[b].set(this.player.attacker, Math.max(1, Math.min(8, this.army - 1)));
      else d.dice.towers[b].set(this.player.defender, Math.min(8, data.defenderDice.length));
    }
    if (data.attackerWon) d.ctx.field.setOwner(b, this.player.attacker, d.ctx.layout.seats[b]);
    this.fighters.length = this.events.length = 0;
    d.dice.giveBack(a, b);
  }
}
/** 0..1, how far the counting of a side has come. */
const plan01 = (times: readonly number[], at: number): number => times.indexOf(at) / Math.max(1, times.length - 1);
