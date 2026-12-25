/** Runs one change of screen after the other. One that a newer call has overtaken before its turn is left out. */
export class Changes {
  private busy: Promise<void> = Promise.resolve();
  private newest = 0;

  /**
   * Settles when its turn is over, also when it was left out. `failed` may put things right before the next turn;
   * if it cannot, the caller is told and the next turn comes all the same.
   */
  run(change: () => Promise<void>, failed: (err: unknown) => Promise<void> | void): Promise<void> {
    const mine = ++this.newest;
    const turn = this.busy.then(async () => {
      if (mine !== this.newest) return;
      try {
        await change();
      } catch (err) {
        await failed(err);
      }
    });
    this.busy = turn.catch(() => {});
    return turn;
  }
}
