import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { BattleAnimationData } from '../../src/controllers/GameController';
import { ranks, rowsOf, CELL } from '../../src/world/battle/ranks';
import { Schedule } from '../../src/world/battle/schedule';
import { beats, bonusOf, timing } from '../../src/world/battle/script';
import { painted, sample, tumble, type Throw } from '../../src/world/battle/tumble';
import { FACE, valueTowards } from '../../src/world/dice/faces';
import { DIE } from '../../src/world/dice/slots';

const data = (a: number[], d: number[], extra: Partial<BattleAnimationData> = {}): BattleAnimationData => {
  const s = (x: number[]) => x.reduce((p, q) => p + q, 0),
    at = s(a),
    dt = s(d);
  return {
    attackerId: 0,
    defenderId: 1,
    attackerDice: a,
    defenderDice: d,
    attackerTotal: at,
    defenderTotal: dt,
    attackerWon: at > dt,
    conquered: at > dt,
    ...extra,
  };
};
const throws = (n: number): Throw[] =>
  Array.from({ length: n }, (_, i) => ({
    from: { p: new THREE.Vector3(i % 2 ? -2 : 2, 1 + (i % 4) * DIE, (i % 5) * 0.4), q: new THREE.Quaternion() },
    delay: (i % 8) * 0.02,
    x: i % 2 ? -0.8 : 0.8,
    z: ((i % 5) - 2) * 0.6,
    flight: 0.42,
  }));
const ground = { heightAt: () => 0.5, x: 0, z: 0, radius: 2.3 };

describe('thrown dice', () => {
  it('end flat on the ground with the rolled value on top, for every value and many throws', () => {
    const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion() },
      up = new THREE.Vector3(0, 1, 0);
    for (let seed = 1; seed <= 12; seed++)
      for (const seconds of [0.56, 0.96]) {
        const fall = tumble(throws(18), seconds, ground, seed);
        expect(fall.tracks).toHaveLength(18);
        fall.tracks.forEach((t, i) => {
          const value = 1 + ((i + seed) % 6);
          sample(t, seconds, painted(t, value), pose);
          expect(valueTowards(pose.q)).toBe(value);
          expect(FACE[value].clone().applyQuaternion(pose.q).dot(up)).toBeGreaterThan(0.99);
          expect(pose.p.y).toBeCloseTo(0.5 + DIE / 2, 1);
          expect(Math.hypot(pose.p.x, pose.p.z)).toBeLessThan(4.2);
        });
      }
  });
  it('do not move before they are thrown, and are heard when they hit', () => {
    const list = throws(4);
    list[3].delay = 0.3;
    const fall = tumble(list, 1, ground, 5),
      p = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    sample(fall.tracks[3], 0.25, new THREE.Quaternion(), p);
    expect(p.p.distanceTo(list[3].from.p)).toBeLessThan(0.01);
    expect(fall.hits.length).toBeGreaterThan(3);
    for (const h of fall.hits) {
      expect(h.force).toBeGreaterThan(0);
      expect(h.force).toBeLessThanOrEqual(1);
      expect(h.t).toBeGreaterThan(0.2);
    }
  });
  it('are the same for the same seed', () => {
    const a = tumble(throws(6), 0.9, ground, 9),
      b = tumble(throws(6), 0.9, ground, 9);
    expect(a.tracks[2].data).toEqual(b.tracks[2].data);
  });
});

describe('ranks', () => {
  it('splits dice into even rows', () => {
    expect([1, 3, 4, 5, 8, 10].map(rowsOf)).toEqual([[1], [3], [2, 2], [3, 2], [4, 4], [5, 5]]);
  });
  it('keeps every die apart from every other, from every direction', () => {
    for (let k = 0; k < 16; k++)
      for (const [a, d] of [
        [1, 1],
        [10, 8],
        [2, 8],
        [7, 3],
      ]) {
        const w = (k / 16) * Math.PI * 2,
          r = ranks(a, d, Math.cos(w), Math.sin(w)),
          all = [...r.attacker, ...r.defender];
        expect(r.attacker).toHaveLength(a);
        expect(r.defender).toHaveLength(d);
        all.forEach((p, i) =>
          all.forEach((q, j) => {
            if (i < j) expect(Math.max(Math.abs(p.u - q.u), Math.abs(p.v - q.v))).toBeGreaterThan(CELL - 1e-6);
          }),
        );
        expect((r.to.u - r.from.u) * Math.cos(w) + (r.to.v - r.from.v) * Math.sin(w)).toBeGreaterThan(0);
      }
  });
});

describe('what the interface hears', () => {
  const run = (d: BattleAnimationData, show = true) =>
    beats(d, timing(d.attackerDice.length, d.defenderDice.length, show, bonusOf(d.defenderTotal, d.defenderDice) > 0));
  it('counts every die with the running sum, then the verdict, then the end', () => {
    const list = run(data([3, 5, 6], [2, 4])).map((b) => b.beat);
    expect(list[0].type).toBe('start');
    expect(list.slice(-2).map((b) => b.type)).toEqual(['verdict', 'end']);
    expect(list.filter((b) => b.type === 'die')).toEqual([
      { type: 'die', side: 'attacker', value: 3, sum: 3 },
      { type: 'die', side: 'attacker', value: 5, sum: 8 },
      { type: 'die', side: 'attacker', value: 6, sum: 14 },
      { type: 'die', side: 'defender', value: 2, sum: 2 },
      { type: 'die', side: 'defender', value: 4, sum: 6 },
    ]);
  });
  it('adds the shield after the dice of the defender and before the verdict', () => {
    const list = run(data([6, 6], [6, 4], { defenderTotal: 13, attackerWon: false, conquered: false })),
      i = list.findIndex((b) => b.beat.type === 'bonus');
    expect(list[i].beat).toEqual({ type: 'bonus', side: 'defender', amount: 3, total: 13 });
    expect(list[i].at).toBeGreaterThan(list[i - 1].at);
    expect(list[i + 1].beat).toEqual({ type: 'verdict', won: false });
  });
  it('has no bonus for the extra dice of a charge: they are dice', () => {
    expect(run(data(Array(10).fill(4), [1])).some((b) => b.beat.type === 'bonus')).toBe(false);
    expect(bonusOf(5, [6])).toBe(0);
  });
  it('stays in order and in time for every size of fight', () => {
    for (let a = 1; a <= 10; a++)
      for (let d = 1; d <= 8; d++)
        for (const show of [true, false]) {
          const t = timing(a, d, show, false),
            list = run(data(Array(a).fill(6), Array(d).fill(1)), show);
          list.reduce((x, y) => {
            expect(y.at).toBeGreaterThanOrEqual(x);
            return y.at;
          }, 0);
          expect(t.leap).toBeLessThan(t.settled);
          expect(t.verdict).toBeLessThan(t.march);
          expect(t.march).toBeLessThan(t.end);
          expect(t.end).toBeLessThan(show ? 3.6 : 1.3);
        }
  });
});

describe('promises in world time', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  it('resolve with the clock of the world', async () => {
    const s = new Schedule(),
      done = vi.fn();
    void s.wait(1).then(done);
    s.update(0.6);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    s.update(0.6);
    await Promise.resolve();
    expect(done).toHaveBeenCalledOnce();
  });
  it('resolve without any pictures, a little later', async () => {
    const s = new Schedule(),
      done = vi.fn();
    void s.wait(1).then(done);
    await vi.advanceTimersByTimeAsync(2600);
    expect(done).toHaveBeenCalledOnce();
  });
  it('resolve when everything is cleared away', async () => {
    const s = new Schedule(),
      done = vi.fn(),
      never = vi.fn();
    void s.wait(9).then(done);
    s.after(1, never);
    s.clear();
    await Promise.resolve();
    s.update(2);
    expect(done).toHaveBeenCalledOnce();
    expect(never).not.toHaveBeenCalled();
  });
});
