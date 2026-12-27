import * as THREE from 'three';
import { playerRgb, playerRow, rampRgb, rampRow } from '../core/ramps';
import { bright, panOf, sparks } from '../dice/sparks';
import type { EffectDeps } from './effects';
import type { LandLight } from './landLight';
import type { Magic } from './magic';
import type { Schedule } from './schedule';

type Rgb = readonly [number, number, number];
/** The part everybody watches, and how long the last sparks go on behind the result, in seconds. */
const SHOW = 4.4,
  ALL = 16;
const GOLD = rampRgb('gold', 6),
  IVORY = rampRgb('bone', 7),
  ASH = rampRgb('basalt', 6),
  COAL = rampRgb('basalt', 3),
  EMBER = rampRgb('ember', 5);

interface Rocket {
  p: THREE.Vector3;
  v: THREE.Vector3;
  fuse: number;
  color: Rgb;
  shape: number;
}

/** The end of a match over the land of the winner: fireworks and falling cubes, or embers and ash for those who lost. */
export class Finale {
  private t = -1;
  private won = false;
  private player = 0;
  private lands: number[] = [];
  private heart = new THREE.Vector3();
  private reach = 8;
  private readonly rockets: Rocket[] = [];
  /** Light of the last bursts on the land below. */
  private readonly flares: { x: number; z: number; color: Rgb; power: number }[] = [];
  private nextRocket = 0;
  private nextJump = 0;

  constructor(
    private readonly deps: EffectDeps,
    private readonly magic: Magic,
    private readonly light: LandLight,
    private readonly later: Schedule,
  ) {}

  begin(player: number, won: boolean): Promise<void> {
    const { ctx, dice } = this.deps,
      views = this.deps.views(),
      own = dice.towers.filter((_, id) => views[id]?.owner === player),
      all = own.length ? own : dice.towers;
    if (!all.length) return Promise.resolve();
    this.t = 0;
    this.won = won;
    this.player = player;
    this.lands = own.map((x) => x.id);
    this.nextRocket = 0.25;
    this.nextJump = 0.1;
    this.rockets.length = 0;
    dice.hush = true;
    this.heart.set(0, 0, 0);
    for (const x of all) this.heart.addScaledVector(x.base, 1 / all.length);
    this.reach = Math.max(3, ...all.map((x) => x.base.distanceTo(this.heart)));
    this.light.tint(won ? [1.15, 0.85, 0.4] : playerRgb(player, 4));
    if (won) for (const x of own) x.honoured = true;
    if (won)
      this.magic.cast({
        kind: 'ring',
        x: this.heart.x,
        y: this.heart.y,
        z: this.heart.z,
        size: this.reach + 4,
        life: 1.4,
        a: bright(GOLD, 0.8),
      });
    else this.deps.audio?.play('thunder', { gain: 0.4, pitch: 0.8, pan: panOf(ctx.stage, this.heart) });
    return this.later.wait(SHOW);
  }

  update(dt: number): void {
    if (this.t < 0) return;
    this.t += dt;
    const views = this.deps.views();
    // the next match has begun on the same board
    if (this.lands.some((id) => views[id]?.owner !== this.player)) {
      this.t = ALL;
      this.rockets.length = 0;
      for (const x of this.deps.dice.towers) x.honoured = false;
    }
    const over = this.t >= ALL;
    if (this.won) this.triumph(dt);
    else this.mourn(dt);
    if (over && !this.rockets.length) {
      this.t = -1;
      this.deps.dice.hush = false;
      this.light.glow.fill(0);
      this.light.dark.fill(0);
    }
  }

  private triumph(dt: number): void {
    const { ctx, dice } = this.deps,
      { stage } = ctx,
      calm = stage.options.calm,
      t = this.t,
      pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
    const fade = Math.max(0, 1 - t / ALL),
      beat = (t * 0.7) % 1;
    this.light.ring(this.heart.x, this.heart.z, beat * (this.reach + 3));
    for (const id of this.lands) this.light.glow[id] = (0.45 * (1 - beat) + 0.1) * Math.min(1, t * 2) * fade;
    // the dice of the winner jump, a wave from the middle outwards
    if ((this.nextJump -= dt) <= 0 && t < SHOW + 1) {
      this.nextJump = 0.95;
      for (const id of this.lands) {
        const x = dice.towers[id];
        this.later.after(x.base.distanceTo(this.heart) * 0.07, () => x.leap());
      }
    }
    if ((this.nextRocket -= dt) <= 0 && t < ALL) {
      this.nextRocket = (t < SHOW ? 0.17 : 0.8) * (calm ? 2.2 : 1) * (0.6 + Math.random() * 0.8);
      this.rockets.push(this.rocket(pick([playerRgb(this.player, 5), playerRgb(this.player, 4), GOLD, IVORY])));
    }
    if (t < SHOW + 2 && Math.random() < dt * (calm ? 14 : 46)) {
      const a = Math.random() * 6.28,
        r = Math.sqrt(Math.random()) * (this.reach + 2);
      dice.shards.confetti(
        this.heart.x + Math.cos(a) * r,
        this.heart.y + 5 + Math.random() * 2,
        this.heart.z + Math.sin(a) * r,
        Math.random() < 0.65 ? playerRow(this.player) : rampRow(pick(['gold', 'bone'] as const)),
      );
    }
    let n = 0;
    for (const r of this.rockets) {
      r.fuse -= dt;
      r.v.y -= 9 * dt;
      r.p.addScaledVector(r.v, dt);
      stage.particles.emit({
        x: r.p.x,
        y: r.p.y,
        z: r.p.z,
        vy: -1,
        life: 0.4,
        size: 4,
        color: [1.6, 1.3, 0.8],
        fade: [0.8, 0.3, 0.1],
      });
      if (r.fuse > 0) {
        this.rockets[n++] = r;
        continue;
      }
      this.burst(r, calm);
    }
    this.rockets.length = n;
    n = 0;
    for (const f of this.flares) {
      f.power *= Math.exp(-dt * 4);
      if (f.power < 0.05) continue;
      this.flares[n++] = f;
      stage.lamps.push({ x: f.x, z: f.z, radius: 6.5, r: f.color[0], g: f.color[1], b: f.color[2], power: f.power });
    }
    this.flares.length = n;
  }

  /** Bursts somewhere in the upper part of the picture, wherever the camera has gone, and comes from below. */
  private rocket(color: Rgb): Rocket {
    const { rig } = this.deps.ctx.stage,
      { right, up, eye } = this.axes(),
      h = rig.now.height,
      fuse = 0.5 + Math.random() * 0.25,
      rise = 5;
    const p = new THREE.Vector3(rig.now.x, rig.now.y, rig.now.z)
      .addScaledVector(right, (Math.random() - 0.5) * 0.8 * h * rig.aspect)
      .addScaledVector(up, (Math.random() * 0.48 - 0.06) * h)
      .addScaledVector(eye, 9);
    p.y -= rise;
    return {
      p,
      v: new THREE.Vector3(0, rise / fuse + 4.5 * fuse, 0),
      fuse,
      color,
      shape: Math.floor(Math.random() * 4),
    };
  }

  /** Four kinds of blossoms: ball, ring, star and weeping willow. */
  private burst(r: Rocket, calm: boolean): void {
    const { stage } = this.deps.ctx,
      { right, up } = this.axes(),
      hot = bright(r.color, 1.2),
      dim = bright(r.color, 0.5),
      big = stage.rig.now.height / 16,
      n = calm ? 24 : 60,
      willow = r.shape === 3;
    for (let i = 0; i < n; i++) {
      const core = i % 3 === 0,
        a = (i / n) * Math.PI * 2 * (core ? 7 : 1),
        wide =
          big *
          (core
            ? 5.5 * Math.random()
            : r.shape === 1
              ? i % 2
                ? 11
                : 7
              : r.shape === 2
                ? 5 + 7.5 * Math.abs(Math.cos(a * 2.5))
                : 12 * Math.sqrt(Math.random()));
      const x = Math.cos(a) * wide,
        y = Math.sin(a) * wide;
      stage.particles.emit({
        x: r.p.x,
        y: r.p.y,
        z: r.p.z,
        vx: right.x * x + up.x * y,
        vy: right.y * x + up.y * y,
        vz: right.z * x + up.z * y,
        life: (willow ? 1.8 : 1.05) + Math.random() * 0.45,
        size: core ? 3 : willow ? 4 : 5,
        color: core ? [1.7, 1.55, 1.2] : hot,
        fade: dim,
        drag: 2.6,
        gravity: willow ? 5.5 : 2.2,
      });
    }
    this.flares.push({ x: r.p.x, z: r.p.z, color: r.color, power: calm ? 0.6 : 1 });
    this.magic.cast({
      kind: 'blossom',
      x: r.p.x,
      y: r.p.y,
      z: r.p.z,
      size: (2.9 + Math.random() * 1.5) * big,
      life: 1.5,
      a: r.color,
      b: dim,
      near: 1,
    });
    if (!calm)
      this.magic.cast({
        kind: 'star',
        x: r.p.x,
        y: r.p.y,
        z: r.p.z,
        size: 2.4 * big,
        life: 0.24,
        a: r.color,
        b: dim,
        near: 1,
      });
    this.deps.audio?.play('thunder', { gain: 0.16, pitch: 1.7 + Math.random() * 0.6, pan: panOf(stage, r.p) });
  }
  private axes(): { right: THREE.Vector3; up: THREE.Vector3; eye: THREE.Vector3 } {
    const e = this.deps.ctx.stage.rig.camera.matrixWorld.elements;
    return {
      right: new THREE.Vector3(e[0], e[1], e[2]),
      up: new THREE.Vector3(e[4], e[5], e[6]),
      eye: new THREE.Vector3(e[8], e[9], e[10]),
    };
  }

  private mourn(dt: number): void {
    const { ctx, dice } = this.deps,
      { stage, layout } = ctx,
      k = Math.min(1, this.t / 2.2) * Math.max(0, Math.min(1, (ALL - this.t) / 2)),
      calm = stage.options.calm,
      spread = () => (Math.random() - 0.5) * 2 * (this.reach + 5);
    for (let id = 0; id < layout.count; id++) this.light.dark[id] = k * (this.lands.includes(id) ? 0.5 : 0.8);
    this.light.ring(this.heart.x, this.heart.z, this.t * 4);
    // ash comes down everywhere, embers rise from the ground
    for (let i = 0; i < 2; i++)
      if (Math.random() < dt * (calm ? 18 : 55))
        stage.particles.emit({
          x: this.heart.x + spread(),
          y: 5 + Math.random() * 3,
          z: this.heart.z + spread(),
          vx: (Math.random() - 0.5) * 0.4,
          vy: -0.9 - Math.random() * 0.6,
          vz: 0,
          life: 4 + Math.random() * 2,
          size: 2 + Math.floor(Math.random() * 3),
          shrink: false,
          color: ASH,
          fade: COAL,
          wind: 0.25,
          floor: 0.1,
        });
    if (Math.random() < dt * (calm ? 16 : 70)) {
      const b = dice.towers[Math.floor(Math.random() * dice.towers.length)].base;
      stage.particles.emit({
        x: b.x + (Math.random() - 0.5) * 2.4,
        y: b.y + 0.1,
        z: b.z + (Math.random() - 0.5) * 2.4,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 0.8 + Math.random() * 1.4,
        vz: (Math.random() - 0.5) * 0.5,
        life: 2 + Math.random() * 1.5,
        size: Math.random() < 0.4 ? 4 : 3,
        color: bright(EMBER, 1.6),
        fade: [0.7, 0.15, 0.1],
        wind: 0.5,
      });
    }
    if (Math.random() < dt * 0.9) {
      const b = dice.towers[Math.floor(Math.random() * dice.towers.length)].base;
      sparks(stage, b.clone().setY(b.y + 0.3), bright(EMBER, 1.5), 12, 2.4, { up: 1.5, life: 0.9 });
    }
  }
}
