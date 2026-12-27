/** Dice, fights and land changing hands: wood, stone and steel, close to the ear. */
import type { Cue } from '../../world/contract';
import { sequence, type Recipe } from './recipe';

export const BATTLE = {
  'dice.grab': {
    gap: 0.08,
    weight: 1,
    play: (d) => d.hit('rattle', { gain: 0.27, rate: d.any(1.2, 1.35) * d.pitch, space: 'table' }),
  },
  'dice.throw': {
    gap: 0.05,
    weight: 1,
    play: (d) => {
      d.hit('whoosh', { gain: 0.6 * (0.6 + 0.4 * d.force), rate: d.any(0.92, 1.12) * d.pitch, space: 'table' });
      d.hit('rattle', { gain: 0.22, rate: 1.25, space: 'table' });
    },
  },
  'dice.hit': {
    gap: 0.012,
    most: 12,
    weight: 2,
    play: (d) => {
      const f = d.force,
        rate = d.any(0.9, 1.1) * d.pitch * (1.08 - 0.14 * f),
        gain = 0.16 + 0.74 * f ** 1.4;
      d.hit(f > 0.42 ? 'hardDie' : 'softDie', { gain, rate, space: 'table' });
      if (f > 0.7) d.hit('thud', { gain: (f - 0.55) * 0.78, rate: d.any(1, 1.15), space: 'field' });
    },
  },
  'dice.settle': {
    gap: 0.03,
    most: 6,
    weight: 0,
    play: (d) => {
      const rate = d.any(1, 1.2) * d.pitch;
      [0, 0.07, 0.115, 0.145].forEach((at, i) =>
        d.hit('softDie', { gain: 0.26 * 0.66 ** i, rate: rate * (1 + 0.04 * i), at, space: 'table' }),
      );
    },
  },
  'dice.count': {
    gap: 0.02,
    most: 14,
    weight: 2,
    play: (d) => {
      const m = d.climb(62);
      d.note('dulcimer', m, { gain: 0.6 + 0.3 * d.force, long: 0.28, space: 'table' });
      d.note('glass', m + 12, { gain: 0.3, long: 0.2, space: 'table' });
      d.hit('tick', { gain: 0.35, rate: 1.1 });
    },
  },
  'dice.drop': {
    gap: 0.02,
    most: 10,
    weight: 1,
    play: (d) => {
      d.hit('softDie', { gain: 0.34 + 0.3 * d.force, rate: d.any(0.88, 1.04) * d.pitch, space: 'table' });
      d.hit('knock', { gain: 0.2, rate: d.any(0.7, 0.8) * d.pitch, at: 0.004, space: 'table' });
    },
  },
  'dice.shatter': {
    gap: 0.03,
    most: 6,
    weight: 3,
    play: (d) => {
      d.hit('shatter', { gain: 0.5 + 0.5 * d.force, rate: d.any(0.92, 1.1) * d.pitch, space: 'field' });
      d.hit('hardDie', { gain: 0.5, rate: 0.72 });
    },
  },
  'battle.start': {
    gap: 0.2,
    weight: 3,
    duck: [0.3, 0.7],
    play: (d) => {
      [0, 0.16, 0.32].forEach((at, i) => d.hit('war', { gain: [0.3, 0.38, 0.65][i], at, space: 'field' }));
      [0.08, 0.24, 0.28].forEach((at) => d.hit('tak', { gain: 0.45, at, space: 'field' }));
      d.note('horn', d.tone(0, 50), { gain: 1, at: 0.32, long: 0.5, space: 'sky' });
      d.note('horn', d.tone(2, 50), { gain: 0.85, at: 0.32, long: 0.5, space: 'sky' });
    },
  },
  'battle.clash': {
    gap: 0.05,
    most: 4,
    weight: 3,
    duck: [0.35, 0.35],
    play: (d) => {
      const f = d.force;
      d.hit('steel', { gain: 0.6 + 0.4 * f, rate: d.any(0.92, 1.08) * d.pitch, space: 'field' });
      d.hit('war', { gain: 0.25 + 0.4 * f, rate: d.any(1.05, 1.15), space: 'field' });
      d.hit('thud', { gain: 0.2 + 0.35 * f, at: 0.01 });
    },
  },
  'battle.won': {
    gap: 0.2,
    weight: 3,
    duck: [0.35, 0.9],
    play: (d) => {
      [0, 2].forEach((n) => d.note('horn', d.tone(n, 57), { gain: 0.6, long: 0.13, space: 'field' }));
      [2, 3, 4].forEach((n) => d.note('horn', d.tone(n, 57), { gain: 0.62, at: 0.16, long: 0.6, space: 'sky' }));
      d.note('dulcimer', d.tone(3, 69), { gain: 0.6, at: 0.16 });
      d.hit('dum', { gain: 0.6 });
      d.hit('war', { gain: 0.8, at: 0.16, space: 'field' });
      d.hit('jingle', { gain: 0.35, at: 0.16 });
    },
  },
  'battle.lost': {
    gap: 0.2,
    weight: 3,
    duck: [0.35, 0.9],
    play: (d) => {
      d.note('horn', d.step(5, 50), { gain: 0.5, long: 0.2, space: 'field' });
      d.note('horn', d.step(4, 50), { gain: 0.5, at: 0.22, long: 0.2, space: 'field' });
      d.note('cello', d.step(2, 50), { gain: 0.9, at: 0.44, long: 0.7, space: 'field' });
      d.note('horn', d.step(2, 50) - 12, { gain: 0.45, at: 0.44, long: 0.6, space: 'field' });
      d.hit('dum', { gain: 0.6, rate: 0.85 });
      d.hit('thud', { gain: 0.55, at: 0.44 });
    },
  },
  'land.captured': {
    gap: 0.15,
    weight: 3,
    duck: [0.4, 0.9],
    play: (d) => {
      d.hit('thud', { gain: 0.7 });
      d.hit('war', { gain: 0.65, space: 'field' });
      d.hit('cloth', { gain: 0.75, at: 0.05, rate: d.any(0.92, 1.05), space: 'field' });
      d.hit('masonry', { gain: 0.45, at: 0.02 });
      [0, 2, 3].forEach((n, i) =>
        d.note('horn', d.tone(n, 50), { gain: 0.55, at: 0.04 + 0.02 * i, long: 0.75, space: 'sky' }),
      );
      [2, 3, 4].forEach((n) => d.note('choir', d.tone(n, 57), { gain: 1.1, at: 0.02, long: 0.8, space: 'sky' }));
      sequence(
        d,
        'harp',
        [2, 3, 4, 5, 6].map((n) => d.tone(n, 57)),
        0.045,
        { gain: 0.55, at: 0.1, space: 'field' },
      );
    },
  },
  'land.wave': {
    gap: 0.06,
    most: 5,
    weight: 1,
    play: (d) => {
      d.hit('cloth', { gain: 0.36, rate: d.any(0.95, 1.2) * d.pitch, space: 'field' });
      d.hit('whoosh', { gain: 0.26, rate: 0.72, space: 'field' });
      sequence(
        d,
        'harp',
        [3, 4, 5].map((n) => d.tone(n, 62)),
        0.06,
        { gain: 0.24, at: 0.06, space: 'field' },
      );
    },
  },
  'power.spawn': {
    gap: 0.08,
    weight: 1,
    play: (d) => {
      sequence(d, 'glass', [d.tone(2, 74), d.tone(4, 74), d.tone(5, 74)], 0.07, { gain: 0.42, space: 'field' });
      d.hit('jingle', { gain: 0.16, rate: 1.2, at: 0.1, space: 'field' });
    },
  },
  'power.shield': {
    gap: 0.1,
    weight: 2,
    duck: [0.2, 0.5],
    play: (d) => {
      d.hit('steel', { gain: 0.34, rate: 0.62, space: 'field' });
      d.hit('thud', { gain: 0.45 });
      [0, 2, 3].forEach((n, i) => d.note('glass', d.tone(n, 67), { gain: 0.5, at: 0.05 * i, space: 'sky' }));
      [0, 2].forEach((n) => d.note('choir', d.tone(n, 62), { gain: 1, long: 0.7, space: 'sky' }));
    },
  },
  'power.charge': {
    gap: 0.1,
    weight: 2,
    duck: [0.2, 0.7],
    play: (d) => {
      d.hit('sparks', { gain: 0.65, space: 'field' });
      d.hit('war', { gain: 0.7, at: 0.62, rate: 1.1, space: 'field' });
      sequence(
        d,
        'dulcimer',
        [0, 1, 2, 3, 4, 5].map((n) => d.tone(n, 57)),
        0.1,
        { gain: 0.45, at: 0.04 },
      );
      d.note('horn', d.tone(2, 57), { gain: 0.5, at: 0.62, long: 0.35, space: 'field' });
    },
  },
  'power.fortify': {
    gap: 0.1,
    weight: 2,
    duck: [0.2, 0.7],
    play: (d) => {
      d.hit('masonry', { gain: 0.8, space: 'field' });
      d.note('theorbo', d.tone(0, 33), { gain: 0.8, at: 0.47 });
      [0, 2, 3].forEach((n) => d.note('choir', d.tone(n, 50), { gain: 1, at: 0.3, long: 0.8, space: 'sky' }));
      d.hit('war', { gain: 0.6, at: 0.47, space: 'field' });
    },
  },
  'power.reinforce': {
    gap: 0.1,
    weight: 2,
    duck: [0.2, 0.7],
    play: (d) => {
      [0, 0.15, 0.3, 0.45].forEach((at, i) => {
        d.hit('dum', { gain: 0.38 + 0.08 * i, at, space: 'field' });
        d.hit('tak', { gain: 0.6, at: at + 0.075, space: 'field' });
      });
      d.note('horn', d.tone(0, 57), { gain: 0.5, at: 0.3, long: 0.13, space: 'field' });
      d.note('horn', d.tone(2, 57), { gain: 0.6, at: 0.45, long: 0.5, space: 'field' });
    },
  },
} satisfies Partial<Record<Cue, Recipe>>;
