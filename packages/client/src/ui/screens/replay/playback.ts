import type { Step } from './timeline';

export type ReplaySpeed = 'normal' | 'fast' | 'instant';
/** Milliseconds to breathe after a step, by speed. */
const BREATH: Record<ReplaySpeed, { fight: number; turn: number }> = {
  normal: { fight: 380, turn: 520 },
  fast: { fight: 140, turn: 200 },
  instant: { fight: 55, turn: 70 },
};

export interface PlaybackView {
  /** Shows what happens in this step, before its result counts. */
  act(step: Step, speed: ReplaySpeed): Promise<void>;
  /** Ends whatever `act` is showing. */
  stop(): void;
  /** The board after `index` steps. `step` is what led there; without it the viewer jumped. */
  show(index: number, step?: Step): void;
  /** Playing, paused, another speed: the buttons follow. */
  changed(): void;
}

/** Plays the steps one after the other, and can be paused, stepped and moved at any moment. */
export class Playback {
  index = 0;
  playing = false;
  speed: ReplaySpeed = 'normal';
  private running = 0;
  private acting = 0;
  private busy = false;
  /** The step being shown; a pause does not end it. */
  private step: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly steps: readonly Step[],
    private readonly view: PlaybackView,
  ) {}

  get atEnd(): boolean {
    return this.index >= this.steps.length;
  }

  play(): void {
    if (this.playing) return;
    this.playing = true;
    if (this.atEnd) this.seek(0);
    else {
      this.view.changed();
      void this.run();
    }
  }
  /** What is being shown right now still comes to its end. */
  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    this.halt();
    this.view.changed();
  }
  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }
  setSpeed(speed: ReplaySpeed): void {
    this.speed = speed;
    this.view.changed();
  }

  forward(): void {
    const busy = this.busy;
    this.pause();
    if (this.atEnd) return;
    if (busy) this.seek(this.index + 1);
    else this.step = this.next();
  }
  back(): void {
    this.pause();
    this.seek(this.busy ? this.index : this.index - 1);
  }
  /** To the beginning of the turn before (-1) or after (1). */
  turn(direction: -1 | 1): void {
    const { steps, index } = this;
    let i = index + direction;
    while (i > 0 && i < steps.length && !steps[i].opensTurn) i += direction;
    this.seek(i);
  }
  /** Goes there at once. Playing goes on from there. */
  seek(index: number): void {
    this.drop();
    this.index = Math.max(0, Math.min(this.steps.length, index));
    this.view.show(this.index);
    this.view.changed();
    if (this.playing) void this.run(true);
  }
  dispose(): void {
    this.playing = false;
    this.halt();
    this.drop();
  }

  /** The step being shown will not count any more. */
  private drop(): void {
    this.acting++;
    if (this.busy) {
      this.busy = false;
      this.view.stop();
    }
  }
  private halt(): void {
    this.running++;
    clearTimeout(this.timer);
  }

  private async next(): Promise<void> {
    const mine = ++this.acting,
      step = this.steps[this.index];
    this.busy = true;
    try {
      await this.view.act(step, this.speed);
    } catch (err) {
      console.error('Replay step failed', err);
    }
    if (mine !== this.acting) return;
    this.busy = false;
    this.index++;
    this.view.show(this.index, step);
    this.view.changed();
  }

  private async run(breathe = false): Promise<void> {
    this.halt();
    const mine = this.running,
      wait = (ms: number) =>
        new Promise<void>((r) => {
          this.timer = setTimeout(r, ms);
        });
    if (this.busy) {
      await this.step;
      await wait(BREATH[this.speed].fight);
    } else if (breathe || this.index === 0) await wait(this.speed === 'instant' ? 120 : 450);
    while (this.playing && mine === this.running) {
      if (this.atEnd) {
        this.playing = false;
        this.view.changed();
        return;
      }
      const type = this.steps[this.index].action.type,
        before = this.acting;
      await (this.step = this.next());
      if (mine !== this.running || this.acting !== before + 1) return;
      await wait(BREATH[this.speed][type === 'endTurn' ? 'turn' : 'fight']);
    }
  }
}
