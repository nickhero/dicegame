import type { Struck, Tuned } from '../synth/catalog';

/** How far away something is: in the hand, on the table, on the field, in the sky. */
export type Space = 'hand' | 'table' | 'field' | 'sky';
export interface HitOptions {
  gain?: number;
  rate?: number;
  /** Seconds after the cue. */ at?: number;
  space?: Space;
  pan?: number;
}
export interface NoteOptions {
  gain?: number;
  at?: number;
  long?: number;
  space?: Space;
  pan?: number;
}

/** What a recipe has at hand. Times count from the moment of the cue. */
export interface Desk {
  /** 0..1, how hard. */
  readonly force: number;
  /** Pitch factor as asked for. */
  readonly pitch: number;
  /** A number between a and b, new each time. */
  any(a: number, b: number): number;
  hit(what: Struck, o?: HitOptions): void;
  note(by: Tuned, midi: number, o?: NoteOptions): void;
  /** Tone `n` of the chord that sounds right now, counted from its root at or above `from`. */
  tone(n: number, from: number): number;
  /** Step `n` (1 = the key itself) of the key that sounds right now, near `from`. */
  step(n: number, from: number): number;
  /** The next tone of a count that climbs through the key with `pitch`. */
  climb(from: number): number;
}
export interface Recipe {
  play(d: Desk): void;
  /** How many of it may start within half a second, and the least time between two. */
  most?: number;
  gap?: number;
  /** Who gives way when there is no room: 0 = first, 3 = last. */
  weight?: number;
  /** The music steps back: [how far 0..1, seconds]. */
  duck?: readonly [number, number];
  /** The next piece of music waits these seconds. */
  alone?: number;
}
export const sequence = (d: Desk, by: Tuned, tones: readonly number[], apart: number, o: NoteOptions = {}): void =>
  tones.forEach((m, i) => d.note(by, m, { ...o, at: (o.at ?? 0) + i * apart }));
