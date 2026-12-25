import type { Stage } from '../core/stage';
import { rampRgb } from '../core/ramps';
import type { Frame } from './land';
import type { StoneDice } from './stonedie';
import { chance } from './model';
import { Splash } from './motion';
import type { Waters } from './waters';

const FALL = 1.55,
  EVERY = 47,
  SINK = 5;
const FOAM = rampRgb('water', 7),
  SPRAY = rampRgb('water', 5),
  HOT = [1.5, 0.9, 0.35] as const,
  SMOKE = rampRgb('basalt', 4);

/** Now and then the gods throw: a giant die falls out of the sky, strikes the sea, dives, comes up and stays for a while. */
export class SkyFall {
  private readonly rnd = chance(11);
  private t: number;
  readonly splash = new Splash();
  private x = 0;
  private z = 0;
  private turn = 0;
  private struck = false;
  private ringAt = 0;
  constructor(
    private readonly o: {
      stage: Stage;
      waters: Waters;
      frame: Frame;
      dice: StoneDice;
      index: number;
      size: number;
      /** Scene places it may strike. */ places: () => readonly { x: number; z: number }[];
      first: number;
    },
  ) {
    this.t = EVERY - o.first;
    o.dice.put(o.index, { x: 0, y: -60, z: 0, size: o.size }, { stone: 'bone', heart: 'ember', glow: 1, bare: true });
  }

  update(dt: number, time: number): void {
    const { dice, index, size, stage, waters, frame } = this.o;
    this.t += dt;
    if (this.t >= EVERY) {
      this.t -= EVERY;
      const p = this.o.places();
      ({ x: this.x, z: this.z } = p[Math.floor(this.rnd() * p.length)]);
      this.turn = this.rnd() * 6.28;
      this.struck = false;
      this.ringAt = FALL;
    }
    const { t, x, z, turn } = this;
    if (!this.turn) return;
    const at = frame.world(x, z);
    if (t < FALL) {
      const k = t / FALL,
        up = 34 * (1 - k * (0.35 + 0.65 * k)),
        sx = x + up * 0.34;
      dice.put(index, { x: sx, y: up, z, size, yaw: turn + t * 2.2, tilt: 5 - t * 3.6, roll: t * 2.9 });
      dice.light(index, 1);
      const p = frame.world(sx, z);
      stage.particles.burst(9, () => {
        const a = this.rnd() * 6.28,
          r = size * 0.45 * this.rnd();
        return {
          x: p.x + Math.cos(a) * r,
          y: up + size * 0.4 + this.rnd() * 1.5,
          z: p.z + Math.sin(a) * r,
          vx: 0,
          vy: 3,
          life: 0.5 + this.rnd() * 0.9,
          size: 2 + Math.floor(this.rnd() * 6),
          color: this.rnd() < 0.6 ? HOT : SMOKE,
          fade: SMOKE,
          drag: 1.2,
          wind: 0.4,
        };
      });
      return;
    }
    const s = t - FALL;
    if (!this.struck) {
      this.struck = true;
      this.burst(x, z, at);
      stage.rig.shake(0.34);
    }
    this.splash.show(s / 1.5, x, z, size);
    if (s < 6 && t > this.ringAt) {
      waters.ring(x, z, 5.5 + s, 2.6);
      this.ringAt = t + 0.75 + s * 0.4;
    }
    // dives, shoots up, comes to rest
    const rest = size * 0.06,
      dive = Math.exp(-s * 0.62) * Math.cos(s * 1.9 + 0.35),
      sink = Math.max(0, t - (EVERY - SINK)) / SINK,
      settle = 1 - Math.exp(-s * 0.9);
    dice.put(index, {
      x,
      y: rest - dive * size * 1.0 * (s < 0.35 ? s / 0.35 : 1) + waters.heightAt(x, z) * 3 - sink * sink * size * 1.7,
      z,
      size,
      yaw: turn + FALL * 2.2 + settle * 0.5,
      tilt: 0.32 + Math.sin(time * 0.5) * 0.03 + (1 - settle) * 0.5,
      roll: 0.2 + Math.sin(time * 0.37 + 1) * 0.03 - (1 - settle) * 0.7,
    });
    dice.light(index, Math.max(0, Math.min(1, s < 1.2 ? 1 - s : (s - 2) * 0.5)) * (1 - sink));
    if (s < 3.5 && s > 0.6)
      stage.particles.burst(2, () => {
        const a = this.rnd() * 6.28,
          r = size * 0.6;
        return {
          x: at.x + Math.cos(a) * r,
          y: 0.1,
          z: at.z + Math.sin(a) * r,
          vy: 1.5 + this.rnd() * 2,
          life: 0.7,
          size: 2,
          color: FOAM,
          fade: SPRAY,
          gravity: 6,
        };
      });
  }

  private burst(sx: number, sz: number, { x, z }: { x: number; z: number }): void {
    const { stage, size, waters } = this.o;
    waters.ring(sx, sz, 9, 2.4);
    waters.ring(sx, sz, 5, 1.6);
    stage.particles.burst(stage.options.calm ? 90 : 420, (i) => {
      const a = this.rnd() * 6.28,
        crown = i % 3 > 0,
        r = size * (crown ? 0.55 : 0.25) * (0.7 + this.rnd() * 0.5),
        out = crown ? 1.6 + this.rnd() * 3 : this.rnd() * 0.9,
        vy = crown ? 4 + this.rnd() * 6 : 9 + this.rnd() * 9;
      return {
        x: x + Math.cos(a) * r,
        y: 0.1,
        z: z + Math.sin(a) * r,
        vx: Math.cos(a) * out,
        vz: Math.sin(a) * out,
        vy,
        life: 0.9 + this.rnd() * 1.3,
        size: 3 + Math.floor(this.rnd() * 6),
        color: this.rnd() < 0.6 ? FOAM : SPRAY,
        fade: SPRAY,
        gravity: 9.5,
        drag: 0.25,
        floor: 0,
        delay: crown ? 0 : this.rnd() * 0.22,
      };
    });
  }
}
