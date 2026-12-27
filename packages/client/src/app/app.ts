import type { Audio } from '../world/contract';
import { World } from '../world/world';
import { GRADE } from '../world/core/post';
import { Changes } from './changes';
import { SettingsStore } from './settings';
import { Session } from './session';
import type { Screen, ScreenFactory } from './screen';
import type { RouteName, Routes } from './routes';
import { closeTopDialog, setKitAudio, toast } from '../ui/kit';

export interface GoOptions {
  /** The picture dissolves and comes back. For changes between scenes that have nothing in common. */
  wipe?: boolean;
}

/** Owns the world, the sound and the one screen that is open. */
export class App {
  readonly settings = new SettingsStore();
  readonly session = new Session();
  readonly world: World;
  private screen: Screen | null = null;
  private readonly changes = new Changes();
  route: RouteName | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly ui: HTMLElement,
    readonly audio: Audio,
    private readonly screens: { [N in RouteName]: ScreenFactory<N> },
  ) {
    this.world = new World(canvas, audio);
    setKitAudio(audio);
    this.settings.on((s) => {
      for (const bus of ['master', 'music', 'effects', 'ambience'] as const) audio.setVolume(bus, s.volumes[bus]);
      audio.setMuted(s.muted);
      if (s.look !== this.world.look) void this.relook();
      this.world.setQuality(s.quality, s.calm);
      document.documentElement.classList.toggle('calm', s.calm);
    });
    const unlock = () => audio.unlock();
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && closeTopDialog()) {
        e.preventDefault();
        return;
      }
      if (document.querySelector('.dw-dialog')) return;
      const typing = e.target instanceof HTMLElement && e.target.matches('input, textarea, select');
      if (typing && e.key !== 'Escape' && e.key !== 'Enter') return;
      if (this.screen?.key?.(e)) e.preventDefault();
    });
    // one pixel of the interface is one pixel of the world
    const measure = () => ui.style.setProperty('--px', `${this.world.stage.scale / (devicePixelRatio || 1)}px`);
    new ResizeObserver(measure).observe(canvas);
    measure();
  }

  /**
   * Opens a screen. A call made while another change is running waits for it; of several that wait, only the last
   * one is opened. A screen that cannot be opened leads back to the menu.
   */
  go<N extends RouteName>(name: N, data: Routes[N], opts: GoOptions = {}): Promise<void> {
    return this.changes.run(
      () => this.change(name, data, opts),
      async (err) => {
        console.error(`Could not open ${name}`, err);
        if (name === 'menu') throw err;
        toast('This page could not be opened.', 'error');
        await this.change('menu', {}, {});
      },
    );
  }

  private async change<N extends RouteName>(name: N, data: Routes[N], { wipe }: GoOptions): Promise<void> {
    await this.screen?.leave?.();
    if (wipe) await this.fade(1);
    this.screen?.el.remove();
    this.screen = null;
    try {
      const next = await this.screens[name](this, data);
      this.route = name;
      this.screen = next;
      this.ui.append(next.el);
      void next.enter?.();
    } finally {
      if (wipe || GRADE.uWipe.value > 0) void this.fade(0);
    }
  }

  /** The open board is built anew in the other look, behind a short wipe. */
  private async relook(): Promise<void> {
    const { world, settings } = this;
    if (world.isOpen && GRADE.uWipe.value === 0) {
      await this.fade(1, 0.16);
      world.setLook(settings.get().look);
      await this.fade(0, 0.3);
    } else world.setLook(settings.get().look);
  }

  /** 0 = open, 1 = closed. */
  fade(to: 0 | 1, seconds = this.settings.get().calm ? 0.15 : 0.45): Promise<void> {
    const from = GRADE.uWipe.value,
      start = performance.now();
    return new Promise((resolve) => {
      const step = () => {
        const t = Math.min(1, (performance.now() - start) / 1000 / seconds);
        GRADE.uWipe.value = from + (to - from) * t;
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      step();
    });
  }
}
