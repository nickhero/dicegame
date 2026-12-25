import { areAllied, getVisibleTerritories, type Alliance, type GameState } from '@dicewars/shared';
import type { BattleAnimationData } from '../../../controllers/GameController';

/**
 * The controllers change one and the same state while the picture is still telling what happened before.
 * So the picture works with copies: everything that can change is copied, the shape of the land is shared.
 */
export function snapshot(state: GameState): GameState {
  const a = state.allianceState;
  return {
    ...state,
    territories: state.territories.map((t) => ({ ...t })),
    players: state.players.map((p) => ({ ...p })),
    consecutiveDesperate: new Map(state.consecutiveDesperate),
    allianceState: a && {
      alliances: a.alliances.map((x) => ({ ...x })),
      proposals: [...a.proposals],
      reputation: new Map(a.reputation),
      betrayals: new Map(a.betrayals),
    },
  };
}

/** What the board looks like after a fight, for the time until the server says it. Land in fog stays as it is. */
export function afterBattle(before: GameState, b: BattleAnimationData): GameState {
  const next = snapshot(before),
    from = next.territories[b.attackerId],
    to = next.territories[b.defenderId];
  if (!from || !to) return next;
  if (from.owner >= 0) {
    if (from.powerUp === 'charge') from.powerUp = undefined;
    if (b.conquered && to.owner >= 0) {
      to.owner = b.attackerPlayerIndex ?? from.owner;
      to.dice = Math.max(1, from.dice - 1);
    }
    from.dice = 1;
  }
  if (to.powerUp === 'shield') to.powerUp = undefined;
  if (next.allianceState && isBetrayal(before, b))
    next.allianceState.alliances = next.allianceState.alliances.filter(
      (a) =>
        !(
          a.player1 === Math.min(b.attackerPlayerIndex!, b.defenderPlayerIndex!) &&
          a.player2 === Math.max(b.attackerPlayerIndex!, b.defenderPlayerIndex!)
        ),
    );
  return next;
}

/** A fight between allies ends their pact. */
export const isBetrayal = (before: GameState, b: BattleAnimationData): boolean =>
  !!before.allianceState &&
  b.attackerPlayerIndex !== undefined &&
  b.defenderPlayerIndex !== undefined &&
  areAllied(before.allianceState, b.attackerPlayerIndex, b.defenderPlayerIndex);

/** Dice a player gained between two states on land that was theirs before. */
export function gains(before: GameState, after: GameState, player: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const t of after.territories) {
    const b = before.territories[t.id];
    if (b && t.owner === player && b.owner === player && t.dice > b.dice) out.set(t.id, t.dice - b.dice);
  }
  return out;
}

/** Who was alive before and is not any more. */
export const fallen = (before: GameState, after: GameState): number[] =>
  after.players.filter((p, i) => !p.isAlive && before.players[i]?.isAlive).map((p) => p.id);

const pair = (a: Alliance): string => `${Math.min(a.player1, a.player2)}-${Math.max(a.player1, a.player2)}`;
export function pactChanges(before: GameState, after: GameState): { formed: Alliance[]; ended: Alliance[] } {
  const x = before.allianceState?.alliances ?? [],
    y = after.allianceState?.alliances ?? [],
    old = new Set(x.map(pair)),
    now = new Set(y.map(pair));
  return { formed: y.filter((a) => !old.has(pair(a))), ended: x.filter((a) => !now.has(pair(a))) };
}

/**
 * What a player sees in the fog: own land and what lies next to it. Who only watches, or has fallen, sees everything,
 * the same as on the server.
 */
export function visibleFor(state: GameState, player: number | undefined, fog: boolean): Set<number> | undefined {
  if (!fog || player === undefined || !state.players[player]?.isAlive || state.winner !== null) return undefined;
  // land next to a fresh conquest stays in the fog until the server has said what is there
  return new Set([...getVisibleTerritories(state, player)].filter((id) => state.territories[id].owner >= 0));
}

/**
 * A state with nothing in it that the fog hides, by the rules of the server. The server itself sends everybody the whole
 * land at the start, after a lost connection and when a player is handed over to the computer.
 */
export function inSight(state: GameState, player: number | undefined, fog: boolean): GameState {
  const seen = visibleFor(state, player, fog),
    pacts = state.allianceState;
  if (!seen) return state;
  return {
    ...state,
    territories: state.territories.map((t) => (seen.has(t.id) ? t : { ...t, owner: -1, dice: 0, powerUp: undefined })),
    players: state.players.map((p) => (p.id === player ? p : { ...p, reserveDice: 0 })),
    allianceState: pacts && {
      ...pacts,
      alliances: pacts.alliances.filter((a) => a.player1 === player || a.player2 === player),
    },
  };
}

/** Lands of a player that a single die holds against an enemy next door. */
export const weakLands = (state: GameState, player: number): number[] =>
  state.territories
    .filter(
      (t) =>
        t.owner === player &&
        t.dice === 1 &&
        t.neighbors.some((n) => state.territories[n] && state.territories[n].owner !== player),
    )
    .map((t) => t.id);
