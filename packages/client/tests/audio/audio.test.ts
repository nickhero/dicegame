import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudio } from '../../src/audio/audio';
import { loudnessCurve } from '../../src/audio/engine/mixer';
import type { Audio } from '../../src/world/contract';
import { SoundEngine } from '../../src/audio/engine/engine';
import { FakeContext, contextOf, deckOf, fullBank, type FakeParam } from './fakes';

const everything = (a: Audio): void => {
  a.setVolume('master', 0.5);
  a.setVolume('music', Number.NaN);
  a.setScene('title');
  a.setMood('storm');
  a.setScene('board');
  a.setMood('night');
  a.setTension(0.7);
  a.setTension(9);
  a.play('dice.hit', { force: 1 });
  a.play('ui.click');
  a.unlock();
  a.unlock();
  a.play('game.victory');
  a.setMuted(true);
  a.setMuted(false);
};
/** Answers every order at once with a very short sound. */
class QuickWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  postMessage(id: string) {
    queueMicrotask(() => this.onmessage?.({ data: { id, rate: 44100, channels: [new Float32Array(8)] } }));
  }
  terminate() {}
}
const see = (state: 'visible' | 'hidden'): void => {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('without WebAudio', () => {
  it('stays silent and never fails', () => {
    vi.stubGlobal('AudioContext', undefined);
    const a = createAudio();
    expect(() => {
      everything(a);
      see('hidden');
      see('visible');
      a.dispose();
      a.play('ui.click');
      a.unlock();
    }).not.toThrow();
    vi.unstubAllGlobals();
  });
  it('stays silent when the browser refuses', () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('no device');
        }
      },
    );
    vi.stubGlobal('AudioBuffer', class {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const a = createAudio();
    expect(() => everything(a)).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    a.dispose();
    warn.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe('with WebAudio', () => {
  let audio: Audio;
  beforeEach(() => {
    vi.useFakeTimers();
    FakeContext.made = [];
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('requestIdleCallback', () => 0);
    vi.stubGlobal(
      'AudioBuffer',
      class {
        duration = 1;
        constructor(readonly o: { length: number }) {}
        copyToChannel() {}
        getChannelData() {
          return new Float32Array(1);
        }
      },
    );
    audio = createAudio();
  });
  afterEach(() => {
    audio.dispose();
    see('visible');
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('opens no context before a gesture', () => {
    audio.setScene('title');
    audio.play('ui.click');
    expect(FakeContext.made).toHaveLength(0);
    audio.unlock();
    audio.unlock();
    expect(FakeContext.made).toHaveLength(1);
  });
  it('keeps mute, and rests while muted', async () => {
    expect(audio.isMuted()).toBe(false);
    audio.setMuted(true);
    expect(audio.isMuted()).toBe(true);
    audio.unlock();
    expect(FakeContext.made).toHaveLength(0);
    audio.setMuted(false);
    expect(FakeContext.made).toHaveLength(1);
    const [ctx] = FakeContext.made;
    audio.setMuted(true);
    expect(ctx.state).toBe('running');
    await vi.advanceTimersByTimeAsync(400);
    expect(ctx.state).toBe('suspended');
    audio.setMuted(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(ctx.state).toBe('running');
  });
  it('rests while the page is hidden and comes back', async () => {
    audio.setScene('board');
    audio.unlock();
    const [ctx] = FakeContext.made;
    see('hidden');
    await vi.advanceTimersByTimeAsync(400);
    expect(ctx.state).toBe('suspended');
    see('visible');
    await vi.advanceTimersByTimeAsync(1);
    expect(ctx.state).toBe('running');
    see('hidden');
    await vi.advanceTimersByTimeAsync(100);
    see('visible');
    await vi.advanceTimersByTimeAsync(400);
    expect(ctx.state).toBe('running');
  });
  it('takes no cues while hidden, and what was planned does not come later', async () => {
    vi.stubGlobal('Worker', QuickWorker);
    const a = createAudio();
    a.unlock();
    await vi.advanceTimersByTimeAsync(50);
    const ctx = FakeContext.made[0],
      heard = (): number => ctx.sources.length;
    a.play('ui.click');
    const n = heard();
    expect(n).toBeGreaterThan(0);
    a.play('thunder', { delay: 1.5 });
    const thunder = ctx.sources[n];
    expect(thunder.started!).toBeCloseTo(1.5, 1);
    see('hidden');
    expect(ctx.state).toBe('running');
    expect(thunder.stopped!).toBeLessThan(thunder.started!);
    const m = heard();
    a.play('ui.click');
    a.play('game.victory');
    expect(heard()).toBe(m);
    see('visible');
    ctx.currentTime = 1;
    a.play('ui.click');
    expect(heard()).toBeGreaterThan(m);
    a.dispose();
  });
  it('closes the context at the end', () => {
    audio.unlock();
    audio.dispose();
    expect(FakeContext.made[0].state).toBe('closed');
  });
});

describe('a rest', () => {
  const engine = () => {
    const ctx = new FakeContext(),
      e = new SoundEngine(contextOf(ctx), fullBank(), 3);
    for (const bus of ['master', 'music', 'effects', 'ambience'] as const) e.mixer.volume(bus, 0.8);
    const go = (seconds: number): void => {
      for (const end = ctx.currentTime + seconds; ctx.currentTime < end; ctx.currentTime += 0.1) e.run(0.6);
    };
    return { ctx, e, go };
  };
  it('begins with the new scene when it changed meanwhile, without the old theme or its fanfare', () => {
    const { ctx, e, go } = engine();
    e.show('board', 'day');
    go(12);
    const old = e.conductor.playing;
    e.play('game.victory');
    e.rest();
    e.show('victory', 'day');
    const n = ctx.sources.length,
      back = ctx.currentTime;
    e.wake();
    go(2);
    expect(e.conductor.playing).not.toBe(old);
    const later = ctx.sources.slice(n);
    expect(later.length).toBeGreaterThan(3);
    expect(later[0].started! - back).toBeLessThan(0.25);
    expect(e.conductor.key(back + 1)).toBe(e.conductor.playing!.key);
  });
  it('goes on with the same theme when nothing changed', () => {
    const { ctx, e, go } = engine();
    e.show('board', 'day');
    go(24);
    const deck = deckOf(ctx.sources[ctx.sources.length - 1]);
    e.rest();
    e.wake();
    go(2);
    expect(deckOf(ctx.sources[ctx.sources.length - 1])).toBe(deck);
  });
  it('lets the music come back from behind a fanfare', () => {
    const { e } = engine();
    e.play('game.victory');
    const { gain } = e.mixer.music.dry as unknown as { gain: FakeParam };
    expect(gain.value).toBe(1);
    const n = gain.calls.length;
    e.rest();
    expect(gain.cancelled).toContain(0);
    expect(gain.calls.slice(n)).toEqual([['target', 1, 0]]);
  });
});

describe('volume', () => {
  it('follows the ear: half way up is half as loud, that is ten decibels less', () => {
    expect(loudnessCurve(0)).toBe(0);
    expect(loudnessCurve(1)).toBe(1);
    expect(20 * Math.log10(loudnessCurve(0.5))).toBeCloseTo(-10, 0);
    expect(loudnessCurve(3)).toBe(1);
    expect(loudnessCurve(-1)).toBe(0);
  });
});
