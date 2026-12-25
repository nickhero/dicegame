export interface ControlOrders {
  /** May the player move the view right now? */
  open(): boolean;
  /** `px`, `py`: point of the picture, 0..1 from the left and from the top. */
  zoom(factor: number, px: number, py: number): void;
  /** Parts of the picture. */
  pan(dx: number, dy: number): void;
  /** The hand has let go. */
  rest(): void;
  reset(px: number, py: number): void;
}

/** A press that moves less than this many CSS px is a click. */
const SLOP = 5;

/** Moves the view like a map on a table: pull it with any button or a finger, wheel and pinch come nearer. A press that does not move belongs to the board. */
export class ViewControls {
  dragged = false;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private hand: { id: number; x: number; y: number; far: boolean } | null = null;
  private listeners: AbortController | null = null;
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly on: ControlOrders,
  ) {}

  listen(active: boolean): void {
    if (active === (this.listeners !== null)) return;
    this.canvas.style.touchAction = active ? 'none' : '';
    this.fingers.clear();
    this.hand = null;
    this.dragged = false;
    if (!active) {
      this.listeners!.abort();
      this.listeners = null;
      return;
    }
    this.listeners = new AbortController();
    const c = this.canvas,
      o = { signal: this.listeners.signal };
    // before the board hears of it: the board asks `dragged`
    const early = { ...o, capture: true };
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (!this.on.open()) return;
        const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1;
        this.on.zoom(
          Math.exp(-Math.max(-240, Math.min(240, e.deltaY * unit)) * (e.ctrlKey ? 0.01 : 0.0018)),
          ...this.part(e.clientX, e.clientY),
        );
      },
      { ...o, passive: false },
    );
    c.addEventListener('pointerdown', (e) => this.down(e), early);
    c.addEventListener('pointermove', (e) => this.move(e), early);
    for (const k of ['pointerup', 'pointercancel'] as const) c.addEventListener(k, (e) => this.up(e), early);
    c.addEventListener(
      'dblclick',
      (e) => {
        if (this.on.open()) this.on.reset(...this.part(e.clientX, e.clientY));
      },
      o,
    );
    // the middle button would start the browser's own scrolling
    c.addEventListener(
      'mousedown',
      (e) => {
        if (e.button === 1) e.preventDefault();
      },
      o,
    );
  }
  dispose(): void {
    this.listen(false);
  }
  /** The view is in the hand right now. */
  get pulling(): boolean {
    return this.dragged && (this.hand !== null || this.fingers.size > 0);
  }

  private part(x: number, y: number): [number, number] {
    const b = this.canvas.getBoundingClientRect();
    return [(x - b.left) / b.width, (y - b.top) / b.height];
  }

  private down(e: PointerEvent): void {
    if (e.pointerType === 'touch') {
      if (!this.fingers.size) this.dragged = false;
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.fingers.size > 1) this.dragged = true;
      else this.hand = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false };
      return;
    }
    this.dragged = false;
    this.hand = { id: e.pointerId, x: e.clientX, y: e.clientY, far: false };
  }

  private move(e: PointerEvent): void {
    const finger = this.fingers.get(e.pointerId),
      box = this.canvas.getBoundingClientRect();
    if (finger) {
      const before = [...this.fingers.values()].slice(0, 2).map((f) => ({ ...f }));
      finger.x = e.clientX;
      finger.y = e.clientY;
      if (before.length < 2) return this.pull(e, box);
      if (!this.on.open()) return;
      const now = [...this.fingers.values()].slice(0, 2);
      const mid = (p: typeof now) => ({
          x: (p[0].x + p[1].x) / 2,
          y: (p[0].y + p[1].y) / 2,
          d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1,
        }),
        a = mid(before),
        b = mid(now);
      this.on.zoom(b.d / a.d, ...this.part(b.x, b.y));
      this.on.pan((b.x - a.x) / box.width, (b.y - a.y) / box.height);
      return;
    }
    this.pull(e, box);
  }
  private pull(e: PointerEvent, box: DOMRect): void {
    const h = this.hand;
    if (!h || h.id !== e.pointerId) return;
    if (!h.far) {
      if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < SLOP) return;
      this.canvas.setPointerCapture(e.pointerId);
      h.far = this.dragged = true;
      h.x = e.clientX;
      h.y = e.clientY;
      return;
    }
    if (this.on.open()) this.on.pan((e.clientX - h.x) / box.width, (e.clientY - h.y) / box.height);
    h.x = e.clientX;
    h.y = e.clientY;
  }

  private up(e: PointerEvent): void {
    this.fingers.delete(e.pointerId);
    if (this.hand?.id === e.pointerId) this.hand = null;
    if (this.dragged) this.on.rest();
  }
}
