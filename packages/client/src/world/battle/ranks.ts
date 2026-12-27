/** Places on the screen plane: `u` to the right, `v` up, in units. */
export interface Cell {
  u: number;
  v: number;
}
export interface Ranks {
  attacker: Cell[];
  defender: Cell[];
  /** Middle of each block. */ from: Cell;
  to: Cell;
}

export const CELL = 0.88;
const GAP = 1.15;

/** Dice in rows as even as possible: 5 = 3 + 2, 10 = 5 + 5. Returns columns per row. */
export function rowsOf(n: number): number[] {
  if (n <= 3) return n ? [n] : [];
  const top = Math.ceil(n / 2);
  return [top, n - top];
}

function block(n: number): { cells: Cell[]; w: number; h: number } {
  const rows = rowsOf(n),
    cells: Cell[] = [],
    w = Math.max(1, ...rows) * CELL,
    h = Math.max(1, rows.length) * CELL;
  rows.forEach((c, r) => {
    for (let i = 0; i < c; i++) cells.push({ u: (i - (c - 1) / 2) * CELL, v: ((rows.length - 1) / 2 - r) * CELL });
  });
  return { cells, w, h };
}

/**
 * Two ranks that face each other along the direction of the attack as the camera sees it (`du`, `dv`), as close as
 * they can be without touching. The attackers are always on the side they come from.
 */
export function ranks(attackers: number, defenders: number, du: number, dv: number): Ranks {
  const a = block(attackers),
    d = block(defenders),
    l = Math.hypot(du, dv) || 1,
    x = du / l,
    y = dv / l;
  const needU = (a.w + d.w) / 2 + GAP,
    needV = (a.h + d.h) / 2 + GAP * 0.8,
    far = Math.min(needU / Math.max(1e-3, Math.abs(x)), needV / Math.max(1e-3, Math.abs(y)));
  const from = { u: (-x * far) / 2, v: (-y * far) / 2 },
    to = { u: (x * far) / 2, v: (y * far) / 2 };
  const move = (c: Cell[], by: Cell) => c.map((p) => ({ u: p.u + by.u, v: p.v + by.v }));
  return { attacker: move(a.cells, from), defender: move(d.cells, to), from, to };
}
