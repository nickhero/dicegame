import type { MoodName } from '../../world/contract';
import { rampCss } from '../../world/core/ramps';
import { h } from '../kit';
import { cssUrl, grain, picture, rule } from '../kit/paint';

export const MOOD_WORDS: Record<MoodName, string> = {
  dawn: 'Dawn',
  day: 'Broad day',
  golden: 'Golden hour',
  dusk: 'Dusk',
  night: 'Night',
  storm: 'Storm',
};

interface Sky {
  bands: readonly [string, string, string, string];
  sea: readonly [string, string];
  light: string;
  rim: string;
  at: readonly [number, number];
  r: number;
}
const SKIES: Record<MoodName, Sky> = {
  dawn: {
    bands: ['#4a4a86', '#a56a96', '#ee9d8e', '#ffd9a0'],
    sea: ['#35507f', '#f3b08e'],
    light: '#fff3c8',
    rim: '#ffc878',
    at: [9, 18],
    r: 4,
  },
  day: {
    bands: ['#2f6bc0', '#4a90d9', '#76b6ec', '#cdf4f3'],
    sea: ['#1d6f96', '#8accc0'],
    light: '#fffbd2',
    rim: '#ffe07a',
    at: [10, 9],
    r: 4,
  },
  golden: {
    bands: ['#7a4a78', '#c96d58', '#f3a24c', '#fde894'],
    sea: ['#6b4a72', '#f8c45c'],
    light: '#fffbd2',
    rim: '#f8d057',
    at: [20, 15],
    r: 4,
  },
  dusk: {
    bands: ['#241447', '#5a2a86', '#b8508a', '#f59a6a'],
    sea: ['#2c1a5b', '#d8708a'],
    light: '#ffd0a0',
    rim: '#ee7a63',
    at: [21, 20],
    r: 4,
  },
  night: {
    bands: ['#090d28', '#11183f', '#1a2a66', '#2f4a92'],
    sea: ['#0c1633', '#6b8cd2'],
    light: '#f6fffa',
    rim: '#cdd8f6',
    at: [18, 9],
    r: 4,
  },
  storm: {
    bands: ['#191b2e', '#2b3048', '#454d66', '#6a7389'],
    sea: ['#16243c', '#61778c'],
    light: '#4e556f',
    rim: '#383d57',
    at: [15, 9],
    r: 0,
  },
};
const SIZE = 30,
  R = 11.6,
  SEA = 20;

function paint(mood: MoodName): string {
  const s = SKIES[mood],
    gold = (n: number) => rampCss('gold', n);
  return picture(SIZE, SIZE, (b) => {
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const dx = x - 14.5,
          dy = y - 14.5,
          d = Math.hypot(dx, dy);
        if (d > 14.6) continue;
        if (d > R) {
          b.px(
            x,
            y,
            d > 13.7 || d < R + 0.8 ? rampCss('ink', 0) : dx + dy < -4 ? gold(6) : dx + dy > 6 ? gold(2) : gold(4),
          );
          continue;
        }
        if (y >= SEA) {
          const glint = grain(x >> 1, y, 3) > (Math.abs(x - s.at[0]) < 3 && s.r ? 0.35 : 0.85);
          b.px(x, y, glint ? s.sea[1] : s.sea[0]);
          continue;
        }
        const t = (y - 3) / 4.3,
          band = Math.min(3, Math.floor(t) + (t % 1 > 0.7 && (x + y) % 2 ? 1 : 0)),
          l = Math.hypot(x - s.at[0], y - s.at[1]);
        const star = mood === 'night' && grain(x, y, 11) > 0.955,
          moon = mood === 'night' && Math.hypot(x - s.at[0] - 2, y - s.at[1] + 1) < s.r;
        b.px(
          x,
          y,
          l < s.r && !moon ? (l > s.r - 1.1 ? s.rim : s.light) : star ? '#cdf4f3' : s.bands[Math.max(0, band)],
        );
      }
    if (mood === 'storm') {
      b.art(['...####....', '.########..', '###########', '.#########.'], { '#': '#8d97a5' }, 9, 6);
      b.art(['###########', '.#########.'], { '#': '#4e556f' }, 9, 9);
      b.art(['..##', '.##.', '####', '..#.', '.#..'], { '#': '#ffe07a' }, 14, 11);
    } else if (mood !== 'night')
      b.art(
        ['..###...', '.######.', '########'],
        { '#': mood === 'day' ? '#ffffff' : s.bands[3] },
        mood === 'day' ? 14 : 5,
        mood === 'day' ? 11 : 9,
      );
  });
}

/** The hour over the board, in a golden ring. */
export function skyDial(mood: MoodName): HTMLElement {
  rule(`.hud-sky-${mood}`, () => `background-image:${cssUrl(paint(mood))}`);
  return h('span', {
    class: `hud-sky hud-sky-${mood}`,
    role: 'img',
    'aria-label': MOOD_WORDS[mood],
    title: MOOD_WORDS[mood],
  });
}
