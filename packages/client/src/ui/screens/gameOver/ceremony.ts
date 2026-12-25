/** Things that happen one after the other, and all at once for whoever does not want to wait. */
export class Ceremony {
  private readonly pending = new Map<ReturnType<typeof setTimeout>, () => void>();
  private readonly counters = new Map<HTMLElement, { to: number; start: number; ms: number }>();
  private frame = 0;
  constructor(private quick: boolean) {}

  get running(): boolean {
    return this.pending.size > 0 || this.counters.size > 0;
  }

  at(ms: number, act: () => void): void {
    if (this.quick) {
      act();
      return;
    }
    const t = setTimeout(() => {
      this.pending.delete(t);
      act();
    }, ms);
    this.pending.set(t, act);
  }

  /** Counts a number up in its element. */
  count(el: HTMLElement, to: number, ms = 900): void {
    if (this.quick || to < 2) {
      el.textContent = String(to);
      return;
    }
    el.textContent = '0';
    this.counters.set(el, { to, start: performance.now(), ms });
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }
  private readonly tick = (now: number): void => {
    this.counters.forEach(({ to, start, ms }, el) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms));
      el.textContent = String(Math.round(to * (1 - (1 - t) ** 3)));
      if (t >= 1) this.counters.delete(el);
    });
    this.frame = this.counters.size ? requestAnimationFrame(this.tick) : 0;
  };

  /** Everything still to come happens now. */
  skip(): void {
    this.quick = true;
    while (this.pending.size) {
      const all = [...this.pending];
      this.pending.clear();
      for (const [t, act] of all) {
        clearTimeout(t);
        act();
      }
    }
    this.counters.forEach(({ to }, el) => {
      el.textContent = String(to);
    });
    this.counters.clear();
  }
  stop(): void {
    this.pending.forEach((_, t) => clearTimeout(t));
    this.pending.clear();
    this.counters.clear();
    cancelAnimationFrame(this.frame);
  }
}
