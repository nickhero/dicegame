/**
 * Gives every land room to breathe. The rules deal out lands of one cell and of twenty; drawn as they are, dice hide
 * the small ones. Here the map is a sheet of rubber: small lands are dense, the density spreads out evenly and
 * takes the sheet along (Gastner and Newman, 2004). Nothing tears, so whoever was a neighbour stays one.
 */

/** Lattice points per unit. */
const FINE = 2;
/** No land ends up much smaller than this part of the average. */
const LEAST = 0.8;
/** 1 = all lands alike, 0 = as the rules made them. */
const EVEN = 0.7;

export interface Sheet {
  /** Points of the lattice: where they lie now. `x` and `z` count from the middle of the map. */
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly across: number;
  readonly down: number;
}

/** `idAt`: whose ground a point of the original map is, -1 for the sea. */
export function relax(idAt: (x: number, z: number) => number, count: number, width: number, depth: number): Sheet {
  const cols = width * FINE,
    rows = depth * FINE,
    owner = new Int16Array(cols * rows),
    size = new Float32Array(count);
  for (let j = 0, k = 0; j < rows; j++)
    for (let i = 0; i < cols; i++, k++) {
      const id = (owner[k] = idAt((i + 0.5) / FINE - width / 2, (j + 0.5) / FINE - depth / 2));
      if (id >= 0) size[id]++;
    }
  const mean = size.reduce((a, b) => a + b, 0) / (count || 1),
    want = size.map((s) => {
      const least = mean * LEAST;
      return Math.min(9, Math.max(1, least / (s || 1)) * (mean / Math.max(s, least)) ** EVEN);
    });
  let now = Float32Array.from(owner, (id) => (id < 0 ? 1 : want[id])),
    then = new Float32Array(now.length);

  const across = cols + 1,
    down = rows + 1,
    x = new Float32Array(across * down),
    z = new Float32Array(across * down);
  for (let k = 0; k < x.length; k++) {
    x[k] = k % across;
    z[k] = (k / across) | 0;
  }
  // nothing flows over the edge of the sheet
  const at = (i: number, j: number) =>
    now[(j < 0 ? 0 : j >= rows ? rows - 1 : j) * cols + (i < 0 ? 0 : i >= cols ? cols - 1 : i)];
  const between = (px: number, pz: number) => {
    const i = Math.floor(px - 0.5),
      j = Math.floor(pz - 0.5),
      u = px - 0.5 - i,
      v = pz - 0.5 - j;
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
  for (let round = 0, step = 0.2; round < 900; round++, step = Math.min(1.6, step * 1.03)) {
    let fastest = 0;
    for (let k = 0; k < x.length; k++) {
      const px = x[k],
        pz = z[k],
        here = between(px, pz),
        vx = (between(px - 0.5, pz) - between(px + 0.5, pz)) / here,
        vz = (between(px, pz - 0.5) - between(px, pz + 0.5)) / here;
      x[k] = Math.max(0, Math.min(cols, px + vx * step));
      z[k] = Math.max(0, Math.min(rows, pz + vz * step));
      fastest = Math.max(fastest, Math.abs(vx) + Math.abs(vz));
    }
    const parts = Math.ceil(step / 0.22),
      d = step / parts;
    for (let q = 0; q < parts; q++) {
      for (let j = 0, k = 0; j < rows; j++)
        for (let i = 0; i < cols; i++, k++)
          then[k] = now[k] + d * (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1) - 4 * now[k]);
      [now, then] = [then, now];
    }
    if (fastest < 0.002) break;
  }
  return { x: x.map((v) => v / FINE - width / 2), z: z.map((v) => v / FINE - depth / 2), across, down };
}

/** The way back: for every texel of the new map the point of the original one that came to lie there (x, z, x, z ...). */
export function origins(sheet: Sheet, cols: number, rows: number, texels: number, stretch = 1): Float32Array {
  const { across, down } = sheet,
    out = new Float32Array(cols * rows * 2).fill(99),
    X = (k: number) => sheet.x[k] * stretch * texels + cols / 2,
    Z = (k: number) => sheet.z[k] * texels + rows / 2,
    fromX = (k: number) => (k % across) / FINE - (across - 1) / FINE / 2,
    fromZ = (k: number) => ((k / across) | 0) / FINE - (down - 1) / FINE / 2;
  const patch = (a: number, b: number, c: number) => {
    const ax = X(a),
      az = Z(a),
      bx = X(b) - ax,
      bz = Z(b) - az,
      cx = X(c) - ax,
      cz = Z(c) - az,
      det = bx * cz - cx * bz;
    if (Math.abs(det) < 1e-6) return;
    const low = (p: number, q: number, o: number) => Math.max(0, Math.floor(Math.min(0, p, q) + o)),
      i1 = Math.min(cols - 1, Math.ceil(Math.max(0, bx, cx) + ax)),
      j1 = Math.min(rows - 1, Math.ceil(Math.max(0, bz, cz) + az));
    for (let j = low(bz, cz, az); j <= j1; j++)
      for (let i = low(bx, cx, ax); i <= i1; i++) {
        const p = i + 0.5 - ax,
          q = j + 0.5 - az,
          s = (p * cz - cx * q) / det,
          t = (bx * q - p * bz) / det;
        if (s < -1e-4 || t < -1e-4 || s + t > 1.0001) continue;
        const k = (j * cols + i) * 2;
        out[k] = fromX(a) + (fromX(b) - fromX(a)) * s + (fromX(c) - fromX(a)) * t;
        out[k + 1] = fromZ(a) + (fromZ(b) - fromZ(a)) * s + (fromZ(c) - fromZ(a)) * t;
      }
  };
  for (let j = 0; j < down - 1; j++)
    for (let i = 0; i < across - 1; i++) {
      const k = j * across + i;
      patch(k, k + 1, k + across);
      patch(k + 1, k + across + 1, k + across);
    }
  return out;
}
