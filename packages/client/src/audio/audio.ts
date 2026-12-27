import type { Audio, Cue, CueOptions, MoodName, SoundBus, SoundScene } from '../world/contract';
import { placeFor, soundsOf } from './ambience/places';
import { CUE_SOUNDS } from './cues';
import { Bank } from './engine/bank';
import { SoundEngine } from './engine/engine';
import { instrumentsOf } from './music/theme';
import { themeFor } from './music/themes';

/** How often the engine looks ahead, and how far. The page may stand still for the difference without a gap in the music. */
const EVERY = 0.1,
  AHEAD = 0.6;
/** Heard at the first click already. */
const FIRST: readonly string[] = ['tick', 'knock'];

/** The sound of the game. Remembers what is asked of it and makes it heard as soon as the browser allows. */
class GameAudio implements Audio {
  private ctx: AudioContext | null = null;
  private engine: SoundEngine | null = null;
  private bank: Bank | null = null;
  private timer = 0;
  private sleep = 0;
  private broken = typeof AudioContext !== 'function' || typeof AudioBuffer !== 'function';
  private muted = false;
  /** Hidden or muted: fading out or standing still. */
  private asleep = true;
  /** A gesture has allowed sound, even if nothing was to be heard then. */
  private allowed = false;
  private scene: SoundScene | null = null;
  private mood: MoodName = 'day';
  private tension = 0;
  private readonly volumes: Record<SoundBus, number> = { master: 0.8, music: 0.6, effects: 0.8, ambience: 0.6 };
  private readonly seen = (): void => this.wake();

  constructor() {
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.seen);
  }

  unlock(): void {
    this.allowed = true;
    if (this.broken || this.muted) return;
    try {
      if (!this.ctx) this.begin();
      this.wake();
    } catch (err) {
      this.broken = true;
      console.warn('No sound', err);
    }
  }
  play(cue: Cue, opts?: CueOptions): void {
    if (this.audible) this.engine!.play(cue, opts);
  }
  setScene(scene: SoundScene): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.show();
  }
  setMood(mood: MoodName): void {
    if (mood === this.mood) return;
    this.mood = mood;
    if (this.scene === 'board') this.show();
  }
  setTension(value: number): void {
    this.tension = Math.min(1, Math.max(0, value || 0));
    if (this.engine) this.engine.conductor.tension = this.tension;
  }
  setVolume(bus: SoundBus, value: number): void {
    this.volumes[bus] = Math.min(1, Math.max(0, value || 0));
    this.engine?.mixer.volume(bus, this.volumes[bus]);
  }
  setMuted(muted: boolean): void {
    if (muted === this.muted) return;
    this.muted = muted;
    if (this.ctx) this.wake();
    else if (!muted) {
      if (this.allowed) this.unlock();
      else this.prepare();
    }
  }
  isMuted(): boolean {
    return this.muted;
  }
  dispose(): void {
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.seen);
    clearInterval(this.timer);
    clearTimeout(this.sleep);
    this.engine?.stop();
    this.bank?.dispose();
    void this.ctx?.close().catch(() => {});
    this.ctx = this.engine = this.bank = null;
    this.broken = true;
  }

  private get audible(): boolean {
    return this.ctx?.state === 'running' && !this.asleep;
  }
  private get hidden(): boolean {
    return typeof document !== 'undefined' && document.visibilityState === 'hidden';
  }

  private begin(): void {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.prepare();
    this.engine = new SoundEngine(this.ctx, this.bank!, 1 + Math.floor(Math.random() * 1e6));
    this.engine.conductor.tension = this.tension;
    for (const [bus, value] of Object.entries(this.volumes) as [SoundBus, number][])
      this.engine.mixer.volume(bus, value);
    this.engine.mixer.open(false, 0);
    this.show();
    this.bank!.first(FIRST);
    this.bank!.rest(CUE_SOUNDS);
    this.timer = window.setInterval(() => {
      if (this.ctx?.state === 'running') this.engine?.run(AHEAD);
    }, EVERY * 1000);
  }
  /** Sounds can be made before the browser lets us play them, so that the first click is heard. */
  private prepare(): void {
    if (this.broken || this.muted || (!this.scene && !this.ctx)) return;
    this.bank ??= new Bank();
    this.bank.first([
      ...FIRST,
      ...(this.scene
        ? [...instrumentsOf(themeFor(this.scene, this.mood)), ...soundsOf(placeFor(this.scene, this.mood))]
        : []),
    ]);
  }
  private show(): void {
    if (!this.scene) return;
    if (this.engine) this.engine.show(this.scene, this.mood);
    else this.prepare();
  }

  /** Sound on while the page is seen and not muted; otherwise it fades out and the machine rests. */
  private wake(): void {
    const { ctx, engine } = this;
    if (!ctx || !engine) return;
    const asleep = this.hidden || this.muted,
      changed = asleep !== this.asleep;
    this.asleep = asleep;
    if (!asleep) {
      clearTimeout(this.sleep);
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      if (changed) {
        engine.wake();
        engine.mixer.open(true);
      }
      return;
    }
    if (changed) {
      engine.mixer.open(false);
      engine.rest();
      this.sleep = window.setTimeout(() => void ctx.suspend().catch(() => {}), 260);
    }
  }
}
export function createAudio(): Audio {
  return new GameAudio();
}
