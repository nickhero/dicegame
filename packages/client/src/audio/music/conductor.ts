import type { Bank } from '../engine/bank';
import type { Bus } from '../engine/mixer';
import type { Voices } from '../engine/voices';
import { Deck } from './deck';
import type { Chord, Key } from './notation';
import { entry, instrumentsOf, type Theme } from './theme';

/** A change waits this long for the end of the bar, otherwise it takes the next beat. */
const PATIENCE = 2.4;
/** Seconds in which the old theme leaves for good when a fanfare has covered it. */
const CLEAR = 0.15;

/** Leads from one theme to the next: at a bar line, while the old one dies away in the hall. */
export class Conductor {
  tension = 0;
  private deck: Deck | null = null;
  private readonly fading: { deck: Deck; until: number }[] = [];
  private wanted: Theme | null = null;
  /** When `wanted` begins, 0 = not decided. */
  private change = 0;
  private earliest = 0;
  /** `wanted` belongs to the same match as what plays: themes that come back go on where they stopped. */
  private goesOn = false;
  private readonly places = new Map<Theme, number>();
  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly bus: Bus,
    private readonly bank: Bank,
    private readonly voices: Voices,
    private seed = 1,
  ) {}

  get playing(): Theme | null {
    return this.deck?.theme ?? null;
  }
  /** Key and chord of what is heard at this moment. Around a change that may still be the old theme. */
  key(at: number): Key | null {
    return this.heard(at)?.theme.key ?? null;
  }
  harmony(at: number): Chord | null {
    return this.heard(at)?.harmony(at) ?? null;
  }

  play(theme: Theme, goesOn = false): void {
    if (this.wanted === theme) return;
    const pending = this.wanted !== this.playing;
    this.goesOn = goesOn && (this.goesOn || !pending);
    this.wanted = theme;
    this.bank.first(instrumentsOf(theme));
    this.change = 0;
  }
  /** The next theme waits until something else (a fanfare) has had its say. */
  wait(until: number): void {
    const { deck } = this,
      now = this.ctx.currentTime;
    this.earliest = Math.max(this.earliest, until);
    this.change = 0;
    if (deck && now - deck.begin < 1.5) {
      this.dismiss(deck, now, 0.3);
      this.deck = null;
    }
  }
  /** Nothing to wait for any more. */
  hurry(): void {
    this.earliest = 0;
    this.change = 0;
  }
  /** After a rest: if another theme was asked for meanwhile it begins at once, and the old one is not heard again. */
  wake(): void {
    if (!this.deck || this.wanted === this.deck.theme) return;
    this.remember(this.deck, this.ctx.currentTime);
    this.voices.hush();
    this.deck.free();
    this.deck = null;
    this.fading.forEach((f) => f.deck.free());
    this.fading.length = 0;
    this.change = 0;
  }

  /** To be called often; everything due before `until` is on its way afterwards. */
  run(until: number): void {
    const now = this.ctx.currentTime,
      { deck, wanted } = this;
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const f = this.fading[i];
      if (now > f.until) {
        f.deck.free();
        this.fading.splice(i, 1);
      } else f.deck.run(until, this.tension);
    }
    if (wanted && wanted !== deck?.theme && this.bank.has(instrumentsOf(wanted))) {
      // never before what the old theme has already sent on its way; after a fanfare nobody misses the end of its bar
      const soon = Math.max(now + 0.12, deck?.sent ?? 0);
      if (this.change < now) this.change = 0;
      if (!this.change)
        this.change = deck && this.earliest <= soon ? deck.line(soon, PATIENCE) : Math.max(soon, this.earliest);
      if (this.change && this.change < until) this.turn(wanted, this.change);
    }
    this.deck?.run(until, this.tension);
  }

  stop(): void {
    this.deck?.free();
    this.fading.forEach((f) => f.deck.free());
    this.fading.length = 0;
    this.deck = null;
    this.wanted = null;
  }

  private heard(at: number): Deck | null {
    const { deck } = this;
    return deck && at >= deck.begin
      ? deck
      : (this.fading.find((f) => at >= f.deck.begin && at < f.deck.end)?.deck ?? deck);
  }
  private turn(theme: Theme, at: number): void {
    const covered = at <= this.earliest;
    if (covered) this.bus.free(at - CLEAR);
    if (this.deck) {
      this.remember(this.deck, at);
      this.dismiss(this.deck, covered ? at - CLEAR : at, covered ? CLEAR : 1.6);
    } else if (!this.goesOn) this.places.clear();
    const place = this.places.get(theme);
    this.deck = new Deck(
      this.ctx,
      this.bus,
      this.bank,
      this.voices,
      theme,
      at,
      this.seed++,
      place === undefined ? 0 : entry(theme, place),
    );
    this.change = 0;
  }
  private remember(deck: Deck, at: number): void {
    if (this.goesOn) this.places.set(deck.theme, deck.after(at));
    else this.places.clear();
  }
  private dismiss(deck: Deck, at: number, seconds: number): void {
    deck.leave(at, seconds);
    this.fading.push({ deck, until: at + seconds + 2.4 });
  }
}
