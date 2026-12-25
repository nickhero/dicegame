import type { Stage } from '../core/stage';
import type { Atmosphere } from '../atmosphere/atmosphere';
import type { Shore } from '../atmosphere/sea/sea';
import type { Frame } from './land';

/** The sea as a scene sees it: everything in scene coordinates. */
export class Waters {
  constructor(
    private readonly stage: Stage,
    private readonly atmosphere: Atmosphere,
    private readonly frame: Frame,
  ) {}
  /** Open water with islets under the painted sky of the scene. */
  open(shores: readonly Shore[]): void {
    this.atmosphere.openSea(null, { shores: shores.map((s) => this.frame.shore(s)), ownSky: true });
  }
  close(): void {
    this.atmosphere.openSea(null);
  }
  heightAt(x: number, z: number): number {
    const p = this.frame.world(x, z);
    return this.atmosphere.sea.heightAt(p.x, p.z, this.stage.time);
  }
  ring(x: number, z: number, reach: number, seconds: number): void {
    const p = this.frame.world(x, z);
    this.atmosphere.sea.ring(p.x, p.z, reach, seconds);
  }
  /** The trail of a ship; `dir` 1 = it goes to the right. */
  wake(x: number, z: number, dir: number, size: number): void {
    const a = this.frame.world(x, z),
      b = this.frame.world(x + dir, z);
    this.atmosphere.sea.wakes.push({
      ...a,
      heading: Math.atan2(b.z - a.z, b.x - a.x),
      width: 0.34 * size,
      length: 3.4 * size,
      strength: 0.8,
    });
  }
}
