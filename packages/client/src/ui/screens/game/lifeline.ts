import type { ConnectionState } from '../../../network/SocketClient';

export interface LifelinePort {
  state(s: ConnectionState): void;
  /** Seconds left until giving up; 0 = given up; null = all is well again. */
  lost(left: number | null): void;
  /** Takes the old seat again. False when the server will not have it. */
  rejoin(): Promise<boolean>;
}

/** Watches the way to the server. The socket finds back by itself; the seat in the match has to be asked for. */
export class Lifeline {
  private timer: ReturnType<typeof setInterval> | undefined;
  private left = 0;
  private broken = false;
  private readonly off: () => void;

  constructor(
    socket: { readonly state: ConnectionState; onConnectionStateChange(h: (s: ConnectionState) => void): () => void },
    private readonly port: LifelinePort,
    private readonly patience = 10,
  ) {
    port.state(socket.state);
    this.off = socket.onConnectionStateChange((s) => this.change(s));
  }

  private change(s: ConnectionState): void {
    this.port.state(s);
    if (s === 'disconnected' && !this.broken) {
      this.broken = true;
      this.left = this.patience;
      this.port.lost(this.left);
      this.timer = setInterval(() => {
        this.left--;
        if (this.left <= 0) clearInterval(this.timer);
        this.port.lost(Math.max(0, this.left));
      }, 1000);
    }
    if (s === 'connected' && this.broken) void this.rejoin();
  }
  private async rejoin(): Promise<void> {
    const ok = await this.port.rejoin().catch(() => false);
    if (!this.broken) return;
    clearInterval(this.timer);
    if (ok) this.broken = false;
    this.port.lost(ok ? null : 0);
  }
  /** Before leaving on purpose: closing the socket is no accident then. */
  stop(): void {
    this.broken = false;
    clearInterval(this.timer);
    this.off();
  }
}
