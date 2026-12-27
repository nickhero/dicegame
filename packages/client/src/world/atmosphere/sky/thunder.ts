import type { Audio } from '../../contract';
import { G } from '../../core/globals';
import type { Stage } from '../../core/stage';
import type { Sea } from '../sea/sea';
import { Bolt } from './lines';

/** Lightning far out over the sea: the bolt, its light on water and land, and the thunder some time later. */
export class Thunder {
  private readonly bolt: Bolt;
  private wait = 4;
  private age = 9;
  private echo = false;
  private at = { x: 0, z: 0 };
  constructor(
    private readonly stage: Stage,
    private readonly audio: Audio | null,
    private readonly random: () => number,
  ) {
    this.bolt = new Bolt(stage);
  }

  /** A stroke at once, wherever the rim of the picture is. With reduced motion only the thunder is heard. */
  strike(): void {
    const { stage, random } = this,
      r = stage.rig,
      half = r.now.height / 2,
      side = random() < 0.5 ? -1 : 1,
      u = side * half * r.aspect * (0.45 + 0.45 * random()),
      v = (half * (0.45 + 0.4 * random())) / Math.sin(r.now.pitch),
      c = Math.cos(r.now.yaw),
      s = Math.sin(r.now.yaw);
    this.at.x = r.now.x + u * c - v * s;
    this.at.z = r.now.z - u * s - v * c;
    this.audio?.play('thunder', {
      pan: side * 0.6,
      delay: 0.5 + random() * 1.6,
      gain: 0.55 + random() * 0.45,
      pitch: 0.9 + random() * 0.2,
    });
    if (stage.options.calm) return;
    this.bolt.strike(this.at.x, this.at.z, random);
    this.age = 0;
    this.echo = false;
    G.uFlash.value = Math.max(G.uFlash.value, 0.5);
  }

  update(dt: number, storm: number, sea: Sea): void {
    if (storm > 0.7 && (this.wait -= dt) <= 0) {
      this.wait = 6 + this.random() * 13;
      this.strike();
    }
    this.age += dt;
    if (!this.echo && this.age > 0.15 && this.age < 1) {
      this.echo = true;
      G.uFlash.value = Math.max(G.uFlash.value, 0.32);
    }
    this.bolt.update(dt);
    sea.bolt(this.at.x, this.at.z, this.age < 0.6 ? Math.max(0, 1 - this.age / 0.6) : 0);
  }
  dispose(): void {
    this.bolt.dispose();
  }
}
