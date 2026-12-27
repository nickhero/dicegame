import type { Loaded } from './bank';

export interface VoiceOptions {
  /** Context time. Never in the past when it reaches WebAudio. */
  at: number;
  rate?: number;
  gain: number;
  /** Seconds until full strength. */
  attack?: number;
  /** Seconds until the release begins; without it the sound plays to its end. */
  hold?: number;
  release?: number;
  /** Higher ones may take the place of lower ones. */
  weight?: number;
}
interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  at: number;
  until: number;
  weight: number;
}

/** Starts sounds and frees them. Never more than `limit` at once: the least important and oldest gives way, softly. */
export class Voices {
  private readonly live = new Set<Voice>();
  constructor(
    private readonly ctx: BaseAudioContext,
    readonly limit: number,
  ) {}
  get count(): number {
    return this.live.size;
  }

  /** False when there was no room for it. */
  start(sound: Loaded, out: AudioNode, o: VoiceOptions): boolean {
    const { ctx } = this,
      at = Math.max(ctx.currentTime, o.at),
      rate = o.rate ?? 1,
      weight = o.weight ?? 1;
    if (this.live.size >= this.limit && !this.makeRoom(at, weight)) return false;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      g = gain.gain,
      attack = o.attack ?? 0;
    source.buffer = sound.buffer;
    source.playbackRate.value = rate;
    let until = at + sound.buffer.duration / rate;
    if (sound.loop && o.hold !== undefined) {
      source.loop = true;
      [source.loopStart, source.loopEnd] = sound.loop;
      until = Infinity;
    }
    if (attack > 0) {
      g.setValueAtTime(0, at);
      g.linearRampToValueAtTime(o.gain, at + attack);
    } else g.setValueAtTime(o.gain, at);
    if (o.hold !== undefined) {
      const end = at + Math.max(attack, o.hold),
        release = o.release ?? 0.1;
      if (end < until) {
        g.setValueAtTime(o.gain, end);
        g.setTargetAtTime(0, end, release / 4);
        until = Math.min(until, end + release * 1.8);
      }
    }
    source.connect(gain).connect(out);
    source.start(at);
    if (Number.isFinite(until)) source.stop(until + 0.02);
    const voice: Voice = { source, gain, at, until, weight };
    this.live.add(voice);
    source.onended = () => {
      this.live.delete(voice);
      source.disconnect();
      gain.disconnect();
    };
    return true;
  }

  /** Ends everything within a few hundredths of a second. */
  hush(seconds = 0.05): void {
    for (const v of [...this.live]) this.end(v, this.ctx.currentTime, seconds);
  }

  private makeRoom(at: number, weight: number): boolean {
    let least: Voice | null = null;
    for (const v of this.live)
      if (v.weight <= weight && (!least || v.weight < least.weight || (v.weight === least.weight && v.at < least.at)))
        least = v;
    if (!least) return false;
    this.end(least, at, 0.02);
    return true;
  }
  private end(v: Voice, at: number, seconds: number): void {
    this.live.delete(v);
    const g = v.gain.gain,
      t = Math.max(at, this.ctx.currentTime);
    if (v.at > t) {
      v.source.stop(t);
      return;
    }
    if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(t);
    else {
      const now = g.value;
      g.cancelScheduledValues(t);
      g.setValueAtTime(now, t);
    }
    g.linearRampToValueAtTime(0, t + seconds);
    v.source.stop(t + seconds + 0.01);
  }
}
