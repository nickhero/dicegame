/** Things to do later, in world time: slow motion slows them, too. Promises made here always resolve, even when no pictures are drawn. */
export class Schedule {
  private list: { in: number; run: () => void }[] = [];
  private readonly open = new Set<() => void>();

  after(seconds: number, run: () => void): void {
    this.list.push({ in: seconds, run });
  }
  /** Resolves after `seconds` of world time; a hidden page has to wait about twice as long at most. */
  wait(seconds: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
          if (!this.open.delete(done)) return;
          clearTimeout(net);
          resolve();
        },
        net = setTimeout(done, seconds * 2000 + 500);
      this.open.add(done);
      this.after(seconds, done);
    });
  }
  update(dt: number): void {
    if (!this.list.length) return;
    const due = this.list.filter((e) => (e.in -= dt) <= 0);
    if (!due.length) return;
    this.list = this.list.filter((e) => e.in > 0);
    for (const e of due) e.run();
  }
  clear(): void {
    this.list = [];
    for (const done of [...this.open]) done();
  }
}
