import type { GameState } from '@dicewars/shared';

/** From where somebody looks at a match. */
export interface Seat {
  /** The player of the person at this computer; undefined while only watching. */
  player: number | undefined;
  online: boolean;
  spectator: boolean;
}

export function seatOf(state: GameState, o: { online: boolean; spectator: boolean; index?: number }): Seat {
  const { online, spectator, index } = o;
  if (spectator || (index !== undefined && index < 0)) return { player: undefined, online, spectator: true };
  const human = state.players.findIndex((p) => p.isHuman);
  return { player: index ?? (human >= 0 ? human : 0), online, spectator: false };
}

export const isOver = (state: GameState): boolean => state.phase === 'gameOver' || state.winner !== null;

/** Is the match waiting for the person at this computer? */
export function isMyTurn(state: GameState, seat: Seat): boolean {
  const p = state.players[state.currentPlayerIndex];
  if (seat.spectator || isOver(state) || !p?.isHuman || !p.isAlive) return false;
  return !seat.online || seat.player === undefined || state.currentPlayerIndex === seat.player;
}

/** What the status line says while nobody has done anything yet. */
export function statusOf(state: GameState, seat: Seat): string {
  const name = state.players[state.currentPlayerIndex]?.name;
  if (isOver(state)) return 'The war is over';
  if (seat.spectator) return seat.online ? 'Spectating online match' : 'Spectator mode — watching AI battle';
  if (isMyTurn(state, seat))
    return seat.online ? 'Your turn — select a territory to attack from' : 'Select a territory to attack from';
  return seat.online ? `Waiting for ${name ?? 'opponent'}...` : `${name ?? 'Opponent'} is thinking...`;
}
