import type { Cue, CueOptions } from '../../world/contract';
import type { Bank } from '../engine/bank';
import type { Mixer } from '../engine/mixer';
import type { Voices } from '../engine/voices';
import { seatOf } from '../music/band';
import type { Conductor } from '../music/conductor';
import { ladder, stepOf, type Key } from '../music/notation';
import { between, seeded, type Rand } from '../synth/dsp';
import type { Struck, Tuned } from '../synth/catalog';
import type { Desk, HitOptions, NoteOptions, Recipe, Space } from './recipe';
import { RECIPES } from './index';

/** Shares that go into the small room and into the hall. */
const ECHO: Record<Space, readonly [room: number, hall: number]> = {
  hand: [0.1, 0],
  table: [0.3, 0.03],
  field: [0.16, 0.2],
  sky: [0.05, 0.45],
};
/** Without music the cues stand in the key everything began in. */
const HOME: Key = { root: 62, mode: 'ionian' };
const CROWD = 0.5;
/** Volume of the effects at which the music steps back as far as the recipe says. */
const USUAL = 0.8;

/** Climbs through a key: every higher `pitch` gives a higher tone, however small the difference. */
export class Ladder {
  private last = { at: -9, midi: 0, pitch: 0 };
  next(key: Key, from: number, pitch: number | undefined, at: number): number {
    const running = at - this.last.at < 1.6,
      inKey = (m: number): boolean => {
        for (let n = 1; n <= 7; n++) if ((((m - key.root - stepOf(n, key.mode)) % 12) + 12) % 12 === 0) return true;
        return false;
      };
    let midi = Math.round(from + 12 * Math.log2(Math.max(0.25, pitch ?? 1)));
    while (!inKey(midi)) midi++;
    if (running && (pitch === undefined || pitch > this.last.pitch) && midi <= this.last.midi) {
      midi = this.last.midi + 1;
      while (!inKey(midi)) midi++;
    }
    midi = Math.min(midi, from + 27);
    while (!inKey(midi)) midi--;
    this.last = { at, midi, pitch: pitch ?? this.last.pitch };
    return midi;
  }
}

/** Turns cues into sounds: finds the recipe, keeps crowds in order, puts everything in its place. */
export class CuePlayer {
  private readonly started = new Map<Cue, number[]>();
  private readonly places = new Map<string, AudioNode>();
  private readonly count = new Ladder();
  private readonly r: Rand;
  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly mixer: Mixer,
    private readonly bank: Bank,
    private readonly voices: Voices,
    private readonly conductor: Conductor,
    seed = 9,
  ) {
    this.r = seeded(seed);
  }

  play(cue: Cue, o: CueOptions = {}): void {
    const recipe: Recipe = RECIPES[cue],
      at = this.ctx.currentTime + 0.004 + Math.max(0, o.delay ?? 0),
      before = (this.started.get(cue) ?? []).filter((t) => Math.abs(at - t) < CROWD);
    if (before.length >= (recipe.most ?? 3) || before.some((t) => Math.abs(at - t) < (recipe.gap ?? 0.02))) return;
    before.push(at);
    this.started.set(cue, before);
    // many at the same moment do not add up to a wall
    const crowd = before.filter((t) => Math.abs(at - t) < 0.09).length,
      gain = Math.max(0, o.gain ?? 1) / Math.sqrt(1 + 0.3 * (crowd - 1));
    const { level } = this.mixer.effects;
    if (gain === 0 || level === 0) return;
    const tally = { asked: 0, heard: 0 };
    recipe.play(this.desk(recipe, o, at, gain, tally));
    // the music makes room only for what is really heard, and less for quiet effects
    if (tally.heard * 2 < tally.asked) return;
    if (recipe.duck) {
      const [depth, hold] = recipe.duck;
      this.mixer.music.duck(depth * Math.min(1, gain) * Math.min(1, level / USUAL), at, hold);
    }
    if (recipe.alone) this.conductor.wait(at + recipe.alone);
  }

  private desk(
    recipe: Recipe,
    o: CueOptions,
    start: number,
    loud: number,
    tally: { asked: number; heard: number },
  ): Desk {
    const { bank, voices, r } = this,
      key = this.conductor.key(start) ?? HOME,
      chord = this.conductor.harmony(start) ?? { tones: [0, 4, 7].map((t) => (key.root + t) % 12) },
      weight = recipe.weight ?? 1,
      pan = o.pan ?? 0;
    return {
      force: Math.min(1, Math.max(0, o.force ?? 0.6)),
      pitch: o.pitch ?? 1,
      any: (a, b) => between(r, a, b),
      hit: (what: Struck, h: HitOptions = {}) => {
        const sound = bank.take(what, Math.floor(r() * 8));
        tally.asked++;
        if (
          sound &&
          voices.start(sound, this.place(h.space ?? 'hand', pan + (h.pan ?? 0)), {
            at: start + (h.at ?? 0),
            rate: h.rate,
            gain: (h.gain ?? 1) * loud,
            weight,
          })
        )
          tally.heard++;
      },
      note: (by: Tuned, midi: number, n: NoteOptions = {}) => {
        const found = bank.note(by, midi);
        tally.asked++;
        if (!found) return;
        const seat = seatOf(by),
          held = !!found.sound.loop;
        if (
          voices.start(found.sound, this.place(n.space ?? 'hand', pan + (n.pan ?? 0)), {
            at: start + (n.at ?? 0),
            rate: found.rate,
            gain: (n.gain ?? 1) * loud * seat.gain,
            attack: seat.attack && Math.min(0.12, seat.attack),
            hold: held ? (n.long ?? 0.5) : n.long,
            release: Math.max(0.12, (seat.release ?? 0.3) * 0.7),
            weight,
          })
        )
          tally.heard++;
      },
      tone: (n, from) => ladder(chord, from, n),
      step: (n, from) => {
        const off = (((key.root - from) % 12) + 12) % 12;
        return from + (off > 6 ? off - 12 : off) + stepOf(n, key.mode);
      },
      climb: (from) => this.count.next(key, from, o.pitch, start),
    };
  }

  /** Nine places from left to right in each of the four distances, made when first used. */
  private place(space: Space, pan: number): AudioNode {
    const x = Math.round(Math.min(1, Math.max(-1, pan)) * 4) / 4,
      name = `${space}${x}`,
      known = this.places.get(name);
    if (known) return known;
    const { ctx } = this,
      { effects } = this.mixer,
      side = ctx.createStereoPanner(),
      [room, hall] = ECHO[space];
    side.pan.value = x * 0.85;
    side.connect(effects.dry);
    for (const [share, to] of [
      [room, effects.room],
      [hall, effects.hall],
    ] as const)
      if (share) {
        const send = ctx.createGain();
        send.gain.value = share;
        side.connect(send).connect(to);
      }
    this.places.set(name, side);
    return side;
  }
}
