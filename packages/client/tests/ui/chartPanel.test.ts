import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartPanel } from '../../src/ui/hud/chartPanel';
import type { Chart, ChartView } from '../../src/world/contract';

const chart: Chart = { ids: Int16Array.from([0, 0, 1, 1, 0, 0, 1, 1, -1, -1, 1, 1]), cols: 4, rows: 3 };
function panel() {
  const view = {
      chart: vi.fn((): Chart | null => chart),
      framed: vi.fn((): ReturnType<ChartView['framed']> => ({ x: 0.25, y: 0, w: 0.5, h: 0.6 })),
      moveTo: vi.fn(),
      zoomBy: vi.fn(),
      toggleWhole: vi.fn(),
    },
    p = new ChartPanel(view),
    map = p.el.querySelector<HTMLElement>('.hud-chart-map')!;
  map.getBoundingClientRect = () => ({ left: 100, top: 50, width: 80, height: 60 }) as DOMRect;
  document.body.replaceChildren(p.el);
  return { view, p, map, frame: map.querySelector<HTMLElement>('i')! };
}
const buttons = (p: ChartPanel) => [...p.el.querySelectorAll('button')];

describe('the small map', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => setTimeout(f, 16));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('frames the part of the board that is in the picture, and follows it', () => {
    const { p, view, frame } = panel();
    p.start();
    expect(frame.style.inset).toBe('0.0% 25.0% 40.0% 25.0%');
    view.framed.mockReturnValue({ x: -0.2, y: 0.5, w: 0.5, h: 0.6 });
    vi.advanceTimersByTime(40);
    expect(frame.style.inset).toBe('50.0% 70.0% 0.0% 0.0%');
    p.stop();
  });
  it('goes away with the whole board in the picture; its button leads back', () => {
    const { p, view } = panel();
    p.start();
    const whole = buttons(p)[2];
    expect(p.el.classList.contains('whole')).toBe(false);
    expect(whole.title).toContain('Whole map');
    view.framed.mockReturnValue(null);
    vi.advanceTimersByTime(40);
    expect(p.el.classList.contains('whole')).toBe(true);
    expect(whole.title).toContain('Back to your lands');
    whole.click();
    expect(view.toggleWhole).toHaveBeenCalledOnce();
    p.stop();
  });
  it('leads to the place that is pressed and follows the finger', () => {
    const { map, view } = panel();
    let held = false;
    map.setPointerCapture = () => (held = true) as never;
    map.hasPointerCapture = () => held;
    map.dispatchEvent(new PointerEvent('pointermove', { clientX: 140, clientY: 80 }));
    expect(view.moveTo).not.toHaveBeenCalled();
    map.dispatchEvent(new PointerEvent('pointerdown', { clientX: 140, clientY: 80 }));
    expect(view.moveTo).toHaveBeenLastCalledWith(0.5, 0.5);
    map.dispatchEvent(new PointerEvent('pointermove', { clientX: 180, clientY: 50 }));
    expect(view.moveTo).toHaveBeenLastCalledWith(1, 0);
  });
  it('comes nearer and goes farther with its buttons and the wheel', () => {
    const { p, map, view } = panel(),
      [minus, plus] = buttons(p);
    minus.click();
    plus.click();
    map.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true }));
    map.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, cancelable: true }));
    const [out, near, up, down] = view.zoomBy.mock.calls.map(([f]) => f as number);
    expect(out * near).toBeCloseTo(1);
    expect(near).toBeGreaterThan(1);
    expect(up).toBeGreaterThan(1);
    expect(down).toBeLessThan(1);
  });
  it('is drawn again only when something has changed', () => {
    const { p, view } = panel();
    p.start();
    p.update([0, 1]);
    const n = view.chart.mock.calls.length;
    p.update([0, 1]);
    // it only asked whether the board is still the same
    expect(view.chart.mock.calls.length).toBe(n + 1);
    p.update([0, null]);
    expect(view.chart.mock.calls.length).toBeGreaterThan(n + 2);
    p.stop();
  });
});
