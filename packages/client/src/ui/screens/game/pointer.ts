import { POWER_UPS, type GameState } from '@dicewars/shared';
import type { Odds } from './odds';

/** Playing without a mouse: the arrow keys go from land to land the way they lie on the screen. */
export type Direction = 'left' | 'right' | 'up' | 'down';
interface Point {
  x: number;
  y: number;
}

const ALONG: Record<Direction, Point> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
/** A land beside the way counts as this much further than one straight ahead. */
const ASIDE = 2.4;

/** The next land in this direction, `from` itself if there is none. */
export function landTowards(
  dir: Direction,
  from: number,
  lands: readonly number[],
  pos: (id: number) => Point,
): number {
  const a = pos(from),
    d = ALONG[dir];
  let best = from,
    least = Infinity;
  for (const id of lands) {
    if (id === from) continue;
    const b = pos(id),
      x = b.x - a.x,
      y = b.y - a.y,
      on = x * d.x + y * d.y,
      off = Math.abs(x * d.y) + Math.abs(y * d.x);
    if (on <= 0.5) continue;
    const way = Math.hypot(on, off * ASIDE);
    if (way < least) {
      least = way;
      best = id;
    }
  }
  return best;
}

/** Where the arrow keys begin: the strongest land that can attack, else the strongest of the player, else the first. */
export function firstLand(state: GameState, player: number | undefined, attackable: readonly number[]): number {
  const own = attackable.length ? attackable : state.territories.filter((t) => t.owner === player).map((t) => t.id);
  return own.reduce((best, id) => (state.territories[id].dice > state.territories[best].dice ? id : best), own[0] ?? 0);
}

/** One land in words, for those who hear the match instead of seeing it. */
export function landWords(o: {
  state: GameState;
  id: number;
  name: string;
  visible: boolean;
  player?: number;
  odds?: Odds;
  ready?: boolean;
}): string {
  const { state, id, name, visible, player, odds, ready } = o,
    t = state.territories[id];
  if (!visible) return `${name}, hidden in the fog`;
  return [
    name,
    t.owner === player ? 'your land' : (state.players[t.owner]?.name ?? 'unknown'),
    `${t.dice} ${t.dice === 1 ? 'die' : 'dice'}`,
    t.powerUp && POWER_UPS[t.powerUp].label,
    odds && `${odds.percent}% to win`,
    ready && 'can attack',
  ]
    .filter(Boolean)
    .join(', ');
}
