import type { Bank } from '../engine/bank';
import type { Bus } from '../engine/mixer';
import type { Voices } from '../engine/voices';
import { between, seeded, type Rand } from '../synth/dsp';
import type { Bed, Struck } from '../synth/catalog';
import { soundsOf, type Happening, type Place } from './places';

/** Seconds a place needs to turn into another (to about two thirds). */
const FADE = 1.8;
interface Running {
  source: AudioBufferSourceNode;
  gain: GainNode;
  target: number;
  endAt: number;
}

/** The place around the board: loops that come and go slowly, and now and then something alive. */
export class Ambience {
  private place: Place | null = null;
  private readonly beds = new Map<Bed, Running>();
  private due: { what: Happening; at: number }[] = [];
  private readonly r: Rand;
  /** Left, middle, right, all a little far away. */
  private readonly spots: AudioNode[];
  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly bus: Bus,
    private readonly bank: Bank,
    private readonly voices: Voices,
    seed = 5,
  ) {
    this.r = seeded(seed);
    this.spots = [-0.7, 0, 0.7].map((x) => {
      const pan = ctx.createStereoPanner(),
        hall = ctx.createGain();
      pan.pan.value = x;
      hall.gain.value = 0.4;
      pan.connect(bus.dry);
      pan.connect(hall).connect(bus.hall);
      return pan;
    });
  }

  set(place: Place): void {
    if (place === this.place) return;
    this.place = place;
    this.bank.first(soundsOf(place));
    this.due = place.happenings.map((what) => ({
      what,
      at: this.ctx.currentTime + between(this.r, 0.35, 1) * what.every[0],
    }));
  }

  run(until: number): void {
    const now = this.ctx.currentTime,
      wanted = this.place?.beds ?? {};
    for (const [name, b] of this.beds)
      if (!(name in wanted) && b.target > 0) {
        b.target = 0;
        b.gain.gain.setTargetAtTime(0, now, FADE);
        b.endAt = now + FADE * 6;
      } else if (b.target === 0 && now > b.endAt) {
        b.source.stop();
        b.source.disconnect();
        b.gain.disconnect();
        this.beds.delete(name);
      }
    for (const [name, level] of Object.entries(wanted) as [Bed, number][]) {
      const b = this.beds.get(name) ?? this.begin(name);
      if (b && b.target !== level) {
        b.target = level;
        b.gain.gain.setTargetAtTime(level, now, FADE);
      }
    }
    for (const d of this.due)
      if (d.at < until) {
        this.happen(d.what.of, Math.max(now, d.at), d.what.gain * between(this.r, 0.55, 1));
        d.at += between(this.r, d.what.every[0], d.what.every[1]);
      }
  }
  /** Silences what is alive; the beds stay. */
  hush(): void {
    this.voices.hush(0.1);
  }
  stop(): void {
    for (const b of this.beds.values()) {
      b.source.stop();
      b.source.disconnect();
      b.gain.disconnect();
    }
    this.beds.clear();
    this.place = null;
    this.due = [];
  }

  private begin(name: Bed): Running | null {
    const sound = this.bank.get(name);
    if (!sound?.loop) return null;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    source.buffer = sound.buffer;
    source.loop = true;
    [source.loopStart, source.loopEnd] = sound.loop;
    gain.gain.value = 0;
    source.connect(gain).connect(this.bus.dry);
    source.start(0, this.r() * sound.buffer.duration);
    const b = { source, gain, target: 0, endAt: 0 };
    this.beds.set(name, b);
    return b;
  }
  private happen(of: Struck, at: number, gain: number): void {
    const sound = this.bank.take(of, Math.floor(this.r() * 8));
    if (sound)
      this.voices.start(sound, this.spots[Math.floor(this.r() * 3)], {
        at,
        rate: between(this.r, 0.94, 1.06),
        gain,
        weight: 1,
      });
  }
}
