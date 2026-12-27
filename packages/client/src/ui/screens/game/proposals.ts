import type { AllianceProposal } from '@dicewars/shared';

export interface ProposalPort {
  ask(p: AllianceProposal): { answer: Promise<boolean>; close(): void };
  /** Still worth a question? */
  isOpen(p: AllianceProposal): boolean;
  answer(p: AllianceProposal, accept: boolean): Promise<void>;
  /** The match waits, or goes on. */
  hold(on: boolean): void;
  /** Another window is open. */
  occupied(): boolean;
}

/** Offers of peace on their way to the player: one question at a time, none that has become pointless. */
export class ProposalDesk {
  private readonly waiting: AllianceProposal[] = [];
  private current: { proposal: AllianceProposal; close(): void } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private readonly port: ProposalPort) {}

  offer(p: AllianceProposal): void {
    if ([this.current?.proposal, ...this.waiting].some((x) => x?.fromPlayer === p.fromPlayer)) return;
    this.waiting.push(p);
    this.next();
  }
  /** The state has changed: takes back questions nobody needs an answer to any more. */
  review(): void {
    if (this.current && !this.port.isOpen(this.current.proposal)) {
      const { close } = this.current;
      this.current = null;
      close();
      this.port.hold(false);
      this.next();
    }
  }

  private next(): void {
    clearTimeout(this.timer);
    if (this.current) return;
    while (this.waiting.length && !this.port.isOpen(this.waiting[0])) this.waiting.shift();
    if (!this.waiting.length) return;
    if (this.port.occupied()) {
      this.timer = setTimeout(() => this.next(), 400);
      return;
    }
    const proposal = this.waiting.shift()!;
    this.port.hold(true);
    const { answer, close } = this.port.ask(proposal),
      mine = { proposal, close };
    this.current = mine;
    void answer.then(async (accept) => {
      if (this.current !== mine) return;
      this.current = null;
      await this.port.answer(proposal, accept);
      this.port.hold(false);
      this.next();
    });
  }
  clear(): void {
    clearTimeout(this.timer);
    this.waiting.length = 0;
    const c = this.current;
    this.current = null;
    c?.close();
  }
}
