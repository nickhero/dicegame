import { afterEach, describe, expect, it, vi } from 'vitest';
import { Bank } from '../../src/audio/engine/bank';
import { ALL, making, partsOf, render } from '../../src/audio/synth/catalog';

/** The long loops of nature take a while; one of them stands for all. */
const SLOW = ['windBed', 'seaBed', 'fireBed', 'crowdBed', 'hall'];

describe('sounds', () => {
  it.each(ALL.filter((n) => !SLOW.includes(n)))('%s is clean', (name) => {
    const id = partsOf(name)[0],
      s = render(id);
    expect([1, 2]).toContain(s.channels.length);
    for (const c of s.channels) {
      let peak = 0,
        sum = 0,
        wrong = 0;
      for (const v of c) {
        if (!Number.isFinite(v)) wrong++;
        peak = Math.max(peak, Math.abs(v));
        sum += v;
      }
      expect(wrong).toBe(0);
      expect(peak).toBeGreaterThan(0.01);
      expect(peak).toBeLessThanOrEqual(1);
      expect(Math.abs(sum / c.length)).toBeLessThan(0.002);
      expect(Math.abs(c[0])).toBeLessThan(name === 'room' || s.loop ? 1 : 0.05);
      if (!s.loop) {
        expect(Math.abs(c[c.length - 1])).toBeLessThan(0.01);
        continue;
      }
      const [a, b] = s.loop.map((t) => Math.round(t * s.rate));
      expect(b).toBeLessThanOrEqual(c.length);
      let step = 0;
      for (let i = a + 1; i < b; i++) step = Math.max(step, Math.abs(c[i] - c[i - 1]));
      expect(Math.abs(c[b - 1] - c[a])).toBeLessThanOrEqual(step * 1.05);
    }
  });
  it('is the same every time', () => {
    expect(render('softDie:1').channels[0]).toEqual(render('softDie:1').channels[0]);
  });
});

describe('echoes', () => {
  it('last as long and are as loud at every rate', () => {
    // a deep tone sent through the echo, measured where it has settled
    const loud = (rate: number): number => {
        const {
          channels: [x],
        } = render(`hall:${rate}`);
        let a = 0,
          b = 0;
        for (let i = 0; i < x.length; i++) {
          const p = (2 * Math.PI * 300 * i) / rate;
          a += x[i] * Math.cos(p);
          b += x[i] * Math.sin(p);
        }
        return Math.hypot(a, b);
      },
      at = loud(44100);
    for (const rate of [48000, 96000]) {
      const s = render(`room:${rate}`);
      expect(s.rate).toBe(rate);
      expect(s.channels[0].length / rate).toBeCloseTo(0.55, 3);
      expect(Math.abs(loud(rate) / at - 1)).toBeLessThan(0.02);
    }
  });
});

describe('without a worker', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('has places to pause in every long sound', () => {
    for (const name of [...SLOW, 'rainBed', 'choir', 'gong', 'strings']) {
      let steps = 0;
      const work = making(partsOf(name)[0]);
      while (!work.next().done) steps++;
      expect(steps, name).toBeGreaterThan(100);
    }
  });
  it('makes the sounds a few milliseconds at a time, the most urgent first', () => {
    // a clock on which every step takes a millisecond
    let clock = 0;
    vi.stubGlobal('performance', { now: () => clock++ });
    vi.stubGlobal(
      'AudioBuffer',
      class {
        length: number;
        constructor(o: { length: number }) {
          this.length = o.length;
        }
        copyToChannel() {}
      },
    );
    const turns: (() => void)[] = [],
      bank = new Bank((next) => turns.push(next), false);
    let pieces = 0,
      longest = 0;
    bank.rest(['gong']);
    bank.first(['tick']);
    const done: string[] = [];
    bank.when(['gong'], () => done.push('gong'));
    bank.when(['tick'], () => done.push('tick'));
    while (turns.length) {
      const before = clock;
      turns.shift()!();
      longest = Math.max(longest, clock - before);
      pieces++;
    }
    expect(done).toEqual(['tick', 'gong']);
    expect(longest).toBeLessThan(8);
    expect(pieces).toBeGreaterThan(30);
    expect(bank.get('gong:0')!.buffer.length).toBe(render('gong:0').channels[0].length);
  });
});
