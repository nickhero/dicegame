/** Tools for sounds as plain arrays of numbers. Nothing here knows WebAudio, so it runs in a worker and in tests. */
export const RATE = 44100;
/** Enough for sounds that live below 9 kHz; costs less time and memory. */
export const LOW_RATE = 22050;

export type Wave = Float32Array<ArrayBuffer>;
/** One or two channels. With `loop` (seconds) the part between the two points can go on for ever without a seam. */
export interface Sample {
  rate: number;
  channels: Wave[];
  loop?: [number, number];
}
export type Rand = () => number;
/**
 * Work that pauses every few thousand numbers, so that a page without a worker can do it in small pieces.
 * Called from another one with `yield*`; `finished` runs it through at once.
 */
export type Making<T = Sample> = Generator<void, T>;
export function finished<T>(work: Making<T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
/** `if ((i & PAUSE) === PAUSE) yield;` in every long loop. */
export const PAUSE = 4095;

/** The same seed gives the same sound on every machine. */
export function seeded(seed: number): Rand {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const between = (r: Rand, a: number, b: number): number => a + (b - a) * r();
export const hzOf = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const wave = (seconds: number, rate: number): Wave => new Float32Array(Math.max(1, Math.round(seconds * rate)));
export function* noise(length: number, r: Rand): Making<Wave> {
  const x = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    x[i] = r() * 2 - 1;
    if ((i & PAUSE) === PAUSE) yield;
  }
  return x;
}
export function* shape(x: Wave, rate: number, f: (t: number) => number): Making<Wave> {
  for (let i = 0; i < x.length; i++) {
    x[i] *= f(i / rate);
    if ((i & PAUSE) === PAUSE) yield;
  }
  return x;
}
/** Adds `y` to `x` from second `at` on. */
export function* mix(x: Wave, y: Wave, gain = 1, at = 0, rate = RATE): Making<Wave> {
  const o = Math.round(at * rate),
    n = Math.min(y.length, x.length - o);
  for (let i = 0; i < n; i++) {
    x[i + o] += y[i] * gain;
    if ((i & PAUSE) === PAUSE) yield;
  }
  return x;
}

const pole = (hz: number, rate: number): number => 1 - Math.exp((-2 * Math.PI * Math.min(hz, rate * 0.45)) / rate);
/** 6 dB per octave each time it runs. `round` = the array is a loop: starts from the state it ends with. */
export function* lowpass(x: Wave, rate: number, hz: number, times = 1, round = false): Making<Wave> {
  const k = pole(hz, rate);
  for (let n = 0; n < times; n++) {
    let y = 0;
    if (round)
      for (let i = 0; i < x.length; i++) {
        y += k * (x[i] - y);
        if ((i & PAUSE) === PAUSE) yield;
      }
    for (let i = 0; i < x.length; i++) {
      y += k * (x[i] - y);
      x[i] = y;
      if ((i & PAUSE) === PAUSE) yield;
    }
  }
  return x;
}
export function* highpass(x: Wave, rate: number, hz: number, times = 1, round = false): Making<Wave> {
  const k = pole(hz, rate);
  for (let n = 0; n < times; n++) {
    let y = 0;
    if (round)
      for (let i = 0; i < x.length; i++) {
        y += k * (x[i] - y);
        if ((i & PAUSE) === PAUSE) yield;
      }
    for (let i = 0; i < x.length; i++) {
      y += k * (x[i] - y);
      x[i] -= y;
      if ((i & PAUSE) === PAUSE) yield;
    }
  }
  return x;
}
/** Low-pass whose edge moves with time. */
export function* sweep(x: Wave, rate: number, hz: (t: number) => number, round = false): Making<Wave> {
  let y = 0,
    k = 0;
  for (const write of round ? [false, true] : [true])
    for (let i = 0; i < x.length; i++) {
      if ((i & 63) === 0) k = pole(hz(i / rate), rate);
      y += k * (x[i] - y);
      if (write) x[i] = y;
      if ((i & PAUSE) === PAUSE) yield;
    }
  return x;
}
/** Band-pass with a moving centre (state variable filter). Peak gain 1. */
export function* bandSweep(x: Wave, rate: number, hz: (t: number) => number, q: number, round = false): Making<Wave> {
  let low = 0,
    band = 0,
    g = 0,
    a = 0;
  for (const write of round ? [false, true] : [true])
    for (let i = 0; i < x.length; i++) {
      if ((i & 31) === 0) {
        g = Math.tan((Math.PI * Math.min(hz(i / rate), rate * 0.42)) / rate);
        a = 1 / (1 + g * (g + 1 / q));
      }
      const v = a * (band + g * (x[i] - low));
      low += 2 * g * v;
      band = 2 * v - band;
      if (write) x[i] = v / q;
      if ((i & PAUSE) === PAUSE) yield;
    }
  return x;
}
/** The wooden box around a string: resonances added to what is there. [Hz, sharpness, strength] */
export function* body(x: Wave, rate: number, modes: readonly (readonly [number, number, number])[]): Making<Wave> {
  const dry = x.slice();
  for (const [hz, q, gain] of modes) yield* mix(x, yield* bandSweep(dry.slice(), rate, () => hz, q), gain, 0, rate);
  return x;
}

export interface Mode {
  hz: number;
  gain: number;
  /** Seconds until it has fallen by 60 dB. */ ring: number;
}
/** Something hit: a sum of tones that die away. `bend` raises the pitch at the first moment, as a struck skin does. */
export function* struck(
  seconds: number,
  rate: number,
  modes: readonly Mode[],
  r: Rand,
  bend = 0,
  bendTime = 0.03,
): Making<Wave> {
  // many recipes are made of hundreds of short strokes: a pause for each of them
  const out = wave(seconds, rate);
  yield;
  for (const m of modes) {
    if (m.hz > rate * 0.45) continue;
    const n = Math.min(out.length, Math.round(m.ring * 1.25 * rate)),
      fall = Math.exp(-6.908 / (m.ring * rate)),
      start = r() * 0.6;
    let a = m.gain;
    if (bend) {
      let p = start;
      for (let i = 0; i < n; i++) {
        out[i] += a * Math.sin(p);
        a *= fall;
        p += (2 * Math.PI * m.hz * (1 + bend * Math.exp(-i / (bendTime * rate)))) / rate;
        if ((i & PAUSE) === PAUSE) yield;
      }
    } else {
      const w = (2 * Math.PI * m.hz) / rate,
        c = 2 * Math.cos(w);
      let y1 = Math.sin(start - w),
        y2 = Math.sin(start - 2 * w);
      for (let i = 0; i < n; i++) {
        const y = c * y1 - y2;
        y2 = y1;
        y1 = y;
        out[i] += a * y;
        a *= fall;
        if ((i & PAUSE) === PAUSE) yield;
      }
    }
  }
  return soften(out, rate, 0.0006);
}
/** A short burst of noise with a colour: the first contact of two things. */
export function* click(seconds: number, rate: number, low: number, high: number, r: Rand): Making<Wave> {
  yield;
  const x = yield* highpass(yield* lowpass(yield* noise(Math.round(seconds * 5 * rate), r), rate, high, 2), rate, low),
    fall = seconds / 2.5;
  return soften(yield* shape(x, rate, (t) => Math.exp(-t / fall)), rate, 0.0005);
}

/** Fades the first and last moments so that nothing starts or ends with a jump. */
export function soften(x: Wave, rate: number, inS: number, outS = 0.005): Wave {
  const a = Math.min(x.length, Math.round(inS * rate)),
    b = Math.min(x.length, Math.round(outS * rate));
  for (let i = 0; i < a; i++) x[i] *= i / a;
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b;
  return x;
}
/** Cuts off the end that cannot be heard any more. */
export function trim(x: Wave, rate: number, floor = 0.0008): Wave {
  let end = x.length;
  while (end > 64 && Math.abs(x[end - 1]) < floor) end--;
  return soften(x.slice(0, Math.min(x.length, end + Math.round(0.01 * rate))), rate, 0, 0.012);
}

/** How loud the loudest fifth of a second is, roughly as an ear hears it. */
export function* loudness(channels: readonly Wave[], rate: number): Making<number> {
  const size = Math.round(0.2 * rate),
    heard: Wave[] = [];
  let best = 0;
  for (const c of channels) heard.push(yield* highpass(c.slice(), rate, 160));
  for (let at = 0; at === 0 || at + size / 2 < heard[0].length; at += size >> 1) {
    let sum = 0;
    for (const c of heard) for (let i = at, e = Math.min(c.length, at + size); i < e; i++) sum += c[i] * c[i];
    best = Math.max(best, sum / size / heard.length);
    yield;
  }
  return Math.sqrt(best);
}
/** Brings a sound to the loudness all sounds of its kind share, but never over full scale. */
export function* level(channels: Wave[], rate: number, target: number, ceiling = 0.98): Making<Wave[]> {
  let peak = 0;
  for (const c of channels)
    for (let i = 0; i < c.length; i++) {
      peak = Math.max(peak, Math.abs(c[i]));
      if ((i & PAUSE) === PAUSE) yield;
    }
  const g = peak ? Math.min(target / ((yield* loudness(channels, rate)) || 1), ceiling / peak) : 0;
  for (const c of channels)
    for (let i = 0; i < c.length; i++) {
      c[i] *= g;
      if ((i & PAUSE) === PAUSE) yield;
    }
  return channels;
}
/** The usual end of a recipe for a single sound: no rumble, no silence at the end, full scale. */
export function* finish(x: Wave, rate = RATE, target = 0.3): Making {
  return {
    rate,
    channels: yield* level([soften(trim(yield* highpass(x, rate, 25), rate), rate, 0.0004, 0)], rate, target),
  };
}
