import type { Audio } from '../../contract';
import type { Stage } from '../../core/stage';
import type { Mood } from '../moods';
import type { Sea } from '../sea/sea';
import { Gulls } from './gulls';
import type { Sailor } from './route';
import { Ships } from './ships';
import { Whales } from './whales';

export type Guest = 'ship' | 'gulls' | 'whale' | 'dolphins' | 'star';

/** What passes by now and then. Rare on purpose: each of them should be a small present. */
export class Life {
  /** False: nothing comes by itself, only what `invite` asks for. */
  own = true;
  private readonly ships: Ships;
  private readonly gulls: Gulls;
  private readonly whales: Whales;
  private nextStar = 6;
  constructor(
    private readonly stage: Stage,
    private readonly sea: Sea,
    audio: Audio | null,
    private readonly random: () => number,
  ) {
    this.ships = new Ships(stage, random);
    this.gulls = new Gulls(stage, audio, random);
    this.whales = new Whales(stage, random);
  }

  /** Lets a guest come now; ships, whales and dolphins at a place of your choice. */
  invite(guest: Guest, at?: Sailor): void {
    if (guest === 'ship') this.ships.launch(at);
    else if (guest === 'gulls') this.gulls.launch();
    else if (guest === 'star') this.fallingStar();
    else this.whales.launch(guest, this.sea, at);
  }

  /** A falling star, seen as its mirror in the night sea. */
  private fallingStar(): void {
    const { random, stage } = this,
      r = stage.rig,
      half = r.now.height / 2,
      c = Math.cos(r.now.yaw),
      s = Math.sin(r.now.yaw),
      u = (random() * 1.6 - 0.8) * half * r.aspect,
      v = -half * (0.5 + random() * 0.7),
      x = r.now.x + u * c + v * s,
      z = r.now.z - u * s + v * c,
      dir = random() < 0.5 ? 1 : -1,
      long = 5 + random() * 2;
    stage.particles.burst(70, (i) => {
      const k = i / 70,
        d = k * long;
      return {
        x: x + dir * d * c + d * 0.35 * s,
        y: 0.06,
        z: z - dir * d * s + d * 0.35 * c,
        delay: k * 0.55,
        life: 0.25 + k * 0.7,
        size: i > 62 ? 3 : k > 0.5 ? 2 : 1,
        color: [1.3, 1.35, 1.5],
        fade: [0.35, 0.5, 0.95],
      };
    });
  }

  update(m: Mood, dt: number, time: number): void {
    this.ships.update(m, dt, time, this.sea, this.own);
    this.gulls.update(dt, time, this.own && m.whitecaps < 0.5 && m.stars < 0.5);
    this.whales.update(m, dt, this.sea, this.own);
    if (this.own && m.stars > 0.8 && (this.nextStar -= dt) <= 0) {
      this.nextStar = 11 + this.random() * 16;
      this.fallingStar();
    }
  }
  dispose(): void {
    this.ships.dispose();
    this.gulls.dispose();
    this.whales.dispose();
  }
}
