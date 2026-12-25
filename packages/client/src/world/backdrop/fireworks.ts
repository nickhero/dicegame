import type { Stage } from '../core/stage';
import { playerRgb, rampRgb } from '../core/ramps';
import { SIGILS } from '../../ui/kit/sigils';
import type { Frame } from './land';
import { chance } from './model';

type Color = readonly [number, number, number];
const bright = (c: Color, k: number): Color => [c[0] * k, c[1] * k, c[2] * k];
interface Rocket {
  x: number;
  z: number;
  top: number;
  t: number;
  kind: number;
  color: Color;
}
interface Glow {
  x: number;
  z: number;
  t: number;
  color: Color;
}

const RISE = 0.95;
/** Size of one dot of the sign, in units. */
const SIGN = 0.46;

/** Rockets in the colours of the winner. Every few shots one writes the winner's sign into the sky. */
export class Fireworks {
  private readonly rnd = chance(21);
  private readonly rockets: Rocket[] = [];
  private readonly glows: Glow[] = [];
  private due = 0.4;
  private count = 0;
  private readonly colors: Color[];
  private readonly sign: readonly string[];

  /** `area`: scene x from..to, scene z and the heights where they burst. */
  constructor(
    private readonly o: {
      stage: Stage;
      frame: Frame;
      player: number;
      area: () => { x0: number; x1: number; z: number; low: number; high: number };
    },
  ) {
    this.colors = [
      bright(playerRgb(o.player, 5), 1.25),
      bright(playerRgb(o.player, 6), 1.3),
      bright(rampRgb('gold', 5), 1.35),
      bright(rampRgb('bone', 7), 1.25),
    ];
    this.sign = SIGILS[o.player % SIGILS.length];
  }

  update(dt: number): void {
    const { stage, frame } = this.o,
      { rnd } = this,
      calm = stage.options.calm;
    if ((this.due -= dt) <= 0) {
      const n = rnd() < 0.3 && !calm ? 2 : 1;
      for (let i = 0; i < n; i++) this.launch();
      this.due = (calm ? 2.6 : 0.45) + rnd() * 0.9;
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.t += dt;
      const k = Math.min(1, r.t / RISE),
        y = r.top * (1 - (1 - k) ** 2),
        p = frame.world(r.x + Math.sin(r.t * 9 + r.x) * 0.06, r.z);
      stage.particles.burst(2, () => ({
        x: p.x,
        y: y - rnd() * 0.3,
        z: p.z,
        vx: (rnd() - 0.5) * 0.3,
        vy: -0.8,
        vz: (rnd() - 0.5) * 0.3,
        life: 0.3 + rnd() * 0.35,
        size: 2,
        color: [1.5, 1.1, 0.5],
        fade: [0.4, 0.15, 0.15],
      }));
      if (k >= 1) {
        this.rockets.splice(i, 1);
        this.burst(r);
        this.glows.push({ ...frame.world(r.x, r.z + 5), t: 0, color: r.color });
      }
    }
    // the light of every burst lies on the sea and on the crowd
    for (let i = this.glows.length - 1; i >= 0; i--) {
      const g = this.glows[i];
      g.t += dt;
      const k = 1 - g.t / 1.3;
      if (k <= 0) {
        this.glows.splice(i, 1);
        continue;
      }
      stage.lamps.push({
        x: g.x,
        z: g.z,
        radius: 10,
        r: g.color[0],
        g: g.color[1],
        b: g.color[2],
        power: (calm ? 0.3 : 1.1) * k * k,
      });
    }
  }

  private launch(): void {
    const { x0, x1, z, low, high } = this.o.area(),
      { rnd } = this,
      kind = this.count % 5 === 2 ? 3 : Math.floor(rnd() * 3);
    this.rockets.push({
      x: x0 + (x1 - x0) * rnd(),
      z: z - rnd() * 3,
      top: low + (high - low) * rnd(),
      t: 0,
      kind,
      color: this.colors[this.count++ % this.colors.length],
    });
  }

  private burst(r: Rocket): void {
    const { stage, frame } = this.o,
      { rnd } = this,
      { particles } = stage,
      calm = stage.options.calm,
      other = this.colors[Math.floor(rnd() * this.colors.length)],
      at = frame.world(r.x, r.z);
    /** A spark that flies along the picture (`u` right, `v` up) and a little in depth, with a tail of slower ones. */
    const fly = (
      u: number,
      v: number,
      w: number,
      life: number,
      size: number,
      color: Color,
      gravity: number,
      drag: number,
      tail: number,
    ) => {
      const d = frame.world(u, w);
      for (let i = 0; i <= tail; i++) {
        const k = 1 - i * 0.075,
          dim = bright(color, 1 - i * 0.2);
        particles.emit({
          x: at.x,
          y: r.top,
          z: at.z,
          vx: d.x * k,
          vy: v * k,
          vz: d.z * k,
          life: life * (1 - i * 0.12),
          size: Math.max(1, size - i),
          color: dim,
          fade: bright(color, 0.55 - i * 0.1),
          gravity,
          drag,
        });
      }
    };
    if (!calm) particles.emit({ ...at, y: r.top, life: 0.14, size: 12, color: [1.8, 1.7, 1.4], shrink: false });
    if (r.kind === 3) {
      // drag 3 brings every spark to rest where its dot of the sign belongs
      this.sign.forEach((row, y) =>
        [...row].forEach((c, x) => {
          if (c === '#')
            for (let i = 0; i < 4; i++)
              fly(
                (x - 4 + (i % 2) * 0.5 - 0.25) * SIGN * 3,
                (4 - y + (i >> 1) * 0.5 - 0.25) * SIGN * 3,
                0,
                2.6 + rnd() * 0.5,
                5,
                i === 3 ? this.colors[3] : r.color,
                0.3,
                3,
                0,
              );
        }),
      );
      return;
    }
    const n = r.kind === 1 ? 64 : 110,
      v0 = r.kind === 2 ? 6 : 9;
    for (let i = 0; i < n; i++) {
      // evenly over a ball, so that it looks round from everywhere
      const a = i * 2.39996,
        h = 1 - ((i + 0.5) / n) * 2,
        q = Math.sqrt(1 - h * h),
        v = v0 * (0.94 + rnd() * 0.12),
        ring = (i / n) * 6.283;
      if (r.kind === 1) {
        fly(
          Math.cos(ring) * v,
          Math.sin(ring) * v * 0.4,
          Math.sin(ring) * v * 0.6,
          1.5 + rnd() * 0.3,
          4,
          r.color,
          0.9,
          2,
          2,
        );
        if (i % 2)
          fly(
            Math.cos(a) * q * v * 0.45,
            h * v * 0.45,
            Math.sin(a) * q * v * 0.45,
            1.3 + rnd() * 0.4,
            4,
            other,
            0.9,
            2,
            1,
          );
      } else if (r.kind === 2)
        fly(
          Math.cos(a) * q * v,
          h * v + 1.4,
          Math.sin(a) * q * v,
          2.4 + rnd() * 0.8,
          4,
          i % 4 ? this.colors[2] : r.color,
          2.6,
          1.3,
          4,
        );
      else
        fly(Math.cos(a) * q * v, h * v, Math.sin(a) * q * v, 1.5 + rnd() * 0.5, 4, i % 2 ? r.color : other, 1.1, 2, 3);
    }
  }
}
