import { vi } from 'vitest';
import type { GameRoomSummary } from '@dicewars/shared';
import type { App } from '../../src/app/app';
import type { ConnectionState } from '../../src/network/SocketClient';

type Handler = (...args: never[]) => void;

/** A socket without a server: `tell` plays the server. */
export class FakeSocket {
  handlers = new Map<string, Set<Handler>>();
  states = new Set<(s: ConnectionState) => void>();
  connect = vi.fn(async (_token: string, _namespace?: string) => {});
  disconnect = vi.fn();
  joinGame = vi.fn(async (_id: string): Promise<unknown> => ({ success: true, data: { players: [], maxPlayers: 4 } }));
  leaveGame = vi.fn(async () => ({ success: true }));
  ready = vi.fn(async () => ({ success: true }));
  sendChat = vi.fn();
  startGame = vi.fn(async (_id: string): Promise<unknown> => ({ success: true }));
  on(event: string, h: Handler) {
    (this.handlers.get(event) ?? this.handlers.set(event, new Set()).get(event)!).add(h);
  }
  off(event: string, h: Handler) {
    this.handlers.get(event)?.delete(h);
  }
  onConnectionStateChange(h: (s: ConnectionState) => void) {
    this.states.add(h);
    return () => {
      this.states.delete(h);
    };
  }
  tell(event: string, ...args: unknown[]) {
    [...(this.handlers.get(event) ?? [])].forEach((h) => (h as (...a: unknown[]) => void)(...args));
  }
  state(s: ConnectionState) {
    [...this.states].forEach((h) => h(s));
  }
  get listeners(): number {
    return [...this.handlers.values()].reduce((n, s) => n + s.size, 0) + this.states.size;
  }
}

export const room = (over: Partial<GameRoomSummary> = {}): GameRoomSummary => ({
  id: 'room-1',
  name: 'Iron Coast',
  creatorName: 'Marlow',
  status: 'waiting',
  playerCount: 1,
  maxPlayers: 4,
  hasPassword: false,
  createdAt: '2026-01-01T10:00:00Z',
  config: {
    mapShape: 'islands',
    gridType: 'square',
    territoryCount: 28,
    speed: 'normal',
    powerUps: true,
    fogOfWar: false,
    alliances: true,
  },
  ...over,
});

export function fakeLobby() {
  const handlers = new Set<(g: GameRoomSummary[]) => void>();
  return {
    getGames: vi.fn(async (): Promise<GameRoomSummary[]> => []),
    getGame: vi.fn(async (id: string) => room({ id })),
    joinGame: vi.fn(async (_id: string, _password?: string) => {}),
    resolveInvite: vi.fn(async (_code: string): Promise<GameRoomSummary | null> => null),
    setLobbySocket: vi.fn(),
    onGameListUpdate: vi.fn((h: (g: GameRoomSummary[]) => void) => {
      handlers.add(h);
      return () => {
        handlers.delete(h);
      };
    }),
    push: (g: GameRoomSummary[]) => handlers.forEach((h) => h(g)),
    getMatchHistory: vi.fn(async (_limit?: number, _offset?: number): Promise<unknown[]> => []),
    getMatchDetails: vi.fn(async (_id: string): Promise<unknown> => ({ recording: null })),
    deleteMatch: vi.fn(async (_id: string) => {}),
    getUserStats: vi.fn(async (): Promise<unknown> => ({
      totalGames: 10,
      wins: 4,
      losses: 6,
      winRate: 40,
      averageTurnCount: 17,
      longestWinStreak: 2,
    })),
    getLeaderboard: vi.fn(async (_limit?: number): Promise<unknown[]> => []),
  };
}

/** The app as the screens see it, without world and sound. */
export function fakeApp(o: { loggedIn?: boolean; user?: { id: string; name: string; isGuest: boolean } } = {}) {
  const lobby = fakeLobby(),
    socket = new FakeSocket();
  let loggedIn = o.loggedIn ?? true;
  const user = o.user ?? { id: 'me', name: 'Ada', isGuest: true };
  const signIn = async () => {
    loggedIn = true;
    return { token: 't', user };
  };
  const auth = {
    isAuthenticated: () => loggedIn,
    getToken: () => (loggedIn ? 't' : null),
    getUser: () => (loggedIn ? user : null),
    loginAsGuest: vi.fn(signIn),
    login: vi.fn(signIn),
    register: vi.fn(signIn),
  };
  const world = {
    backdrop: vi.fn(),
    close: vi.fn(),
    open: vi.fn(async () => {}),
    sync: vi.fn(),
    setFocus: vi.fn(),
    setTurn: vi.fn(),
    reveal: vi.fn(),
    visit: vi.fn(),
    chart: vi.fn(() => null),
    framed: vi.fn(() => null),
    moveTo: vi.fn(),
    zoomBy: vi.fn(),
    toggleWhole: vi.fn(),
    battle: vi.fn(async () => {}),
    skipBattle: vi.fn(),
    reinforce: vi.fn(async () => {}),
    powerUpUsed: vi.fn(),
    eliminated: vi.fn(),
    setInsets: vi.fn(),
    showcase: vi.fn(),
    arrive: vi.fn(async () => {}),
    finale: vi.fn(async () => {}),
    screenPos: vi.fn(() => ({ x: 0, y: 0 })),
    setMood: vi.fn(),
  };
  const app = {
    session: {
      auth,
      get lobby() {
        return loggedIn ? lobby : null;
      },
      newSocket: () => socket,
      logout: vi.fn(() => {
        loggedIn = false;
      }),
    },
    settings: {
      get: () => ({ calm: false, muted: false, quality: 'high', cinematic: true, volumes: {} }),
      on: () => () => {},
    },
    world,
    audio: { play: vi.fn(), setScene: vi.fn(), setMood: vi.fn(), setTension: vi.fn() },
    go: vi.fn(async () => {}),
    route: null,
  };
  return {
    app: app as unknown as App,
    go: app.go,
    world,
    audio: app.audio,
    auth,
    lobby,
    socket,
    logout: app.session.logout,
  };
}

/** Puts a screen into the page as the app does. */
export async function show<S extends { el: HTMLElement; enter?(): void | Promise<void> }>(
  screen: S | Promise<S>,
): Promise<S> {
  document.body.innerHTML = '<div id="ui"></div>';
  const s = await screen;
  document.querySelector('#ui')!.append(s.el);
  void s.enter?.();
  await Promise.resolve();
  return s;
}
export const flush = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
export const buttonOf = (el: ParentNode, text: string | RegExp): HTMLButtonElement => {
  const b = [...el.querySelectorAll('button')].find((x) =>
    typeof text === 'string'
      ? (x.textContent ?? '').includes(text) || x.title === text
      : text.test(x.textContent ?? ''),
  );
  if (!b) throw new Error(`No button "${text}" in ${el instanceof Element ? el.textContent : ''}`);
  return b;
};
