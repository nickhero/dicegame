import type { Look, SoundBus } from '../world/contract';

export interface Settings {
  volumes: Record<SoundBus, number>;
  muted: boolean;
  /** Reduced motion: no camera shake, no flashes, short transitions. */
  calm: boolean;
  /** 'low' leaves out reflections and draws fewer pixels. */
  quality: 'high' | 'low';
  /** The camera flies to the battles of the player. */
  cinematic: boolean;
  /** How a match shows its board. */
  look: Look;
}

const KEY = 'dicewars_settings';
const defaults = (): Settings => ({
  volumes: { master: 0.8, music: 0.6, effects: 0.8, ambience: 0.6 },
  muted: false,
  calm: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  quality: 'high',
  cinematic: true,
  look: 'map',
});

/** Settings of this browser. `on` is told about every change, and once right away. */
export class SettingsStore {
  private value: Settings;
  private readonly handlers = new Set<(s: Settings) => void>();
  constructor() {
    const d = defaults();
    this.value = d;
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
      this.value = { ...d, ...raw, volumes: { ...d.volumes, ...raw.volumes } };
    } catch {
      /* unreadable: start fresh */
    }
  }
  get(): Settings {
    return this.value;
  }
  set(change: Partial<Omit<Settings, 'volumes'>> & { volumes?: Partial<Settings['volumes']> }): void {
    this.value = { ...this.value, ...change, volumes: { ...this.value.volumes, ...change.volumes } };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.value));
    } catch {
      /* private window: keep it for this visit */
    }
    this.handlers.forEach((h) => h(this.value));
  }
  on(handler: (s: Settings) => void): () => void {
    this.handlers.add(handler);
    handler(this.value);
    return () => this.handlers.delete(handler);
  }
}
