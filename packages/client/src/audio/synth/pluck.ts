/** Strings that are plucked or struck: lute, harp, theorbo, dulcimer, and small bells. */
import {
  PAUSE,
  LOW_RATE,
  RATE,
  body,
  between,
  click,
  finish,
  highpass,
  hzOf,
  lowpass,
  mix,
  seeded,
  struck,
  wave,
  type Making,
  type Mode,
  type Rand,
  type Wave,
} from './dsp';

interface StringSpec {
  rate: number;
  hz: number;
  seconds: number;
  /** Seconds until the ground tone / the overtones around 3 kHz have died. */
  ring: number;
  shimmer: number;
  /** Edge of the pluck in Hz: low = finger tip, high = quill. */
  bright: number;
  /** Where on the string, 0..0.5 of its length. */
  spot: number;
  /** Share of noise in the pluck. */
  rough: number;
}

/** Karplus-Strong: a pluck runs round a delay line as long as one swing of the string and loses a little each time. */
function* string(s: StringSpec, r: Rand): Making<Wave> {
  const period = s.rate / s.hz,
    w = (2 * Math.PI * s.hz) / s.rate,
    w3 = (2 * Math.PI * 3000) / s.rate;
  const k = Math.max(0.002, 6.9 / (s.hz * s.shimmer) - 6.9 / (s.hz * s.ring)) / ((w3 * w3) / 2),
    a = (2 * k + 1 - Math.sqrt(4 * k + 1)) / (2 * k);
  const damp = (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w) + a * a),
    keep = Math.min(0.99995, 10 ** (-3 / (s.hz * s.ring)) / damp);
  const rest = period - Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w,
    size = Math.floor(rest - 0.3),
    part = rest - size,
    c = (1 - part) / (1 + part);
  const line = new Float32Array(size),
    hit = Math.max(1, Math.round(size * s.spot));
  for (let i = 0; i < size; i++) line[i] = s.rough * (r() * 2 - 1) * 0.35;
  line[0] += 1;
  line[hit % size] -= 1;
  yield* lowpass(line, s.rate, s.bright, 2, true);
  let mean = 0;
  for (const v of line) mean += v / size;
  for (let i = 0; i < size; i++) line[i] -= mean;
  const out = wave(s.seconds, s.rate);
  let at = 0,
    y = 0,
    inBefore = 0,
    outBefore = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[at];
    out[i] = x;
    y = (1 - a) * x + a * y;
    const v = y * keep,
      next = c * v + inBefore - c * outBefore;
    inBefore = v;
    outBefore = next;
    line[at] = next;
    if (++at === size) at = 0;
    if ((i & PAUSE) === PAUSE) yield;
  }
  return out;
}

/** 0 at the lowest, 1 at the highest note: high strings are shorter in every sense. */
const height = (midi: number, low: number, high: number): number =>
  Math.min(1, Math.max(0, (midi - low) / (high - low)));

/** Two strings to a note, as on a real lute; the finger meets one a moment before the other. */
export function* lute(midi: number): Making {
  const r = seeded(midi * 13 + 1),
    h = height(midi, 45, 84),
    hz = hzOf(midi),
    spec = {
      rate: RATE,
      hz,
      seconds: 2.6 - 1.2 * h,
      ring: 3.2 - 1.9 * h,
      shimmer: 0.6 - 0.1 * h,
      bright: 3400 + 3600 * h,
      spot: 0.15,
      rough: 0.35,
    };
  const x = yield* string(spec, r);
  yield* mix(x, yield* string({ ...spec, hz: hz * 1.0011, spot: 0.17 }, r), 0.75, 0.004);
  yield* mix(x, yield* click(0.012, RATE, 150, 1400, r), 0.12);
  return yield* finish(
    yield* body(x, RATE, [
      [122, 6, 0.5],
      [228, 8, 0.45],
      [415, 7, 0.3],
      [760, 6, 0.2],
    ]),
    RATE,
    0.2,
  );
}
export function* harp(midi: number): Making {
  const r = seeded(midi * 17 + 2),
    h = height(midi, 36, 91),
    rate = midi < 62 ? LOW_RATE : RATE;
  const x = yield* string(
    {
      rate,
      hz: hzOf(midi),
      seconds: 4 - 2.2 * h,
      ring: 5.2 - 3.2 * h,
      shimmer: 0.7 - 0.2 * h,
      bright: 1500 + 2600 * h,
      spot: 0.38,
      rough: 0.08,
    },
    r,
  );
  return yield* finish(
    yield* body(x, rate, [
      [165, 3, 0.3],
      [320, 4, 0.25],
    ]),
    rate,
    0.2,
  );
}
/** The long-necked lute of the bass. */
export function* theorbo(midi: number): Making {
  const r = seeded(midi * 19 + 3),
    h = height(midi, 28, 60),
    x = yield* string(
      {
        rate: LOW_RATE,
        hz: hzOf(midi),
        seconds: 3 - 0.8 * h,
        ring: 4 - 1.4 * h,
        shimmer: 0.4,
        bright: 1300 + 700 * h,
        spot: 0.22,
        rough: 0.2,
      },
      r,
    );
  yield* mix(x, yield* click(0.014, LOW_RATE, 100, 900, r), 0.12);
  return yield* finish(
    yield* body(x, LOW_RATE, [
      [98, 4, 0.4],
      [196, 5, 0.4],
      [350, 5, 0.25],
    ]),
    LOW_RATE,
    0.2,
  );
}

/** Struck with little wooden hammers: stiff strings, so the overtones are a little sharp. */
export function* dulcimer(midi: number): Making {
  const r = seeded(midi * 23 + 4),
    h = height(midi, 50, 90),
    hz = hzOf(midi),
    modes: Mode[] = [];
  for (const [cents, gain] of [
    [-1.6, 1],
    [1.4, 0.9],
  ])
    for (let n = 1; n <= 18; n++) {
      const f = hz * 2 ** (cents / 1200) * n * Math.sqrt(1 + 0.00035 * n * n);
      if (f > 11000) break;
      modes.push({
        hz: f,
        gain:
          ((gain * Math.abs(Math.sin(Math.PI * n * 0.13)) * n ** -0.35) / (1 + (f / 3200) ** 2)) *
          between(r, 0.8, 1.15),
        ring: (2.9 - 1.5 * h) / (1 + 0.22 * (n - 1) + (f / 5200) ** 2),
      });
    }
  const x = yield* struck(2.8 - 1.3 * h, RATE, modes, r);
  yield* mix(x, yield* click(0.006, RATE, 700, 4200, r), 0.5);
  return yield* finish(
    yield* body(x, RATE, [
      [210, 5, 0.2],
      [520, 6, 0.2],
    ]),
    RATE,
    0.2,
  );
}

const bellModes = (hz: number, ring: number, parts: readonly (readonly [number, number, number])[]): Mode[] =>
  parts.flatMap(([ratio, gain, share]) => [
    { hz: hz * ratio, gain, ring: ring * share },
    { hz: hz * ratio * 1.0013, gain: gain * 0.6, ring: ring * share * 0.9 },
  ]);
/** Little plates of glass and steel, soft hammer. */
export function* glass(midi: number): Making {
  const r = seeded(midi * 29 + 5),
    h = height(midi, 60, 96),
    x = yield* struck(
      3 - 1.4 * h,
      RATE,
      bellModes(hzOf(midi), 3.4 - 1.8 * h, [
        [1, 1, 1],
        [2, 0.16, 0.6],
        [3.01, 0.14, 0.45],
        [5.42, 0.05, 0.2],
        [8.2, 0.02, 0.08],
      ]),
      r,
    );
  yield* mix(x, yield* click(0.004, RATE, 1500, 5000, r), 0.12);
  return yield* finish(x, RATE, 0.18);
}
/** A cast bell with its deep hum and the minor third all church bells have. */
export function* bell(midi: number): Making {
  const r = seeded(midi * 31 + 6),
    hz = hzOf(midi),
    x = yield* struck(
      5,
      LOW_RATE,
      bellModes(hz, 5.5, [
        [0.5, 0.5, 1],
        [1, 0.8, 0.85],
        [1.19, 0.45, 0.6],
        [1.5, 0.28, 0.5],
        [2, 0.7, 0.45],
        [2.52, 0.2, 0.3],
        [3.01, 0.26, 0.24],
        [4.15, 0.2, 0.15],
        [5.4, 0.12, 0.1],
      ]),
      r,
    );
  yield* mix(x, yield* click(0.008, LOW_RATE, 400, 3500, r), 0.3);
  return yield* finish(yield* highpass(x, LOW_RATE, 60), LOW_RATE, 0.2);
}
