import { playerCss, rampCss } from '../../world/core/ramps';
import { cssUrl, picture, rule, type Brush } from '../kit/paint';

const H = 49,
  END = 20,
  MIDDLE = 8;
const gold = (s: number): string => rampCss('gold', s),
  ink = (s: number): string => rampCss('ink', s);

/** One column of the cloth: rail at the top, woven bands, golden hem with a fringe. */
function column(b: Brush, x: number, at: number, c: (s: number) => string): void {
  for (let y = 0; y < H - 6; y++) {
    const weave = (at + y) % 4 === 0 && y > 6 && y < H - 13;
    b.px(
      x,
      y,
      y === 0
        ? gold(6)
        : y === 1
          ? gold(4)
          : y === 2
            ? gold(2)
            : y === 3
              ? ink(0)
              : y === 4
                ? c(1)
                : y < H - 12
                  ? weave
                    ? c(2)
                    : c(y < 16 ? 3 : 2)
                  : y === H - 12
                    ? c(1)
                    : y === H - 11
                      ? gold(6)
                      : y === H - 10
                        ? gold(4)
                        : y === H - 9
                          ? gold(2)
                          : c(1),
    );
  }
  const thread = at % 4;
  if (thread !== 3)
    for (let y = H - 8; y < H - 4; y++)
      b.px(x, y, y === H - 5 ? gold(2) : gold(thread === 0 ? 5 : thread === 1 ? 4 : 3));
}

/** The end of the cloth, light side out: a tail behind it that is cut into two points, and the knob of the rail. */
function end(player: number, right: boolean): string {
  const c = (s: number) => playerCss(player, s);
  return picture(END, H, (b) => {
    const at = (x: number) => (right ? END - 1 - x : x);
    for (let y = 8; y < H; y++)
      for (let x = 0; x < 13; x++) {
        const d = Math.min(y - 8, H - 1 - y),
          notch = Math.max(0, Math.floor((d - 6) / 2));
        if (x < notch) continue;
        b.px(
          at(x),
          y,
          x === notch || y === 8 || y === H - 1 ? ink(0) : y === 10 || y === H - 3 ? gold(3) : x > 9 ? c(0) : c(1),
        );
      }
    for (let x = 9; x < END; x++) column(b, at(x), x, c);
    for (let y = 4; y < H - 6; y++) b.px(at(9), y, ink(0));
    b.rect(right ? END - 9 : 4, 0, 5, 4, gold(4));
    b.rect(right ? END - 9 : 4, 0, 5, 1, gold(7));
    b.rect(right ? END - 9 : 4, 3, 5, 1, gold(1));
  });
}

/** Class of a banner of cloth in the colour of a player. It grows sideways; `--cloth` is the size of its pixels. */
export function cloth(player: number): string {
  const name = `hud-cloth-${player < 0 ? 'none' : player % 8}`;
  rule(`.${name}`, () => {
    const middle = picture(MIDDLE, H, (b) => {
        for (let x = 0; x < MIDDLE; x++) column(b, x, x, (s) => playerCss(player, s));
      }),
      u = 'calc(var(--px) * var(--cloth, 1)';
    return `background:url(${end(player, false)}) 0 0/${u} * ${END}) ${u} * ${H}) no-repeat border-box,url(${end(player, true)}) 100% 0/${u} * ${END}) ${u} * ${H}) no-repeat border-box,${cssUrl(middle)} 0 0/${u} * ${MIDDLE}) ${u} * ${H}) repeat-x padding-box;border:0 solid transparent;border-width:0 ${u} * ${END});height:${u} * ${H})`;
  });
  return `hud-cloth ${name}`;
}
