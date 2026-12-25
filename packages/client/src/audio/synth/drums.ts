/** Skins, rattles and gongs. */
import {
  RATE,
  bandSweep,
  between,
  click,
  finish,
  highpass,
  mix,
  noise,
  seeded,
  shape,
  struck,
  type Making,
  type Mode,
  type Rand,
} from './dsp';

/** The tones of a round skin, as multiples of the lowest. */
const SKIN: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [1.59, 0.55, 0.62],
  [2.14, 0.34, 0.45],
  [2.3, 0.2, 0.4],
  [2.65, 0.16, 0.33],
  [2.92, 0.13, 0.28],
  [3.5, 0.09, 0.2],
  [4.06, 0.06, 0.16],
];
const skin = (hz: number, ring: number, bright: number, r: Rand): Mode[] =>
  SKIN.map(([ratio, gain, share], i) => ({
    hz: hz * ratio,
    gain: gain * bright ** i * between(r, 0.85, 1.1),
    ring: ring * share,
  }));

/** Frame drum, struck in the middle with the thumb. */
export function* dum(take: number): Making {
  const r = seeded(300 + take),
    x = yield* struck(0.9, RATE, skin(between(r, 82, 86), 0.62, 0.8, r), r, 0.32, 0.028);
  yield* mix(x, yield* click(0.012, RATE, 120, 1500, r), 0.5);
  return yield* finish(x, RATE, 0.3);
}
/** The same drum at its edge, with the ring finger. */
export function* tak(take: number): Making {
  const r = seeded(320 + take),
    x = yield* struck(0.35, RATE, skin(between(r, 205, 216), 0.17, 1.02, r), r, 0.08, 0.01);
  yield* mix(x, yield* click(0.016, RATE, 500, 4200, r), 0.95);
  return yield* finish(x, RATE, 0.2);
}
/** A drum as high as a man. */
export function* war(take: number): Making {
  const r = seeded(340 + take),
    x = yield* struck(2, RATE, skin(between(r, 54, 56), 1.5, 0.74, r), r, 0.55, 0.036);
  yield* mix(x, yield* struck(0.5, RATE, skin(118, 0.3, 0.8, r), r, 0.3, 0.02), 0.35);
  yield* mix(x, yield* click(0.02, RATE, 80, 1100, r), 0.7);
  return yield* finish(x, RATE, 0.32);
}
/** The deep part of a heartbeat: felt more than heard. */
export function* heart(take: number): Making {
  const r = seeded(360 + take),
    x = yield* struck(
      0.5,
      RATE,
      [
        { hz: take ? 62 : 54, gain: 1, ring: 0.3 },
        { hz: take ? 104 : 92, gain: 0.35, ring: 0.18 },
      ],
      r,
      0.4,
      0.03,
    );
  return yield* finish(x, RATE, 0.24);
}
export function* shaker(take: number): Making {
  const r = seeded(380 + take),
    x = yield* shape(
      yield* highpass(yield* noise(Math.round(0.11 * RATE), r), RATE, 4200, 2),
      RATE,
      (t) => Math.min(1, t / 0.018) * Math.exp(-Math.max(0, t - 0.018) / 0.02),
    );
  return yield* finish(yield* bandSweep(x, RATE, () => 6800, 0.7), RATE, 0.12);
}
/** Tambourine: little pairs of plates. */
export function* jingle(take: number): Making {
  const r = seeded(400 + take),
    modes: Mode[] = Array.from({ length: 22 }, () => ({
      hz: between(r, 3600, 9800),
      gain: between(r, 0.3, 1),
      ring: between(r, 0.08, 0.3),
    })),
    x = yield* struck(0.4, RATE, modes, r);
  for (const at of [0.011, 0.026])
    yield* mix(
      x,
      yield* struck(
        0.3,
        RATE,
        modes.map((m) => ({ ...m, hz: m.hz * between(r, 0.98, 1.02), gain: m.gain * r() })),
        r,
      ),
      0.5,
      at,
    );
  yield* mix(x, yield* click(0.01, RATE, 300, 2500, r), 0.8);
  return yield* finish(x, RATE, 0.13);
}
/** Several pairs of hands, never quite together. */
export function* clap(take: number): Making {
  const r = seeded(420 + take),
    x = yield* struck(0.28, RATE, [{ hz: 1000, gain: 0.05, ring: 0.05 }], r);
  for (let i = 0; i < 7; i++) {
    const hz = between(r, 850, 1700);
    yield* mix(
      x,
      yield* bandSweep(yield* click(0.022, RATE, 300, 5200, r), RATE, () => hz, 1.3),
      between(r, 0.5, 1),
      r() * 0.028,
    );
  }
  return yield* finish(x, RATE, 0.18);
}
/** Bronze, swelling a little after the stroke. */
export function* gong(take: number): Making {
  const r = seeded(440 + take),
    modes: Mode[] = [
      [73.4, 1, 7],
      [110.6, 0.6, 5.5],
      [147.3, 0.55, 5],
      [197, 0.35, 4],
      [262, 0.3, 3.2],
      [331, 0.26, 2.8],
      [418, 0.2, 2.2],
      [540, 0.18, 1.8],
      [712, 0.13, 1.4],
      [905, 0.1, 1.1],
      [1190, 0.07, 0.8],
    ].flatMap(([hz, gain, ring]) => [
      { hz, gain, ring },
      { hz: hz * between(r, 1.003, 1.008), gain: gain * 0.7, ring: ring * 0.9 },
    ]);
  const x = yield* shape(yield* struck(6, RATE, modes, r), RATE, (t) => 0.55 + 0.45 * Math.min(1, t / 0.18));
  yield* mix(x, yield* click(0.03, RATE, 90, 900, r), 0.35);
  return yield* finish(x, RATE, 0.24);
}
