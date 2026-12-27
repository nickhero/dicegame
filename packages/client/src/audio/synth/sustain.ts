/** Voices that hold a note: bowed strings, choir, horn, whistle, drone. Every one has a beginning and then a seamless loop. */
import {
  PAUSE,
  LOW_RATE,
  RATE,
  bandSweep,
  between,
  hzOf,
  level,
  mix,
  noise,
  seeded,
  smooth,
  soften,
  type Making,
  type Rand,
  type Wave,
} from './dsp';

const SIZE = 2048;
/** One swing of a tone from the strengths of its overtones. */
function* table(strength: (n: number, hz: number) => number, hz: number, rate: number): Making<Wave> {
  const t = new Float32Array(SIZE + 1),
    most = Math.min(48, Math.floor((rate * 0.42) / hz));
  for (let n = 1; n <= most; n++) {
    const a = strength(n, n * hz);
    if (a < 1e-4) continue;
    const p = (-Math.PI * n * n) / most;
    for (let i = 0; i <= SIZE; i++) t[i] += a * Math.sin((2 * Math.PI * n * i) / SIZE + p);
    yield;
  }
  return t;
}
const read = (t: Wave, phase: number): number => {
  const p = (phase - Math.floor(phase)) * SIZE,
    i = (p | 0) & (SIZE - 1);
  return t[i] + (t[i + 1] - t[i]) * (p - i);
};
const formants = (hz: number, peaks: readonly (readonly [number, number, number])[]): number =>
  peaks.reduce((s, [f, width, gain]) => s + gain / (1 + ((hz - f) / width) ** 2), 0);

interface Voice {
  cents: number;
  gain: number;
  /** Swings per second and depth in cents. */ vibrato: number;
  depth: number;
}
/** All voices swing a whole number of times within the loop, so its end is its beginning. */
function* choirOf(hz: number, tone: Wave, voices: readonly Voice[], length: number, r: Rand): Making<Wave> {
  const out = new Float32Array(length),
    turns = Math.round((hz * length) / LOW_RATE),
    seconds = length / LOW_RATE;
  for (const v of voices) {
    const cycles = turns + Math.round(turns * (2 ** (v.cents / 1200) - 1)),
      swings = Math.max(1, Math.round(v.vibrato * seconds)),
      breaths = 1 + Math.floor(r() * 2);
    const deep = ((2 ** (v.depth / 1200) - 1) * cycles) / swings / (2 * Math.PI),
      p0 = r(),
      p1 = r() * 6.28,
      p2 = r() * 6.28;
    for (let i = 0; i < length; i++) {
      const t = i / length,
        s = Math.sin(2 * Math.PI * swings * t + p1);
      out[i] +=
        v.gain *
        (1 + 0.12 * s + 0.14 * Math.sin(2 * Math.PI * breaths * t + p2)) *
        read(tone, p0 + cycles * t + deep * s);
      if ((i & PAUSE) === PAUSE) yield;
    }
  }
  return out;
}
/** Loop length: about `seconds`, but a whole number of swings. */
const loopLength = (hz: number, seconds: number, rate: number): number =>
  Math.round((Math.round(hz * seconds) / hz) * rate);

function* ensemble(
  midi: number,
  seed: number,
  strength: (n: number, hz: number) => number,
  voices: (r: Rand) => Voice[],
  air: { hz: number; q: number; gain: number },
): Making {
  const r = seeded(seed + midi * 7),
    hz = hzOf(midi),
    n = loopLength(hz, 2.6, LOW_RATE),
    tone = yield* table(strength, hz, LOW_RATE);
  const channels: Wave[] = [];
  for (let side = 0; side < 2; side++) {
    const x = yield* choirOf(hz, tone, voices(r), n, r),
      rms = Math.sqrt(x.reduce((s, v) => s + v * v, 0) / n);
    channels.push(
      yield* mix(
        x,
        yield* bandSweep(yield* noise(n, r), LOW_RATE, () => air.hz, air.q, true),
        air.gain * rms,
        0,
        LOW_RATE,
      ),
    );
  }
  return { rate: LOW_RATE, channels: yield* level(channels, LOW_RATE, 0.2), loop: [0, n / LOW_RATE] };
}
const section =
  (count: number, spread: number, depth: number) =>
  (r: Rand): Voice[] =>
    Array.from({ length: count }, (_, i) => ({
      cents: count === 1 ? 0 : spread * ((2 * i) / (count - 1) - 1) + between(r, -1, 1),
      gain: between(r, 0.8, 1),
      vibrato: between(r, 4.7, 6),
      depth: depth * between(r, 0.7, 1.2),
    }));

/** Low strings speak through their overtones; their ground tone hardly leaves the box. */
const box = (hz: number): number => Math.min(1, (hz / 150) ** 1.4);
/** Violas and cellos, a few on each side. */
export const strings = (midi: number): Making =>
  ensemble(
    midi,
    101,
    (n, hz) =>
      ((box(hz) / n) *
        (0.3 +
          formants(hz, [
            [260, 90, 0.7],
            [480, 130, 0.7],
            [1150, 380, 0.6],
            [2400, 600, 0.6],
          ]))) /
      (1 + (hz / 3900) ** 4),
    section(3, 6, 11),
    { hz: 3200, q: 0.6, gain: 0.07 },
  );
/** One cello, close. */
export const cello = (midi: number): Making =>
  ensemble(
    midi,
    131,
    (n, hz) =>
      ((box(hz) / n) *
        (0.3 +
          formants(hz, [
            [230, 70, 0.9],
            [420, 100, 0.8],
            [900, 250, 0.5],
            [2100, 500, 0.7],
          ]))) /
      (1 + (hz / 3400) ** 4),
    section(1, 0, 17),
    { hz: 2400, q: 0.8, gain: 0.05 },
  );
const throat =
  (vowel: readonly (readonly [number, number, number])[]) =>
  (n: number, hz: number): number =>
    n ** -0.9 * (0.03 + formants(hz, vowel));
/** People singing "oh" far away; higher ones "ah". */
export const choir = (midi: number): Making =>
  ensemble(
    midi,
    151,
    throat(
      midi < 58
        ? [
            [430, 90, 1],
            [820, 110, 0.5],
            [2600, 300, 0.26],
          ]
        : [
            [560, 130, 1],
            [980, 150, 0.55],
            [2850, 340, 0.3],
          ],
    ),
    section(4, 9, 19),
    { hz: 3600, q: 0.6, gain: 0.09 },
  );
/** The wheel of a hurdy-gurdy: nasal, steady. */
export const drone = (midi: number): Making =>
  ensemble(
    midi,
    171,
    (n, hz) =>
      (n ** -0.7 *
        (0.12 +
          formants(hz, [
            [520, 160, 0.6],
            [1250, 260, 0.7],
            [2300, 420, 0.3],
          ]))) /
      (1 + (hz / 3600) ** 4),
    section(2, 3, 3),
    { hz: 2600, q: 1, gain: 0.08 },
  );

/** A blown note: `attack` seconds in which it speaks, then the loop. */
function* blown(
  rate: number,
  midi: number,
  seed: number,
  attack: number,
  loop: number,
  dark: Wave,
  bright: Wave,
  o: {
    edge: (t: number) => number;
    scoop: number;
    vibrato: number;
    depth: number;
    breath: { hz: number; q: number; gain: number; puff: number };
    gain: number;
  },
): Making {
  const r = seeded(seed + midi * 11),
    hz = hzOf(midi),
    n = loopLength(hz, loop, rate),
    from = Math.round(attack * rate),
    x = new Float32Array(from + n);
  const cycles = Math.round((hz * n) / rate),
    step = cycles / n,
    swings = Math.max(1, Math.round((o.vibrato * n) / rate)),
    deep = ((2 ** (o.depth / 1200) - 1) * cycles) / swings / (2 * Math.PI);
  let bend = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / rate,
      grow = smooth(attack * 0.4, attack, t),
      m = i < from ? o.edge(t) : o.edge(attack),
      swing = Math.sin((2 * Math.PI * swings * (i - from)) / n);
    if (i < from) bend += step * (2 ** ((-o.scoop * Math.exp(-t / 0.028)) / 1200) - 1);
    const p = i * step + bend + deep * swing * grow,
      a = Math.min(1, t / 0.02) * (0.55 + 0.45 * smooth(0, attack * 0.7, t)) * (1 + 0.1 * swing * grow);
    x[i] = a * (read(dark, p) * (1 - m) + read(bright, p) * m);
    if ((i & PAUSE) === PAUSE) yield;
  }
  const air = yield* bandSweep(yield* noise(n, r), rate, () => o.breath.hz, o.breath.q, true);
  for (let i = 0; i < x.length; i++) {
    x[i] +=
      air[(i + n - (from % n)) % n] *
      o.breath.gain *
      (1 + o.breath.puff * Math.exp(-i / rate / 0.03)) *
      Math.min(1, i / 200);
    if ((i & PAUSE) === PAUSE) yield;
  }
  return {
    rate: rate,
    channels: yield* level([soften(x, rate, 0.002, 0)], rate, o.gain),
    loop: [from / rate, (from + n) / rate],
  };
}

/** A hunting horn over the hills: dark, brassy only when it speaks. */
export function* horn(midi: number): Making {
  const hz = hzOf(midi),
    dark = yield* table((n, f) => n ** -1.4 / (1 + (f / 1500) ** 2), hz, LOW_RATE),
    bright = yield* table((n, f) => n ** -0.55 / (1 + (f / 1900) ** 3), hz, LOW_RATE);
  return yield* blown(LOW_RATE, midi, 201, 0.42, 1.4, dark, bright, {
    edge: (t) => 0.3 + 0.4 * smooth(0, 0.07, t) * Math.exp(-Math.max(0, t - 0.09) / 0.12),
    scoop: 45,
    vibrato: 4.6,
    depth: 5,
    breath: { hz: 900, q: 0.8, gain: 0.025, puff: 3 },
    gain: 0.2,
  });
}
/** A tin whistle: nearly a pure tone, with breath. */
export function* whistle(midi: number): Making {
  const hz = hzOf(midi),
    dark = yield* table((n) => [0, 1, 0.13, 0.07, 0.02][n] ?? 0, hz, RATE),
    bright = yield* table((n) => [0, 0.8, 0.45, 0.16, 0.06, 0.03][n] ?? 0, hz, RATE);
  return yield* blown(RATE, midi, 221, 0.36, 1.6, dark, bright, {
    edge: (t) => 0.1 + 0.6 * Math.exp(-t / 0.025),
    scoop: 70,
    vibrato: 5.1,
    depth: 13,
    breath: { hz: Math.min(6500, hz * 2.4), q: 1.2, gain: 0.05, puff: 5 },
    gain: 0.2,
  });
}
