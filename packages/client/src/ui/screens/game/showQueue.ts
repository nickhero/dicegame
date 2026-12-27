/** How much time a picture may take: as set, twice as quick, or only its result. */
export type Haste = 'calm' | 'quick' | 'now';

export interface Step {
  /** Fights take time; the others only mark a moment. */
  kind: 'battle' | 'state' | 'line' | 'over';
  /** The player asked for it and wants to see it: not hurried because the match waits for them. */
  own?: boolean;
  run(haste: Haste): Promise<void> | void;
  /** Ends a running picture at once. */
  skip?(): void;
  /** A later step that makes this one needless takes its place while it is still waiting. */
  replacedBy?(next: Step): boolean;
}

/** Longest time a single picture may take before the match goes on without it. */
const PATIENCE = 20000;

/**
 * What happened, in the order in which it happened. One picture plays after the other; when more arrives than can be
 * shown (a fast server, a sleeping tab) or when the player at this computer could already act, it hurries.
 */
export class ShowQueue {
  private readonly steps: { step: Step; done: () => void }[] = [];
  private current: Step | null = null;
  private running = false;
  private rush = false;
  private stopped = false;
  private waiting: (() => void)[] = [];

  constructor(
    private readonly o: { /** The player is being waited for. */ awaited: () => boolean; patience?: number },
  ) {}

  get busy(): boolean {
    return this.running;
  }
  /** Fights that are still to be shown. */
  get fights(): number {
    return this.steps.filter((s) => s.step.kind === 'battle').length;
  }

  /** Resolves when the step has been shown. Runs at once when nothing else is on. */
  push(step: Step): Promise<void> {
    if (this.stopped) return Promise.resolve();
    const last = this.steps[this.steps.length - 1];
    if (last?.step.replacedBy?.(step)) {
      const { done } = last;
      return new Promise((r) => {
        last.step = step;
        last.done = () => {
          done();
          r();
        };
      });
    }
    return new Promise((done) => {
      this.steps.push({ step, done });
      void this.drain();
    });
  }

  private haste(step: Step): Haste {
    const { fights } = this;
    if (this.rush) return 'now';
    if (step.kind === 'battle' && !step.own && this.o.awaited()) return fights > 0 ? 'now' : 'quick';
    return fights >= 3 ? 'now' : fights >= 1 ? 'quick' : 'calm';
  }

  private async drain(): Promise<void> {
    if (this.running) return;
    this.running = true;
    while (this.steps.length && !this.stopped) {
      const { step, done } = this.steps.shift()!;
      this.current = step;
      try {
        const shown = step.run(this.haste(step));
        if (shown) await this.patient(shown, step);
      } catch (err) {
        console.error(`Could not show a ${step.kind}`, err);
      }
      this.current = null;
      done();
    }
    this.running = false;
    this.rush = false;
    const w = this.waiting;
    this.waiting = [];
    w.forEach((r) => r());
  }

  private patient(shown: Promise<void>, step: Step): Promise<void> {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        step.skip?.();
        resolve();
      }, this.o.patience ?? PATIENCE);
      shown.then(resolve, reject).finally(() => clearTimeout(t));
    });
  }

  /** Ends the picture that is on. False when there is none to end. */
  skip(): boolean {
    if (!this.current?.skip) return false;
    this.current.skip();
    return true;
  }
  /** Shows only the results of everything that is waiting. */
  hurry(): void {
    if (!this.running) return;
    this.rush = true;
    this.skip();
  }
  /** Resolves when nothing is left to show. */
  idle(): Promise<void> {
    return this.running ? new Promise((r) => this.waiting.push(r)) : Promise.resolve();
  }
  /** The match is left: nothing more is shown, and nobody waits any longer. */
  stop(): void {
    this.stopped = true;
    this.skip();
    const rest = this.steps.splice(0),
      w = this.waiting;
    this.waiting = [];
    rest.forEach((s) => s.done());
    w.forEach((r) => r());
  }
}
