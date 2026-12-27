import { POWER_UPS } from '@dicewars/shared';
import { button, h, icon, panel } from '../kit';

/** What to do with a land that holds Reinforce or Fortify. */
export function powerMenu(o: {
  type: 'reinforce' | 'fortify';
  land: string;
  canAttack: boolean;
  onUse: () => void;
  onAttack: () => void;
}): HTMLElement {
  const { label, description } = POWER_UPS[o.type];
  return panel(
    { class: 'hud-options' },
    h('header', {}, icon(o.type, { scale: 2 }), h('div', {}, h('h3', {}, o.land), h('span', {}, label))),
    h('p', {}, description),
    button(`Use ${label}`, { kind: 'primary', icon: o.type, onClick: o.onUse }),
    o.canAttack && button('Attack', { icon: 'swords', onClick: o.onAttack }),
  );
}
