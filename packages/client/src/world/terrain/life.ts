import type { TerritoryView, Tick } from '../contract';
import { G } from '../core/globals';
import { playerRgb, rampRgb } from '../core/ramps';
import type { Stage } from '../core/stage';
import { CRATER } from './models';
import type { Land } from './land';
import type { Plan } from './plan';
import type { Thing } from './planner';
import type { Village } from './things';

const WARM = { r: 1, g: 0.62, b: 0.26 };
const LAVA = { r: 1, g: 0.36, b: 0.1 };
const SMOKE = rampRgb('cloud', 3),
  SMOKE_END = rampRgb('cloud', 5),
  SOOT = rampRgb('basalt', 3),
  SOOT_END = rampRgb('basalt', 5),
  SPARK = rampRgb('ember', 5),
  SPARK_END = rampRgb('ember', 2);
const MIST = rampRgb('cloud', 6),
  MIST_END = rampRgb('water', 6);
const HOMES = new Set(['keep', 'chapel', 'lodge', 'forge', 'stiltHut', 'pagoda', 'windmill', 'watchtower', 'camp']);
/** Puffs of chimney smoke per second on the whole map. */
const PUFFS = 5;

/** Light in the windows, smoke over the roofs, fire in the mountains. */
export class Life {
  private readonly homes: Thing[];
  private readonly craters: Thing[];
  private puff = 0;
  private spit = 0;
  private spray = 0;
  private readonly falls: { x: number; z: number; top: number; territory: number; hot: boolean }[];
  private views: readonly TerritoryView[] = [];

  constructor(
    private readonly stage: Stage,
    private readonly plan: Plan,
    private readonly village: Village,
    land: Land,
  ) {
    this.falls = land.streams
      .map(({ points, territory }) => {
        const edge = points.find((p) => land.heightAt(p.x, p.z) < 0.12) ?? points[points.length - 1],
          before = points[Math.max(0, points.indexOf(edge) - 4)];
        return {
          ...edge,
          top: land.heightAt(before.x, before.z),
          territory,
          hot: land.biomes[territory] === 'volcano',
        };
      })
      .filter((f) => f.top > 0.2);
    this.homes = plan.things.filter((t) => HOMES.has(t.kind));
    this.craters = plan.things.filter((t) => t.kind === 'volcano');
  }
  sync(views: readonly TerritoryView[]): void {
    this.views = views;
  }
  private seen(id: number): boolean {
    return this.views[id]?.visible ?? false;
  }

  update({ dt, time }: Tick): void {
    const { lamps, particles } = this.stage,
      night = G.uNight.value;
    if (night > 0.05) {
      for (const h of this.homes)
        if (this.seen(h.territory)) {
          const f = 0.92 + 0.08 * Math.sin(time * 5 + h.seed * 40),
            s = Math.sin(h.yaw),
            c = Math.cos(h.yaw);
          lamps.push({ x: h.x + s * 0.35, z: h.z + c * 0.35, radius: 1.7, ...WARM, power: 0.95 * night * f });
        }
      for (const h of this.plan.harbours)
        if (this.seen(h.territory))
          lamps.push({
            x: h.x + Math.sin(h.yaw) * 1.15,
            z: h.z + Math.cos(h.yaw) * 1.15,
            radius: 1.3,
            ...WARM,
            power: 0.9 * night,
          });
    }
    for (const v of this.craters)
      if (this.seen(v.territory))
        lamps.push({
          x: v.x + 0.1,
          z: v.z + 0.45 * v.scale,
          radius: 1.3,
          ...LAVA,
          power: (0.3 + night * 0.5) * (0.9 + 0.1 * Math.sin(time * 2.3 + v.seed * 9)),
        });

    for (this.puff += dt * PUFFS; this.puff > 1; this.puff--) {
      const all = this.village.standing();
      if (!all.length) break;
      const h = all[Math.floor(Math.random() * all.length)];
      if (h.variant !== 0) continue;
      const c = Math.cos(h.yaw),
        s = Math.sin(h.yaw),
        x = h.x + (0.12 * c - 0.05 * s) * h.scale,
        z = h.z + (-0.05 * c - 0.12 * s) * h.scale;
      for (let i = 0; i < 3; i++)
        particles.emit({
          x,
          y: h.y + 0.5 * h.scale,
          z,
          vy: 0.22 + i * 0.03,
          vx: 0.02 * i,
          life: 2.6 + i * 0.3,
          size: 3,
          shrink: false,
          color: SMOKE,
          fade: SMOKE_END,
          alpha: 0.5,
          wind: 0.05,
          delay: i * 0.22,
        });
    }
    for (this.spray += dt * 7 * this.falls.length; this.spray > 1; this.spray--) {
      const f = this.falls[Math.floor(Math.random() * this.falls.length)];
      if (!this.seen(f.territory)) continue;
      const x = f.x + (Math.random() - 0.5) * 0.28,
        z = f.z + (Math.random() - 0.5) * 0.28;
      if (f.hot)
        particles.emit({
          x,
          y: 0.1,
          z,
          vy: 0.5 + Math.random() * 0.3,
          life: 2.2,
          size: 5,
          shrink: false,
          color: MIST,
          fade: SMOKE_END,
          alpha: 0.5,
          wind: 0.08,
        });
      else
        particles.emit({
          x,
          y: 0.05,
          z,
          vx: (Math.random() - 0.5) * 0.4,
          vz: (Math.random() - 0.5) * 0.4,
          vy: 0.35 + Math.random() * 0.3,
          gravity: 1.1,
          life: 0.7,
          size: 2,
          color: MIST,
          fade: MIST_END,
          alpha: 0.8,
        });
    }
    for (const f of this.falls)
      if (f.hot && this.seen(f.territory))
        lamps.push({ x: f.x, z: f.z, radius: 1.1, ...LAVA, power: 0.3 + night * 0.5 });
    for (this.spit += dt * 6 * this.craters.length; this.spit > 1; this.spit--) {
      const v = this.craters[Math.floor(Math.random() * this.craters.length)];
      if (!this.seen(v.territory)) continue;
      const y = v.y + CRATER.y * v.scale,
        a = Math.random() * 6.283,
        r = Math.random() * CRATER.r * v.scale * 0.7;
      if (Math.random() < 0.6)
        particles.emit({
          x: v.x + Math.cos(a) * r,
          y,
          z: v.z + Math.sin(a) * r,
          vy: 0.4 + Math.random() * 0.2,
          vx: (Math.random() - 0.5) * 0.1,
          life: 2.4,
          size: 4,
          shrink: false,
          color: SOOT,
          fade: SOOT_END,
          alpha: 0.55,
          wind: 0.06,
        });
      else
        particles.emit({
          x: v.x,
          y,
          z: v.z,
          vx: Math.cos(a) * 0.5,
          vz: Math.sin(a) * 0.5,
          vy: 1.3 + Math.random(),
          gravity: 3.2,
          life: 0.9,
          size: 2,
          color: SPARK,
          fade: SPARK_END,
        });
    }
  }
}

/** A conquest running over a land: fire along its front, dust behind it, a burst when the new banner is up. */
export class Conquest {
  private readonly running: {
    id: number;
    owner: number;
    dots: { x: number; y: number; z: number; d: number }[];
    next: number;
    reach: number;
    x: number;
    z: number;
  }[] = [];
  constructor(
    private readonly stage: Stage,
    private readonly plan: Plan,
    private readonly front: (id: number) => { x: number; z: number; reach: number } | null,
    private readonly ground: (id: number, n: number) => { x: number; y: number; z: number }[],
  ) {}

  begin(id: number, owner: number): void {
    const f = this.front(id);
    if (!f) return;
    const at = this.running.findIndex((r) => r.id === id);
    if (at >= 0) this.running.splice(at, 1);
    const dots = this.ground(id, 170)
      .map((p) => ({ ...p, d: Math.hypot(p.x - f.x, p.z - f.z) }))
      .sort((a, b) => a.d - b.d);
    this.running.push({ id, owner, dots, next: 0, reach: 0, x: f.x, z: f.z });
  }

  update(): void {
    const { particles, lamps, options } = this.stage;
    for (let i = this.running.length - 1; i >= 0; i--) {
      const r = this.running[i],
        f = this.front(r.id),
        reach = f?.reach ?? 99,
        far = r.dots[r.dots.length - 1]?.d ?? 0;
      for (; r.next < r.dots.length && r.dots[r.next].d < reach; r.next++) {
        const p = r.dots[r.next],
          k = r.next % 5;
        if (k < 3)
          particles.emit({
            x: p.x,
            y: p.y + 0.06,
            z: p.z,
            vx: (Math.random() - 0.5) * 0.5,
            vz: (Math.random() - 0.5) * 0.5,
            vy: 0.9 + Math.random() * 1.1,
            gravity: 0.5,
            drag: 1.1,
            wind: 0.35,
            life: 0.8 + Math.random() * 0.9,
            size: 2 + (k === 0 ? 1 : 0),
            color: SPARK,
            fade: SPARK_END,
          });
        else if (!options.calm)
          particles.emit({
            x: p.x,
            y: p.y + 0.05,
            z: p.z,
            vx: (p.x - r.x) * 0.35,
            vz: (p.z - r.z) * 0.35,
            vy: 0.35,
            drag: 1.6,
            wind: 0.15,
            life: 1.2,
            size: 5,
            shrink: false,
            color: SOOT,
            fade: SOOT_END,
            alpha: 0.45,
          });
      }
      for (let q = 0; q < 6 && reach < far + 0.3; q++) {
        const p = r.dots[Math.min(r.dots.length - 1, Math.max(0, r.next - q * 7))];
        if (p) lamps.push({ x: p.x, z: p.z, radius: 1, ...LAVA, power: 0.8 });
      }
      if (f && reach < 7) continue;
      const s = this.plan.standards.find((b) => b.territory === r.id),
        c = playerRgb(r.owner, 6),
        e = playerRgb(r.owner, 4);
      if (s)
        particles.burst(options.calm ? 8 : 26, () => {
          const a = Math.random() * 6.283,
            v = 0.6 + Math.random() * 0.9;
          return {
            x: s.x,
            y: s.y + 1.2,
            z: s.z,
            vx: Math.cos(a) * v,
            vz: Math.sin(a) * v,
            vy: 0.6 + Math.random() * 1.4,
            gravity: 2.6,
            drag: 0.8,
            life: 0.7 + Math.random() * 0.5,
            size: 3,
            color: c,
            fade: e,
          };
        });
      this.running.splice(i, 1);
    }
  }
}
