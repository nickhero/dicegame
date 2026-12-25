import type { GameRoomSummary } from '@dicewars/shared';
import type { SocketClient } from '../../../network/SocketClient';
import type { LobbyClient } from '../../../network/LobbyClient';

export interface LiveGamesEvents {
  onGames(games: readonly GameRoomSummary[]): void;
  /** The list could not be read. The next try comes by itself. */
  onError(err: unknown): void;
}
const POLL_MS = 5000;

/** The open games: told by the server as they change, and asked for every few seconds in case that connection fails. */
export class LiveGames {
  private games: GameRoomSummary[] = [];
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly unsubscribe: (() => void)[] = [];
  private closed = false;

  constructor(
    private readonly lobby: LobbyClient,
    private readonly socket: SocketClient,
    private readonly events: LiveGamesEvents,
  ) {}

  start(token: string): void {
    this.timer = setInterval(() => void this.refresh(), POLL_MS);
    void this.refresh();
    this.socket.connect(token, '/lobby').then(
      () => {
        if (this.closed) this.socket.disconnect();
      },
      () => this.socket.disconnect(),
    );
    // the socket exists from here on, so nothing sent right after the connection is missed
    this.lobby.setLobbySocket(this.socket);
    this.unsubscribe.push(this.lobby.onGameListUpdate((games) => this.set(games)));
    const created = (g: GameRoomSummary) => this.set([...this.games.filter((x) => x.id !== g.id), g]);
    const updated = (g: GameRoomSummary) => this.set(this.games.map((x) => (x.id === g.id ? g : x)));
    const removed = (id: string) => this.set(this.games.filter((x) => x.id !== id));
    const count = ({ gameId, count: n }: { gameId: string; count: number }) =>
      this.set(
        n === 0
          ? this.games.filter((x) => x.id !== gameId)
          : this.games.map((x) => (x.id === gameId ? { ...x, playerCount: n } : x)),
      );
    this.socket.on('lobby:gameCreated', created);
    this.socket.on('lobby:gameUpdated', updated);
    this.socket.on('lobby:gameRemoved', removed);
    this.socket.on('lobby:playerCount', count);
    this.unsubscribe.push(() => {
      this.socket.off('lobby:gameCreated', created);
      this.socket.off('lobby:gameUpdated', updated);
      this.socket.off('lobby:gameRemoved', removed);
      this.socket.off('lobby:playerCount', count);
    });
  }

  async refresh(): Promise<void> {
    try {
      const games = await this.lobby.getGames();
      if (!this.closed) this.set(games);
    } catch (err) {
      if (!this.closed) this.events.onError(err);
    }
  }
  stop(): void {
    this.closed = true;
    clearInterval(this.timer);
    this.unsubscribe.forEach((off) => off());
    this.socket.disconnect();
  }

  private set(games: GameRoomSummary[]): void {
    if (this.closed) return;
    this.games = [...games].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    this.events.onGames(this.games);
  }
}
