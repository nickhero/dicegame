/** The interface: small things of wood and paper. And the hand over the board. */
import type { Cue } from '../../world/contract';
import { sequence, type Recipe } from './recipe';

export const TABLE = {
  'ui.hover': { gap: 0.05, most: 6, weight: 0, play: (d) => d.hit('tick', { gain: 0.16, rate: d.any(1.35, 1.5) }) },
  'ui.click': {
    gap: 0.03,
    weight: 2,
    play: (d) => {
      d.hit('knock', { gain: 0.3, rate: d.any(1.22, 1.34) });
      d.hit('tick', { gain: 0.32, rate: d.any(0.96, 1.05), at: 0.006 });
    },
  },
  'ui.back': {
    gap: 0.03,
    weight: 2,
    play: (d) => {
      d.hit('knock', { gain: 0.32, rate: d.any(0.88, 0.95) });
      d.hit('tick', { gain: 0.2, rate: 0.8, at: 0.012 });
    },
  },
  'ui.open': {
    gap: 0.08,
    weight: 1,
    play: (d) => {
      d.hit('paper', { gain: 0.5, rate: d.any(0.95, 1.08) });
      d.hit('knock', { gain: 0.24, rate: 1.05, at: 0.1 });
      d.note('harp', d.tone(2, 62), { gain: 0.24, at: 0.05 });
      d.note('harp', d.tone(3, 62), { gain: 0.24, at: 0.12 });
    },
  },
  'ui.close': {
    gap: 0.08,
    weight: 1,
    play: (d) => {
      d.hit('paper', { gain: 0.42, rate: d.any(0.76, 0.85) });
      d.hit('knock', { gain: 0.3, rate: 0.82, at: 0.14 });
    },
  },
  'ui.toggle': { gap: 0.03, weight: 1, play: (d) => d.hit('latch', { gain: 0.42, rate: d.any(1.1, 1.22) }) },
  'ui.error': {
    gap: 0.15,
    weight: 2,
    play: (d) => {
      d.hit('knock', { gain: 0.5, rate: 0.62 });
      d.hit('knock', { gain: 0.55, rate: 0.55, at: 0.13 });
      d.note('theorbo', d.tone(0, 38), { gain: 0.4, long: 0.2 });
      d.note('theorbo', d.tone(0, 38) - 1, { gain: 0.4, at: 0.13, long: 0.3 });
    },
  },
  'ui.toast': {
    gap: 0.1,
    weight: 1,
    play: (d) => {
      d.hit('tick', { gain: 0.3, rate: 0.9 });
      d.note('glass', d.tone(2, 74), { gain: 0.34 });
    },
  },
  'ui.chat': {
    gap: 0.1,
    weight: 1,
    play: (d) => {
      d.hit('quill', { gain: 0.5 });
      sequence(d, 'dulcimer', [d.tone(2, 69), d.tone(3, 69)], 0.075, { gain: 0.3 });
    },
  },
  'ui.type': {
    gap: 0.035,
    most: 8,
    weight: 0,
    play: (d) => d.hit('quill', { gain: d.any(0.14, 0.24), rate: d.any(0.85, 1.25), pan: d.any(-0.2, 0.2) }),
  },
  'ui.achievement': {
    gap: 0.5,
    weight: 3,
    duck: [0.4, 1.4],
    play: (d) => {
      sequence(
        d,
        'glass',
        [0, 1, 2, 3, 4, 5].map((n) => d.tone(n, 74)),
        0.085,
        { gain: 0.6, space: 'sky' },
      );
      sequence(
        d,
        'harp',
        [0, 2, 3, 4].map((n) => d.tone(n, 50)),
        0.05,
        { gain: 0.75, space: 'field' },
      );
      for (const n of [0, 2, 3]) d.note('horn', d.tone(n, 55), { gain: 0.38, at: 0.5, long: 0.9, space: 'sky' });
      d.hit('jingle', { gain: 0.45, at: 0.5, space: 'field' });
      d.hit('dum', { gain: 0.6, at: 0.5 });
    },
  },
  'board.rise': {
    gap: 1,
    weight: 3,
    duck: [0.3, 1.8],
    play: (d) => {
      d.hit('rise', { gain: 0.85, space: 'field' });
      d.hit('thud', { gain: 0.6, at: 0.05, space: 'field' });
      sequence(
        d,
        'harp',
        [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => d.tone(n, 50)),
        0.13,
        { gain: 0.42, at: 0.7, space: 'field' },
      );
      for (const n of [0, 2]) d.note('choir', d.tone(n, 55), { gain: 0.7, at: 0.5, long: 1.7, space: 'sky' });
    },
  },
  'board.hover': {
    gap: 0.05,
    most: 6,
    weight: 0,
    play: (d) => d.hit('softDie', { gain: 0.09, rate: d.any(1.5, 1.7) }),
  },
  'board.select': {
    gap: 0.04,
    weight: 2,
    play: (d) => {
      d.hit('softDie', { gain: 0.42, rate: d.any(0.98, 1.08) });
      d.note('lute', d.tone(0, 62), { gain: 0.5, long: 0.6 });
      d.note('lute', d.tone(2, 62), { gain: 0.45, at: 0.05, long: 0.6 });
    },
  },
  'board.deselect': {
    gap: 0.04,
    weight: 1,
    play: (d) => {
      d.hit('softDie', { gain: 0.4, rate: d.any(0.8, 0.88) });
      d.note('lute', d.tone(0, 55), { gain: 0.32, long: 0.25 });
    },
  },
  'board.target': {
    gap: 0.04,
    weight: 2,
    play: (d) => {
      d.hit('tak', { gain: 0.5, rate: d.any(0.96, 1.04), space: 'table' });
      d.note('lute', d.tone(0, 50), { gain: 0.55, long: 0.35 });
      d.note('lute', d.tone(2, 57), { gain: 0.5, at: 0.035, long: 0.35 });
    },
  },
  'board.undo': {
    gap: 0.1,
    weight: 2,
    play: (d) => {
      d.hit('whoosh', { gain: 0.42, rate: 1.3 });
      sequence(
        d,
        'harp',
        [4, 3, 2].map((n) => d.tone(n, 57)),
        0.07,
        { gain: 0.45, at: 0.05 },
      );
      d.hit('softDie', { gain: 0.3, at: 0.26 });
    },
  },
} satisfies Partial<Record<Cue, Recipe>>;
