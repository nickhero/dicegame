import { seeded, type Rand } from '../synth/dsp';
import type { Struck, Tuned } from '../synth/catalog';
import { barsIn, chords, drums, figure, ladder, melody, voicing, type Chord, type Tone } from './notation';
import type { Between, Part, Theme } from './theme';

export interface Note {
  /** Eighths from the start of the bar. */ at: number;
  long: number;
  by: Tuned;
  midi: number;
  force: number;
  /** Seconds it comes late, for strums and grace notes. */ late?: number;
  ring?: boolean;
  /** The tune it belongs to. */ tune?: string;
}
export interface Hit {
  at: number;
  on: Struck;
  force: number;
}
export interface Bar {
  notes: Note[];
  hits: Hit[];
  chords: Chord[];
  /** Eighths. */ long: number;
  passage: number;
  first: boolean;
  last: boolean;
  /** 0..1, how much of the passage is over at its end. */ over: number;
}

const weigh = (range: Between | undefined, tension: number): number => {
  if (!range) return 1;
  const [a, b] = range,
    t = Math.min(1, Math.max(0, (tension - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** What `choose` picked for one part of a passage. */
interface Role {
  part: Part;
  tones?: Tone[];
  by?: Tuned;
  pattern?: string;
}

/** Reads a theme bar by bar and never plays a passage twice in the same way. */
export class Arranger {
  private readonly r: Rand;
  private place: number;
  private bar = 0;
  private length = 0;
  private harmony: Chord[] = [];
  private roles: Role[] = [];
  /** Longer notes of the tunes that are no part of the chord below them. The chords make room for them. */
  private strange: Tone[] = [];
  private readonly held = new Map<Part, number[]>();
  private readonly turn = new Map<Part, number>();
  /** `start`: the passage to begin with. */
  constructor(
    readonly theme: Theme,
    seed = 1,
    start = 0,
  ) {
    this.r = seeded(seed);
    this.place = start - 1;
  }

  next(tension = 0): Bar {
    if (this.bar >= this.length) this.choose();
    const { theme } = this,
      from = this.bar * theme.bar,
      to = from + theme.bar,
      here = this.harmony.filter((c) => c.at < to && c.at + c.long > from).map((c) => ({ ...c, at: c.at - from }));
    const out: Bar = {
      notes: [],
      hits: [],
      chords: here,
      long: theme.bar,
      passage: this.place,
      first: this.bar === 0,
      last: this.bar === this.length - 1,
      over: (this.bar + 1) / this.length,
    };
    // every passage grows towards its middle and sinks again
    const swell = 0.9 + 0.17 * Math.sin((Math.PI * (this.bar + 0.5)) / this.length);
    for (const role of this.roles) {
      const { bars } = role.part;
      if (bars && (this.bar < bars[0] || this.bar >= bars[1])) continue;
      const force = (role.part.gain ?? 1) * weigh(role.part.tense, tension);
      if (force > 0.04) this.write(role, force * swell, out, from, to);
    }
    this.bar++;
    return out;
  }

  private choose(): void {
    const { theme, r } = this;
    this.place++;
    if (this.place >= theme.form.length) this.place = theme.again;
    this.bar = 0;
    const passage = theme.form[this.place],
      section = theme.sections[passage.section];
    this.length = barsIn(section.chords);
    this.harmony = chords(section.chords, theme.key, theme.bar);
    this.roles = [...(passage.tunes ?? []), ...passage.beds.flatMap((b) => theme.beds[b])]
      .filter((p) => p.chance === undefined || r() < p.chance)
      .map((part) => {
        if (part.play === 'tune') {
          const n = this.turn.get(part) ?? 0;
          this.turn.set(part, n + 1);
          return {
            part,
            tones: melody(section.tunes[part.line], theme.key, theme.bar),
            by: typeof part.by === 'string' ? part.by : part.by[n % part.by.length],
          };
        }
        if (part.play === 'steps') return { part, tones: melody(part.steps, theme.key, theme.bar) };
        if (part.play === 'figure')
          return {
            part,
            pattern: typeof part.figure === 'string' ? part.figure : part.figure[Math.floor(r() * part.figure.length)],
          };
        if (part.play === 'beat')
          return {
            part,
            pattern:
              typeof part.pattern === 'string' ? part.pattern : part.pattern[Math.floor(r() * part.pattern.length)],
          };
        return { part };
      });
    this.strange = this.roles
      .flatMap((x) => (x.part.play === 'tune' ? x.tones! : []))
      .filter(
        (t) =>
          t.long >= 1.5 && !this.harmony.find((c) => t.at >= c.at && t.at < c.at + c.long)?.tones.includes(t.midi % 12),
      );
  }

  /** Does this tone lie half a step beside a note that is being sung over it? */
  private rubs(midi: number, from: number, to: number): boolean {
    return this.strange.some(
      (t) => t.at < to - 0.5 && t.at + t.long > from + 0.5 && [1, 11].includes((((t.midi - midi) % 12) + 12) % 12),
    );
  }

  /** The first beat carries most, the other beats some, what lies between least. */
  private accent(at: number): number {
    const { beat } = this.theme;
    return at === 0 ? 1 : at % beat === 0 ? 0.92 : 0.82;
  }

  private write({ part, tones, by, pattern }: Role, force: number, out: Bar, from: number, to: number): void {
    const { theme, r } = this,
      { bar } = theme,
      human = (): number => 0.94 + 0.12 * r();
    switch (part.play) {
      case 'tune': {
        const all = tones!,
          up = 12 * (part.octave ?? 0);
        let low = Infinity,
          high = -Infinity;
        for (const t of all) {
          low = Math.min(low, t.midi);
          high = Math.max(high, t.midi);
        }
        for (const t of all) {
          if (t.at < from || t.at >= to) continue;
          const at = t.at - from,
            arch = 0.86 + 0.2 * ((t.midi - low) / Math.max(1, high - low));
          if (part.grace && t.long >= 2 && r() < part.grace) {
            const above = all
              .map((x) => x.midi)
              .filter((m) => m > t.midi)
              .sort((a, b) => a - b)[0];
            if (above !== undefined && above - t.midi <= 4) {
              out.notes.push({
                at,
                long: 0.35,
                tune: part.line,
                by: by!,
                midi: above + up,
                force: force * 0.6,
                late: -0.055,
              });
            }
          }
          out.notes.push({
            at,
            long: t.long,
            tune: part.line,
            by: by!,
            midi: t.midi + up,
            force: force * arch * this.accent(at) * human(),
          });
        }
        break;
      }
      case 'steps': {
        const length = barsIn(part.steps) * bar,
          base = from % length;
        for (const t of tones!)
          if (t.at >= base && t.at < base + bar)
            out.notes.push({
              at: t.at - base,
              long: t.long,
              by: part.by,
              midi: t.midi + 12 * (part.octave ?? 0),
              force: force * human(),
            });
        break;
      }
      case 'figure':
      case 'bass': {
        const text = part.play === 'bass' ? part.figure : pattern!,
          length = barsIn(text) * bar,
          base = from % length;
        for (const f of figure(text, bar)) {
          if (f.at < base || f.at >= base + bar) continue;
          const at = f.at - base,
            c = out.chords.find((x) => at >= x.at && at < x.at + x.long) ?? out.chords[0],
            strum = part.play === 'figure' ? (part.strum ?? 0) : 0;
          f.tones.forEach((n, i) => {
            let midi =
              part.play === 'bass' && n === 0
                ? part.from + ((((c.bass - part.from) % 12) + 12) % 12)
                : ladder(c, part.from, n);
            if (n > 0 && this.rubs(midi, from + at, from + at + f.long)) midi = ladder(c, part.from, n - 1);
            // a tone must not hang over into a chord it does not belong to
            const end = c.at + c.long - at;
            out.notes.push({
              at,
              long: Math.min(f.long, end),
              by: part.by,
              midi,
              force: force * this.accent(at) * human() * (1 - 0.08 * i),
              late: strum * i || undefined,
              ring: part.play === 'figure' && part.ring,
            });
          });
        }
        break;
      }
      case 'chord': {
        for (const c of out.chords) {
          if (c.at < 0) continue;
          const clear = c.tones.filter((t, i) => !i || !this.rubs(t, from + c.at, from + c.at + c.long)),
            now = voicing({ tones: clear }, part.low, part.high, part.voices, this.held.get(part) ?? []);
          this.held.set(part, now);
          for (const midi of now)
            out.notes.push({ at: c.at, long: c.long, by: part.by, midi, force: force * (0.96 + 0.08 * r()) });
        }
        break;
      }
      case 'beat': {
        const text = out.last && part.fill ? part.fill : pattern!,
          length = barsIn(text) * bar,
          base = out.last && part.fill ? 0 : from % length;
        for (const d of drums(text, bar))
          if (d.at >= base && d.at < base + bar)
            out.hits.push({ at: d.at - base, on: part.on, force: force * d.force * human() });
        break;
      }
    }
  }
}
