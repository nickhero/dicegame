import { describe, expect, it, vi } from 'vitest';
import { ShowQueue, type Haste, type Step } from '../../src/ui/screens/game/showQueue';
import { settle } from './gameHelpers';

function stage(awaited = false) {
  const seen: string[] = [],
    ends = new Map<string, () => void>(),
    state = { awaited },
    queue = new ShowQueue({ awaited: () => state.awaited, patience: 1000 });
  const step = (name: string, o: Partial<Step> = {}): Step => ({
    kind: 'battle',
    run: (h: Haste) => {
      seen.push(`${name} ${h}`);
      return new Promise<void>((r) => ends.set(name, r));
    },
    skip: () => ends.get(name)?.(),
    ...o,
  });
  return {
    queue,
    seen,
    step,
    end: async (name: string) => {
      ends.get(name)!();
      await settle();
    },
    state,
  };
}

describe('queue of pictures', () => {
  it('shows one after the other, in order, and tells who waits', async () => {
    const { queue, seen, step, end } = stage();
    let a = false;
    void queue.push(step('a')).then(() => {
      a = true;
    });
    void queue.push({
      kind: 'line',
      run: () => {
        seen.push('line');
      },
    });
    void queue.push(step('b'));
    await settle();
    expect(seen).toEqual(['a calm']);
    expect(a).toBe(false);
    await end('a');
    expect(a).toBe(true);
    expect(seen).toEqual(['a calm', 'line', 'b calm']);
    expect(queue.busy).toBe(true);
    await end('b');
    expect(queue.busy).toBe(false);
  });
  it('hurries when it falls behind', async () => {
    const { queue, seen, step, end } = stage();
    for (const n of ['a', 'b', 'c', 'd', 'e']) void queue.push(step(n));
    for (const n of ['a', 'b', 'c', 'd', 'e']) await end(n);
    expect(seen).toEqual(['a calm', 'b now', 'c quick', 'd quick', 'e calm']);
  });
  it('does not keep the player waiting whose turn it is, but shows them their own fight', async () => {
    const { queue, seen, step, end } = stage(true);
    void queue.push(step('theirs'));
    void queue.push(step('more'));
    void queue.push(step('mine', { own: true }));
    await end('theirs');
    await end('more');
    await end('mine');
    expect(seen).toEqual(['theirs quick', 'more now', 'mine calm']);
  });
  it('ends the picture that is on, or everything that waits', async () => {
    const { queue, seen, step } = stage();
    void queue.push(step('a'));
    void queue.push(step('b'));
    expect(queue.skip()).toBe(true);
    await settle();
    expect(seen).toEqual(['a calm', 'b calm']);
    void queue.push(step('c'));
    let idle = false;
    void queue.idle().then(() => {
      idle = true;
    });
    queue.hurry();
    await settle();
    expect(seen[2]).toBe('c now');
    queue.skip();
    await settle();
    expect(idle).toBe(true);
    expect(queue.skip()).toBe(false);
  });
  it('replaces a state nobody has seen yet by a newer one', async () => {
    const { queue, seen, step, end } = stage(),
      state = (n: string): Step => ({
        kind: 'state',
        run: () => {
          seen.push(n);
        },
        replacedBy: (l) => l.kind === 'state',
      });
    void queue.push(step('a'));
    let first = false;
    void queue.push(state('old')).then(() => {
      first = true;
    });
    void queue.push(state('new'));
    await end('a');
    expect(seen).toEqual(['a calm', 'new']);
    expect(first).toBe(true);
  });
  it('goes on when a picture never ends or breaks', async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { queue, seen, step } = stage();
    void queue.push(step('stuck', { skip: undefined }));
    void queue.push({
      kind: 'state',
      run: () => {
        throw new Error('broken');
      },
    });
    void queue.push(step('next'));
    await vi.advanceTimersByTimeAsync(1001);
    expect(seen).toEqual(['stuck calm', 'next calm']);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
    vi.useRealTimers();
  });
  it('lets everybody go when the match is left', async () => {
    const { queue, seen, step } = stage();
    let n = 0;
    void queue.push(step('a')).then(() => n++);
    void queue.push(step('b')).then(() => n++);
    void queue.idle().then(() => n++);
    queue.stop();
    await settle();
    expect(n).toBe(3);
    expect(seen).toEqual(['a calm']);
    await queue.push(step('late'));
    expect(seen).toHaveLength(1);
  });
});
