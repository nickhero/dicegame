/** A WebAudio that makes no sound but remembers what it was asked for. */
import type { Bank, Loaded } from '../../src/audio/engine/bank';

export class FakeParam {
  value = 0;
  readonly calls: [string, number, number][] = [];
  readonly cancelled: number[] = [];
  setValueAtTime(v: number, t: number) {
    this.calls.push(['set', v, t]);
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.calls.push(['line', v, t]);
    this.value = v;
    return this;
  }
  setTargetAtTime(v: number, t: number) {
    this.calls.push(['target', v, t]);
    this.value = v;
    return this;
  }
  cancelScheduledValues(t: number) {
    this.cancelled.push(t);
    return this;
  }
}
export class FakeNode {
  readonly to: FakeNode[] = [];
  readonly gain = new FakeParam();
  readonly pan = new FakeParam();
  readonly playbackRate = new FakeParam();
  readonly frequency = new FakeParam();
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
  buffer: unknown = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  started: number | null = null;
  stopped: number | null = null;
  onended: (() => void) | null = null;
  connect(n: FakeNode) {
    this.to.push(n);
    return n;
  }
  disconnect() {
    this.to.length = 0;
  }
  start(t = 0) {
    this.started = t;
  }
  stop(t = 0) {
    this.stopped = t;
  }
}
export class FakeContext {
  static made: FakeContext[] = [];
  currentTime = 0;
  sampleRate = 44100;
  state = 'running';
  readonly destination = new FakeNode();
  readonly sources: FakeNode[] = [];
  constructor() {
    FakeContext.made.push(this);
  }
  private node = () => new FakeNode();
  createGain = this.node;
  createStereoPanner = this.node;
  createConvolver = this.node;
  createDynamicsCompressor = this.node;
  createWaveShaper = this.node;
  createBiquadFilter = this.node;
  createBufferSource() {
    const n = new FakeNode();
    this.sources.push(n);
    return n;
  }
  async resume() {
    this.state = 'running';
  }
  async suspend() {
    this.state = 'suspended';
  }
  async close() {
    this.state = 'closed';
  }
}
export const contextOf = (c: FakeContext) => c as unknown as BaseAudioContext;

const sound = (name: string): Loaded => ({
  buffer: { duration: 1, sampleRate: 44100, name } as unknown as AudioBuffer,
});
/** Has every sound at once. */
export function fullBank(): Bank {
  return {
    first: () => {},
    rest: () => {},
    has: () => true,
    when: (_: unknown, tell: () => void) => tell(),
    get: (id: string) => ({ ...sound(id), loop: [0, 1] }),
    note: (name: string, midi: number) => ({ sound: sound(`${name}:${midi}`), rate: 1 }),
    take: (name: string) => sound(name),
    dispose: () => {},
  } as unknown as Bank;
}
/** Has not made anything yet. */
export const emptyBank = (): Bank =>
  ({
    first: () => {},
    rest: () => {},
    has: () => false,
    when: () => {},
    get: () => undefined,
    note: () => undefined,
    take: () => undefined,
    dispose: () => {},
  }) as unknown as Bank;
/** The way out a sound takes: the same for all notes of one theme. */
export const deckOf = (source: FakeNode): FakeNode => source.to[0].to[0].to[0].to[0];
export const played = (n: FakeNode): string => (n.buffer as { name: string }).name;
