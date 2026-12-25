import { TEXELS, type WorldLayout } from '../core/layout';
import { tileMask } from '../flat/tileShape';
import { chance } from '../dice/slots';
import { lerp, smooth } from './random';

/** Samples of the height map per unit. */
export const GRID = 8;
const DEEP = -0.7;
/** The low ground that lies between the lands. */
const LOW = 0.1;
/** How high a land stands: one of these. */
const LEVELS = [0.38, 0.44, 0.5];

/**
 * The shape of the land, made once per board: every territory is a table of its own, as wide as its tile on the map, and
 * between them runs low ground.
 */
export class Land {
  /** The tiles: above 127 stands a table. */
  readonly mask: Uint8Array;
  /** Height of every table. */
  readonly levels: Float32Array;
  readonly cols: number;
  readonly rows: number;
  readonly heights: Float32Array;

  constructor(readonly layout: WorldLayout) {
    const { width, depth, cols, ids, coast, count } = layout,
      q = TEXELS / GRID;
    this.mask = tileMask(layout);
    this.levels = Float32Array.from({ length: count }, (_, id) => LEVELS[Math.floor(chance(id, layout.seed) * 3)]);
    this.cols = width * GRID + 1;
    this.rows = depth * GRID + 1;
    this.heights = new Float32Array(this.cols * this.rows).fill(DEEP);
    for (let j = 1; j < this.rows - 1; j++)
      for (let i = 1; i < this.cols - 1; i++) {
        const k = j * q * cols + i * q;
        if (coast[k] < -2) continue;
        // a corner lies between four texels
        let tile = 0,
          shore = 0,
          level = 0;
        for (const t of [k, k - 1, k - cols, k - cols - 1]) {
          tile += this.mask[t] / 1020;
          shore += coast[t] / 4;
          level = Math.max(level, ids[t] < 0 ? 0 : this.levels[ids[t]]);
        }
        const bank = shore > 0 ? LOW : Math.max(DEEP, LOW + shore * 0.7);
        this.heights[j * this.cols + i] = lerp(bank, level, smooth(0.36, 0.62, tile));
      }
  }

  heightAt = (x: number, z: number): number => {
    const u = (x + this.layout.width / 2) * GRID,
      v = (z + this.layout.depth / 2) * GRID;
    if (u < 0 || v < 0 || u >= this.cols - 1 || v >= this.rows - 1) return DEEP;
    const i = u | 0,
      j = v | 0,
      k = j * this.cols + i,
      { heights: h, cols } = this;
    return lerp(lerp(h[k], h[k + 1], u - i), lerp(h[k + cols], h[k + cols + 1], u - i), v - j);
  };
}

const made = new WeakMap<WorldLayout, Land>();
/** The land of a layout; asking again gives the same one. */
export function landOf(layout: WorldLayout): Land {
  let land = made.get(layout);
  if (!land) made.set(layout, (land = new Land(layout)));
  return land;
}
