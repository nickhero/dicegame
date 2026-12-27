import { describe, expect, it, vi } from 'vitest';
import { Changes } from '../../src/app/changes';

const later = () => new Promise<void>((done) => setTimeout(done, 5));

describe('Changes', () => {
  it('finishes the running change and leaves out all but the last of those that wait', async () => {
    const changes = new Changes(),
      log: string[] = [];
    const change = (name: string) => async () => {
      log.push(`${name}(`);
      await later();
      log.push(`)${name}`);
    };
    const first = changes.run(change('a'), () => {});
    await Promise.resolve();
    await Promise.all([first, ...['b', 'c', 'd'].map((name) => changes.run(change(name), () => {}))]);
    expect(log).toEqual(['a(', ')a', 'd(', ')d']);
  });
  it('puts a failed change right before the next one has its turn', async () => {
    const changes = new Changes(),
      log: string[] = [];
    await changes.run(
      () => Promise.reject(new Error('no')),
      async (err) => {
        await later();
        log.push(`back: ${(err as Error).message}`);
      },
    );
    await changes.run(async () => void log.push('next'), vi.fn());
    expect(log).toEqual(['back: no', 'next']);
  });
  it('tells the caller when nothing could be put right, and goes on', async () => {
    const changes = new Changes(),
      next = vi.fn(async () => {});
    await expect(
      changes.run(
        () => Promise.reject(new Error('no')),
        (err) => {
          throw err;
        },
      ),
    ).rejects.toThrow('no');
    await changes.run(next, vi.fn());
    expect(next).toHaveBeenCalledOnce();
  });
});
