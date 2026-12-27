import { describe, expect, it } from 'vitest';
import { Arranger } from '../../src/audio/music/arranger';
import { barsIn, chords, drums, figure, melody, MODES, stepOf } from '../../src/audio/music/notation';
import { entry, type Part } from '../../src/audio/music/theme';
import { THEMES } from '../../src/audio/music/themes';
import { zonesOf } from '../../src/audio/synth/catalog';

describe.each(THEMES.map((t) => [t.name, t] as const))('theme %s', (_, theme) => {
  it('has tunes and chords of the same length in every section', () => {
    for (const s of Object.values(theme.sections)) {
      const bars = barsIn(s.chords);
      expect(chords(s.chords, theme.key, theme.bar).length).toBeGreaterThanOrEqual(bars);
      expect(bars % 4).toBe(0);
      for (const line of Object.values(s.tunes)) {
        expect(barsIn(line)).toBe(bars);
        expect(() => melody(line, theme.key, theme.bar)).not.toThrow();
      }
    }
  });
  it('stays in its key, apart from the tones marked as strange', () => {
    const scale = new Set(MODES[theme.key.mode].map((m) => (m + theme.key.root) % 12));
    for (const s of Object.values(theme.sections))
      for (const line of Object.values(s.tunes))
        for (const n of melody(line.replace(/[#b][1-7][',]*/g, '1'), theme.key, theme.bar))
          expect(scale.has(n.midi % 12)).toBe(true);
  });
  it('only asks for things that exist', () => {
    expect(theme.again).toBeLessThan(theme.form.length);
    for (const p of theme.form) {
      expect(theme.sections[p.section]).toBeDefined();
      p.beds.forEach((b) => expect(theme.beds[b], b).toBeDefined());
      p.tunes?.forEach((t) => expect(theme.sections[p.section].tunes[t.line], `${p.section} ${t.line}`).toBeDefined());
    }
    const check = (p: Part): void => {
      if (p.play === 'figure' || p.play === 'bass')
        for (const f of [p.figure].flat()) expect(() => figure(f, theme.bar)).not.toThrow();
      if (p.play === 'beat')
        for (const d of [p.pattern, p.fill ?? '.'].flat()) expect(() => drums(d, theme.bar)).not.toThrow();
      if (p.play === 'steps') expect(() => melody(p.steps, theme.key, theme.bar)).not.toThrow();
    };
    Object.values(theme.beds).flat().forEach(check);
  });
  it('quotes the tune of the realm: 1 2 3 5 4', () => {
    const motif = [1, 2, 3, 5, 4].map((n) => stepOf(n, theme.key.mode));
    const quoted = Object.values(theme.sections)
      .flatMap((s) => Object.values(s.tunes))
      .some((line) => {
        const m = melody(line, theme.key, theme.bar).map((n) => n.midi - theme.key.root);
        return m.some((_n, i) => motif.every((x, k) => m[i + k] === x));
      });
    expect(quoted).toBe(true);
  });
  it('writes bars that fit, with notes every instrument can play', () => {
    for (const tension of [0, 1]) {
      const a = new Arranger(theme, 3),
        total = theme.form.reduce((n, p) => n + barsIn(theme.sections[p.section].chords), 0);
      for (let i = 0; i < total * 2; i++) {
        const bar = a.next(tension),
          at = [...bar.notes, ...bar.hits].map((n) => n.at);
        expect(bar.long).toBe(theme.bar);
        expect(Math.min(0, ...at)).toBe(0);
        expect(Math.max(0, ...at)).toBeLessThan(theme.bar);
        const wrong = bar.notes.filter((n) => {
          const z = zonesOf(n.by);
          return !(n.long > 0) || n.midi < z[0] - 4 || n.midi > z[z.length - 1] + 4;
        });
        expect(wrong.map((n) => `${n.by} ${n.midi} in ${theme.form[bar.passage].section}`)).toEqual([]);
      }
    }
  });
  it('has no long note half a step beside its chord', () => {
    const a = new Arranger(theme, 5),
      total = theme.form.reduce((n, p) => n + barsIn(theme.sections[p.section].chords), 0);
    for (let i = 0; i < total; i++) {
      const { notes } = a.next(0),
        tunes = notes.filter((n) => n.tune && n.long >= 3),
        pads = notes.filter((n) => !n.tune && (n.by === 'strings' || n.by === 'choir'));
      for (const t of tunes)
        for (const p of pads)
          if (Math.min(t.at + t.long, p.at + p.long) - Math.max(t.at, p.at) >= 2)
            expect([1, 11], `${theme.name} bar ${i}: ${t.midi} over ${p.midi}`).not.toContain(
              Math.abs(t.midi - p.midi) % 12,
            );
    }
  });
});

describe('moods of a match', () => {
  const moods = THEMES.filter((t) => ['day', 'golden', 'dusk', 'night', 'dawn', 'storm'].includes(t.name));
  it.each(moods.map((t) => [t.name, t] as const))('%s is never without a note for long', (_, theme) => {
    const total = theme.form.reduce((n, p) => n + barsIn(theme.sections[p.section].chords), 0),
      eighth = 60 / theme.tempo / theme.beat;
    for (const tension of [0, 0.2])
      for (let seed = 1; seed <= 20; seed++) {
        const a = new Arranger(theme, seed),
          notes: [number, number][] = [];
        for (let i = 0; i < total * 2; i++) {
          const bar = a.next(tension),
            at = i * theme.bar;
          for (const n of bar.notes) notes.push([at + n.at, at + n.at + n.long]);
          for (const h of bar.hits) notes.push([at + h.at, at + h.at]);
        }
        notes.sort((x, y) => x[0] - y[0]);
        let end = 0,
          quiet = 0;
        for (const [from, to] of notes) {
          quiet = Math.max(quiet, from - end);
          end = Math.max(end, to);
        }
        expect(quiet * eighth, `seed ${seed}`).toBeLessThan(6);
      }
  });
  it.each(moods.map((t) => [t.name, t] as const))(
    '%s comes back with a passage that has something to tell',
    (_, theme) => {
      expect(theme.form[0].rest).toBe(true);
      for (let i = 0; i <= theme.form.length; i++) {
        const e = entry(theme, i);
        expect(theme.form[e].rest).toBeUndefined();
        expect(new Arranger(theme, 1, e).next(0).passage).toBe(e);
      }
    },
  );
  it('lets the players of golden in after four bars', () => {
    const a = new Arranger(
        moods.find((t) => t.name === 'golden')!,
        2,
      ),
      notes = Array.from({ length: 8 }, () => a.next(0).notes.length);
    expect(notes.slice(4).reduce((x, y) => x + y)).toBeGreaterThan(notes.slice(0, 4).reduce((x, y) => x + y) * 2);
  });
});

describe('arranger', () => {
  const day = THEMES.find((t) => t.name === 'day')!;
  it('adds drums and voices as the tension grows', () => {
    const weight = (tension: number): number => {
      const a = new Arranger(day, 2);
      let n = 0;
      for (let i = 0; i < 32; i++) n += a.next(tension).hits.reduce((s, h) => s + h.force, 0);
      return n;
    };
    expect(weight(0.6)).toBeGreaterThan(weight(0) * 1.3);
    expect(weight(1)).toBeGreaterThan(weight(0.6));
  });
  it('does not play the second round like the first', () => {
    const a = new Arranger(day, 2),
      round = (): string => {
        const seen: string[] = [];
        for (let i = 0; i < 88; i++)
          seen.push(
            a
              .next(0)
              .notes.map((n) => `${n.by}${n.midi}`)
              .join(),
          );
        return seen.join('|');
      };
    for (let i = 0; i < 8; i++) a.next(0);
    expect(round()).not.toBe(round());
  });
  it('writes the same music for the same seed', () => {
    const one = (): string => {
      const a = new Arranger(day, 7);
      return JSON.stringify(Array.from({ length: 20 }, () => a.next(0.5)));
    };
    expect(one()).toBe(one());
  });
});
