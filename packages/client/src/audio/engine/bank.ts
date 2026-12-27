import type { Making, Sample } from '../synth/dsp';
import { ALL, making, partsOf, takesOf, zonesOf, type Struck, type Tuned } from '../synth/catalog';

export interface Loaded {
  buffer: AudioBuffer;
  loop?: [number, number];
}
/** Without a worker the page makes the sounds itself, this many milliseconds at a time (a step on top takes up to three), and gets a turn in between. */
const PIECE = 4;
type Pause = (next: () => void) => void;
const whenIdle: Pause = (next) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(next, { timeout: 200 });
  else setTimeout(next, 16);
};

/**
 * All sounds, made once and kept. The most urgent ones are made first: `first()` moves them to the front.
 * A worker does the work; without one the page does it in small pieces while it is idle.
 */
export class Bank {
  private readonly ready = new Map<string, Loaded>();
  private queue: string[] = [];
  private readonly asked = new Set<string>();
  private worker: Worker | null = null;
  private running = 0;
  /** The sound the page itself is making. */
  private inHand: { id: string; work: Making } | null = null;
  private closed = false;
  private readonly waiting: { names: readonly string[]; tell: () => void }[] = [];

  constructor(
    private readonly pause: Pause = whenIdle,
    useWorker = typeof Worker === 'function',
  ) {
    if (!useWorker) return;
    try {
      this.worker = new Worker(new URL('./bank.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<Sample & { id: string }>) => {
        this.running--;
        this.keep(e.data.id, e.data);
        this.pump();
      };
      this.worker.onerror = () => {
        this.worker?.terminate();
        this.worker = null;
        this.queue.unshift(...[...this.asked].filter((id) => !this.ready.has(id) && !this.queue.includes(id)));
        this.running = 0;
        this.pump();
      };
    } catch {
      this.worker = null;
    }
  }

  /** Orders these before everything else that still waits. */
  first(names: Iterable<string>): void {
    const ids = [...new Set([...names].flatMap(partsOf))].filter(
      (id) => !this.asked.has(id) || this.queue.includes(id),
    );
    const set = new Set(ids);
    this.queue = [...ids, ...this.queue.filter((id) => !set.has(id))];
    ids.forEach((id) => this.asked.add(id));
    this.pump();
  }
  /** Orders the rest, for later. */
  rest(names: Iterable<string> = ALL): void {
    for (const id of [...names].flatMap(partsOf))
      if (!this.asked.has(id)) {
        this.asked.add(id);
        this.queue.push(id);
      }
    this.pump();
  }
  has(names: Iterable<string>): boolean {
    for (const name of names) for (const id of partsOf(name)) if (!this.ready.has(id)) return false;
    return true;
  }
  /** Calls back as soon as all of them are there (at once if they are). */
  when(names: readonly string[], tell: () => void): void {
    if (this.has(names)) tell();
    else this.waiting.push({ names, tell });
  }

  get(id: string): Loaded | undefined {
    return this.ready.get(id);
  }
  /** The recording nearest to a note, and how much faster it has to run. `turn` picks the second nearest now and then, so repeated notes differ. */
  note(name: Tuned, midi: number, turn = false): { sound: Loaded; rate: number } | undefined {
    const near = [...zonesOf(name)].sort((a, b) => Math.abs(a - midi) - Math.abs(b - midi)),
      order = turn && near.length > 1 && Math.abs(near[1] - midi) <= 3 ? [near[1], near[0]] : near;
    for (const zone of order.slice(0, 4)) {
      const sound = this.ready.get(`${name}:${zone}`);
      if (sound) return { sound, rate: 2 ** ((midi - zone) / 12) };
    }
    return undefined;
  }
  take(name: Struck, turn: number): Loaded | undefined {
    return this.ready.get(`${name}:${turn % takesOf(name)}`);
  }

  dispose(): void {
    this.closed = true;
    this.worker?.terminate();
    this.worker = this.inHand = null;
    this.queue = [];
    this.waiting.length = 0;
    this.ready.clear();
  }

  private keep(id: string, s: Sample): void {
    const buffer = new AudioBuffer({
      numberOfChannels: s.channels.length,
      length: s.channels[0].length,
      sampleRate: s.rate,
    });
    s.channels.forEach((c, i) => buffer.copyToChannel(c, i));
    this.ready.set(id, { buffer, loop: s.loop });
    for (let i = this.waiting.length - 1; i >= 0; i--)
      if (this.has(this.waiting[i].names)) {
        const [w] = this.waiting.splice(i, 1);
        w.tell();
      }
  }
  /** Two orders at a time keep a worker busy and still let urgent ones overtake. */
  private pump(): void {
    if (this.closed) return;
    if (this.worker) {
      while (this.running < 2 && this.queue.length) {
        this.running++;
        this.worker.postMessage(this.queue.shift());
      }
      return;
    }
    if (this.running || !(this.inHand || this.queue.length)) return;
    this.running = 1;
    this.pause(() => {
      this.running = 0;
      if (this.closed) return;
      this.work(performance.now() + PIECE);
      this.pump();
    });
  }
  private work(until: number): void {
    if (!this.inHand) {
      const id = this.queue.shift();
      if (!id) return;
      this.inHand = { id, work: making(id) };
    }
    const { id, work } = this.inHand;
    let step = work.next();
    while (!step.done && performance.now() < until) step = work.next();
    if (step.done) {
      this.inHand = null;
      this.keep(id, step.value);
    }
  }
}
