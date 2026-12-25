import type { Seat } from '../core/layout';
import { rngOf, shuffle } from './random';

export const BIOMES = ['meadow', 'oakwood', 'autumn', 'snow', 'heath', 'desert', 'marsh', 'cherry', 'volcano'] as const;
export type Biome = (typeof BIOMES)[number];

/** How a landscape shapes the ground: `hills` rough or gentle, `beach` likes sand at the coast, `rise` lifts or lowers it. */
export const LIE: Record<Biome, { hills: number; beach: number; rise: number; terraces: number }> = {
  meadow: { hills: 0.5, beach: 0.12, rise: 0, terraces: 0 },
  oakwood: { hills: 0.8, beach: -0.05, rise: 0, terraces: 0.3 },
  autumn: { hills: 0.9, beach: -0.05, rise: 0.05, terraces: 0.5 },
  snow: { hills: 1.3, beach: -0.3, rise: 0.22, terraces: 0.8 },
  heath: { hills: 0.9, beach: -0.1, rise: 0.05, terraces: 0.7 },
  desert: { hills: 0.8, beach: 0.3, rise: -0.05, terraces: 1 },
  marsh: { hills: 0.25, beach: 0.1, rise: -0.16, terraces: 0 },
  cherry: { hills: 0.6, beach: 0.05, rise: 0, terraces: 0.4 },
  volcano: { hills: 1.1, beach: -0.35, rise: 0.1, terraces: 0.9 },
};

/** What grows high up, in the middle and near the sea. The first of `high` always comes, so every map has a cold top. */
const HIGH: Biome[] = ['volcano', 'heath', 'autumn'];
const MIDDLE: Biome[] = ['oakwood', 'autumn', 'cherry', 'meadow', 'heath'];
const LOW: Biome[] = ['desert', 'marsh', 'meadow', 'cherry', 'oakwood'];

/**
 * Landscapes come in regions of a few territories that belong together, not one per territory: that is what makes
 * a map look grown. The same map always gets the same ones.
 */
export function assignBiomes(seats: readonly Seat[], levels: ArrayLike<number>, seed: number): Biome[] {
  const n = seats.length;
  if (!n) return [];
  const rng = rngOf(seed + 101),
    regions = Math.max(Math.min(n, 4), Math.min(11, Math.round(n / 3.2)));
  // middles of regions: always the territory farthest from all chosen ones
  const mids = [Math.floor(rng() * n)],
    away = seats.map(() => 1e9);
  while (mids.length < regions) {
    const last = seats[mids[mids.length - 1]];
    let best = 0;
    seats.forEach((s, i) => {
      away[i] = Math.min(away[i], Math.hypot(s.x - last.x, s.z - last.z));
      if (away[i] > away[best]) best = i;
    });
    mids.push(best);
  }
  const member = seats.map((s) =>
    mids.reduce(
      (b, m, k) =>
        Math.hypot(s.x - seats[m].x, s.z - seats[m].z) < Math.hypot(s.x - seats[mids[b]].x, s.z - seats[mids[b]].z)
          ? k
          : b,
      0,
    ),
  );
  const height = mids.map((_, k) => {
    let sum = 0,
      c = 0;
    member.forEach((m, i) => {
      if (m === k) {
        sum += levels[i];
        c++;
      }
    });
    return sum / Math.max(1, c);
  });
  const order = mids.map((_, k) => k).sort((a, b) => height[b] - height[a]);

  const decks = [['snow', ...shuffle([...HIGH], rng)], shuffle([...MIDDLE], rng), shuffle([...LOW], rng)] as Biome[][];
  const used = new Set<Biome>(),
    of = new Array<Biome>(regions);
  order.forEach((k, rank) => {
    const deck = decks[Math.min(2, Math.floor((rank / regions) * 3))];
    const pick =
      deck.find((b) => !used.has(b)) ?? BIOMES.find((b) => !used.has(b) && b !== 'snow') ?? deck[rank % deck.length];
    used.add(pick);
    of[k] = pick;
  });
  return member.map((k) => of[k]);
}
