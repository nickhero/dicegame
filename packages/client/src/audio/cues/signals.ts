/** What concerns everyone: turns, treaties, people coming and going, weather, the beginning and the end. */
import type { Cue } from '../../world/contract';
import { sequence, type Desk, type Recipe } from './recipe';

/** Fanfares stand in their own key: the steps of D major or D minor. */
const line = (
  d: Desk,
  by: 'horn' | 'strings' | 'cello' | 'dulcimer' | 'bell' | 'choir',
  notes: readonly (readonly [midi: number, at: number, long: number])[],
  gain: number,
): void => notes.forEach(([midi, at, long]) => d.note(by, midi, { at, long, gain, space: 'sky' }));

export const SIGNALS = {
  'turn.mine': {
    gap: 0.3,
    weight: 3,
    duck: [0.3, 0.8],
    play: (d) => {
      d.hit('dum', { gain: 0.45, space: 'field' });
      d.hit('tak', { gain: 0.5, at: 0.17 });
      d.hit('dum', { gain: 0.4, at: 0.34, space: 'field' });
      d.note('horn', d.tone(0, 57), { gain: 0.62, long: 0.3, space: 'field' });
      d.note('horn', d.tone(2, 57), { gain: 0.7, at: 0.34, long: 0.65, space: 'sky' });
      [0, 2, 3, 4].forEach((n, i) => d.note('lute', d.tone(n, 50), { gain: 0.42, at: 0.34 + 0.014 * i }));
    },
  },
  'turn.other': {
    gap: 0.15,
    weight: 1,
    play: (d) => {
      d.hit('dum', { gain: 0.26, rate: 0.92, space: 'field' });
      d.hit('tak', { gain: 0.32, at: 0.14, space: 'field' });
      d.note('theorbo', d.tone(0, 38), { gain: 0.4, long: 0.4 });
    },
  },
  'alliance.offer': {
    gap: 0.2,
    weight: 2,
    duck: [0.2, 0.6],
    play: (d) => {
      d.hit('paper', { gain: 0.36 });
      d.hit('quill', { gain: 0.4, at: 0.12, rate: 0.8 });
      sequence(d, 'lute', [d.step(5, 62), d.step(6, 62), d.step(9, 62)], 0.13, { gain: 0.6, at: 0.08, space: 'table' });
    },
  },
  'alliance.formed': {
    gap: 0.3,
    weight: 3,
    duck: [0.35, 1.1],
    play: (d) => {
      d.hit('clap', { gain: 0.45 });
      d.hit('knock', { gain: 0.5, rate: 0.7 });
      d.note('bell', d.tone(0, 62), { gain: 0.5, at: 0.1, space: 'sky' });
      d.note('bell', d.tone(2, 62), { gain: 0.42, at: 0.38, space: 'sky' });
      sequence(
        d,
        'harp',
        [0, 2, 3, 4, 5].map((n) => d.tone(n, 50)),
        0.04,
        { gain: 0.65, at: 0.1, space: 'field' },
      );
      [2, 3, 4].forEach((n) => d.note('strings', d.tone(n, 55), { gain: 1.6, at: 0.1, long: 1, space: 'sky' }));
    },
  },
  'alliance.broken': {
    gap: 0.3,
    weight: 3,
    duck: [0.4, 1.1],
    play: (d) => {
      d.hit('snap', { gain: 0.8, space: 'field' });
      d.hit('thud', { gain: 0.5, at: 0.02 });
      d.note('cello', d.step(5, 43), { gain: 0.9, at: 0.05, long: 1, space: 'field' });
      d.note('cello', d.step(5, 43) + 1, { gain: 0.8, at: 0.05, long: 0.7, space: 'field' });
      d.note('bell', d.tone(0, 50), { gain: 0.3, at: 0.1, space: 'sky' });
    },
  },
  'player.eliminated': {
    gap: 0.4,
    weight: 3,
    duck: [0.5, 1.8],
    play: (d) => {
      d.hit('gong', { gain: 0.7, space: 'field' });
      d.hit('war', { gain: 0.6, space: 'field' });
      d.hit('war', { gain: 0.35, at: 0.5, rate: 0.9, space: 'field' });
      [0, 2].forEach((n) => d.note('choir', d.tone(n, 43), { gain: 1.3, long: 1.5, space: 'sky' }));
      sequence(d, 'horn', [d.step(5, 50), d.step(3, 50), d.step(1, 50)], 0.42, {
        gain: 0.42,
        at: 0.2,
        long: 0.45,
        space: 'sky',
      });
    },
  },
  'player.joined': {
    gap: 0.1,
    weight: 2,
    play: (d) => {
      d.hit('knock', { gain: 0.42, rate: 0.85, space: 'table' });
      d.hit('knock', { gain: 0.5, rate: 0.9, at: 0.13, space: 'table' });
      sequence(d, 'dulcimer', [d.tone(0, 62), d.tone(2, 62), d.tone(3, 62)], 0.09, {
        gain: 0.5,
        at: 0.2,
        space: 'table',
      });
    },
  },
  'player.left': {
    gap: 0.1,
    weight: 2,
    play: (d) => {
      sequence(d, 'dulcimer', [d.tone(3, 62), d.tone(2, 62), d.tone(0, 62)], 0.1, { gain: 0.42, space: 'table' });
      d.hit('latch', { gain: 0.5, rate: 0.8, at: 0.3, space: 'table' });
      d.hit('knock', { gain: 0.5, rate: 0.6, at: 0.36, space: 'table' });
    },
  },
  'player.ready': {
    gap: 0.06,
    weight: 2,
    play: (d) => {
      d.hit('clink', { gain: 0.6, space: 'table' });
      d.hit('dum', { gain: 0.35, at: 0.02 });
      d.note('lute', d.tone(2, 62), { gain: 0.4, at: 0.04 });
    },
  },
  thunder: {
    gap: 0.4,
    most: 2,
    weight: 2,
    duck: [0.25, 1.2],
    play: (d) => d.hit('thunder', { gain: 0.35 + 0.65 * d.force, rate: d.any(0.85, 1.05) * d.pitch, space: 'field' }),
  },
  gull: {
    gap: 0.3,
    most: 2,
    weight: 0,
    play: (d) => d.hit('gull', { gain: 0.32, rate: d.any(0.92, 1.08) * d.pitch, space: 'sky' }),
  },
  'game.start': {
    gap: 1,
    weight: 3,
    duck: [0.75, 2.2],
    alone: 2.3,
    play: (d) => {
      const at = [0, 0.33, 0.44, 0.66, 0.88],
        tones = [1, 2, 3, 5, 4].map((n) => d.step(n, 57));
      tones.forEach((m, i) => {
        d.note('horn', m, { gain: 0.75, at: at[i], long: i === 4 ? 1.1 : 0.2, space: 'sky' });
        if (i !== 1 && i !== 2)
          d.note('strings', m - 12, { gain: 1.8, at: at[i], long: i === 4 ? 1.2 : 0.22, space: 'field' });
      });
      [0, 0.44, 0.66, 0.77, 0.88].forEach((t, i) => d.hit('war', { gain: i === 4 ? 0.7 : 0.4, at: t, space: 'field' }));
      d.note('horn', d.step(1, 57), { gain: 0.55, at: 0.88, long: 1.1, space: 'sky' });
      d.hit('jingle', { gain: 0.4, at: 0.88 });
      d.hit('cloth', { gain: 0.5, at: 0.95, space: 'field' });
    },
  },
  'game.victory': {
    gap: 2,
    weight: 3,
    duck: [0.92, 3.4],
    alone: 3.3,
    play: (d) => {
      line(
        d,
        'horn',
        [
          [57, 0, 0.16],
          [57, 0.2, 0.08],
          [57, 0.3, 0.08],
          [62, 0.4, 0.36],
          [64, 0.8, 0.16],
          [66, 1, 0.16],
          [69, 1.2, 0.55],
          [67, 1.8, 0.2],
          [66, 2, 0.16],
          [69, 2.2, 1],
        ],
        0.8,
      );
      line(
        d,
        'horn',
        [
          [54, 0.4, 0.36],
          [57, 0.8, 0.36],
          [61, 1.2, 0.55],
          [59, 1.8, 0.36],
          [62, 2.2, 1],
          [66, 2.2, 1],
        ],
        0.55,
      );
      line(
        d,
        'strings',
        [
          [50, 0.4, 0.75],
          [57, 1.2, 0.55],
          [55, 1.8, 0.36],
          [50, 2.2, 1.1],
          [62, 2.2, 1.1],
          [66, 2.2, 1.1],
          [69, 2.2, 1.1],
        ],
        1.6,
      );
      line(
        d,
        'choir',
        [
          [62, 2.2, 1.1],
          [66, 2.2, 1.1],
          [69, 2.2, 1.1],
        ],
        1.2,
      );
      [0, 0.4, 0.8, 1.2, 1.8, 2, 2.2].forEach((t, i) =>
        d.hit('war', { gain: i === 6 ? 0.75 : 0.42, at: t, space: 'field' }),
      );
      line(
        d,
        'bell',
        [
          [62, 2.2, 2],
          [69, 2.5, 2],
        ],
        0.5,
      );
      d.hit('jingle', { gain: 0.5, at: 2.2 });
      d.hit('jingle', { gain: 0.4, at: 1.2 });
    },
  },
  'game.defeat': {
    gap: 2,
    weight: 3,
    duck: [0.92, 4],
    alone: 4,
    play: (d) => {
      d.hit('gong', { gain: 0.6, space: 'field' });
      d.hit('war', { gain: 0.5, space: 'field' });
      line(
        d,
        'horn',
        [
          [57, 0.1, 0.7],
          [55, 0.85, 0.35],
          [53, 1.25, 0.35],
          [52, 1.7, 0.7],
          [50, 2.5, 1.2],
        ],
        0.55,
      );
      line(
        d,
        'cello',
        [
          [50, 0.1, 1.1],
          [46, 1.25, 0.4],
          [45, 1.7, 0.75],
          [38, 2.5, 1.3],
        ],
        0.8,
      );
      line(
        d,
        'strings',
        [
          [53, 0.1, 1.1],
          [50, 1.25, 0.4],
          [49, 1.7, 0.75],
          [50, 2.5, 1.3],
          [53, 2.5, 1.3],
        ],
        1.4,
      );
      d.hit('war', { gain: 0.6, at: 2.5, rate: 0.9, space: 'field' });
      line(d, 'bell', [[50, 2.5, 2]], 0.45);
    },
  },
} satisfies Partial<Record<Cue, Recipe>>;
