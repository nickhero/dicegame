import type { WireGameState } from '@dicewars/shared';
import type { ConnectionState, SocketClient } from '../../../network/SocketClient';
import type { LobbyClient } from '../../../network/LobbyClient';
import { messageOf } from '../login/expired';

export interface Seat {
  index: number;
  name: string;
  isAI: boolean;
  personality?: string;
  ready: boolean;
  connected: boolean;
  userId?: string;
}
export interface ChatLine {
  playerIndex: number;
  senderName: string;
  message: string;
  timestamp: string;
}

export interface RoomEvents {
  /** Seats, ready states or the status line changed. */
  onChange(): void;
  onArrived(seat: Seat): void;
  onLeft(seat: Seat): void;
  onChat(line: ChatLine): void;
  /** The match begins; nobody listens to the socket any more, it belongs to the match now. */
  onStart(state: WireGameState): void;
  /** Nothing to wait for any more, and why. */
  onClosed(reason: string): void;
}
export interface RoomOptions {
  gameId: string;
  isCreator: boolean;
  maxPlayers?: number;
  socket: SocketClient;
  token: string;
  userId: string;
  lobby: LobbyClient;
  events: RoomEvents;
}

const HOST_SEAT = 0;

/** A room before the match: who sits where, who is ready, and the way into the match. No pictures. */
export class Room {
  seats: Seat[] = [];
  maxPlayers: number;
  ready = false;
  /** The line under the table. */
  status: { text: string; bad: boolean } = { text: 'Connecting...', bad: false };
  phase: 'connecting' | 'open' | 'lost' | 'failed' | 'starting' | 'closed' = 'connecting';
  private off: (() => void)[] = [];

  constructor(private readonly o: RoomOptions) {
    this.maxPlayers = o.maxPlayers ?? 4;
  }

  get isCreator(): boolean {
    return this.o.isCreator;
  }
  get socket(): SocketClient {
    return this.o.socket;
  }
  get me(): Seat | undefined {
    return this.seats.find((s) => s.userId === this.o.userId);
  }
  /** All people are ready and there is somebody to play against. */
  get canStart(): boolean {
    const people = this.seats.filter((s) => !s.isAI);
    return (
      this.phase === 'open' &&
      this.isCreator &&
      people.length > 0 &&
      people.every((s) => s.ready) &&
      this.seats.length >= 2
    );
  }

  async connect(): Promise<void> {
    this.phase = 'connecting';
    this.say('Connecting...');
    try {
      await this.o.socket.connect(this.o.token, '/game');
      if (this.gone()) return;
      this.listen();
      await this.enter();
    } catch (err) {
      if (this.gone()) return;
      this.unlisten();
      this.o.socket.disconnect();
      this.phase = 'failed';
      this.say(messageOf(err, 'Connection failed'), true);
    }
  }

  async toggleReady(): Promise<void> {
    if (this.phase !== 'open') return;
    const want = !this.ready;
    this.setReady(want);
    try {
      if (!(await this.o.socket.ready()).success) throw new Error();
    } catch {
      this.setReady(!want);
      this.say('Failed to update ready status', true);
    }
  }
  async start(): Promise<void> {
    if (!this.canStart) return;
    this.phase = 'starting';
    this.say('Starting game...');
    try {
      const r = await this.o.socket.startGame(this.o.gameId);
      if (!r.success) this.notStarted(r.error?.message || 'Failed to start');
    } catch (err) {
      this.notStarted(messageOf(err, 'Failed to start game'));
    }
  }
  chat(text: string): void {
    const t = text.trim();
    if (t) this.o.socket.sendChat(t);
  }

  /** Gives the seat back. Does not wait for a server that no longer answers. */
  async leave(): Promise<void> {
    this.close();
    try {
      await Promise.race([this.o.socket.leaveGame(), new Promise((r) => setTimeout(r, 1200))]);
    } catch {
      /* the server notices the closed connection */
    }
    this.o.socket.disconnect();
  }
  /** Stops listening. The socket stays open: after `onStart` the match goes on with it. */
  close(): void {
    this.phase = 'closed';
    this.unlisten();
  }

  private gone(): boolean {
    return this.phase === 'closed';
  }
  private say(text: string, bad = false): void {
    this.status = { text, bad };
    this.o.events.onChange();
  }
  private notStarted(message: string): void {
    if (this.phase !== 'starting') return;
    this.phase = 'open';
    this.say(message, true);
  }
  private finish(reason: string): void {
    if (this.gone()) return;
    this.close();
    this.o.socket.disconnect();
    this.o.events.onClosed(reason);
  }
  private setReady(ready: boolean): void {
    this.ready = ready;
    const me = this.me;
    if (me) me.ready = ready;
    this.o.events.onChange();
  }

  private async enter(): Promise<void> {
    const r = await this.o.socket.joinGame(this.o.gameId);
    if (this.gone()) return;
    if (!r.success) {
      this.finish(r.error?.message ?? 'Failed to join');
      return;
    }
    const data = r.data as unknown as { players?: Seat[]; maxPlayers?: number } | undefined;
    if (data?.maxPlayers) this.maxPlayers = data.maxPlayers;
    if (data?.players) {
      this.seats = data.players.map((p) => ({ ...p }));
      this.ready = this.me?.ready ?? false;
    }
    this.phase = 'open';
    this.say('Waiting for players...');
  }

  private listen(): void {
    const { socket, events, userId } = this.o;
    this.unlisten();
    const joined = (d: { playerIndex: number; name: string; isAI: boolean; userId?: string }) => {
      if (this.seats.some((s) => s.index === d.playerIndex)) return;
      const seat: Seat = {
        index: d.playerIndex,
        name: d.name,
        isAI: d.isAI,
        ready: d.isAI,
        connected: true,
        userId: d.userId,
      };
      this.seats.push(seat);
      events.onArrived(seat);
      events.onChange();
    };
    const left = (d: { playerIndex: number }) => {
      const seat = this.seats.find((s) => s.index === d.playerIndex);
      this.seats = this.seats.filter((s) => s !== seat);
      if (seat?.userId === userId) {
        void this.takeSeatAgain();
        return;
      }
      if (seat) events.onLeft(seat);
      events.onChange();
      if (!this.isCreator) void this.checkClosed(d.playerIndex === HOST_SEAT);
    };
    const readied = (d: { userId: string; ready: boolean }) => {
      for (const s of this.seats) if (s.userId === d.userId) s.ready = d.ready;
      if (d.userId === userId) this.ready = d.ready;
      events.onChange();
    };
    const begun = (state: WireGameState) => {
      this.close();
      events.onStart(state);
    };
    const said = (line: ChatLine) => events.onChat(line);
    socket.on('game:playerJoined', joined);
    socket.on('game:playerLeft', left);
    socket.on('game:readyState', readied);
    socket.on('game:stateUpdate', begun);
    socket.on('game:chat', said);
    this.off = [
      () => socket.off('game:playerJoined', joined),
      () => socket.off('game:playerLeft', left),
      () => socket.off('game:readyState', readied),
      () => socket.off('game:stateUpdate', begun),
      () => socket.off('game:chat', said),
      socket.onConnectionStateChange((s) => void this.connection(s)),
    ];
  }
  private unlisten(): void {
    this.off.forEach((f) => f());
    this.off = [];
  }

  /** The server closes a room when its host leaves, but only says that somebody left. */
  private async checkClosed(hostLeft: boolean): Promise<void> {
    const status = await this.o.lobby.getGame(this.o.gameId).then(
      (g) => g.status,
      () => (hostLeft ? 'abandoned' : 'waiting'),
    );
    if (status === 'abandoned') this.finish('The host has left, the room is closed.');
  }

  /** The server gives a seat away as soon as its connection breaks. A guest can take a new one, a host has lost the room. */
  private async connection(state: ConnectionState): Promise<void> {
    if (state === 'disconnected' && (this.phase === 'open' || this.phase === 'starting')) {
      this.phase = 'lost';
      this.ready = false;
      this.say('Connection lost. Trying to reach the server...', true);
      return;
    }
    if (state === 'connected' && this.phase === 'lost') await this.takeSeatAgain();
  }
  private async takeSeatAgain(): Promise<void> {
    if (this.isCreator) {
      this.finish('The connection broke, so the room was closed.');
      return;
    }
    try {
      // the server may not have noticed the break yet, then the old seat is still there
      await this.o.lobby.joinGame(this.o.gameId).catch((err: unknown) => {
        if (messageOf(err, '') !== 'Already in this game') throw err;
      });
      if (!this.gone()) await this.enter();
    } catch (err) {
      this.finish(`You lost your seat: ${messageOf(err, 'the room is gone')}`);
    }
  }
}
