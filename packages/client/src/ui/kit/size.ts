/** Size of one pixel of the interface in CSS px. */
export function pixelSize(el: Element = document.querySelector('#ui') ?? document.body): number {
  return parseFloat(getComputedStyle(el).getPropertyValue('--px')) || 2;
}

/** Tells the size of an element in pixels of the interface, now and whenever it changes. Returns the way to stop it. */
export function watchSize(el: HTMLElement, on: (width: number, height: number) => void): () => void {
  const tell = () => {
    const px = pixelSize();
    on(el.clientWidth / px, el.clientHeight / px);
  };
  tell();
  if (typeof ResizeObserver !== 'function') return () => {};
  const o = new ResizeObserver(tell);
  o.observe(el);
  return () => o.disconnect();
}

/** Marks a scrolling element while it has more below than it shows. */
export function scrollHint<T extends HTMLElement>(el: T): T {
  const look = () => el.classList.toggle('dw-more', el.scrollTop + el.clientHeight < el.scrollHeight - 6);
  el.addEventListener('scroll', look, { passive: true });
  if (typeof ResizeObserver !== 'function') return el;
  const sizes = new ResizeObserver(look),
    all = () => [el, ...el.children].forEach((x) => sizes.observe(x));
  new MutationObserver(all).observe(el, { childList: true });
  all();
  return el;
}
