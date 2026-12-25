import { describe, expect, it } from 'vitest';
import { TurnClock } from '../../src/ui/screens/game/clock';
import { oddsOf } from '../../src/ui/screens/game/odds';
import {
  afterBattle,
  fallen,
  gains,
  pactChanges,
  snapshot,
  visibleFor,
  weakLands,
} from '../../src/ui/screens/game/picture';
import { tensionOf } from '../../src/ui/screens/game/tension';
import { fight, world } from './gameHelpers';

describe('odds', () => {
  it('puts chance, word and colour together', () => {
    const s = world([
        [0, 8, 1],
        [1, 1, 2],
        [0, 2, 3],
        [1, 8],
      ]),
      sure = oddsOf(s, 0, 1),
      mad = oddsOf(s, 2, 3);
    expect(sure.percent).toBeGreaterThan(95);
    expect(sure).toMatchObject({
      tone: 'good',
      word: 'Almost certain',
      attacker: { dice: 8, extra: 0 },
      defender: { dice: 1, bonus: 0 },
    });
    expect(mad.percent).toBeLessThan(5);
    expect(mad).toMatchObject({ tone: 'bad', word: 'Reckless' });
  });
  it('counts Charge and Shield', () => {
    const s = world([
        [0, 3, 1],
        [1, 3],
      ]),
      plain = oddsOf(s, 0, 1).percent;
    s.territories[0].powerUp = 'charge';
    const charged = oddsOf(s, 0, 1);
    s.territories[0].powerUp = undefined;
    s.territories[1].powerUp = 'shield';
    const shielded = oddsOf(s, 0, 1);
    expect(charged.percent).toBeGreaterThan(plain);
    expect(charged.attacker.extra).toBe(2);
    expect(shielded.percent).toBeLessThan(plain);
    expect(shielded.defender.bonus).toBe(3);
  });
});

describe('picture of the board', () => {
  it('is a copy that no controller can change', () => {
    const s = world([
        [0, 4, 1],
        [1, 2],
      ]),
      p = snapshot(s);
    s.territories[0].dice = 1;
    s.players[1].isAlive = false;
    expect(p.territories[0].dice).toBe(4);
    expect(p.players[1].isAlive).toBe(true);
  });
  it('foresees what a fight does', () => {
    const s = world([
      [0, 4, 1],
      [1, 2],
    ]);
    s.territories[0].powerUp = 'charge';
    s.territories[1].powerUp = 'shield';
    const won = afterBattle(s, fight(0, 1, true, [0, 1])),
      lost = afterBattle(s, fight(0, 1, false, [0, 1]));
    expect(won.territories.map((t) => [t.owner, t.dice, t.powerUp])).toEqual([
      [0, 1, undefined],
      [0, 3, undefined],
    ]);
    expect(lost.territories.map((t) => [t.owner, t.dice])).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });
  it('leaves land in the fog alone and ends a pact that was betrayed', () => {
    const s = world(
        [
          [-1, 0, 1],
          [1, 2],
        ],
        { players: 2, pacts: [[0, 1]] },
      ),
      next = afterBattle(s, fight(0, 1, true, [0, 1]));
    expect(next.territories[0]).toMatchObject({ owner: -1, dice: 0 });
    expect(next.allianceState!.alliances).toEqual([]);
    expect(pactChanges(s, next).ended).toHaveLength(1);
  });
  it('finds new dice, the fallen and weak borders', () => {
    const a = world([
        [0, 1, 1],
        [1, 2, 2],
        [0, 1, 3],
        [0, 1],
      ]),
      b = snapshot(a);
    b.territories[0].dice = 3;
    b.territories[1].dice = 4;
    b.players[1].isAlive = false;
    expect([...gains(a, b, 0)]).toEqual([[0, 2]]);
    expect(fallen(a, b)).toEqual([1]);
    expect(weakLands(a, 0)).toEqual([0, 2]);
  });
  it('sees own land and its neighbours in the fog, and everything once out of the match', () => {
    const s = world([
      [0, 1, 1],
      [1, 2, 2],
      [1, 1],
    ]);
    expect([...visibleFor(s, 0, true)!].sort()).toEqual([0, 1]);
    expect(visibleFor(s, 0, false)).toBeUndefined();
    expect(visibleFor(s, undefined, true)).toBeUndefined();
    s.players[0].isAlive = false;
    expect(visibleFor(s, 0, true)).toBeUndefined();
  });
});

describe('tension', () => {
  it('is low when all are equal and rises towards the end', () => {
    const even = world([
        [0, 2, 1],
        [1, 2, 2],
        [0, 2, 3],
        [1, 2],
      ]),
      late = world([
        [0, 2, 1],
        [0, 2, 2],
        [0, 2, 3],
        [1, 2],
      ]);
    expect(tensionOf(even, undefined)).toBe(0);
    expect(tensionOf(late, undefined)).toBeGreaterThan(0.4);
    expect(tensionOf(late, 1)).toBeLessThanOrEqual(1);
  });
  it('feels the danger of the own lands', () => {
    const s = world([
      [0, 1, 1],
      [1, 8, 2],
      [0, 1, 3],
      [1, 8],
    ]);
    expect(tensionOf(s, 0)).toBeGreaterThan(tensionOf(s, 1));
  });
});

describe('clock', () => {
  it('counts on between two words of the server', () => {
    let now = 0;
    const c = new TurnClock(() => now);
    expect(c.left()).toBeNull();
    c.set(30);
    now = 1200;
    expect(c.left()).toBe(29);
    now = 40000;
    expect(c.left()).toBe(0);
    c.set(null);
    expect(c.left()).toBeNull();
  });
});
