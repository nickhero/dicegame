import { h } from './dom';

/**
 * Whatever has a `title` shows it in the look of the game instead of the browser's own box, also when it gets the focus
 * from the keyboard. The text moves to `data-tip` on the way.
 */
let tip: HTMLElement | null = null,
  timer = 0,
  owner: HTMLElement | null = null;

export function hideTip(): void {
  clearTimeout(timer);
  tip?.remove();
  tip = null;
  owner = null;
}

function show(el: HTMLElement, layer: HTMLElement): void {
  if (!el.isConnected || !el.dataset.tip) return;
  tip?.remove();
  tip = h('div', { class: 'dw-tip', role: 'tooltip' }, el.dataset.tip);
  layer.append(tip);
  const r = el.getBoundingClientRect(),
    t = tip.getBoundingClientRect(),
    gap = 6,
    above = r.top - t.height - gap;
  tip.style.left = `${Math.round(Math.max(gap, Math.min(innerWidth - t.width - gap, r.left + r.width / 2 - t.width / 2)))}px`;
  tip.style.top = `${Math.round(above > gap ? above : Math.min(innerHeight - t.height - gap, r.bottom + gap))}px`;
}

export function installTips(layer: HTMLElement): void {
  const find = (e: Event): HTMLElement | null => {
    const el = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[title], [data-tip]') : null;
    if (el?.title) {
      el.dataset.tip = el.title;
      if (!el.getAttribute('aria-label') && !el.textContent) el.setAttribute('aria-label', el.title);
      el.removeAttribute('title');
    }
    return el;
  };
  const start = (delay: number) => (e: Event) => {
    const el = find(e);
    if (el === owner) return;
    hideTip();
    if (!el) return;
    owner = el;
    timer = window.setTimeout(() => show(el, layer), delay);
  };
  layer.addEventListener('pointerover', start(450));
  layer.addEventListener('focusin', (e) => {
    if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) start(700)(e);
  });
  layer.addEventListener('pointerleave', hideTip);
  layer.addEventListener('pointerdown', hideTip);
  layer.addEventListener('focusout', hideTip);
  layer.addEventListener('keydown', hideTip);
}
