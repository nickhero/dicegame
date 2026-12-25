import * as THREE from 'three';
import type { Atmosphere } from '../atmosphere/atmosphere';
import type { Audio, BoardContext, TerritoryView, Tick, WorldPart } from '../contract';
import { playerRgb, playerRow, rampRow } from '../core/ramps';
import type { DiceTowers } from '../dice/dice';
import { RELIC_LIGHT } from '../dice/relics';
import { bright, panOf, sparks } from '../dice/sparks';
import { Finale } from './finale';
import { LandLight } from './landLight';
import { Magic } from './magic';
import { Schedule } from './schedule';

export interface EffectDeps {
  ctx: BoardContext;
  dice: DiceTowers;
  atmosphere: Atmosphere;
  audio: Audio | null;
  views: () => readonly TerritoryView[];
}

/** Longest rain of new dice, in seconds, however many there are. */
const RAIN = 0.8;

/** What happens on the board besides fights: reinforcements, power-ups, realms that fall, the triumph. */
export class BoardEffects implements WorldPart {
  private readonly magic: Magic;
  private readonly light: LandLight;
  private readonly later = new Schedule();
  private readonly finaleShow: Finale;
  /** The lands every player held last, for the moment they hold none. */
  private readonly realms = new Map<number, number[]>();
  private seen: readonly TerritoryView[] = [];
  private readonly smoke: { id: number; player: number; left: number }[] = [];
  private toll = { t: 9, x: 0, z: 0, lands: [] as number[] };

  constructor(private readonly deps: EffectDeps) {
    this.magic = new Magic(deps.ctx.stage);
    this.light = new LandLight(deps.ctx);
    this.finaleShow = new Finale(deps, this.magic, this.light, this.later);
  }

  /** New dice rain on the lands of a player, from one end of the board to the other. */
  reinforce(deltas: ReadonlyMap<number, number>, player: number): Promise<void> {
    const { ctx, dice } = this.deps,
      { seats } = ctx.layout,
      list = [...deltas]
        .filter(([id, n]) => n > 0 && seats[id] && !dice.towers[id].held)
        .sort(([a], [b]) => seats[a].x - seats[b].x);
    if (!list.length) return Promise.resolve();
    const step = Math.min(0.11, RAIN / list.length),
      rgb = playerRgb(player, 5);
    let last = 0;
    list.forEach(([id, n], i) => {
      const t = dice.towers[id],
        delay = i * step,
        shown = this.deps.views()[id]?.visible !== false;
      if (!shown) return;
      const end = dice.drop(id, dice.missing(id, n), delay, 0.05) || delay + 0.1;
      last = Math.max(last, end);
      this.later.after(delay, () =>
        this.magic.cast({
          kind: 'pillar',
          x: t.base.x,
          y: t.base.y,
          z: t.base.z,
          size: 0.75,
          tall: 5.5,
          life: 0.5,
          a: rgb,
          near: 0.4,
        }),
      );
      this.later.after(end, () => {
        dice.float(id, n, playerRow(player));
        ctx.field.pulse(id, 0.5);
        this.magic.cast({ kind: 'ring', x: t.base.x, y: t.base.y, z: t.base.z, size: 1.35, life: 0.4, a: rgb });
      });
    });
    return this.later.wait(Math.min(1.2, last + 0.2));
  }

  powerUpUsed(type: 'shield' | 'charge' | 'fortify' | 'reinforce', id: number, from?: number | null): void {
    const { dice, ctx, audio } = this.deps,
      { stage, field } = ctx,
      t = dice.towers[id];
    if (!t) return;
    // a fight shows its shield and its charge itself and has used up the relic by then
    if ((type === 'shield' || type === 'charge') && !dice.relics.has(id, type)) return;
    // only the land the power lay in gives it up: whoever gets dice by Fortify keeps a relic of its own
    const giver = type === 'fortify' && from !== undefined ? from : id,
      at = dice.relics.spot(giver ?? id),
      a = RELIC_LIGHT[type],
      b = t.base,
      calm = stage.options.calm;
    if (giver !== null && dice.relics.has(giver, type)) dice.relics.consume(giver);
    field.pulse(id, 0.8);
    audio?.play(`power.${type}`, { pan: panOf(stage, b) });
    if (!calm) this.magic.cast({ kind: 'star', x: at.x, y: at.y, z: at.z, size: 1.5, life: 0.3, a, b: bright(a, 0.5) });
    if (type === 'shield') {
      this.magic.cast({ kind: 'dome', x: b.x, y: b.y + 0.8, z: b.z, size: 1.75, life: 1.2, a });
      this.magic.cast({ kind: 'ring', x: b.x, y: b.y, z: b.z, size: 2.2, life: 0.6, a });
      return;
    }
    if (type === 'charge') {
      this.magic.cast({ kind: 'bolt', x: b.x, y: b.y + dice.topOf(id), z: b.z, size: 0.9, tall: 9, life: 0.45, a });
      this.magic.cast({ kind: 'ring', x: b.x, y: b.y, z: b.z, size: 2, life: 0.5, a });
      t.hit(0.7, 2);
      if (!calm) stage.rig.shake(0.35);
      return;
    }
    if (type === 'reinforce') {
      const n = dice.gained(id, 2);
      this.magic.cast({ kind: 'pillar', x: b.x, y: b.y, z: b.z, size: 1, tall: 6, life: 0.9, a, near: 0.4 });
      this.later.after(0.35, () => {
        if (n) dice.float(id, n, rampRow('grass'));
        this.magic.cast({ kind: 'ring', x: b.x, y: b.y, z: b.z, size: 1.9, life: 0.5, a });
      });
      return;
    }
    // fortify: the dice themselves fly with the next state, light runs ahead of them
    const s = dice.towers[from ?? id].base,
      away = new THREE.Vector3().subVectors(b, s);
    for (const p of [s, b])
      this.magic.cast({
        kind: 'ring',
        x: p.x,
        y: p.y,
        z: p.z,
        size: 1.7,
        life: 0.6,
        delay: p === b && p !== s ? 0.35 : 0,
        a,
      });
    for (let i = 0; i < 26; i++) {
      const life = 0.5 + Math.random() * 0.2;
      stage.particles.emit({
        x: s.x + (Math.random() - 0.5) * 0.6,
        y: s.y + 0.8,
        z: s.z + (Math.random() - 0.5) * 0.6,
        vx: away.x / life,
        vy: 3.2,
        vz: away.z / life,
        gravity: 6.4 / life,
        life,
        size: 3,
        color: bright(a, 1.4),
        delay: i * 0.012,
      });
    }
  }

  /** A realm falls: one toll, its last lands go dark, smoke in its colour stands over them. */
  eliminated(player: number): void {
    const { ctx, dice, audio } = this.deps,
      { stage, layout } = ctx,
      held = this.deps.views().flatMap((v, id) => (v.owner === player ? [id] : [])),
      lands = held.length ? held : (this.realms.get(player) ?? []),
      heart = layout.seats[lands[0]];
    audio?.play('player.eliminated', heart ? { pan: panOf(stage, heart) } : undefined);
    if (!heart) return;
    this.toll = { t: 0, x: heart.x, z: heart.z, lands };
    this.light.tint(playerRgb(player, 4));
    if (!stage.options.calm) stage.rig.shake(0.45);
    for (const id of lands.slice(0, 5)) {
      const b = dice.towers[id].base,
        p = b.clone().setY(b.y + dice.topOf(id) + 0.3);
      this.smoke.push({ id, player, left: 2.6 });
      this.magic.cast({ kind: 'ring', x: b.x, y: b.y, z: b.z, size: 4.5, life: 1.1, a: playerRgb(player, 4) });
      // its crown breaks
      dice.shards.shatter(p, { row: rampRow('gold'), pieces: 12, force: 1.1, size: 0.75, near: 1.5 });
      dice.shards.shatter(p, { row: playerRow(player), pieces: 8, force: 1, size: 0.8, near: 1.5 });
      sparks(stage, p, [1.5, 1.1, 0.5], 24, 4.5, { size: 3 });
    }
  }

  finale(player: number, localWon: boolean): Promise<void> {
    return this.finaleShow.begin(player, localWon);
  }

  update({ dt }: Tick): void {
    this.remember();
    this.later.update(dt);
    this.finaleShow.update(dt);
    const { light, toll } = this;
    if (toll.t < 4) {
      toll.t += dt;
      const k = Math.min(1, toll.t / 0.25) * Math.max(0, 1 - Math.max(0, toll.t - 1.7) / 1.4);
      light.ring(toll.x, toll.z, toll.t * 5.5);
      for (const id of toll.lands) light.dark[id] = k;
      if (toll.t >= 4) for (const id of toll.lands) light.dark[id] = 0;
    }
    this.fume(dt);
    light.update();
    this.magic.update(dt);
  }

  private remember(): void {
    const views = this.deps.views();
    if (views === this.seen) return;
    this.seen = views;
    const now = new Map<number, number[]>();
    views.forEach((v, id) => {
      if (v.owner >= 0) now.set(v.owner, [...(now.get(v.owner) ?? []), id]);
    });
    for (const [p, lands] of now) this.realms.set(p, lands);
  }
  /** Banners of smoke. */
  private fume(dt: number): void {
    const { stage } = this.deps.ctx;
    let n = 0;
    for (const s of this.smoke) {
      s.left -= dt;
      if (s.left <= 0) continue;
      this.smoke[n++] = s;
      const b = this.deps.dice.towers[s.id].base,
        c = playerRgb(s.player, 3),
        e = playerRgb(s.player, 1);
      if (Math.random() < dt * 60)
        stage.particles.emit({
          x: b.x + 0.9 + (Math.random() - 0.5) * 0.5,
          y: b.y + 0.2,
          z: b.z + (Math.random() - 0.5) * 0.35,
          vx: (Math.random() - 0.5) * 0.4,
          vy: 2.1 + Math.random() * 0.9,
          vz: (Math.random() - 0.5) * 0.4,
          life: 1.5 + Math.random() * 0.8,
          size: 9 + Math.floor(Math.random() * 6),
          color: c,
          fade: e,
          alpha: 0.85,
          drag: 0.35,
          wind: 0.6,
        });
      if (Math.random() < dt * 16)
        stage.particles.emit({
          x: b.x + 0.9,
          y: b.y + 0.3,
          z: b.z,
          vx: Math.random() - 0.5,
          vy: 2 + Math.random() * 2,
          vz: Math.random() - 0.5,
          life: 1.1,
          size: 2,
          color: [1.5, 0.7, 0.3],
          fade: [0.8, 0.2, 0.1],
          wind: 0.6,
        });
    }
    this.smoke.length = n;
  }
  dispose(): void {
    this.later.clear();
    this.magic.dispose();
    this.light.dispose();
  }
}
