/** The time left for a turn. The server says it now and then, the clock counts on in between. */
export class TurnClock {
  private end: number | null = null;
  constructor(private readonly now: () => number = () => performance.now()) {}
  /** Null = no limit. */
  set(seconds: number | null | undefined): void {
    this.end = seconds === null || seconds === undefined ? null : this.now() + seconds * 1000;
  }
  /** Whole seconds, never below zero. */
  left(): number | null {
    return this.end === null ? null : Math.max(0, Math.ceil((this.end - this.now()) / 1000));
  }
}
