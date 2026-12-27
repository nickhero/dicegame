import { vi } from 'vitest';
import {
  createAllianceState,
  createInitialGameState,
  createPlayer,
  PLAYER_COLORS,
  type GameState,
  type WireGameState,
} from '@dicewars/shared';
import type { BattleAnimationData, IGameController } from '../../src/controllers/GameController';

type Land = [owner: number, dice: number, ...neighbours: number[]];

/** A little world: every land is one cell. Neighbours count in both directions. */
export function world(
  lands: Land[],
  o: { players?: number; human?: number | null; current?: number; pacts?: [number, number][] } = {},
): GameState {
  const near = lands.map((l) => new Set(l.slice(2)));
  lands.forEach((l, i) => l.slice(2).forEach((n) => near[n].add(i)));
  const territories = lands.map(([owner, dice], id) => ({
    id,
    owner,
    dice,
    cells: [{ x: id * 2, y: id % 3 }],
    center: { x: id, y: 0 },
    neighbors: [...near[id]],
  }));
  const count = o.players ?? Math.max(...lands.map((l) => l[0])) + 1,
    human = o.human === undefined ? 0 : o.human;
  const players = Array.from({ length: count }, (_, i) =>
    createPlayer(
      i,
      i === human ? 'Ada' : `AI ${i}`,
      i === human,
      PLAYER_COLORS[i],
      i === human ? undefined : 'balanced',
    ),
  );
  const state = createInitialGameState(
    territories,
    players,
    new Map(territories.map((t) => [t.id, new Set(t.neighbors)])),
  );
  state.currentPlayerIndex = o.current ?? 0;
  if (o.pacts) {
    state.allianceState = createAllianceState(count);
    state.allianceState.alliances = o.pacts.map(([a, b]) => ({
      player1: Math.min(a, b),
      player2: Math.max(a, b),
      createdTurn: 1,
      duration: 3,
    }));
  }
  return state;
}

export const fight = (
  from: number,
  to: number,
  won: boolean,
  by: [number, number],
  over: Partial<BattleAnimationData> = {},
): BattleAnimationData => ({
  attackerId: from,
  defenderId: to,
  attackerDice: [6, 5],
  defenderDice: [won ? 1 : 6, won ? 2 : 6],
  attackerTotal: 11,
  defenderTotal: won ? 3 : 12,
  attackerWon: won,
  conquered: won,
  attackerPlayerIndex: by[0],
  defenderPlayerIndex: by[1],
  ...over,
});

/** The board as a list of what it was told. */
export function fakeBoard(log: string[] = []) {
  let release: (() => void) | null = null;
  return {
    log,
    sync: vi.fn((s: GameState) => {
      log.push(`sync ${s.territories.map((t) => `${t.owner}:${t.dice}`).join(' ')}`);
    }),
    setTurn: vi.fn((t: number, p: number) => {
      log.push(`turn ${t} of ${p}`);
    }),
    battle: vi.fn((b: BattleAnimationData, _o: { speed: number; spotlight: boolean }) => {
      log.push(`battle ${b.attackerId}>${b.defenderId}`);
      return new Promise<void>((r) => {
        release = r;
      });
    }),
    skipBattle: vi.fn(() => {
      release?.();
    }),
    reinforce: vi.fn(async (d: ReadonlyMap<number, number>) => {
      log.push(`dice ${[...d].map(([id, n]) => `${id}+${n}`).join(' ')}`);
    }),
    powerUpUsed: vi.fn(),
    eliminated: vi.fn((p: number) => {
      log.push(`fallen ${p}`);
    }),
    finale: vi.fn(async (p: number, won: boolean) => {
      log.push(`finale ${p} ${won}`);
    }),
    /** The running fight comes to its end. */
    finish: () => {
      const r = release;
      release = null;
      r?.();
    },
    get fighting() {
      return release !== null;
    },
  };
}

export function fakeController(state: GameState, over: Partial<IGameController> = {}): IGameController {
  return {
    isOnline: false,
    getState: () => state,
    getLocalPlayerIndex: () => 0,
    attack: vi.fn(async () => true),
    endTurn: vi.fn(async () => {}),
    usePowerUp: vi.fn(async () => true),
    surrender: vi.fn(async () => {}),
    undo: vi.fn(async () => true),
    canUndo: vi.fn(() => true),
    proposeAlliance: vi.fn(async () => true),
    respondAlliance: vi.fn(async () => {}),
    pause: vi.fn(),
    resume: vi.fn(),
    setSpeed: vi.fn(),
    sendChat: vi.fn(),
    destroy: vi.fn(),
    ...over,
  };
}

export const wire = (s: GameState, over: Partial<WireGameState> = {}): WireGameState => ({
  territories: s.territories.map((t) => ({
    id: t.id,
    cells: t.cells.map((c) => [c.x, c.y] as [number, number]),
    center: [t.center.x, t.center.y],
    neighborIds: t.neighbors,
    owner: t.owner,
    dice: t.dice,
    visible: true,
  })),
  players: s.players.map((p, i) => ({
    index: i,
    name: p.name,
    color: p.color,
    isAI: !p.isHuman,
    alive: p.isAlive,
    territoryCount: 0,
    reserveDice: 0,
    connected: true,
  })),
  currentPlayerIndex: s.currentPlayerIndex,
  turnNumber: s.turnNumber,
  phase: 'selectingAttacker',
  alliances: [],
  alliancesEnabled: true,
  powerUpLocations: [],
  gameOver: false,
  winner: null,
  turnTimerRemaining: null,
  localPlayerIndex: 0,
  ...over,
});
export const settle = async (n = 30): Promise<void> => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
