import type { SoundBus } from '../../world/contract';
import type { Loaded } from './bank';

/** A slider position as an ear judges it: half the way up sounds half as loud. */
export const loudnessCurve = (value: number): number => Math.min(1, Math.max(0, value)) ** (1 / 0.6);

/** The way of one kind of sound: straight to the listener (`dry`) and through the hall or room (`wet`), both at the same volume. */
export class Bus {
  readonly dry: GainNode;
  readonly hall: GainNode;
  readonly room: GainNode;
  /** Position of the slider, which is how loud it seems to the ear. */
  level = 0;
  private readonly fader: readonly GainNode[];
  private ducked = { depth: 0, until: -1 };
  constructor(
    private readonly ctx: BaseAudioContext,
    out: AudioNode,
    hall: AudioNode,
    room: AudioNode,
    private readonly trim: number,
  ) {
    const way = (to: AudioNode): [GainNode, GainNode] => {
      const duck = ctx.createGain(),
        fader = ctx.createGain();
      fader.gain.value = 0;
      duck.connect(fader).connect(to);
      return [duck, fader];
    };
    const [a, x] = way(out),
      [b, y] = way(hall),
      [c, z] = way(room);
    this.dry = a;
    this.hall = b;
    this.room = c;
    this.fader = [x, y, z];
  }
  volume(value: number): void {
    this.level = value;
    for (const f of this.fader) f.gain.setTargetAtTime(loudnessCurve(value) * this.trim, this.ctx.currentTime, 0.03);
  }
  /** Steps back for a moment, so that something more important is heard. While it does, lesser reasons change nothing. */
  duck(depth: number, at: number, hold: number, back = 0.9): void {
    if (at < this.ducked.until && depth < this.ducked.depth) return;
    this.ducked = { depth, until: at + hold };
    for (const { gain } of [this.dry, this.hall, this.room]) {
      gain.cancelScheduledValues(at);
      gain.setTargetAtTime(1 - depth, at, 0.04);
      gain.setTargetAtTime(1, at + hold, back / 3);
    }
  }
  /** Back to full strength from `at` on, whatever had been planned. */
  free(at = this.ctx.currentTime): void {
    this.ducked.until = -1;
    for (const { gain } of [this.dry, this.hall, this.room]) {
      gain.cancelScheduledValues(at);
      gain.setTargetAtTime(1, at, 0.03);
    }
  }
}

/** Straight up to 60 % of full scale, then it bends and never passes -1.4 dB. */
function ceilingCurve(): Float32Array<ArrayBuffer> {
  const n = 4097,
    c = new Float32Array(n),
    knee = 0.6,
    top = 0.85;
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * 4,
      a = Math.abs(x);
    c[i] = Math.sign(x) * (a < knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee)));
  }
  return c;
}

/** How loud each kind is made before the listener's own volumes. */
const TRIM = { music: 3, effects: 1.6, ambience: 1.5 };

/**
 * music, effects, ambience → (hall, room) → compressor → limiter → ceiling → master volume → mute → speaker.
 * The volume comes last: turning it down changes nothing else, and nothing can pass the ceiling.
 */
export class Mixer {
  readonly music: Bus;
  readonly effects: Bus;
  readonly ambience: Bus;
  private readonly master: GainNode;
  private readonly gate: GainNode;
  private readonly halls: { hall: ConvolverNode; room: ConvolverNode };

  constructor(
    private readonly ctx: BaseAudioContext,
    out: AudioNode = ctx.destination,
  ) {
    const sum = ctx.createGain(),
      hall = ctx.createConvolver(),
      room = ctx.createConvolver(),
      glue = ctx.createDynamicsCompressor(),
      between = ctx.createGain(),
      stop = ctx.createDynamicsCompressor(),
      after = ctx.createGain(),
      ceiling = ctx.createWaveShaper(),
      air = ctx.createBiquadFilter();
    hall.normalize = room.normalize = false;
    hall.connect(sum);
    room.connect(sum);
    this.halls = { hall, room };
    const set = (
      c: DynamicsCompressorNode,
      threshold: number,
      knee: number,
      ratio: number,
      attack: number,
      release: number,
    ): void => {
      c.threshold.value = threshold;
      c.knee.value = knee;
      c.ratio.value = ratio;
      c.attack.value = attack;
      c.release.value = release;
    };
    // browsers make up for what a compressor takes away (2.1 dB and 1.4 dB with these settings): taken out again
    set(glue, -12, 10, 2, 0.02, 0.3);
    between.gain.value = 10 ** (-2.1 / 20);
    set(stop, -3, 2, 20, 0.002, 0.12);
    after.gain.value = 0.25 * 10 ** (-1.4 / 20);
    ceiling.curve = ceilingCurve();
    ceiling.oversample = '2x';
    air.type = 'highshelf';
    air.frequency.value = 2600;
    air.gain.value = 3;
    air.connect(sum);
    this.master = ctx.createGain();
    this.gate = ctx.createGain();
    this.master.gain.value = 0;
    sum
      .connect(glue)
      .connect(between)
      .connect(stop)
      .connect(after)
      .connect(ceiling)
      .connect(this.master)
      .connect(this.gate)
      .connect(out);
    this.music = new Bus(ctx, air, hall, room, TRIM.music);
    this.effects = new Bus(ctx, sum, hall, room, TRIM.effects);
    this.ambience = new Bus(ctx, sum, hall, room, TRIM.ambience);
  }

  /** An echo has to come at the rate of the context: it is ordered as `hall:48000`. */
  echo(place: 'hall' | 'room', { buffer }: Loaded): void {
    this.halls[place].buffer = buffer;
  }
  volume(bus: SoundBus, value: number): void {
    if (bus === 'master') this.master.gain.setTargetAtTime(loudnessCurve(value), this.ctx.currentTime, 0.03);
    else this[bus].volume(value);
  }
  /** Opens or closes everything, soft enough to make no click. */
  open(on: boolean, seconds = 0.12): void {
    this.gate.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, seconds / 4);
  }
}
