import * as THREE from 'three';
import type { Audio, BoardContext, BoardFocus, TerritoryView, Tick, WorldPart } from '../contract';
import { playerRow } from '../core/ramps';
import { AttackArrow } from './arrow';
import { Crowns } from './crown';
import { Labels } from './labels';
import { labelSpots } from './labelSpots';
import { DiceMesh, type Die } from './mesh';
import { HALF, PLUS } from './plates';
import { Relics } from './relics';
import { Shards } from './shards';
import { YAW } from '../core/view';
import { DIE, chance, crowdSize, slotOf, type Pose } from './slots';
import { dust, panOf } from './sparks';
import { Tower, type Arrival } from './tower';
import { Tokens } from '../flat/tokens';
import type { Tiles } from '../flat/tiles';

export { DIE } from './slots';

const NOBODY: BoardFocus = {
  selectedId: null,
  targets: [],
  attackable: [],
  hoverId: null,
  fortifyFrom: null,
  allied: [],
};
/** Dice that fall from the sky: height, seconds. */
const FALL = 3.7,
  FALL_TIME = 0.3;

/** Seconds until a new number has rolled in. */
const ROLL = 0.34;

/** From this size on, in pixels of the picture, a die has room for a large number beside it. */
const ROOMY = 10;

interface Floater {
  at: THREE.Vector3;
  n: number;
  row: number;
  t: number;
}

/** All dice of the board: the towers in the territories, the ones fights and effects have in the air, and what is left of broken ones. */
export class DiceTowers implements WorldPart {
  readonly towers: Tower[];
  /** Size of the dice on this board, 1 = `DIE`. */
  readonly size: number;
  readonly shards: Shards;
  readonly relics: Relics;
  /** Dice that stand in no tower. Whoever adds one moves it and takes it away again. */
  readonly loose = new Set<Die>();
  /** No numbers at the towers while the eyes belong to a fight. */
  hush = false;
  private readonly mesh: DiceMesh;
  private readonly crowns: Crowns;
  private readonly labels: Labels;
  private readonly arrow: AttackArrow;
  /** On the flat board: the dice that lie on the tiles. */
  private readonly tokens: Tokens | null;
  private readonly floaters: Floater[] = [];
  private readonly shown: { n: number; was: number; t: number; dx: number; dy: number }[];
  private placed = '';
  private large = false;
  private views: readonly TerritoryView[] = [];
  private focus: BoardFocus = NOBODY;
  private missed = false;
  private clock = 0;
  /** Dice that `sync` has let fall lately: a territory, how many, when. */
  private readonly fresh = new Map<number, { n: number; at: number }>();

  constructor(
    private readonly ctx: BoardContext,
    private readonly audio: Audio | null = null,
    /** The flat board these dice lie on; without it they stand as towers. */
    private readonly tiles: Tiles | null = null,
  ) {
    const { stage, layout, heightAt } = ctx,
      flat = tiles !== null;
    this.size = flat ? 1 : crowdSize(layout.seats);
    this.towers = layout.seats.map(
      (s, id) => new Tower(id, new THREE.Vector3(s.x, heightAt(s.x, s.z), s.z), this.size, flat),
    );
    this.shown = this.towers.map(() => ({ n: 0, was: 0, t: 9, dx: 0, dy: flat ? 0 : -15 }));
    this.mesh = new DiceMesh(stage, layout.count * 8 + 48);
    this.crowns = new Crowns(stage, layout.count);
    this.labels = new Labels(stage, layout.count * 3 + 24);
    this.shards = new Shards(stage, heightAt);
    this.relics = new Relics(ctx, audio, flat);
    this.arrow = new AttackArrow(stage);
    this.tokens = flat ? new Tokens(stage, layout.count) : null;
  }

  /** The board is a map: dice lie as tokens. */
  get flat(): boolean {
    return this.tiles !== null;
  }

  sync(views: readonly TerritoryView[], instant: boolean): void {
    const before = this.views;
    this.views = views;
    const moved = instant ? new Set<number>() : this.transfers(views);
    views.forEach((v, id) => {
      const t = this.towers[id],
        n = v.visible ? Math.min(8, v.dice) : 0;
      if (t.held) {
        this.missed = true;
        return;
      }
      if (instant || !v.visible) {
        if (t.owner !== v.owner || t.count !== n || instant) t.set(v.owner, n);
        return;
      }
      if (moved.has(id) || (t.owner === v.owner && t.count === n)) return;
      if (t.owner !== v.owner) {
        this.crumble(id, t.count);
        t.owner = v.owner;
      } else if (n < t.count) this.crumble(id, t.count - n);
      if (n > t.count) {
        // dice that only came into sight, or changed hands, are no gift
        if (before[id]?.visible && before[id].owner === v.owner) this.fresh.set(id, { n: n - t.count, at: this.clock });
        else this.fresh.delete(id);
        this.drop(id, n - t.count, chance(id, 3) * 0.12);
      }
    });
    this.relics.sync(views, instant);
    this.aim();
  }

  /** Dice that went from one land of a ruler to a neighbour (Fortify) fly over instead of breaking and falling. */
  private transfers(views: readonly TerritoryView[]): Set<number> {
    const done = new Set<number>(),
      delta = (id: number) =>
        views[id].visible &&
        !this.towers[id].held &&
        this.towers[id].owner === views[id].owner &&
        this.towers[id].count > 0
          ? views[id].dice - this.towers[id].count
          : 0;
    views.forEach((v, a) => {
      const n = -delta(a);
      if (n < 1 || n > 3) return;
      const b = this.ctx.layout.territories[a].neighbors.find(
        (k) => views[k].owner === v.owner && delta(k) === n && !done.has(k),
      );
      if (b === undefined) return;
      const from = this.towers[a].take(n).reverse();
      done.add(a).add(b);
      this.towers[a].hit(0.3);
      this.audio?.play('dice.throw', { pan: panOf(this.ctx.stage, this.towers[a].base) });
      this.towers[b].receive(
        v.owner,
        from.map((p, i) => ({ from: p, delay: i * 0.09, dur: 0.55, g: 24, turns: 1, near: 2 })),
      );
    });
    return done;
  }

  /** New dice fall into a tower one after the other. Returns when the last one lands, in seconds. */
  drop(id: number, n: number, delay = 0, step = 0.07): number {
    const t = this.towers[id],
      from = t.count;
    n = Math.min(n, 8 - from);
    if (n <= 0) return 0;
    const split = from + n > 4 ? 1 : 0,
      list: Arrival[] = [];
    for (let i = 0; i < n; i++) {
      const [x, y, z] = slotOf(from + i, split),
        p = new THREE.Vector3(t.base.x + x * t.size, t.base.y + (y + DIE / 2) * t.size + FALL, t.base.z + z * t.size);
      list.push({
        from: {
          p,
          q: new THREE.Quaternion().setFromEuler(
            new THREE.Euler(chance(id, i, 1) * 3, chance(id, i, 2) * 6, chance(id, i, 3) * 3),
          ),
        },
        delay: delay + i * step,
        dur: FALL_TIME,
        g: (2 * FALL) / FALL_TIME ** 2,
        turns: 0.3,
      });
    }
    t.receive(this.views[id]?.owner ?? t.owner, list);
    return delay + (n - 1) * step + FALL_TIME;
  }
  /** How many of `n` new dice are still to come: the state may have been handed over just before the news of them. */
  missing(id: number, n: number): number {
    const f = this.fresh.get(id);
    this.fresh.delete(id);
    return f && this.clock - f.at < 0.6 ? Math.max(0, n - f.n) : n;
  }
  /** How many dice of a gift of up to `n` found room, whether the state after it is already here or still to come. */
  gained(id: number, n: number): number {
    const f = this.fresh.get(id);
    this.fresh.delete(id);
    return f && this.clock - f.at < 1.5 ? Math.min(n, f.n) : Math.min(n, 8 - this.towers[id].count);
  }
  /** The upper `n` dice of a tower break and are gone. */
  crumble(id: number, n: number): void {
    const t = this.towers[id],
      gone = t.take(n);
    if (!gone.length) return;
    t.hit(0.4, 1.2);
    for (const g of gone) this.shards.shatter(g.p, { row: playerRow(t.owner), pieces: 7, force: 0.7, size: t.size });
    dust(this.ctx.stage, t.base, 1);
    this.audio?.play('dice.shatter', { gain: 0.5, pan: panOf(this.ctx.stage, t.base) });
  }

  // ── for fights and effects ──

  /** How large the dice are that lie on the board, 1 = `DIE`. */
  get worn(): number {
    return this.tokens ? this.tokens.width / DIE : this.size;
  }
  /** Seen from straight above, only its size tells how high a die flies: the factor for a height. */
  loom(y: number): number {
    return this.tokens ? 1 + 0.13 * (Math.max(0, Math.min(2, y)) + Math.max(0, y - 2) * 0.25) : 1;
  }
  /** Hands the dice of a tower over: it stands empty, and `sync` leaves it alone until `giveBack`. */
  lend(id: number): Pose[] {
    const t = this.towers[id],
      out = t.take(),
      { worn } = this;
    t.held = true;
    this.aim();
    // a token is a stack, too
    if (this.tokens) out.forEach((d, i) => (d.p.y = t.base.y + (i + 0.5) * DIE * worn));
    return out;
  }
  giveBack(...ids: number[]): void {
    for (const id of ids) this.towers[id].held = false;
    if (this.missed) {
      this.missed = false;
      this.sync(this.views, false);
    }
  }
  /** "+n" that rises from a tower. */
  float(id: number, n: number, row = playerRow(this.towers[id].owner)): void {
    const b = this.towers[id].base;
    this.floaters.push({ at: b.clone().setY(b.y + Math.max(1.4, this.topOf(id))), n, row, t: 0 });
  }

  setFocus(f: BoardFocus): void {
    const was = this.focus;
    this.focus = f;
    this.towers.forEach((t, id) => {
      t.selected = f.selectedId === id || f.fortifyFrom === id;
      t.hover = f.hoverId === id;
      t.target = f.targets.includes(id);
      t.ready = f.attackable.includes(id);
      if ((t.selected && was.selectedId !== id && was.fortifyFrom !== id) || (t.hover && was.hoverId !== id)) t.gleam();
    });
    this.aim();
  }
  /** The arrow shows while an attack is only a click away. */
  private aim(): void {
    const { selectedId: a, hoverId: b, targets } = this.focus,
      ok = a !== null && b !== null && targets.includes(b) && !this.towers[a].held && !this.towers[b].held;
    if (!ok) return this.arrow.aim(null);
    const [p, q] = [this.towers[a].base, this.towers[b].base],
      at = this.ctx.layout.crossing(a, b);
    this.arrow.aim({
      ...at,
      y: Math.max(p.y, q.y) + 0.1,
      room: Math.min(...[p, q].map((t) => Math.hypot(t.x - at.x, t.z - at.z))),
    });
  }
  /** Height of the top of a tower above the ground. */
  topOf(id: number): number {
    return this.towers[id]?.height ?? DIE;
  }

  /** The point above the dice of a land where a sign can stand without hiding their number. */
  over(id: number): THREE.Vector3 {
    const p = this.towers[id].base.clone();
    if (this.tokens) p.z -= this.tokens.top(this.towers[id].count, this.shown[id].dx);
    else p.y += this.topOf(id);
    return p;
  }

  /** The land whose number is drawn over a pixel of the picture (`Stage.pixel`), or else the one whose tower a ray hits, or null. Numbers lie over everything, so they come first. */
  pick(ray: THREE.Ray, pixel: { x: number; y: number }): number | null {
    if (this.tiles) return null;
    return this.labels.at(pixel.x, pixel.y) ?? this.towerAt(ray);
  }
  private towerAt(ray: THREE.Ray): number | null {
    let best = 1e9,
      hit: number | null = null;
    const c = Math.cos(YAW + Math.PI / 4),
      s = Math.sin(YAW + Math.PI / 4);
    for (const t of this.towers)
      for (let k = 0; k < (t.count > 4 ? 2 : 1); k++) {
        if (!t.count) continue;
        const [sx, , sz] = slotOf(k * 4, t.spread),
          dice = k ? t.count - 4 : Math.min(4, t.count),
          h = (DIE / 2 + 0.04) * t.size;
        // the box of a stack in its own, turned space
        const ox = ray.origin.x - t.base.x - sx * t.size,
          oz = ray.origin.z - t.base.z - sz * t.size,
          o = [ox * c - oz * s, ray.origin.y - t.base.y, ox * s + oz * c],
          d = [ray.direction.x * c - ray.direction.z * s, ray.direction.y, ray.direction.x * s + ray.direction.z * c];
        const lo = [-h, 0, -h],
          hi = [h, dice * DIE * t.size + 0.1, h];
        let a = -1e9,
          b = 1e9;
        for (let i = 0; i < 3; i++) {
          const u = (lo[i] - o[i]) / d[i],
            v = (hi[i] - o[i]) / d[i];
          a = Math.max(a, Math.min(u, v));
          b = Math.min(b, Math.max(u, v));
        }
        if (a < b && a < best) {
          best = a;
          hit = t.id;
        }
      }
    return hit;
  }

  update({ dt, time }: Tick): void {
    const { stage } = this.ctx,
      { calm } = stage.options;
    this.clock = time;
    this.shards.update(dt);
    this.relics.update(dt, time);
    this.arrow.update(dt);
    if (!this.tiles) this.arrange();
    this.mesh.begin();
    this.crowns.begin();
    this.labels.begin();
    this.tokens?.begin(this.tiles!.back);
    for (const t of this.towers) {
      if (
        t.ready &&
        !t.selected &&
        Math.floor(time * 0.31 + chance(t.id, 9)) !== Math.floor((time - dt) * 0.31 + chance(t.id, 9))
      )
        t.gleam();
      if (this.tokens)
        Object.assign(t.stackUp, this.tokens.stack(t.resting, this.shown[t.id].dx), { size: this.tokens.width / DIE });
      t.update(dt, time, calm, this.landed);
      if (this.tokens) {
        this.lay(t, dt);
        continue;
      }
      for (let i = 0; i < t.count; i++) this.mesh.put(t.dice[i]);
      this.crowns.put(t);
      this.label(t, dt);
    }
    for (const d of this.loose) this.mesh.put(d);
    this.rise(dt);
    this.mesh.end();
    this.crowns.end();
    this.labels.end();
    this.tokens?.end();
  }

  /** The token of a land, and its dice that are still in the air. */
  private lay(t: Tower, dt: number): void {
    const s = this.shown[t.id],
      n = t.resting,
      { focus } = this;
    for (let i = 0; i < t.count; i++)
      if (t.airborne(i)) {
        const d = t.dice[i];
        d.s.multiplyScalar(this.loom(d.p.y - t.base.y - DIE / 2));
        this.mesh.put(d);
      }
    if (s.n !== n) {
      s.was = s.n;
      s.n = n;
      s.t = 0;
    }
    s.t += dt;
    const chosen = focus.selectedId !== null || focus.fortifyFrom !== null,
      near = t.selected || t.target || t.hover,
      k = Math.min(1, s.t / 0.24),
      calm = this.ctx.stage.options.calm;
    s.dx += ((t.selected ? 1 : t.hover ? 0.4 : 0) - s.dx) * Math.min(1, dt * 16);
    this.tokens!.put(t.base.x, t.base.z, {
      count: n,
      owner: t.owner,
      lift: s.dx,
      hop: calm ? 0 : Math.sin(k * Math.PI) * 0.16 * (1 - k * 0.4),
      back: chosen && !near ? this.tiles!.dim : 0,
      flash: k < 1 ? 1 - k : 0,
      was: s.was,
      roll: s.was && !calm ? 1 - (1 - Math.min(1, s.t / ROLL)) ** 3 : 1,
      gleam: t.dice[0].gleam,
      sign: this.relics.sign(t.id),
    });
  }

  private readonly landed = (t: Tower, d: Die, first: boolean): void => {
    const { stage } = this.ctx;
    if (first) dust(stage, t.base, 1.1);
    else dust(stage, d.p, 0.4);
    this.audio?.play('dice.drop', { pan: panOf(stage, t.base), pitch: 1 + (t.count % 4) * 0.05, gain: 0.7 });
  };

  /** Finds free places for the numbers again whenever towers or the view have changed. */
  private arrange(): void {
    const { now } = this.ctx.stage.rig,
      unit = now.height / this.ctx.stage.height;
    this.large = (DIE * this.size) / unit >= ROOMY;
    const view = { yaw: now.yaw, pitch: now.pitch, unit, half: this.large ? HALF.large : HALF.small };
    const key = `${this.large} ${now.yaw.toFixed(2)} ${now.pitch.toFixed(2)} ${(Math.log2(view.unit) * 4).toFixed(0)} ${this.towers.map((t) => t.count).join('')} ${this.relics.places.map((p) => p.x.toFixed(1)).join()}`;
    if (key === this.placed) return;
    this.placed = key;
    labelSpots(
      this.towers.map((t) => ({
        x: t.base.x,
        y: t.base.y,
        z: t.base.z,
        dice: t.count,
        crowned: t.count > 7,
        size: t.size,
      })),
      view,
      this.relics.places.map((p) => ({ x: p.x, y: p.y, z: p.z, dice: 2.6, crowned: false })),
    ).forEach((p, id) => {
      this.shown[id].dx = p.dx;
      this.shown[id].dy = p.dy;
    });
  }
  private label(t: Tower, dt: number): void {
    const s = this.shown[t.id];
    if (s.n !== t.count) {
      s.n = t.count;
      s.t = 0;
    }
    s.t += dt;
    if (t.held || !t.count || this.hush) return;
    const k = Math.min(1, s.t / 0.22),
      hop = Math.round(Math.sin(k * Math.PI) * 5);
    this.labels.plate(t.id, t.base, s.dx, s.dy + hop, t.count, t.owner, this.large, k < 1 ? 1 - k : 0);
  }
  private rise(dt: number): void {
    let n = 0;
    for (const f of this.floaters) {
      f.t += dt;
      if (f.t > 1.1) continue;
      this.floaters[n++] = f;
      const y = Math.round(10 + 22 * (1 - (1 - Math.min(1, f.t / 0.7)) ** 3)),
        a = f.t > 0.85 ? 0.5 : 1;
      this.labels.bare(f.at, -7, y, PLUS, f.row, a);
      this.labels.bare(f.at, 7, y, Math.min(9, f.n), f.row, a);
    }
    this.floaters.length = n;
  }
  dispose(): void {
    this.loose.clear();
    this.mesh.dispose();
    this.crowns.dispose();
    this.labels.dispose();
    this.shards.dispose();
    this.relics.dispose();
    this.arrow.dispose();
    this.tokens?.dispose();
  }
}
