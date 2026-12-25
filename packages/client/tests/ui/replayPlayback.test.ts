import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Playback, type PlaybackView } from '../../src/ui/screens/replay/playback';
import type { Step } from '../../src/ui/screens/replay/timeline';

const steps = Array.from(
  { length: 6 },
  (_, i) =>
    ({ action: { type: i % 3 === 2 ? 'endTurn' : 'attack' }, opensTurn: i % 3 === 0, lines: [] }) as unknown as Step,
);
let shown: [number, boolean][], finish: (() => void)[], view: PlaybackView & { stop: ReturnType<typeof vi.fn> };
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  shown = [];
  finish = [];
  view = {
    act: () => new Promise((r) => finish.push(r)),
    stop: vi.fn(() => finish.pop()?.()),
    show: (i, step) => {
      shown.push([i, !step]);
    },
    changed: vi.fn(),
  };
});
afterEach(() => vi.useRealTimers());

describe('Playback', () => {
  it('plays to the end and stops there', async () => {
    const p = new Playback(steps, { ...view, act: async () => {} });
    p.play();
    await vi.advanceTimersByTimeAsync(10000);
    expect(shown).toEqual([1, 2, 3, 4, 5, 6].map((i) => [i, false]));
    expect(p.playing).toBe(false);
    expect(p.atEnd).toBe(true);
    p.play();
    expect(p.index).toBe(0);
    expect(p.playing).toBe(true);
    p.dispose();
  });
  it('lets a running fight end when paused, and never plays two at once', async () => {
    const p = new Playback(steps, view);
    p.play();
    await vi.advanceTimersByTimeAsync(500);
    expect(finish).toHaveLength(1);
    p.pause();
    finish.shift()!();
    await settle();
    expect(shown).toEqual([[1, false]]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(finish).toHaveLength(0);
    p.dispose();
  });
  it('goes on with the running fight when play is pressed again in the middle of it', async () => {
    const p = new Playback(steps, view);
    p.play();
    await vi.advanceTimersByTimeAsync(500);
    p.pause();
    p.play();
    await vi.advanceTimersByTimeAsync(2000);
    expect(finish).toHaveLength(1);
    finish.shift()!();
    await vi.advanceTimersByTimeAsync(500);
    expect(p.index).toBe(1);
    expect(finish).toHaveLength(1);
    p.dispose();
  });
  it('drops the running fight on a jump', async () => {
    const p = new Playback(steps, view);
    p.forward();
    expect(finish).toHaveLength(1);
    p.seek(5);
    await settle();
    expect(view.stop).toHaveBeenCalledTimes(1);
    expect(p.index).toBe(5);
    expect(shown).toEqual([[5, true]]);
  });
  it('steps forward with a fight, a second press shows its result at once', async () => {
    const p = new Playback(steps, view);
    p.forward();
    p.forward();
    await settle();
    expect(p.index).toBe(1);
    expect(shown).toEqual([[1, true]]);
    p.back();
    expect(p.index).toBe(0);
    p.back();
    expect(p.index).toBe(0);
  });
  it('jumps from turn to turn', () => {
    const p = new Playback(steps, view);
    p.turn(1);
    expect(p.index).toBe(3);
    p.turn(1);
    expect(p.index).toBe(6);
    p.turn(-1);
    expect(p.index).toBe(3);
    p.turn(-1);
    expect(p.index).toBe(0);
  });
});
