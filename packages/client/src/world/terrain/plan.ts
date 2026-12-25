import type { Biome } from './biomes';
import type { Land } from './land';
import { MODELS, type Kind } from './models';
import { Planner, type Spot, type Thing } from './planner';
import { planCoast, type Harbour } from './coast';
import { FACING, FREE } from './sight';

export interface House extends Thing {
  /** Dice the garrison needs before this house is built. */ need: number;
}
export interface Standard extends Spot {
  y: number;
  territory: number;
}

/** Everything that stands on the land, and where. Made from the layout alone: the same map always looks the same. */
export interface Plan {
  things: Thing[];
  houses: House[];
  standards: Standard[];
  harbours: Harbour[];
}

const ROOMY = [1.3, 1.15, 1, 0.85, 0.72] as const;
const LANDMARKS: Record<Biome, readonly Kind[]> = {
  meadow: ['windmill', 'chapel', 'keep'],
  oakwood: ['keep', 'watchtower'],
  autumn: ['chapel', 'keep'],
  snow: ['lodge', 'keep'],
  heath: ['camp', 'watchtower'],
  desert: ['camp', 'keep'],
  marsh: ['stiltHut', 'watchtower'],
  cherry: ['pagoda'],
  volcano: ['forge', 'forge', 'keep'],
};

/** The one or two large shapes a landscape is remembered by. */
function monument(p: Planner, id: number, b: Biome): void {
  const big = { tries: 60, slope: 0.4 };
  if (b === 'snow') p.place('peak', id, [1.2, 1, 0.8, 0.62], big, { yaw: p.facing() });
  if (b === 'desert' && p.rng() < 0.75) p.place('mesa', id, [1.2, 1, 0.8, 0.62], big);
  if (b === 'volcano') p.place('volcano', id, [1.25, 1.05, 0.85, 0.65], big, { yaw: p.facing() });
  if (b === 'volcano') p.place('pillars', id, [1.2, 1, 0.8], big);
  if (b === 'heath') p.place('stones', id, [1.1, 0.9, 0.75], { ...big, slope: 0.12 }, { yaw: p.facing() });
  if ((b === 'desert' || b === 'oakwood') && p.rng() < 0.4)
    p.place('ruin', id, [1.05, 0.85], { ...big, slope: 0.12 }, { yaw: p.facing(0.6) });
  if (b === 'meadow' || (b === 'autumn' && p.rng() < 0.5))
    for (let i = 0; i < 2; i++)
      p.place(
        'field',
        id,
        [1.1, 0.95, 0.75],
        { tries: 60, slope: 0.09, flat: true },
        { yaw: p.facing(0.7), variant: i },
      );
  if (b === 'heath' || b === 'snow' || b === 'autumn')
    p.place('outcrop', id, [1, 0.8, 0.6], big, { variant: b === 'autumn' ? 1 : b === 'heath' ? 3 : 0 });
}

interface Growth {
  kind: Kind;
  per: number;
  variants?: readonly number[];
  gap?: number;
  sizes?: readonly number[];
  water?: number;
  road?: number;
}
/** What grows where; `per` = how many on ten square units. */
const FLORA: Record<Biome, readonly Growth[]> = {
  meadow: [
    { kind: 'oak', per: 1.6 },
    { kind: 'poplar', per: 2.4, gap: 0.95 },
    { kind: 'bush', per: 2, variants: [0, 2] },
    { kind: 'haystack', per: 0.9 },
  ],
  oakwood: [
    { kind: 'oak', per: 9, gap: 0.72 },
    { kind: 'birch', per: 2, variants: [0], gap: 0.8 },
    { kind: 'mushrooms', per: 1.4 },
    { kind: 'boulder', per: 1.2, variants: [0, 1] },
    { kind: 'bush', per: 2, variants: [0] },
  ],
  autumn: [
    { kind: 'maple', per: 6.5, gap: 0.75 },
    { kind: 'birch', per: 3, variants: [1], gap: 0.8 },
    { kind: 'boulder', per: 1.3, variants: [2, 3] },
    { kind: 'bush', per: 2, variants: [1] },
  ],
  snow: [
    { kind: 'pine', per: 9, variants: [2, 3], gap: 0.8 },
    { kind: 'boulder', per: 1.4, variants: [0, 1, 6] },
  ],
  heath: [
    { kind: 'pine', per: 1.8, variants: [0, 1] },
    { kind: 'birch', per: 1.6, variants: [0] },
    { kind: 'boulder', per: 2, variants: [6, 7] },
    { kind: 'bush', per: 6, variants: [5, 5, 2], gap: 0.8 },
  ],
  desert: [
    { kind: 'palm', per: 2, water: 1 },
    { kind: 'cactus', per: 3.4 },
    { kind: 'boulder', per: 2, variants: [2, 3] },
  ],
  marsh: [
    { kind: 'willow', per: 3.2, gap: 0.85 },
    { kind: 'reeds', per: 10, water: 1, gap: 0.6, variants: [0, 0, 1] },
    { kind: 'mushrooms', per: 1.6 },
    { kind: 'bush', per: 2, variants: [4] },
  ],
  cherry: [
    { kind: 'cherry', per: 5.5, gap: 0.78 },
    { kind: 'boulder', per: 1.2, variants: [0, 6] },
    { kind: 'bush', per: 2.4, variants: [2, 3] },
  ],
  volcano: [
    { kind: 'deadTree', per: 3 },
    { kind: 'boulder', per: 4, variants: [4, 5] },
    { kind: 'pillars', per: 1, sizes: [0.7, 0.55] },
  ],
};

function grow(p: Planner, id: number, b: Biome): void {
  const { land } = p,
    area = Math.max(1, p.area(id) - 2.6);
  for (const g of FLORA[b]) {
    const n = Math.floor((g.per * area) / 10 + p.rng());
    let last: Thing | null = null;
    for (let i = 0; i < n; i++) {
      // trees stand in groves: most look for the one before them
      const mate: Thing | null = last && p.rng() < 0.72 ? last : null,
        m = MODELS[g.kind];
      const score = (x: number, z: number) =>
        (mate ? -Math.abs(Math.hypot(x - mate.x, z - mate.z) - m.r * 1.7) * 1.2 : 0) +
        (g.water ? Math.max(-1, land.poolAt(x, z)) * 1.6 : 0);
      const base = 0.82 + p.rng() * 0.42,
        sizes = g.sizes ?? (m.h > 0.6 ? [base, base * 0.78, base * 0.6] : [base]);
      last =
        p.place(
          g.kind,
          id,
          sizes,
          { tries: 22, gap: g.gap ?? 0.95, score, road: g.road },
          { variant: g.variants ? p.pick(g.variants) : undefined },
        ) ?? last;
    }
  }
}

function settle(p: Planner, id: number, b: Biome, houses: House[]): void {
  const mark = p.place(
    p.pick(LANDMARKS[b]),
    id,
    ROOMY,
    { tries: 90, slope: 0.14, score: p.beside(id) },
    { yaw: p.facing(0.12) },
  );
  const middle = mark ?? p.land.layout.seats[id],
    most = Math.min(5, Math.floor(p.area(id) / 2.1));
  for (let i = 0; i < most; i++) {
    const scale = 1.1 + p.rng() * 0.2,
      m = MODELS.cottage,
      at = p.find(id, m.r * scale, m.h * scale, {
        tries: 50,
        slope: 0.12,
        gap: 1.02,
        score: p.near(middle, mark ? 0.72 : 1.3),
        road: 0.6,
      });
    if (!at) continue;
    const t = p.put('cottage', id, at, { scale, yaw: p.facing(0.6) });
    p.things.pop();
    houses.push({ ...t, need: 1 + i * 1.6 });
  }
  if (b === 'cherry' && mark)
    p.place('gate', id, [1.15, 0.95], { tries: 40, slope: 0.12, score: p.near(mark, 0.62) }, { yaw: FACING });
  if ((b === 'meadow' || b === 'autumn' || b === 'desert') && mark)
    p.place('well', id, [1], { tries: 20, slope: 0.1, score: p.near(mark, 0.6) }, { yaw: FACING });
}

/** Every territory flies its colours, whatever else has room there. */
function raiseStandard(p: Planner, id: number): Standard | null {
  const seat = p.land.layout.seats[id],
    score = p.beside(id, 1.05);
  const at =
    p.find(id, 0.22, 1.3, { tries: 120, score, slope: 0.4 }) ??
    p.find(id, 0.05, 1.1, { tries: 200, score, gap: 0.6, road: 0 });
  if (!at || Math.hypot(at.x - seat.x, at.z - seat.z) < FREE) return null;
  p.occupy(at.x, at.z, 0.12);
  return { ...at, y: p.land.heightAt(at.x, at.z), territory: id };
}

export function planLand(land: Land): Plan {
  const p = new Planner(land),
    houses: House[] = [],
    standards: Standard[] = [];
  for (const s of land.streams)
    if (s.bridge)
      p.put('bridge', s.territory, s.bridge, { yaw: s.bridge.yaw, y: land.heightAt(s.bridge.x, s.bridge.z) + 0.04 });
  const harbours = planCoast(p);
  land.biomes.forEach((b, id) => {
    const s = raiseStandard(p, id);
    if (s) standards.push(s);
    if (b === 'snow' || b === 'volcano' || b === 'desert') {
      monument(p, id, b);
      settle(p, id, b, houses);
    } else {
      settle(p, id, b, houses);
      monument(p, id, b);
    }
    grow(p, id, b);
  });
  return { things: p.things, houses, standards, harbours };
}
