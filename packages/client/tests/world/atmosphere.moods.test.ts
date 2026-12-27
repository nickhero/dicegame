import { describe, expect, it } from 'vitest';
import type { MoodName } from '../../src/world/contract';
import { MOODS, blendMoods, copyMood, moodOfTurn } from '../../src/world/atmosphere/moods';

const NAMES = Object.keys(MOODS) as MoodName[];
const numbers = (v: unknown): number[] => (Array.isArray(v) ? v.flatMap(numbers) : [v as number]);

describe('moodOfTurn', () => {
  it('starts by day and is the same for everyone', () => {
    expect(moodOfTurn(1)).toBe('day');
    for (let t = 1; t < 60; t++) expect(moodOfTurn(t)).toBe(moodOfTurn(t));
  });

  it('shows every mood within a match of thirty turns, and night within ten', () => {
    const seen = (turns: number) => new Set(Array.from({ length: turns }, (_, i) => moodOfTurn(i + 1)));
    expect(seen(30)).toEqual(new Set(NAMES));
    expect(seen(10).has('night')).toBe(true);
  });

  it('keeps storms rare and goes on after the last hour', () => {
    const storms = Array.from({ length: 200 }, (_, i) => moodOfTurn(i + 1)).filter((m) => m === 'storm').length;
    expect(storms).toBeGreaterThan(10);
    expect(storms).toBeLessThan(50);
  });

  it('survives nonsense', () => {
    for (const t of [0, -5, NaN, 2.7]) expect(NAMES).toContain(moodOfTurn(t));
  });
});

describe('blendMoods', () => {
  it('begins and ends exactly at the moods', () => {
    for (const a of NAMES)
      for (const b of NAMES) {
        const out = copyMood(MOODS.day);
        blendMoods(MOODS[a], MOODS[b], 0, out);
        for (const k of ['sunPower', 'skyPower', 'lamps', 'road', 'sunHeight', 'swell'] as const)
          expect(out[k]).toBeCloseTo(MOODS[a][k], 6);
        blendMoods(MOODS[a], MOODS[b], 1, out);
        for (const k in out)
          numbers(out[k as 'sea']).forEach((v, i) => expect(v).toBeCloseTo(numbers(MOODS[b][k as 'sea'])[i], 6));
      }
  });

  it('writes into the given object and leaves the moods alone', () => {
    const before = JSON.stringify(MOODS),
      out = copyMood(MOODS.day),
      { sea } = out;
    expect(blendMoods(MOODS.day, MOODS.night, 0.5, out)).toBe(out);
    expect(out.sea).toBe(sea);
    expect(JSON.stringify(MOODS)).toBe(before);
  });

  it('lets one light set before the next rises, so shadows never spin', () => {
    const out = copyMood(MOODS.dusk);
    let yaw = out.sunYaw,
      power = out.sunPower;
    for (let t = 0; t <= 1; t += 0.01) {
      blendMoods(MOODS.dusk, MOODS.night, t, out);
      const jump = Math.abs(((out.sunYaw - yaw + 540) % 360) - 180);
      if (jump > 10) expect(Math.min(power, out.sunPower)).toBeLessThan(0.02);
      yaw = out.sunYaw;
      power = out.sunPower;
      expect(out.sunHeight).toBeGreaterThan(5);
    }
  });

  it('never leaves the picture without light', () => {
    const out = copyMood(MOODS.day);
    for (const a of NAMES)
      for (const b of NAMES)
        for (let t = 0; t <= 1; t += 0.05) {
          blendMoods(MOODS[a], MOODS[b], t, out);
          expect(out.sunPower + out.skyPower).toBeGreaterThan(0.33);
        }
  });
});

describe('MOODS', () => {
  it('have eight steps of water, each brighter than the one before', () => {
    for (const name of NAMES) {
      const light = MOODS[name].sea.map(([r, g, b]) => r * 0.3 + g * 0.55 + b * 0.15);
      expect(light).toHaveLength(8);
      for (let i = 1; i < 8; i++) expect(light[i]).toBeGreaterThan(light[i - 1]);
    }
  });
});
