/**
 * How music is written down here. Times are in eighths, pitches are steps of the key, so one tune can be told in any mode.
 *   melody  "1:3 2:1 3:2 5, | 4:6 -:2"   step, `'` octave up, `,` octave down, `:` length (else as the one before), `-` rest, `#`/`b` half a tone
 *   chords  "1 | 4/6 | b7 | 5s 5"        step the chord stands on; nothing = as the key has it, `M` major, `m` minor, `s` fourth instead of third, `o` bare fifth, `7` with seventh; `/` step in the bass
 *   figure  "0:2 2:1 -:1 [0,2,4]:4"      tones of the running chord counted from its lowest: 0 root, 1 third, 2 fifth, 3 octave …
 *   drums   "X..x..o."                   one bar in equal parts; X strong, x normal, o soft
 */
export const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
} as const;
export type ModeName = keyof typeof MODES;
export interface Key {
  /** MIDI number of the first step. */ root: number;
  mode: ModeName;
}

export interface Tone {
  at: number;
  long: number;
  midi: number;
}
export interface Chord {
  at: number;
  long: number;
  /** Pitch classes, root first. */ tones: number[];
  bass: number;
}
export interface Figure {
  at: number;
  long: number;
  tones: number[];
}

const shift = (s: string): number => (s.match(/#/g)?.length ?? 0) - (s.match(/b/g)?.length ?? 0);
/** Half tones above the first step. */
export function stepOf(step: number, mode: ModeName): number {
  const i = step - 1,
    o = Math.floor(i / 7);
  return MODES[mode][i - o * 7] + 12 * o;
}

/** Splits into bars and checks that each is as long as it should be. */
function bars<T>(
  text: string,
  bar: number,
  what: string,
  read: (token: string, at: number, long: number) => T | null,
): T[] {
  const out: T[] = [];
  let long = 2;
  text.split('|').forEach((part, i) => {
    let at = 0;
    for (const token of part.trim().split(/\s+/)) {
      const [name, length] = token.split(':');
      if (length !== undefined) long = Number(length);
      if (!(long > 0)) throw new Error(`${what}, bar ${i + 1}: "${token}" has no length`);
      const x = read(name, i * bar + at, long);
      if (x) out.push(x);
      at += long;
    }
    if (Math.abs(at - bar) > 1e-6) throw new Error(`${what}, bar ${i + 1}: ${at} eighths instead of ${bar}`);
  });
  return out;
}

export function melody(text: string, key: Key, bar: number): Tone[] {
  return bars(text, bar, 'melody', (name, at, long) => {
    if (name === '-') return null;
    const m = /^([#b]*)([1-7])('*)(,*)$/.exec(name);
    if (!m) throw new Error(`melody: cannot read "${name}"`);
    return {
      at,
      long,
      midi: key.root + stepOf(Number(m[2]), key.mode) + shift(m[1]) + 12 * (m[3].length - m[4].length),
    };
  });
}

export function chord(name: string, key: Key): { tones: number[]; bass: number } {
  const m = /^([#b]*)([1-7])([Mmso]?)(7?)(?:\/([#b]*)([1-7]))?$/.exec(name);
  if (!m) throw new Error(`chords: cannot read "${name}"`);
  const step = Number(m[2]),
    low = stepOf(step, key.mode) + shift(m[1]),
    up = (n: number): number => stepOf(step + n, key.mode) - stepOf(step, key.mode);
  // on a borrowed step the key says nothing about the third: major
  const quality = m[3] || (m[1] ? 'M' : ''),
    third = quality === 'M' ? 4 : quality === 'm' ? 3 : quality === 's' ? 5 : up(2),
    fifth = quality ? 7 : up(4),
    root = key.root + low;
  const tones = quality === 'o' ? [root, root + 7] : [root, root + third, root + fifth];
  if (m[4]) tones.push(root + (quality === 'M' ? 10 : up(6)));
  return {
    tones: tones.map((t) => t % 12),
    bass: (m[6] ? key.root + stepOf(Number(m[6]), key.mode) + shift(m[5]) : root) % 12,
  };
}
/** One bar per `|`; several chords in a bar share it equally. */
export function chords(text: string, key: Key, bar: number): Chord[] {
  return text.split('|').flatMap((part, i) => {
    const names = part.trim().split(/\s+/),
      long = bar / names.length;
    return names.map((n, k) => ({ at: i * bar + k * long, long, ...chord(n, key) }));
  });
}
export const figure = (text: string, bar: number): Figure[] =>
  bars(text.replace(/,\s+/g, ','), bar, 'figure', (name, at, long) => {
    if (name === '-') return null;
    const tones = name.replace(/[[\]]/g, '').split(',').map(Number);
    if (tones.some((t) => !Number.isInteger(t) || t < 0)) throw new Error(`figure: cannot read "${name}"`);
    return { at, long, tones };
  });
const FORCE: Record<string, number> = { X: 1, x: 0.7, o: 0.42 };
export function drums(text: string, bar: number): { at: number; force: number }[] {
  const all = text.split('|').map((b) => b.replace(/\s/g, ''));
  return all.flatMap((b, i) =>
    [...b].flatMap((c, k) => {
      if (c === '.') return [];
      if (!(c in FORCE)) throw new Error(`drums: cannot read "${c}"`);
      return [{ at: i * bar + (k * bar) / b.length, force: FORCE[c] }];
    }),
  );
}
export const barsIn = (text: string): number => text.split('|').length;

/** The tone of a chord with this number, counted upwards from its root at or above `from`. */
export function ladder(c: { tones: readonly number[] }, from: number, index: number): number {
  const root = from + ((((c.tones[0] - from) % 12) + 12) % 12),
    n = c.tones.length,
    o = Math.floor(index / n),
    rise = (((c.tones[index - o * n] - c.tones[0]) % 12) + 12) % 12;
  return root + rise + 12 * o;
}
/** `count` tones of a chord within a range, as near as possible to where the voices were before: they glide instead of jumping. */
export function voicing(
  c: { tones: readonly number[] },
  low: number,
  high: number,
  count: number,
  before: readonly number[],
): number[] {
  const all: number[] = [];
  for (let m = low; m <= high; m++) if (c.tones.includes(((m % 12) + 12) % 12)) all.push(m);
  let best: number[] = [],
    cost = Infinity;
  const middle = (low + high) / 2;
  const pick = (from: number, chosen: number[]): void => {
    if (chosen.length === count) {
      const missing = c.tones.filter((t) => !chosen.some((m) => m % 12 === t)).length,
        close = chosen.reduce((s, m, i) => s + (i && m - chosen[i - 1] < 3 ? 3 : 0), 0);
      const move = before.length === count ? chosen.reduce((s, m, i) => s + Math.abs(m - before[i]), 0) : 0,
        drift = Math.abs(chosen.reduce((s, m) => s + m, 0) / count - middle),
        sum = missing * 9 + close + move + drift * 0.6;
      if (sum < cost) {
        cost = sum;
        best = chosen.slice();
      }
      return;
    }
    for (let i = from; i < all.length; i++) {
      chosen.push(all[i]);
      pick(i + 1, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return best;
}
