import { describe, expect, it } from 'vitest';
import { generateMap, SeededRandom } from '@dicewars/shared';
import { firstLand, landTowards, landWords, type Direction } from '../../src/ui/screens/game/pointer';
import { WorldLayout } from '../../src/world/core/layout';
import { tileSeats } from '../../src/world/flat/tileShape';
import { world } from './gameHelpers';

const DIRECTIONS: Direction[] = ['left', 'right', 'up', 'down'];

describe('arrow keys on the board', () => {
  it('goes to the land that lies in that direction, not merely to the nearest', () => {
    const at = [
        { x: 0, y: 0 },
        { x: 100, y: 10 },
        { x: 30, y: 60 },
        { x: -80, y: 0 },
      ],
      go = (d: Direction) => landTowards(d, 0, [0, 1, 2, 3], (id) => at[id]);
    expect(DIRECTIONS.map(go)).toEqual([3, 1, 0, 2]);
  });
  it.each(['rectangle', 'diamond', 'ring', 'islands', 'continent'] as const)(
    'reaches every land of a %s from every other',
    (shape) => {
      for (const seed of [1, 7, 42]) {
        const { territories } = generateMap(42, new SeededRandom(seed), 'square', shape),
          seats = new WorldLayout(territories, 1, tileSeats).seats,
          ids = territories.map((t) => t.id),
          pos = (id: number) => ({ x: seats[id].x, y: seats[id].z });
        const next = ids.map((id) => DIRECTIONS.map((d) => landTowards(d, id, ids, pos)));
        for (const start of [0, ids.length - 1]) {
          const seen = new Set([start]),
            open = [start];
          while (open.length)
            for (const n of next[open.pop()!])
              if (!seen.has(n)) {
                seen.add(n);
                open.push(n);
              }
          expect(seen.size, `${shape} ${seed} from ${start}`).toBe(ids.length);
        }
      }
    },
  );
  it('begins at the strongest land that can attack', () => {
    const s = world([
      [0, 4, 1],
      [1, 2, 0, 2],
      [0, 6, 1],
    ]);
    expect(firstLand(s, 0, [0])).toBe(0);
    expect(firstLand(s, 0, [])).toBe(2);
    expect(firstLand(s, undefined, [])).toBe(0);
  });
  it('tells nothing about a land in the fog but its name', () => {
    const s = world([
        [0, 1, 1],
        [1, 2, 0],
      ]),
      o = { state: s, name: 'Hazelmouth', player: 0 };
    expect(landWords({ ...o, id: 0, visible: true })).toBe('Hazelmouth, your land, 1 die');
    expect(landWords({ ...o, id: 1, visible: false })).toBe('Hazelmouth, hidden in the fog');
  });
});
