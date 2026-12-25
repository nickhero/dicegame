import type { Struck, Tuned } from '../synth/catalog';
import type { Key } from './notation';

/** From nothing at the first tension to full at the second; the other way round it leaves as tension grows. */
export type Between = readonly [number, number];

interface Common {
  gain?: number;
  /** Only while the match is this tense. */
  tense?: Between;
  /** 0..1: joins in this often, decided anew for every passage. */
  chance?: number;
  /** Only from this bar of the passage (0 = the first) until before that one. */
  bars?: readonly [number, number];
}
/** A tune of the passage, by its name. Several instruments: one of them, another one each time. */
export interface Lead extends Common {
  play: 'tune';
  line: string;
  by: Tuned | readonly Tuned[];
  octave?: number;
  /** 0..1, how often a long note gets a grace note. */ grace?: number;
}
/** Tones of the running chord in a repeated figure. `from` = lowest tone it may use. With several figures one per passage is chosen. */
export interface Figured extends Common {
  play: 'figure';
  figure: string | readonly string[];
  by: Tuned;
  from: number;
  /** Seconds between the strings of a strum. */ strum?: number;
  /** Notes ring on instead of ending with their length. */ ring?: boolean;
}
/** The whole chord, held. */
export interface Held extends Common {
  play: 'chord';
  by: Tuned;
  low: number;
  high: number;
  voices: number;
}
/** The lowest tone. */
export interface Low extends Common {
  play: 'bass';
  figure: string;
  by: Tuned;
  from: number;
}
/** Fixed steps of the key, whatever the chord: drones, bells, dissonance. */
export interface Fixed extends Common {
  play: 'steps';
  steps: string;
  by: Tuned;
  octave?: number;
}
export interface Beat extends Common {
  play: 'beat';
  on: Struck;
  pattern: string | readonly string[];
  /** Played instead in the last bar of a passage. */ fill?: string;
}
export type Part = Lead | Figured | Held | Low | Fixed | Beat;

export interface Section {
  chords: string;
  tunes: Record<string, string>;
}
export interface Passage {
  /** Only the place itself and a few notes. A theme that is heard again never begins with it. */ rest?: true;
  section: string;
  beds: readonly string[];
  tunes?: readonly Lead[];
}

/** A piece of music as data. `music/themes` holds them, `arranger.ts` plays them. */
export interface Theme {
  name: string;
  key: Key;
  /** Beats per minute; a beat is `beat` eighths, a bar `bar` eighths. */
  tempo: number;
  beat: 2 | 3;
  bar: number;
  /** Decibels louder or softer than written, so that all pieces are heard equally loud. */
  level: number;
  /** How far the second of two eighths comes late, 0..0.3. */
  swing?: number;
  sections: Record<string, Section>;
  beds: Record<string, readonly Part[]>;
  form: readonly Passage[];
  /** After the last passage it goes on with this one. */
  again: number;
}

export const tune = (
  line: string,
  by: Tuned | readonly Tuned[],
  more: Partial<Omit<Lead, 'play' | 'line' | 'by'>> = {},
): Lead => ({ play: 'tune', line, by, ...more });
/** These parts, but only in some bars of a passage. */
export const during = (from: number, to: number, parts: readonly Part[]): Part[] =>
  parts.map((p) => ({ ...p, bars: [from, to] as const }));
/** Where a theme goes on when it comes back: with this passage, or with the next one that has something to tell. */
export function entry({ form, again }: Theme, place: number): number {
  for (let i = place; ; i++) {
    if (i >= form.length) i = again;
    if (!form[i].rest) return i;
  }
}
export const instrumentsOf = (t: Theme): (Tuned | Struck)[] => {
  const names = new Set<Tuned | Struck>(),
    add = (p: Part): void => {
      if (p.play === 'beat') names.add(p.on);
      else if (typeof p.by === 'string') names.add(p.by);
      else p.by.forEach((b) => names.add(b));
    };
  for (const p of t.form) {
    p.tunes?.forEach(add);
    for (const b of p.beds) t.beds[b].forEach(add);
  }
  return [...names];
};
