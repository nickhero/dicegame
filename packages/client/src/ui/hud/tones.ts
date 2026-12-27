import { playerCss } from '../../world/core/ramps';

/** Gives an element the colours of a ruler, the same steps as on the board: `--tone` face, `-light` edge, `-deep` and `-dark` sides. */
export function tones(el: HTMLElement, player: number): void {
  for (const [name, step] of [
    ['--tone', 4],
    ['--tone-light', 6],
    ['--tone-deep', 2],
    ['--tone-dark', 1],
  ] as const)
    el.style.setProperty(name, playerCss(player, step));
}
