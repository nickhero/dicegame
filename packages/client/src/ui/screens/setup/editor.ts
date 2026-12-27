import { deleteCustomPreset, loadCustomPresets, saveCustomPreset, type CustomAIPreset } from '@dicewars/shared';
import { button, cue, dialog, fill, h, slider, textField, toast } from '../../kit';

/** The last step of the slider stands for "as often as it likes". */
const ENDLESS = 11;
export const inWords = (p: CustomAIPreset): string => {
  const edge =
    p.minAdvantage > 0
      ? `at least ${p.minAdvantage} more ${p.minAdvantage === 1 ? 'die' : 'dice'} than the defender`
      : p.minAdvantage === 0
        ? 'at least as many dice as the defender'
        : `up to ${-p.minAdvantage} ${p.minAdvantage === -1 ? 'die' : 'dice'} fewer than the defender`;
  const often = Number.isFinite(p.maxAttacksPerTurn)
    ? `${p.maxAttacksPerTurn} ${p.maxAttacksPerTurn === 1 ? 'time' : 'times'} a turn at most`
    : 'as often as it likes';
  return `Attacks with ${edge}, ${often}${p.connectivityBonus > 2 ? ', and loves to join its lands' : p.connectivityBonus > 0 ? ', and likes to join its lands' : ''}.`;
};

/** Shapes the character of one opponent; characters can be kept under a name. `done` gets the result, a dismissed editor changes nothing. */
export function openEditor(who: string, from: CustomAIPreset, done: (preset: CustomAIPreset) => void): void {
  let now = { ...from };
  const words = h('p', { class: 'setup-words' });
  const tell = () => {
    words.textContent = inWords(now);
  };
  const change = (part: Partial<CustomAIPreset>) => {
    now = { ...now, ...part };
    tell();
  };
  const advantage = slider({
    label: 'Dice it wants ahead',
    icon: 'swords',
    min: -2,
    max: 4,
    value: now.minAdvantage,
    format: (v) => (v > 0 ? `+${v}` : String(v)),
    onChange: (v) => change({ minAdvantage: v }),
  });
  const attacks = slider({
    label: 'Attacks a turn',
    icon: 'charge',
    min: 1,
    max: ENDLESS,
    value: Math.min(ENDLESS, now.maxAttacksPerTurn),
    format: (v) => (v >= ENDLESS ? 'No limit' : String(v)),
    onChange: (v) => change({ maxAttacksPerTurn: v >= ENDLESS ? Infinity : v }),
  });
  const joining = slider({
    label: 'Wish to join its lands',
    icon: 'link',
    min: 0,
    max: 5,
    value: now.connectivityBonus,
    onChange: (v) => change({ connectivityBonus: v }),
  });
  const list = h('ul', { class: 'setup-presets' });
  const load = (p: CustomAIPreset) => {
    now = { ...p };
    advantage.set(p.minAdvantage);
    attacks.set(Math.min(ENDLESS, p.maxAttacksPerTurn));
    joining.set(p.connectivityBonus);
    name.set(p.name);
    tell();
  };
  const refresh = () => {
    const all = loadCustomPresets();
    fill(
      list,
      all.length
        ? all.map((p) =>
            h(
              'li',
              {},
              button(p.name, { size: 'small', icon: 'user', title: inWords(p), onClick: () => load(p) }),
              button('', {
                size: 'small',
                kind: 'ghost',
                icon: 'trash',
                title: `Delete ${p.name}`,
                onClick: () => {
                  deleteCustomPreset(p.name);
                  refresh();
                },
              }),
            ),
          )
        : h('li', { class: 'none' }, 'Nobody yet. Give this one a name and keep it.'),
    );
  };
  const keep = () => {
    const called = name.get().trim();
    if (!called) {
      name.setError('Give it a name first.');
      name.input.focus();
      cue('ui.error');
      return;
    }
    name.setError(null);
    now = { ...now, name: called };
    saveCustomPreset(now);
    refresh();
    toast(`${called} will be remembered`, 'success');
  };
  const name = textField({
    label: 'Name',
    value: from.name === 'Custom' ? '' : from.name,
    placeholder: 'e.g. Old Grumbler',
    maxLength: 20,
    onInput: () => name.setError(null),
    onEnter: keep,
  });
  tell();
  refresh();
  dialog({
    title: `The Character of ${who}`,
    icon: 'robot',
    wide: true,
    class: 'setup-editor',
    body: [
      h('div', { class: 'setup-half' }, advantage.el, attacks.el, joining.el, words),
      h(
        'div',
        { class: 'setup-half' },
        h(
          'div',
          { class: 'setup-name' },
          name.el,
          button('Keep', { icon: 'plus', title: 'Remember this character', onClick: keep }),
        ),
        h('span', { class: 'dw-label' }, 'Remembered'),
        list,
      ),
    ],
    actions: [
      { label: 'Cancel' },
      {
        label: 'Done',
        kind: 'primary',
        icon: 'check',
        onClick: () => done({ ...now, name: name.get().trim() || 'Custom' }),
      },
    ],
  });
}
