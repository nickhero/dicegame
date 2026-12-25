export type Child = Node | string | number | null | undefined | false | readonly Child[];
type Props = {
  class?: string;
  style?: Partial<CSSStyleDeclaration> | Record<string, string>;
  dataset?: Record<string, string>;
} & Record<string, unknown>;

/** Builds an element. `on…` props are listeners, `class`, `style` and `dataset` do what they say, the rest are attributes (true = present, false/undefined = absent). Text is always text, never HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'style')
      for (const [p, x] of Object.entries(v as Record<string, string>)) {
        if (p.startsWith('--')) el.style.setProperty(p, x);
        else (el.style as unknown as Record<string, string>)[p] = x;
      }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function')
      el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  put(el, children);
  return el;
}
export function put(el: Node, children: readonly Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) put(el, c as readonly Child[]);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}
/** Replaces what is inside. */
export function fill(el: HTMLElement, ...children: Child[]): void {
  el.replaceChildren();
  put(el, children);
}
