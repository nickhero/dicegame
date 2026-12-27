import { button, panel, type ButtonOptions } from './controls';
import { h, type Child } from './dom';
import { icon, type IconName } from './icons';
import { cue } from './sound';
import { scrollHint } from './size';
import { hideTip } from './tooltip';

/** The layer over all screens (dialogs, toasts, tooltips). */
export const layer = (): HTMLElement => document.querySelector<HTMLElement>('#ui') ?? document.body;
const still = (): boolean =>
  document.documentElement.classList.contains('calm') || typeof Element.prototype.animate !== 'function';
/** Plays the way out of an element, then removes it. */
export function dismissElement(el: HTMLElement, frames: Keyframe[], ms: number): void {
  if (still() || !el.isConnected) {
    el.remove();
    return;
  }
  el.style.pointerEvents = 'none';
  const a = el.animate(frames, { duration: ms, easing: 'ease-in', fill: 'forwards' });
  a.onfinish = () => el.remove();
  a.oncancel = () => el.remove();
}

export interface DialogOptions {
  title: string;
  icon?: IconName;
  body?: Child;
  actions?: readonly {
    label: string;
    kind?: ButtonOptions['kind'];
    icon?: IconName;
    hotkey?: string;
    onClick?: () => void | Promise<void>;
    /** Stays open after the click. */ keep?: boolean;
  }[];
  /** False: Escape and clicks beside it do nothing. */ dismissable?: boolean;
  onDismiss?: () => void;
  wide?: boolean;
  class?: string;
}
export interface Dialog {
  el: HTMLElement;
  close(): void;
}
const open: { dialog: Dialog; dismiss: () => void }[] = [];
const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]';

/** A window over everything. Focus stays in it and goes back where it was. */
export function dialog(o: DialogOptions): Dialog {
  hideTip();
  const before = document.activeElement as HTMLElement | null,
    fixed = o.dismissable === false;
  const box = panel(
    { kind: 'large', class: `dw-window ${o.wide ? 'wide' : ''} ${o.class ?? ''}` },
    h(
      'header',
      {},
      o.icon && icon(o.icon, { scale: 1.5 }),
      h('h2', {}, o.title),
      !fixed &&
        button('', {
          kind: 'ghost',
          icon: 'close',
          title: 'Close',
          class: 'dw-x',
          cue: 'ui.back',
          onClick: () => dismiss(),
        }),
    ),
    scrollHint(h('div', { class: 'dw-body' }, o.body)),
    o.actions?.length
      ? h(
          'footer',
          {},
          o.actions.map((a) =>
            button(a.label, {
              kind: a.kind,
              icon: a.icon,
              hotkey: a.hotkey,
              onClick: async () => {
                if (!a.keep) d.close();
                await a.onClick?.();
              },
            }),
          ),
        )
      : null,
  );
  box.tabIndex = -1;
  const veil = h(
    'div',
    { class: 'dw-veil dw-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title },
    box,
  );
  const d: Dialog = {
    el: veil,
    close: () => {
      const i = open.findIndex((x) => x.dialog === d);
      if (i < 0) return;
      open.splice(i, 1);
      hideTip();
      cue('ui.close');
      veil.classList.remove('dw-dialog');
      veil.setAttribute('aria-hidden', 'true');
      dismissElement(
        box,
        [
          { translate: '0 0', opacity: 1 },
          { translate: '0 -8%', opacity: 0 },
        ],
        130,
      );
      dismissElement(veil, [{ opacity: 1 }, { opacity: 0 }], 150);
      if (before?.isConnected) before.focus?.({ preventScroll: true });
    },
  };
  const dismiss = () => {
    if (fixed) {
      cue('ui.error');
      return;
    }
    d.close();
    o.onDismiss?.();
  };
  veil.addEventListener('pointerdown', (e) => {
    if (e.target === veil) dismiss();
  });
  veil.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 0.15, ArrowUp: -0.15, PageDown: 0.85, PageUp: -0.85 }[e.key],
      body = box.querySelector<HTMLElement>('.dw-body')!;
    if (step && !e.defaultPrevented && !(e.target as HTMLElement).matches('input, select, textarea')) {
      body.scrollTop += step * body.clientHeight;
      e.preventDefault();
      return;
    }
    if (e.key !== 'Tab') return;
    const f = [...veil.querySelectorAll<HTMLElement>(FOCUSABLE)],
      a = f.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    if (!f.length) return;
    f[a < 0 ? (e.shiftKey ? f.length - 1 : 0) : (a + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  });
  open.push({ dialog: d, dismiss });
  layer().append(veil);
  cue('ui.open');
  const first =
    ['.dw-body input:not([type=range])', 'footer .primary:not([disabled])', 'footer button']
      .map((q) => box.querySelector<HTMLElement>(q))
      .find(Boolean) ?? box;
  first.focus({ preventScroll: true });
  return d;
}
export const isDialogOpen = (): boolean => open.length > 0;
/** Escape: closes the window on top. False when none is open. */
export function closeTopDialog(): boolean {
  const top = open[open.length - 1];
  if (!top) return false;
  top.dismiss();
  return true;
}
/** When a screen goes, so do its windows. */
export function closeAllDialogs(): void {
  for (const x of [...open].reverse()) x.dialog.close();
}
export function confirm(o: {
  title: string;
  text: string;
  yes: string;
  no?: string;
  danger?: boolean;
  icon?: IconName;
}): Promise<boolean> {
  return new Promise((resolve) =>
    dialog({
      title: o.title,
      icon: o.icon,
      body: h('p', {}, o.text),
      onDismiss: () => resolve(false),
      actions: [
        { label: o.no ?? 'Cancel', onClick: () => resolve(false) },
        { label: o.yes, kind: o.danger ? 'danger' : 'primary', onClick: () => resolve(true) },
      ],
    }),
  );
}

const TOAST_ICONS: Record<string, IconName> = { info: 'info', warning: 'warning', error: 'warning', success: 'check' };
/** A ribbon with news at the top of the window. At most four at a time; a click takes one away. */
export function toast(
  message: string,
  kind: 'info' | 'warning' | 'error' | 'success' = 'info',
  o: { icon?: IconName; seconds?: number } = {},
): void {
  let box = layer().querySelector<HTMLElement>('.dw-toasts');
  if (!box) {
    box = h('div', { class: 'dw-toasts', 'aria-live': 'polite' });
    layer().append(box);
  }
  while (box.children.length >= 4) box.firstElementChild!.remove();
  const el = h(
    'div',
    { class: `dw-toast ${kind}`, role: kind === 'error' ? 'alert' : undefined },
    icon(o.icon ?? TOAST_ICONS[kind]),
    h('span', {}, message),
  );
  box.append(el);
  cue(kind === 'error' ? 'ui.error' : 'ui.toast');
  const go = () => {
      clearTimeout(timer);
      dismissElement(
        el,
        [
          { translate: '0 0', opacity: 1 },
          { translate: '0 -60%', opacity: 0 },
        ],
        160,
      );
    },
    timer = setTimeout(go, (o.seconds ?? 3) * 1000);
  el.addEventListener('click', go);
}
