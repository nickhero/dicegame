import { rampCss } from '../../world/core/ramps';
import { emboss, picture, type Mask } from './paint';

const POINT: Mask = [
  '#...........',
  '##..........',
  '###.........',
  '####........',
  '#####.......',
  '######......',
  '#######.....',
  '########....',
  '#########...',
  '######......',
  '###.###.....',
  '##..###.....',
  '#....###....',
  '.....###....',
  '............',
];
const HAND: Mask = [
  '....##......',
  '....##......',
  '....##......',
  '....##......',
  '....##.##...',
  '....##.##.##',
  '.##.##.##.##',
  '.###########',
  '.###########',
  '..##########',
  '..#########.',
  '...########.',
  '...#######..',
  '...#######..',
  '...=======..',
  '...=======..',
];
const NO: Mask = [
  '...#####....',
  '..#######...',
  '.###...###..',
  '.##...####..',
  '.##..##.##..',
  '.##.##..##..',
  '.####...##..',
  '.###...###..',
  '..#######...',
  '...#####....',
];

/** The pointer: a golden arrow, an iron gauntlet over things that can be pressed. Drawn at twice its size for sharp screens. */
function cursor(
  mask: Mask,
  hot: readonly [number, number],
  c: { base: string; light: string; shade: string },
  fallback: string,
): string {
  const zoom = 2,
    at = (k: number) =>
      picture(32 * k, 32 * k, (b) => {
        const small = new Map<string, string>(),
          put = {
            ...b,
            w: 16,
            h: 18,
            px: (x: number, y: number, color: string) => {
              small.set(`${x},${y}`, color);
            },
          };
        emboss(put, (x, y) => (mask[y - 1]?.[x - 1] ?? '.') !== '.', { ...c, line: rampCss('ink', 0) });
        mask.forEach((row, y) =>
          [...row].forEach((ch, x) => {
            if (ch === '=') small.set(`${x + 1},${y + 1}`, rampCss('gold', y % 2 ? 3 : 5));
          }),
        );
        for (const [key, color] of small) {
          const [x, y] = key.split(',').map(Number);
          if (x * zoom < 32 && y * zoom < 32) b.rect(x * zoom * k, y * zoom * k, zoom * k, zoom * k, color);
        }
      });
  const spot = `${(hot[0] + 1) * zoom} ${(hot[1] + 1) * zoom}`;
  return `image-set(url(${at(1)}) 1x, url(${at(2)}) 2x) ${spot}, ${fallback}`;
}

export function installCursor(root: HTMLElement = document.documentElement): void {
  if (!picture(1, 1, () => {}) || !CSS.supports('cursor', 'image-set(url(a.png) 1x), auto')) return;
  const gold = { base: rampCss('gold', 5), light: rampCss('gold', 7), shade: rampCss('gold', 3) },
    iron = { base: rampCss('iron', 5), light: rampCss('iron', 7), shade: rampCss('iron', 3) },
    red = { base: rampCss('ember', 3), light: rampCss('ember', 5), shade: rampCss('ember', 2) };
  root.style.setProperty('--cursor', cursor(POINT, [0, 0], gold, 'default'));
  root.style.setProperty('--cursor-hand', cursor(HAND, [4, 0], iron, 'pointer'));
  root.style.setProperty('--cursor-no', cursor(NO, [5, 5], red, 'not-allowed'));
}
