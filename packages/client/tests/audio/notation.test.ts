import { describe, expect, it } from 'vitest';
import { chord, chords, drums, figure, ladder, melody, voicing, type Key } from '../../src/audio/music/notation';

const D: Key = { root: 62, mode: 'dorian' };

describe('notation', () => {
  it('reads steps, octaves, lengths and rests', () => {
    expect(() => melody('1:0', D, 8)).toThrow(/no length/);
    expect(melody("1:3 5, 1':2 | -:4 3:2 #7,:0.5 1:1.5", D, 8).map((n) => n.midi)).toEqual([62, 57, 74, 65, 61, 62]);
  });
  it('keeps the length of the note before and places notes in time', () => {
    expect(melody('1:2 2 3 -', D, 8)).toEqual([
      { at: 0, long: 2, midi: 62 },
      { at: 2, long: 2, midi: 64 },
      { at: 4, long: 2, midi: 65 },
    ]);
    expect(melody("1:8 | 5,:4 1':4", D, 8).map((n) => [n.at, n.midi])).toEqual([
      [0, 62],
      [8, 57],
      [12, 74],
    ]);
  });
  it('refuses bars that are too long, too short or unreadable', () => {
    expect(() => melody('1:4 2:3', D, 8)).toThrow(/bar 1: 7 eighths instead of 8/);
    expect(() => melody('1:8 | 1:9', D, 8)).toThrow(/bar 2/);
    expect(() => melody('9:8', D, 8)).toThrow(/cannot read/);
    expect(() => chord('8', D)).toThrow(/cannot read/);
    expect(() => figure('x:8', 8)).toThrow(/cannot read/);
    expect(() => drums('X..q', 8)).toThrow(/cannot read/);
  });
  it('builds chords as the key has them, or as told', () => {
    expect(chord('1', D).tones).toEqual([2, 5, 9]); // D minor
    expect(chord('4', D).tones).toEqual([7, 11, 2]); // G major: the mark of the dorian mode
    expect(chord('b7', { root: 62, mode: 'ionian' }).tones).toEqual([0, 4, 7]); // borrowed C major
    expect(chord('5M', { root: 62, mode: 'aeolian' }).tones).toEqual([9, 1, 4]);
    expect(chord('5s', D).tones).toEqual([9, 2, 4]);
    expect(chord('4/6', D).bass).toBe(11);
    expect(chords('1 | 5s 5', D, 8).map((c) => [c.at, c.long])).toEqual([
      [0, 8],
      [8, 4],
      [12, 4],
    ]);
  });
  it('counts chord tones upwards from the root', () => {
    expect([0, 1, 2, 3, 4].map((n) => ladder(chord('1', D), 50, n))).toEqual([50, 53, 57, 62, 65]);
    expect(ladder(chord('4', D), 50, 0)).toBe(55);
  });
  it('leads the voices of a chord by small steps and keeps all its tones', () => {
    let before = voicing(chord('1', D), 52, 69, 3, []);
    for (const name of ['4', '7', '1', '5', '3', '1']) {
      const c = chord(name, D),
        now = voicing(c, 52, 69, 3, before);
      expect(new Set(now.map((m) => m % 12))).toEqual(new Set(c.tones));
      now.forEach((m, i) => expect(Math.abs(m - before[i])).toBeLessThanOrEqual(7));
      before = now;
    }
  });
});
