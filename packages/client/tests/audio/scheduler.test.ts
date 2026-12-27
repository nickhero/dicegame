import { beforeEach, describe, expect, it } from 'vitest';
import { Mixer } from '../../src/audio/engine/mixer';
import { Voices } from '../../src/audio/engine/voices';
import { Conductor } from '../../src/audio/music/conductor';
import { Deck } from '../../src/audio/music/deck';
import { THEMES } from '../../src/audio/music/themes';
import { FakeContext, contextOf, deckOf, fullBank, type FakeParam } from './fakes';

const theme = (name: string) => THEMES.find((t) => t.name === name)!;
/** Seconds a bar of the lobby lasts (no phrase ends in it slow down). */
const BAR = (60 / 98) * 2;

describe('looking ahead', () => {
  let ctx: FakeContext, mixer: Mixer, voices: Voices;
  beforeEach(() => {
    ctx = new FakeContext();
    mixer = new Mixer(contextOf(ctx));
    voices = new Voices(contextOf(ctx), 1000);
  });
  const deck = (start = 0.1) => new Deck(contextOf(ctx), mixer.music, fullBank(), voices, theme('lobby'), start, 4);
  const starts = () => ctx.sources.map((s) => s.started!).sort((a, b) => a - b);

  it('sends every note once and on time, however unsteady the calls are', () => {
    const run = (steps: number[]): number[] => {
      ctx = new FakeContext();
      mixer = new Mixer(contextOf(ctx));
      voices = new Voices(contextOf(ctx), 5000);
      const d = deck();
      let i = 0;
      while (ctx.currentTime < 12) {
        d.run(ctx.currentTime + 0.6, 0);
        ctx.currentTime += steps[i++ % steps.length];
      }
      return starts().filter((t) => t < 11);
    };
    const even = run([0.1]),
      uneven = run([0.02, 0.45, 0.09, 0.3]);
    expect(even.length).toBeGreaterThan(80);
    expect(uneven.length).toBe(even.length);
    uneven.forEach((t, i) => expect(t).toBeCloseTo(even[i], 6));
  });
  it('never asks for a moment that has passed', () => {
    const d = deck();
    for (; ctx.currentTime < 8; ctx.currentTime += 0.13) {
      const n = ctx.sources.length;
      d.run(ctx.currentTime + 0.6, 0.5);
      for (const s of ctx.sources.slice(n)) expect(s.started!).toBeGreaterThanOrEqual(ctx.currentTime);
    }
  });
  it('keeps the bars exactly on the grid', () => {
    const d = deck(0);
    const lines: number[] = [];
    let last = -1;
    for (; ctx.currentTime < 20; ctx.currentTime += 0.1) {
      d.run(ctx.currentTime + 0.6, 0);
      if (d.next !== last) {
        lines.push(d.next);
        last = d.next;
      }
    }
    lines.forEach((t, i) => expect(t).toBeCloseTo((i + 1) * BAR, 6));
  });
  it('goes on from now after the page was stuck, without a flood of old notes', () => {
    const d = deck();
    d.run(0.7, 0);
    ctx.currentTime = 30;
    const n = ctx.sources.length;
    d.run(30.6, 0);
    d.run(30.6, 0);
    const late = ctx.sources.slice(n);
    expect(late.length).toBeLessThan(25);
    late.forEach((s) => expect(s.started!).toBeGreaterThanOrEqual(30));
  });

  it('changes the theme at a bar line', () => {
    const c = new Conductor(contextOf(ctx), mixer.music, fullBank(), voices, 4);
    const go = (to: number): void => {
      for (; ctx.currentTime < to; ctx.currentTime += 0.1) c.run(ctx.currentTime + 0.6);
    };
    c.play(theme('lobby'));
    go(5);
    const begin = 0.12;
    c.play(theme('victory'));
    go(8);
    expect(c.playing!.name).toBe('victory');
    // the calls up to 4.9 s have sent off everything before 5.5 s
    const line = [1, 2, 3, 4, 5, 6].map((n) => begin + n * BAR).find((t) => t > 5.5)!;
    const drums = ctx.sources
      .filter((s) => (s.buffer as unknown as { name: string }).name === 'war')
      .map((s) => s.started!);
    expect(Math.min(...drums)).toBeCloseTo(line, 1);
  });
  it.each(['lobby', 'night', 'day'])(
    'starts nothing of %s after the next theme has begun, whenever the change comes',
    (name) => {
      for (let k = 0; k < 24; k++) {
        ctx = new FakeContext();
        mixer = new Mixer(contextOf(ctx));
        const c = new Conductor(contextOf(ctx), mixer.music, fullBank(), new Voices(contextOf(ctx), 5000), 4),
          ask = 3 + k * 0.17;
        let asked = false,
          since = Infinity;
        c.play(theme(name));
        for (; ctx.currentTime < since + 2; ctx.currentTime += 0.1) {
          if (!asked && ctx.currentTime >= ask) {
            asked = true;
            c.play(theme('victory'));
          }
          c.run(ctx.currentTime + 0.6);
          if (c.playing!.name === 'victory') since = Math.min(since, ctx.currentTime);
        }
        const old = deckOf(ctx.sources[0]),
          of = (mine: boolean): number[] =>
            ctx.sources.filter((s) => (deckOf(s) === old) === mine).map((s) => s.started!);
        expect(of(false).length).toBeGreaterThan(3);
        expect(Math.max(...of(true)), `asked at ${ask}`).toBeLessThan(Math.min(...of(false)) - 0.02);
      }
    },
  );
  it('knows which theme is heard around a change', () => {
    const c = new Conductor(contextOf(ctx), mixer.music, fullBank(), voices, 4);
    c.play(theme('lobby'));
    for (; ctx.currentTime < 5; ctx.currentTime += 0.1) c.run(ctx.currentTime + 0.6);
    c.play(theme('night'));
    while (c.playing!.name !== 'night') {
      c.run(ctx.currentTime + 0.6);
      ctx.currentTime += 0.1;
    }
    const now = ctx.currentTime - 0.1;
    expect(c.key(now)).toBe(theme('lobby').key);
    expect(c.harmony(now)).not.toBeNull();
    expect(c.key(now + 0.7)).toBe(theme('night').key);
  });
  it('tells an opening once in a match and goes on later where it stopped', () => {
    const c = new Conductor(contextOf(ctx), mixer.music, fullBank(), new Voices(contextOf(ctx), 9000), 4);
    let from = 0;
    /** Notes in the first eight seconds of a theme. */
    const visit = (name: string, goesOn: boolean): number => {
      c.play(theme(name), goesOn);
      const n = ctx.sources.length;
      let begin = 0;
      const stop = ctx.currentTime + 34;
      for (; ctx.currentTime < stop; ctx.currentTime += 0.1) {
        c.run(ctx.currentTime + 0.6);
        if (!begin && c.playing!.name === name) begin = ctx.currentTime + 0.5;
      }
      from = n;
      return ctx.sources.slice(from).filter((s) => s.started! >= begin && s.started! < begin + 8).length;
    };
    const first = visit('day', false);
    visit('golden', true);
    const again = visit('day', true);
    visit('victory', false);
    const next = visit('day', false);
    expect(again).toBeGreaterThan(first * 2);
    expect(next).toBeLessThan(first * 1.3);
  });
  it('lets a fanfare finish before the next theme', () => {
    const c = new Conductor(contextOf(ctx), mixer.music, fullBank(), voices, 4);
    c.wait(3);
    c.play(theme('victory'));
    for (; ctx.currentTime < 6; ctx.currentTime += 0.1) c.run(ctx.currentTime + 0.6);
    expect(starts()[0]).toBeGreaterThanOrEqual(2.98);
  });
  it('begins right after the fanfare when an old theme lies under it, and at full strength', () => {
    const c = new Conductor(contextOf(ctx), mixer.music, fullBank(), voices, 4),
      go = (to: number): void => {
        for (; ctx.currentTime < to; ctx.currentTime += 0.1) c.run(ctx.currentTime + 0.6);
      };
    c.play(theme('night'));
    go(10);
    const n = ctx.sources.length,
      end = ctx.currentTime + 3.3;
    mixer.music.duck(0.92, ctx.currentTime, 3.4);
    c.wait(end);
    c.play(theme('victory'));
    go(end + 1);
    const old = deckOf(ctx.sources[0]),
      fresh = ctx.sources
        .slice(n)
        .filter((s) => deckOf(s) !== old)
        .map((s) => s.started!);
    expect(Math.min(...fresh)).toBeCloseTo(end, 1);
    const { gain } = mixer.music.dry as unknown as { gain: FakeParam },
      [, value, at] = gain.calls[gain.calls.length - 1];
    expect(value).toBe(1);
    expect(at).toBeLessThan(end);
    expect(gain.cancelled[gain.cancelled.length - 1]).toBe(at);
  });
  it('tells which chord sounds', () => {
    const d = deck(0);
    d.run(0.6, 0);
    expect(d.harmony(0.5)!.tones[0]).toBe(2);
  });
});

describe('voices', () => {
  it('never lets more sound than allowed, and gives way to what matters', () => {
    const ctx = new FakeContext(),
      v = new Voices(contextOf(ctx), 4),
      out = ctx.createGain() as unknown as AudioNode,
      sound = fullBank().take('dum', 0)!;
    for (let i = 0; i < 4; i++) expect(v.start(sound, out, { at: 0, gain: 1, weight: 1 })).toBe(true);
    expect(v.start(sound, out, { at: 0, gain: 1, weight: 0 })).toBe(false);
    expect(v.start(sound, out, { at: 0, gain: 1, weight: 3 })).toBe(true);
    expect(v.count).toBe(4);
  });
  it('frees what has ended', () => {
    const ctx = new FakeContext(),
      v = new Voices(contextOf(ctx), 4),
      out = ctx.createGain() as unknown as AudioNode;
    v.start(fullBank().take('dum', 0)!, out, { at: 0, gain: 1 });
    const [s] = ctx.sources;
    s.onended!();
    expect(v.count).toBe(0);
    expect(s.to).toEqual([]);
  });
});
