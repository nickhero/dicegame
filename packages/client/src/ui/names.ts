import type { Point, Territory } from '@dicewars/shared';

const FIRST = [
  'Ald',
  'Bram',
  'Corr',
  'Dunn',
  'Esk',
  'Fenn',
  'Garr',
  'Harl',
  'Iver',
  'Kell',
  'Lorn',
  'Merr',
  'Orr',
  'Penn',
  'Quill',
  'Rusk',
  'Sarn',
  'Tarn',
  'Holl',
  'Varr',
  'Wend',
  'Yarr',
  'Thorn',
  'Ash',
  'Moss',
  'Gorse',
  'Briar',
  'Crag',
  'Salt',
  'Ember',
  'Pike',
  'Otter',
  'Heron',
  'Wren',
  'Stoat',
  'Larch',
  'Flint',
  'Brack',
  'Hazel',
  'Sorrel',
] as const;
const MIDDLE = ['', '', '', '', 'en', 'er', 'el', 'ing'] as const;
const LAST = [
  'mere',
  'wick',
  'holt',
  'ford',
  'stead',
  'moor',
  'combe',
  'fell',
  'ness',
  'garth',
  'thorpe',
  'beck',
  'haven',
  'ridge',
  'march',
  'shaw',
  'den',
  'mouth',
  'barrow',
  'croft',
  'leigh',
  'watch',
] as const;
/** The longest name a panel has to make room for. */
export const LONGEST_NAME = 14;

function hashCells(cells: readonly Point[], salt: number): number {
  let h = (0x811c9dc5 ^ salt) >>> 0;
  for (const c of [...cells].sort((a, b) => a.y - b.y || a.x - b.x)) {
    h = Math.imul(h ^ (c.x & 0xffff), 0x01000193);
    h = Math.imul(h ^ (c.y & 0xffff), 0x01000193);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** A place name made from the shape of a territory: the same land is always called the same. */
export function placeName(cells: readonly Point[], salt = 0): string {
  let h = hashCells(cells, salt);
  const take = <T>(from: readonly T[]): T => {
    const x = from[h % from.length];
    h = Math.floor(h / from.length);
    return x;
  };
  const first = take(FIRST),
    last = take(LAST),
    middle = first.length > 4 ? '' : take(MIDDLE);
  // Fenn + mere = Fenmere, Fenn + el + mere = Fennelmere
  const start = (first + middle).replace(/(.)\1$/, (m, c: string) => (last.startsWith(c) || !middle ? c : m));
  return start + last;
}

/** Names for all lands of a map by territory id, no two alike. */
export function landNames(territories: readonly Pick<Territory, 'id' | 'cells'>[]): string[] {
  const names: string[] = [],
    used = new Set<string>();
  for (const t of territories) {
    let salt = 0,
      name = placeName(t.cells);
    while (used.has(name)) name = placeName(t.cells, ++salt);
    used.add(name);
    names[t.id] = name;
  }
  return names;
}

/** Texts of the shared code speak of "T12"; the player reads the name of the land. */
export const withNames = (text: string, names: readonly string[]): string =>
  text
    .replace(/\bT(\d+)\b/g, (all, id: string) => names[Number(id)] ?? all)
    .split(GUARD)
    .join('');
/** Between the T and the number, so that what people type (messages, their own names) is never taken for a land. */
const GUARD = '\u2060';
export const asTyped = (text: string): string => text.replace(/T(?=\d)/g, `T${GUARD}`);
