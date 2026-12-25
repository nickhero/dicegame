import { describe, expect, it } from 'vitest';
import { cutFor, GLYPH, GLYPH_SIZE, MARGIN, paintDigits, paintStacks, Stuff } from '../../src/world/flat/tokenArt';

const cuts = [10, 40, 90].map(cutFor);
/** What the cell of `n` dice is made of, row by row. */
const cellOf = (cut: (typeof cuts)[number], n: number): number[][] => {
  const { data, cell } = paintStacks(cut);
  return Array.from({ length: cell.h }, (_, y) =>
    Array.from({ length: cell.w }, (_, x) => data[(y * cell.w * 9 + n * cell.w + x) * 2]),
  );
};
const solid = (s: number) => s !== Stuff.none && s !== Stuff.shadow;

describe('the dice of a land on the map', () => {
  it('come in three sizes with a digit that fits into the hollow of the face', () => {
    expect(cuts.map((c) => c.face)).toEqual([0, 1, 2]);
    for (const { size, face } of cuts) {
      const room = size - 2 * (face ? 2 : 1);
      expect(GLYPH_SIZE[face][0]).toBeLessThanOrEqual(room);
      expect(GLYPH_SIZE[face][1]).toBeLessThanOrEqual(room);
    }
  });
  it('make a stack that every die raises by the same step, inside its cell', () => {
    for (const cut of cuts) {
      const heights = [1, 2, 3, 4, 5, 6, 7].map((n) => {
        const rows = cellOf(cut, n);
        expect([rows[0], rows.at(-1)!].flat().every((s) => s === Stuff.none)).toBe(true);
        expect(rows.every((r) => r[0] === Stuff.none && r.at(-1) === Stuff.none)).toBe(true);
        return rows.filter((r) => r.some(solid)).length;
      });
      heights.slice(1).forEach((h, i) => expect(h - heights[i]).toBe(cut.step));
    }
  });
  it('wear gold and a crown only when they are eight', () => {
    for (const cut of cuts) {
      const gold = (n: number) => cellOf(cut, n).flat().includes(Stuff.gold);
      expect([1, 2, 3, 4, 5, 6, 7].some(gold)).toBe(false);
      expect(gold(8)).toBe(true);
      const face = MARGIN;
      expect(cellOf(cut, 8).slice(0, face).flat()).toContain(Stuff.gold);
    }
  });
  it('have eight digits in each size that nobody can take for one another', () => {
    const data = paintDigits();
    for (let row = 0; row < 3; row++) {
      const drawn = Array.from({ length: 8 }, (_, i) =>
        Array.from(
          { length: GLYPH * GLYPH },
          (_, k) =>
            data[((row * GLYPH + Math.floor(k / GLYPH)) * GLYPH * 9 + (i + 1) * GLYPH + (k % GLYPH)) * 2] ===
            Stuff.bone,
        ),
      );
      drawn.forEach((a, i) => {
        expect(a.filter(Boolean).length).toBeGreaterThan(15);
        drawn.slice(i + 1).forEach((b) => expect(a.filter((v, k) => v !== b[k]).length).toBeGreaterThan(3));
      });
    }
  });
});
