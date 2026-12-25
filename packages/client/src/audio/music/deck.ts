import type { Bank } from '../engine/bank';
import type { Bus } from '../engine/mixer';
import type { Voices } from '../engine/voices';
import { seeded, type Rand } from '../synth/dsp';
import type { Struck, Tuned } from '../synth/catalog';
import { Arranger, type Bar, type Note } from './arranger';
import { seatOf } from './band';
import type { Chord } from './notation';
import type { Theme } from './theme';

interface Planned {
  at: number;
  start: (at: number) => void;
}
/** What sounds from one moment to the next: cues with a pitch follow it. */
export interface Harmony {
  from: number;
  to: number;
  chord: Chord;
}
/** What stands this close before a change belongs to the beat after it. */
const UPBEAT = 0.06;
/** Sheet music is played a few thousandths of a second off the beat. */
const LOOSE = 0.007;

/** One theme being played. Bars are written when they come near; every note leaves for WebAudio shortly before it is due. */
export class Deck {
  readonly arranger: Arranger;
  /** When the bar after the last written one begins. */
  next: number;
  /** Everything before this moment is on its way and cannot be taken back. */
  sent: number;
  /** Nothing starts from here on. */
  end = Infinity;
  /** Where the bars already written begin, how long a beat is in them, and what they belong to. */
  private lines: { at: number; beat: number; passage: number; over: number }[] = [];
  private planned: Planned[] = [];
  private harmonies: Harmony[] = [];
  private readonly seats = new Map<string, GainNode>();
  private readonly nodes: AudioNode[] = [];
  private readonly dry: GainNode;
  private readonly hall: GainNode;
  private readonly r: Rand;

  constructor(
    private readonly ctx: BaseAudioContext,
    bus: Bus,
    private readonly bank: Bank,
    private readonly voices: Voices,
    readonly theme: Theme,
    readonly begin: number,
    seed: number,
    passage = 0,
  ) {
    this.arranger = new Arranger(theme, seed, passage);
    this.next = this.sent = begin;
    this.r = seeded(seed + 77);
    this.dry = ctx.createGain();
    this.hall = ctx.createGain();
    this.dry.gain.value = this.hall.gain.value = 10 ** (theme.level / 20);
    this.dry.connect(bus.dry);
    this.hall.connect(bus.hall);
    this.nodes.push(this.dry, this.hall);
  }

  /** Writes and sends off everything due before `until`. */
  run(until: number, tension: number): void {
    const now = this.ctx.currentTime;
    // the page was stuck: go on from here instead of rushing through what was missed
    if (this.next < now - 0.25 && !this.planned.length) this.next = now + 0.05;
    while (this.next < until && this.next < this.end) this.write(this.arranger.next(tension), tension);
    let i = 0;
    for (; i < this.planned.length && this.planned[i].at < until; i++) {
      const p = this.planned[i];
      if (p.at < this.end - UPBEAT && p.at > now - 0.06) p.start(p.at);
    }
    if (i) this.planned.splice(0, i);
    this.sent = Math.max(this.sent, until);
    while (this.harmonies.length > 1 && this.harmonies[0].to < now - 1) this.harmonies.shift();
    while (this.lines.length > 1 && this.lines[1].at < now) this.lines.shift();
  }
  harmony(at: number): Chord | null {
    return (
      (this.harmonies.find((h) => at >= h.from && at < h.to) ?? this.harmonies[this.harmonies.length - 1])?.chord ??
      null
    );
  }

  /** The passage to go on with after a break at `at`: the same one again if less than half of it was heard. */
  after(at: number): number {
    const l = [...this.lines].reverse().find((x) => x.at < at - 0.01);
    return l ? l.passage + (l.over > 0.5 ? 1 : 0) : 0;
  }

  /** The next good moment to change after `from` (not later than `next`): a bar line, or a beat if the bar line is more than `patience` away. */
  line(from: number, patience: number): number {
    const bar = this.lines.find((l) => l.at >= from)?.at ?? this.next;
    if (bar - from <= patience) return Math.max(bar, from);
    const last = [...this.lines].reverse().find((l) => l.at < from);
    if (!last) return bar;
    return last.at + Math.ceil((from - last.at) / last.beat - 1e-6) * last.beat;
  }

  /** Nothing new from this moment on; what still sounds dies away. Resolves the nodes later through `free`. */
  leave(at: number, seconds: number): void {
    this.end = at;
    for (const { gain } of [this.dry, this.hall]) gain.setTargetAtTime(0, at, seconds / 3);
  }
  free(): void {
    this.planned = [];
    this.end = -Infinity;
    for (const n of this.nodes) n.disconnect();
    this.seats.clear();
  }

  private write(bar: Bar, tension: number): void {
    const { theme } = this,
      breath = bar.last && theme.beat === 2 ? 0.965 : 1,
      eighth = 60 / (theme.tempo * breath * (1 + 0.05 * tension) * theme.beat),
      start = this.next,
      end = start + bar.long * eighth;
    const late = (at: number): number =>
        theme.swing && theme.beat === 2 && Math.abs((at % 2) - 1) < 0.01 ? theme.swing : 0,
      time = (at: number): number => start + (at + late(at)) * eighth;
    for (const c of bar.chords)
      this.harmonies.push({
        from: start + Math.max(0, c.at) * eighth,
        to: Math.min(end, start + (c.at + c.long) * eighth),
        chord: c,
      });
    for (const n of bar.notes) {
      const at = time(n.at) + (n.late ?? 0) + (this.r() - 0.5) * 2 * LOOSE,
        long = n.long * eighth,
        turn = this.r() < 0.4;
      this.planned.push({ at, start: (t) => this.note(n, t, long, turn) });
    }
    for (const h of bar.hits) {
      const at = time(h.at) + (this.r() - 0.5) * LOOSE,
        take = Math.floor(this.r() * 8);
      this.planned.push({ at, start: (t) => this.hit(h.on, h.force, t, take) });
    }
    this.planned.sort((a, b) => a.at - b.at);
    this.lines.push({ at: start, beat: theme.beat * eighth, passage: bar.passage, over: bar.over });
    this.next = end;
  }

  private note({ by, midi, force, ring, tune }: Note, at: number, long: number, turn: boolean): void {
    const found = this.bank.note(by, midi, turn);
    if (!found) return;
    const seat = seatOf(by),
      held = !!found.sound.loop;
    this.voices.start(found.sound, this.seat(by), {
      at,
      rate: found.rate,
      gain: force ** 1.25 * (tune ? (seat.solo ?? 1) : 1),
      attack: seat.attack,
      hold: ring ? undefined : held ? Math.max(0.05, long - (by === 'whistle' ? 0.02 : 0)) : long + 0.12,
      release: seat.release,
      weight: held ? 2 : 1,
    });
  }
  private hit(on: Struck, force: number, at: number, take: number): void {
    const sound = this.bank.take(on, take);
    if (sound) this.voices.start(sound, this.seat(on), { at, rate: 0.985 + 0.03 * this.r(), gain: force ** 1.4 });
  }

  /** The place of an instrument: its loudness, its side, its share of the hall. Made when it first plays. */
  private seat(name: Tuned | Struck): GainNode {
    const known = this.seats.get(name);
    if (known) return known;
    const { ctx } = this,
      s = seatOf(name),
      input = ctx.createGain(),
      send = ctx.createGain(),
      pan = ctx.createStereoPanner();
    input.gain.value = s.gain;
    send.gain.value = s.hall;
    pan.pan.value = s.pan;
    input.connect(pan);
    pan.connect(this.dry);
    pan.connect(send);
    send.connect(this.hall);
    this.nodes.push(input, pan, send);
    this.seats.set(name, input);
    return input;
  }
}
