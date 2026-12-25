/**
 * Lands as they come from the rules have long thin arms and ragged borders. Here they settle like soap bubbles: every
 * border pulls itself short, every land keeps its size, until all of them are compact shapes. Nobody loses or
 * gains a neighbour on the way (a cellular Potts model, Graner and Glazier, 1992).
 */

/** Points of the lattice a settled map is made of, per unit. */
export const GRAIN = 4;
/** Rounds: first the borders are shaken, then they come to rest. */
const SHAKE = 160,
  REST = 60;
/** How hard a border pulls, how firmly a land keeps its size, how much it is shaken at first. */
const PULL = 1,
  KEEP = 0.09,
  HEAT = 5;
/** No part of a land should be narrower than five points; what it costs to be only one, two, three or four wide. */
const THIN = [0, 14, 8, 4, 1.6];
const WIDE = THIN.length;
/** 1 = all lands of the same size in the end, 0 = as they came. */
const EVEN = 0.5;
/** Neighbours keep at least this much border, in points; until they have it, more of it is worth `JOIN`. */
const MEET = 4,
  JOIN = 10;

/** `ids`: whose ground a point is, -1 for the sea; changed in place. `near(a, b)`: do these lands know each other? */
export function settle(
  ids: Int16Array,
  cols: number,
  count: number,
  near: (a: number, b: number) => boolean,
  seed: number,
): void {
  const n = count + 1,
    sea = count,
    own = Int16Array.from(ids, (id) => (id < 0 ? sea : id)),
    rows = own.length / cols,
    size = new Int32Array(n),
    met = new Int32Array(n * n);
  const four = [1, cols, -1, -cols],
    // around a point, in order, to see whether it holds its land together
    ring = [1, cols + 1, cols, cols - 1, -1, -cols - 1, -cols, -cols + 1],
    across = [1, cols, cols + 1, cols - 1],
    far: { d: number; w: number }[] = [];
  for (let j = -3; j <= 3; j++)
    for (let i = -3; i <= 3; i++) {
      const r = Math.hypot(i, j);
      if (r > 0 && r <= 3) far.push({ d: j * cols + i, w: 1 / r });
    }
  /** How far the ground of `id` goes on from a point in one direction. */
  const run = (k: number, d: number, id: number) => {
    let l = 0;
    while (l < WIDE && own[k + d * (l + 1)] === id) l++;
    return l;
  };
  const thin = (l: number) => THIN[l] ?? 0;
  /** The border of a tiny land pulls hardest: it needs help to grow. */
  const urge = (id: number) => (id !== sea && size[id] < goal[id] / 2 ? 3 : 1);
  whole(own, cols, sea);
  meet(own, cols, count, near);
  for (const id of own) size[id]++;
  const inside = (k: number) => {
    const i = k % cols,
      j = (k / cols) | 0;
    return i > WIDE && j > WIDE && i < cols - WIDE - 1 && j < rows - WIDE - 1;
  };
  for (let k = 0; k < own.length; k++)
    for (const d of [1, cols]) {
      const a = own[k],
        b = own[k + d];
      if (b === undefined || a === b || (d === 1 && k % cols === cols - 1)) continue;
      met[a * n + b]++;
      met[b * n + a]++;
    }
  // the sea may meet anyone; two lands that do not know each other never touch
  const friends = Uint8Array.from(met, (_, k) => {
    const p = (k / n) | 0,
      q = k % n;
    return p !== sea && q !== sea && near(p, q) ? 1 : 0;
  });
  const land = (own.length - size[sea]) / (count || 1),
    goal = Float32Array.from(size, (v, id) => (id === sea ? v : v + (land - v) * EVEN));
  let s = seed | 1;
  const random = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };

  const edge = new Int32Array(own.length),
    was = new Int32Array(8);
  for (let round = 0; round < SHAKE + REST; round++) {
    const heat = HEAT * Math.max(0, 1 - round / SHAKE);
    let m = 0;
    for (let k = 0; k < own.length; k++)
      if (
        inside(k) &&
        (own[k] !== own[k + 1] || own[k] !== own[k - 1] || own[k] !== own[k + cols] || own[k] !== own[k - cols])
      )
        edge[m++] = k;
    for (let tries = 0; tries < m; tries++) {
      const k = edge[(random() * m) | 0],
        a = own[k],
        b = own[k + four[(random() * 4) | 0]];
      if (a === b || size[a] < 2) continue;
      // taking it away must not tear the land: its own points around it hang together in one arc
      let arcs = 0,
        kin = 0;
      for (let i = 0; i < 8; i += 2) {
        const here = own[k + ring[i]] === a;
        if (here) kin++;
        if (here && !(own[k + ring[(i + 1) & 7]] === a && own[k + ring[(i + 2) & 7]] === a)) arcs++;
      }
      if (arcs > 1 || !kin) continue;
      // nor close a ring around another land
      let gates = 0;
      for (let i = 0; i < 8; i += 2) {
        const here = own[k + ring[i]] === b;
        if (here && !(own[k + ring[(i + 1) & 7]] === b && own[k + ring[(i + 2) & 7]] === b)) gates++;
      }
      if (gates > 1) continue;
      let cost = 0;
      for (const { d, w } of far) {
        const c = own[k + d];
        if (c === a) cost += w;
        else if (c === b) cost -= w;
      }
      cost *= PULL;
      for (const d of across)
        for (const id of [a, b]) {
          // a tiny land has to grow first
          if (id === sea || size[id] < goal[id] / 2) continue;
          const l = run(k, d, id),
            m = run(k, -d, id),
            more = thin(l) + thin(m) - thin(l + m + 1);
          cost += id === a ? more : -more;
        }
      cost += KEEP * (urge(b) * (2 * (size[b] - goal[b]) + 1) - urge(a) * (2 * (size[a] - goal[a]) - 1));
      // who meets whom after it?
      four.forEach((d, i) => {
        was[i] = met[a * n + own[k + d]];
        was[i + 4] = met[b * n + own[k + d]];
      });
      const flip = (sign: 1 | -1, id: number) => {
        for (const d of four) {
          const c = own[k + d];
          if (c === id) continue;
          met[id * n + c] += sign;
          met[c * n + id] += sign;
        }
      };
      flip(-1, a);
      flip(1, b);
      let fair = true;
      for (let i = 0; i < 8; i++) {
        const id = i < 4 ? a : b,
          c = own[k + four[i & 3]];
        if (c === id || c === sea || id === sea) continue;
        const now = met[id * n + c];
        if (!friends[id * n + c]) {
          if (now > was[i]) fair = false;
          else if (now < was[i]) cost -= 4 * JOIN;
        } else if (now < MEET && now < was[i]) fair = false;
        else if (was[i] < MEET && now > was[i]) cost -= JOIN;
      }
      if (!fair || (cost > 0 && (heat <= 0 || random() >= Math.exp(-cost / heat)))) {
        flip(-1, b);
        flip(1, a);
        continue;
      }
      own[k] = b;
      size[a]--;
      size[b]++;
    }
  }
  own.forEach((id, k) => (ids[k] = id === sea ? -1 : id));
}

/** Neighbours that the lattice has just kept apart get a point of contact: the shortest way between them goes to one of them. */
function meet(own: Int16Array, cols: number, count: number, near: (a: number, b: number) => boolean): void {
  const met = new Set<number>(),
    edge: number[][] = Array.from({ length: count }, () => []);
  for (let k = cols; k < own.length - cols; k++) {
    const a = own[k];
    if (a >= count) continue;
    let rim = false;
    for (const d of [1, cols, -1, -cols]) {
      const b = own[k + d];
      if (b === a) continue;
      rim = true;
      met.add(a * (count + 1) + b);
    }
    if (rim) edge[a].push(k);
  }
  for (let a = 0; a < count; a++)
    for (let b = a + 1; b < count; b++) {
      if (!near(a, b) || met.has(a * (count + 1) + b)) continue;
      let best = 1e9,
        from = -1,
        to = -1;
      for (const p of edge[a])
        for (const q of edge[b]) {
          const d = Math.abs((p % cols) - (q % cols)) + Math.abs(((p / cols) | 0) - ((q / cols) | 0));
          if (d < best) {
            best = d;
            from = p;
            to = q;
          }
        }
      if (best > 6) continue;
      for (let k = from; ;) {
        const dx = (to % cols) - (k % cols),
          dy = ((to / cols) | 0) - ((k / cols) | 0),
          next = k + (Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : Math.sign(dy) * cols);
        if (next === to) break;
        own[next] = a;
        k = next;
      }
    }
}

/**
 * Makes every land one piece. A crumb that touches its land at a corner is joined to it, since it may be the only place
 * where two lands meet; others go to whoever lies around them.
 */
function whole(own: Int16Array, cols: number, sea: number): void {
  const four = [1, cols, -1, -cols],
    ring = [1, cols + 1, cols, cols - 1, -1, -cols - 1, -cols, -cols + 1],
    piece = new Int32Array(own.length).fill(-1),
    all: number[][] = [],
    main = new Map<number, number>();
  own.forEach((id, start) => {
    if (id === sea || piece[start] >= 0) return;
    const points = [start];
    piece[start] = all.length;
    for (let i = 0; i < points.length; i++)
      for (const d of four) {
        const k = points[i] + d;
        if (own[k] !== id || piece[k] >= 0) continue;
        piece[k] = all.length;
        points.push(k);
      }
    const best = main.get(id);
    if (best === undefined || points.length > all[best].length) main.set(id, all.length);
    all.push(points);
  });
  /** Would the land of this point fall apart without it? */
  const holds = (k: number) => {
    const id = own[k];
    let arcs = 0;
    for (let i = 0; i < 8; i += 2)
      if (own[k + ring[i]] === id && !(own[k + ring[i + 1]] === id && own[k + ring[(i + 2) & 7]] === id)) arcs++;
    return id !== sea && arcs > 1;
  };
  all.forEach((points, i) => {
    const id = own[points[0]];
    if (main.get(id) === i) return;
    for (const k of points)
      for (const x of [1, -1])
        for (const y of [cols, -cols]) {
          if (own[k + x + y] !== id || piece[k + x + y] !== main.get(id)) continue;
          const bridge = [k + x, k + y].find((c) => !holds(c));
          if (bridge === undefined) continue;
          own[bridge] = id;
          return;
        }
    const around = new Map<number, number>();
    for (const k of points)
      for (const d of four) if (own[k + d] !== id) around.set(own[k + d], (around.get(own[k + d]) ?? 0) + 1);
    const heir = [...around].sort((a, b) => b[1] - a[1])[0]?.[0] ?? sea;
    for (const k of points) own[k] = heir;
  });
}
