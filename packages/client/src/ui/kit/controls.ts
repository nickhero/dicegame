import type { Cue } from '../../world/contract';
import { rampCss } from '../../world/core/ramps';
import { drawCube } from './cube';
import { h, type Child } from './dom';
import { icon, type IconName } from './icons';
import { cssUrl, picture, rule } from './paint';
import { cue } from './sound';

export interface ButtonOptions {
  /** `plank` = a wooden board, for the big ways through the menu. */ kind?:
    'plain' | 'primary' | 'danger' | 'ghost' | 'plank';
  size?: 'small' | 'normal' | 'large';
  icon?: IconName;
  hotkey?: string;
  title?: string;
  disabled?: boolean;
  onClick: () => void | Promise<void>;
  cue?: Cue;
  class?: string;
}
/** With an empty label only the icon shows; then give a `title`. */
export function button(label: string, o: ButtonOptions): HTMLButtonElement {
  const el = h(
    'button',
    {
      type: 'button',
      class: `dw-btn ${o.kind ?? 'plain'} ${o.size ?? 'normal'}${label ? '' : ' bare'} ${o.class ?? ''}`,
      title: o.title,
      'aria-label': label || o.title,
      disabled: o.disabled,
    },
    o.icon && icon(o.icon, o.size === 'large' ? { scale: 1.5 } : {}),
    label && h('span', {}, label),
    o.hotkey && h('kbd', {}, o.hotkey),
  );
  el.addEventListener('pointerenter', () => {
    if (!el.disabled) cue('ui.hover');
  });
  el.addEventListener('click', () => {
    cue(o.cue ?? 'ui.click');
    void o.onClick();
  });
  return el;
}

export function panel(
  o: { title?: string; class?: string; kind?: 'wood' | 'plain' | 'parchment' },
  ...children: Child[]
): HTMLElement {
  return h(
    'section',
    { class: `dw-panel ${o.kind ?? 'plain'} ${o.class ?? ''}` },
    o.title && h('h2', {}, o.title),
    children,
  );
}

/** Arrow keys walk through the buttons and fields inside. Sideways keys are left to sliders, texts and lists. */
export function arrowKeys(el: HTMLElement, axis: 'x' | 'y' | 'both' = 'y'): void {
  const step: Record<string, number> = {
    ...(axis !== 'y' && { ArrowLeft: -1, ArrowRight: 1 }),
    ...(axis !== 'x' && { ArrowUp: -1, ArrowDown: 1 }),
  };
  el.addEventListener('keydown', (e) => {
    const by = step[e.key],
      from = e.target as HTMLElement;
    if (
      !by ||
      e.defaultPrevented ||
      from.matches('select, textarea') ||
      (from.matches('input') && !e.key.match(/Up|Down/)) ||
      from.matches('input[type=number]')
    )
      return;
    const all = [
        ...el.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]',
        ),
      ],
      at = all.indexOf(from);
    if (at < 0) return;
    e.preventDefault();
    all[(at + by + all.length) % all.length].focus();
  });
}

export interface Control<T, E extends HTMLElement = HTMLElement> {
  el: E;
  get(): T;
  set(value: T): void;
  setDisabled(disabled: boolean): void;
}

/** One of a few. */
export function choice<T extends string | number>(o: {
  label?: string;
  options: readonly { value: T; label: string; icon?: IconName; title?: string }[];
  value: T;
  onChange: (v: T) => void;
}): Control<T> {
  let value = o.value;
  const buttons = o.options.map((x) =>
    button(x.label, {
      icon: x.icon,
      title: x.title,
      cue: 'ui.toggle',
      onClick: () => {
        if (value !== x.value) {
          set(x.value);
          o.onChange(x.value);
        }
      },
    }),
  );
  const set = (v: T) => {
    value = v;
    buttons.forEach((b, i) => {
      b.classList.toggle('on', o.options[i].value === v);
      b.setAttribute('aria-pressed', String(o.options[i].value === v));
    });
  };
  const row = h('div', { class: 'dw-choice', role: 'group', 'aria-label': o.label }, buttons);
  arrowKeys(row, 'x');
  const el = h('div', { class: 'dw-field' }, o.label && h('span', { class: 'dw-label' }, o.label), row);
  set(value);
  return { el, get: () => value, set, setDisabled: (d) => buttons.forEach((b) => (b.disabled = d)) };
}

/** A lever: to the right it is on. */
export function toggle(o: {
  label: string;
  hint?: string;
  icon?: IconName;
  value: boolean;
  onChange: (v: boolean) => void;
}): Control<boolean> {
  let value = o.value;
  const el = h(
    'button',
    { type: 'button', class: 'dw-btn dw-toggle', role: 'switch', title: o.hint },
    o.icon && icon(o.icon),
    h('span', {}, o.label),
    h('i', { class: 'dw-lamp' }),
  );
  const set = (v: boolean) => {
    value = v;
    el.classList.toggle('on', v);
    el.setAttribute('aria-checked', String(v));
  };
  el.addEventListener('pointerenter', () => {
    if (!el.disabled) cue('ui.hover');
  });
  el.addEventListener('click', () => {
    cue('ui.toggle');
    set(!value);
    o.onChange(value);
  });
  set(value);
  return {
    el,
    get: () => value,
    set,
    setDisabled: (d) => {
      el.disabled = d;
    },
  };
}

export function slider(o: {
  label: string;
  icon?: IconName;
  min: number;
  max: number;
  step?: number;
  value: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}): Control<number> {
  const input = h('input', {
      type: 'range',
      min: o.min,
      max: o.max,
      step: o.step ?? 1,
      value: o.value,
      'aria-label': o.label,
    }),
    out = h('output');
  const show = () => {
    out.textContent = (o.format ?? String)(Number(input.value));
    input.setAttribute('aria-valuetext', out.textContent);
    input.style.setProperty('--fill', String((Number(input.value) - o.min) / (o.max - o.min || 1)));
  };
  input.addEventListener('input', () => {
    show();
    o.onChange(Number(input.value));
  });
  show();
  return {
    el: h(
      'label',
      { class: 'dw-field dw-slider' },
      h('span', { class: 'dw-label' }, o.icon && icon(o.icon), o.label, out),
      input,
    ),
    get: () => Number(input.value),
    set: (v) => {
      input.value = String(v);
      show();
    },
    setDisabled: (d) => {
      input.disabled = d;
    },
  };
}

export function select<T extends string>(o: {
  label?: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}): Control<T> {
  const el = h(
    'select',
    { 'aria-label': o.label },
    o.options.map((x) => h('option', { value: x.value }, x.label)),
  );
  el.value = o.value;
  el.addEventListener('change', () => {
    cue('ui.toggle');
    o.onChange(el.value as T);
  });
  return {
    el: h(
      'label',
      { class: 'dw-field' },
      o.label && h('span', { class: 'dw-label' }, o.label),
      h('span', { class: 'dw-select' }, el),
    ),
    get: () => el.value as T,
    set: (v) => {
      el.value = v;
    },
    setDisabled: (d) => {
      el.disabled = d;
    },
  };
}

export interface TextOptions {
  label?: string;
  value?: string;
  placeholder?: string;
  type?: 'text' | 'password' | 'number';
  maxLength?: number;
  autocomplete?: string;
  onInput?: (v: string) => void;
  onEnter?: (v: string) => void;
}
export function textField(
  o: TextOptions,
): Control<string> & { input: HTMLInputElement; setError(message: string | null): void } {
  const input = h('input', {
      type: o.type ?? 'text',
      value: o.value,
      placeholder: o.placeholder,
      maxlength: o.maxLength,
      autocomplete: o.autocomplete ?? 'off',
      spellcheck: 'false',
      'aria-label': o.label ?? o.placeholder,
    }),
    error = h('span', { class: 'dw-error', role: 'alert' });
  input.addEventListener('input', () => {
    cue('ui.type');
    o.onInput?.(input.value);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.stopPropagation();
      o.onEnter?.(input.value);
    }
  });
  const setError = (m: string | null) => {
    error.textContent = m ?? '';
    input.classList.toggle('bad', !!m);
    if (m) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };
  return {
    el: h('label', { class: 'dw-field' }, o.label && h('span', { class: 'dw-label' }, o.label), input, error),
    input,
    get: () => input.value,
    set: (v) => {
      input.value = v;
    },
    setDisabled: (d) => {
      input.disabled = d;
    },
    setError,
  };
}

export function tabs<T extends string>(o: {
  tabs: readonly { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
}): Control<T> {
  const c = choice({ options: o.tabs, value: o.value, onChange: o.onChange });
  c.el.classList.add('dw-tabs');
  return c;
}

const FRAMES = 16,
  SIZE = 26;
/** A white die that tumbles over and over, as a strip of pictures. */
function tumbling(): string {
  const ramp = [0, 1, 2, 3, 4, 5, 6, 7].map((s) => rampCss('bone', s));
  return cssUrl(
    picture(SIZE * FRAMES, SIZE, (b) => {
      for (let i = 0; i < FRAMES; i++) {
        const t = i / FRAMES;
        drawCube(b, {
          x: i * SIZE,
          size: SIZE,
          edge: 6.6,
          tilt: 0.55 + t * Math.PI * 2,
          turn: 0.75 + t * Math.PI * 2,
          ramp,
          pip: rampCss('ink', 1),
          line: rampCss('ink', 0),
        });
      }
    }),
  );
}
export function tumblingDie(): HTMLElement {
  rule('.dw-tumble', () => `background-image:${tumbling()}`);
  return h('i', { class: 'dw-tumble', 'aria-hidden': 'true' });
}
export const spinner = (label = 'Loading'): HTMLElement =>
  h('div', { class: 'dw-spinner', role: 'status' }, tumblingDie(), h('span', {}, label));
export const emptyState = (iconName: IconName, text: string, action?: HTMLElement): HTMLElement =>
  h('div', { class: 'dw-empty' }, icon(iconName, { scale: 3 }), h('p', {}, text), action);
/** A key as it looks on the keyboard. */
export const keycap = (label: string): HTMLElement => h('kbd', { class: 'dw-key' }, label);
/** A big number with its meaning below. */
export const stat = (label: string, value: string | number, iconName?: IconName): HTMLElement =>
  h('div', { class: 'dw-stat' }, iconName && icon(iconName), h('b', {}, value), h('span', {}, label));
