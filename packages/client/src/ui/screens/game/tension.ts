import type { GameState } from '@dicewars/shared';

/**
 * How much hangs in the balance, 0..1, for the music. Rises as one realm swallows the others, and for the player
 * at this computer with every land that a stronger neighbour could take.
 */
export function tensionOf(state: GameState, player: number | undefined): number {
  const total = Math.max(1, state.territories.length),
    share = (i: number) => state.territories.filter((t) => t.owner === i).length / total;
  const shares = state.players.map((p) => (p.isAlive ? share(p.id) : 0)),
    leader = Math.max(0, ...shares),
    even = 1 / Math.max(1, state.players.length);
  let v = Math.max(0, (leader - even) / (1 - even)) * 0.9;
  if (player !== undefined && state.players[player]?.isAlive) {
    const own = state.territories.filter((t) => t.owner === player),
      threatened = own.filter((t) =>
        t.neighbors.some((n) => {
          const x = state.territories[n];
          return x && x.owner !== player && x.owner >= 0 && x.dice > t.dice + 1;
        }),
      );
    const danger = own.length ? threatened.length / own.length : 1,
      small = Math.max(0, 1 - shares[player] / even);
    v = Math.max(v, danger * 0.45 + small * 0.55);
  }
  return Math.min(1, Math.max(0, v));
}
