import { playerRgb, rampRgb } from '../core/ramps';
import type { Stage } from '../core/stage';

const LAVA = { r: 1, g: 0.36, b: 0.1 };
const SPARK = rampRgb('ember', 5),
  SPARK_END = rampRgb('ember', 2);

interface Dot {
  x: number;
  y: number;
  z: number;
  d: number;
}
interface Run {
  id: number;
  owner: number;
  dots: Dot[];
  next: number;
}

/** A conquest running over a land: embers and the colour of the new ruler fly up along its front. */
export class Conquest {
  private readonly running: Run[] = [];
  constructor(
    private readonly stage: Stage,
    private readonly front: (id: number) => { x: number; z: number; reach: number } | null,
    private readonly ground: (id: number, n: number) => { x: number; y: number; z: number }[],
  ) {}

  begin(id: number, owner: number): void {
    const f = this.front(id);
    if (!f) return;
    const at = this.running.findIndex((r) => r.id === id);
    if (at >= 0) this.running.splice(at, 1);
    const dots = this.ground(id, this.stage.options.calm ? 20 : 70)
      .map((p) => ({ ...p, d: Math.hypot(p.x - f.x, p.z - f.z) }))
      .sort((a, b) => a.d - b.d);
    this.running.push({ id, owner, dots, next: 0 });
  }

  update(): void {
    const { particles, lamps } = this.stage;
    for (let i = this.running.length - 1; i >= 0; i--) {
      const r = this.running[i],
        reach = this.front(r.id)?.reach ?? 99,
        own = playerRgb(r.owner, 6),
        deep = playerRgb(r.owner, 4);
      for (; r.next < r.dots.length && r.dots[r.next].d < reach; r.next++) {
        const p = r.dots[r.next],
          fire = r.next % 2 === 0;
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
          life: 0.7 + Math.random() * 0.7,
          size: fire ? 2 : 3,
          color: fire ? SPARK : own,
          fade: fire ? SPARK_END : deep,
        });
      }
      const at = r.dots[Math.min(r.next, r.dots.length - 1)];
      if (r.next < r.dots.length) lamps.push({ x: at.x, z: at.z, radius: 1.2, ...LAVA, power: 0.8 });
      else this.running.splice(i, 1);
    }
  }
}
