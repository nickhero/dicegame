import { h } from './dom';
import { ICON_ART } from './iconArt';
import { cssUrl, picture, rule } from './paint';

export const ICONS = [
  'sword',
  'swords',
  'shield',
  'charge',
  'fortify',
  'reinforce',
  'die',
  'crown',
  'skull',
  'alliance',
  'betrayal',
  'flag',
  'surrender',
  'hourglass',
  'eye',
  'fog',
  'undo',
  'end-turn',
  'pause',
  'play',
  'speed-1',
  'speed-2',
  'speed-3',
  'sound',
  'mute',
  'music',
  'settings',
  'help',
  'chat',
  'scroll',
  'close',
  'back',
  'left',
  'right',
  'up',
  'down',
  'check',
  'plus',
  'minus',
  'lock',
  'globe',
  'user',
  'users',
  'robot',
  'map',
  'seed',
  'trophy',
  'medal',
  'trash',
  'export',
  'replay',
  'refresh',
  'copy',
  'offline',
  'warning',
  'info',
  'star',
  'link',
  'fire',
  'gem',
  'rock',
  'castle',
  'dog',
  'dove',
  'heart',
  'wind',
  'keys',
] as const;
export type IconName = (typeof ICONS)[number];

const LIGHT = 'rgb(255 253 240 / .6)',
  SHADE = 'rgb(16 10 40 / .42)',
  DARK = 'rgb(10 8 26 / .82)';

/** The outline is a mask filled with `currentColor`; light and shade lie over it. */
function paint(name: IconName): string {
  const art = ICON_ART[name],
    mask = picture(12, 12, (b) => b.art(art, { '#': '#fff', '+': '#fff', '-': '#fff', '=': '#fff' }));
  return `--icon:${cssUrl(mask)};background-image:${cssUrl(picture(12, 12, (b) => b.art(art, { '+': LIGHT, '-': SHADE, '=': DARK })))}`;
}

/** A pixel icon in the colour of the text around it. `scale` = size of its pixels in pixels of the interface. */
export function icon(name: IconName, opts: { scale?: number; color?: string; class?: string } = {}): HTMLElement {
  rule(`.dw-icon-${name}>i`, () => paint(name));
  const style: Record<string, string> = {};
  if (opts.scale && opts.scale !== 1) style['--icon-scale'] = String(opts.scale);
  if (opts.color) style.color = opts.color;
  return h(
    'span',
    { class: `dw-icon dw-icon-${name}${opts.class ? ` ${opts.class}` : ''}`, 'aria-hidden': 'true', style },
    h('i'),
  );
}
