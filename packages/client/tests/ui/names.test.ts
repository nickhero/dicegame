import { describe, expect, it } from 'vitest';
import { generateMap, SeededRandom } from '@dicewars/shared';
import { landNames, LONGEST_NAME, placeName, asTyped, withNames } from '../../src/ui/names';

const map = (seed: number, lands = 42) => generateMap(lands, new SeededRandom(seed), 'square', 'rectangle').territories;

describe('land names', () => {
  it('replace the codes of the game, never what people type', () => {
    const names = ['Ash', 'Birch', 'Cliff'];
    expect(withNames('T1 took T2 and T9', names)).toBe('Birch took Cliff and T9');
    expect(withNames(`${asTyped('T1')} took T2`, names)).toBe('T1 took Cliff');
  });
  it('are the same for the same land, whatever the order of its cells', () => {
    const [land] = map(7);
    expect(placeName([...land.cells].reverse())).toBe(placeName(land.cells));
    expect(landNames(map(7))).toEqual(landNames(map(7)));
  });

  it('are unique on a map and never too long', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const names = landNames(map(seed));
      expect(new Set(names).size).toBe(names.length);
      for (const n of names) {
        expect(n.length).toBeLessThanOrEqual(LONGEST_NAME);
        expect(n).toMatch(/^[A-Z][a-z]+$/);
        expect(n).not.toMatch(/(.)\1\1/i);
      }
    }
  });

  it('differ between maps', () => {
    expect(landNames(map(1))).not.toEqual(landNames(map(2)));
  });

  it('replace the numbers in texts of the shared code', () => {
    const names = ['Eskmere', 'Pikeholt'];
    expect(withNames('fortified T1 with 2 dice from T0', names)).toBe('fortified Pikeholt with 2 dice from Eskmere');
    expect(withNames('AI Red → T99, not T1x', names)).toBe('AI Red → T99, not T1x');
  });
});
