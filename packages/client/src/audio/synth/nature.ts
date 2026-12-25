/** Sea, weather, animals, fire and people far away. Names that end in `Bed` are loops. */
import {
  PAUSE,
  LOW_RATE,
  RATE,
  bandSweep,
  between,
  click,
  finish,
  highpass,
  level,
  lowpass,
  mix,
  noise,
  seeded,
  shape,
  smooth,
  struck,
  sweep,
  wave,
  type Making,
  type Rand,
  type Wave,
} from './dsp';

/** Long loops of both sides; everything inside repeats exactly after `seconds`. */
function* bed(
  seed: number,
  seconds: number,
  rate: number,
  target: number,
  make: (r: Rand, side: number, length: number) => Making<Wave>,
): Making {
  const n = Math.round(seconds * rate),
    sides: Wave[] = [];
  for (const side of [0, 1]) sides.push(yield* make(seeded(seed + side), side, n));
  return { rate, channels: yield* level(sides, rate, target), loop: [0, n / rate] };
}
/** Slow wandering between 0 and 1 that fits into the loop. */
function drift(seconds: number, seed: number, turns: readonly number[]): (t: number) => number {
  const r = seeded(seed),
    p = turns.map(() => r() * 6.28);
  return (t) =>
    0.5 + (0.5 / turns.length) * turns.reduce((s, n, i) => s + Math.sin((2 * Math.PI * n * t) / seconds + p[i]), 0);
}
/** Adds a short sound to a loop; what hangs over the end comes in at the beginning. */
function wrap(x: Wave, y: Wave, gain: number, at: number): void {
  for (let i = 0; i < y.length; i++) x[(at + i) % x.length] += y[i] * gain;
}

/** Waves running up a beach: each one gathers, breaks and hisses back. Left and right a moment apart. */
export function* seaBed(): Making {
  const d = 23,
    starts = [0.5, 6.1, 10.9, 17.2],
    size = [1, 0.7, 0.92, 0.62];
  return yield* bed(900, d, LOW_RATE, 0.12, function* (r, side, n) {
    const swell = (t: number, up: number, down: number): number =>
      starts.reduce((s, at, i) => {
        const u = (t - at - side * 0.35 + 2 * d) % d;
        return (
          s +
          size[i] * (u < up ? smooth(0, up, u) ** 2 : Math.exp(-(u - up) / down)) * (1 - smooth(d * 0.55, d * 0.8, u))
        );
      }, 0);
    const x = yield* shape(
      yield* sweep(yield* noise(n, r), LOW_RATE, (t) => 260 + 1500 * Math.min(1, swell(t, 2.4, 0.9)) ** 2, true),
      LOW_RATE,
      (t) => 0.22 + 0.78 * swell(t, 2.4, 1.5),
    );
    yield* mix(
      x,
      yield* shape(
        yield* highpass(yield* lowpass(yield* noise(n, r), LOW_RATE, 5200, 1, true), LOW_RATE, 2100, 1, true),
        LOW_RATE,
        (t) => 0.13 * swell(t, 2.7, 2.3) ** 1.4,
      ),
      1,
      0,
      LOW_RATE,
    );
    return yield* highpass(x, LOW_RATE, 70, 1, true);
  });
}
export function* windBed(): Making {
  const d = 19,
    gust = drift(d, 5, [1, 2, 5]),
    pitch = drift(d, 9, [1, 3, 4]);
  return yield* bed(920, d, LOW_RATE, 0.1, function* (r, side, n) {
    const x = yield* shape(
      yield* bandSweep(yield* noise(n, r), LOW_RATE, (t) => 230 + 420 * pitch(t + side * 0.6), 1.6, true),
      LOW_RATE,
      (t) => 0.3 + 0.9 * gust(t + side * 0.4),
    );
    return yield* mix(
      x,
      yield* shape(
        yield* bandSweep(yield* noise(n, r), LOW_RATE, (t) => 640 + 620 * pitch(t + side * 0.6), 9, true),
        LOW_RATE,
        (t) => 0.9 * gust(t + side * 0.4) ** 3,
      ),
      1,
      0,
      LOW_RATE,
    );
  });
}
export function* rainBed(): Making {
  const d = 7.5;
  return yield* bed(940, d, RATE, 0.1, function* (r, _side, n) {
    const x = yield* highpass(yield* lowpass(yield* noise(n, r), RATE, 4600, 1, true), RATE, 800, 1, true);
    for (let i = 0; i < n; i++) x[i] *= 0.5;
    for (let i = 0; i < 620; i++) {
      const hz = between(r, 900, 3400) * between(r, 0.7, 1.2);
      wrap(
        x,
        yield* struck(0.03, RATE, [{ hz, gain: 1, ring: 0.022 }], r, 0.25, 0.004),
        0.09 + 0.75 * r() ** 5,
        Math.floor(r() * n),
      );
    }
    return x;
  });
}
/** Three crickets that do not keep the same time. */
export function* cricketBed(): Making {
  const d = 11,
    singers = [
      { hz: 4150, every: 11 / 15, pan: 0.2, gain: 1 },
      { hz: 4520, every: 11 / 13, pan: 0.85, gain: 0.7 },
      { hz: 3890, every: 11 / 9, pan: 0.55, gain: 0.45 },
    ];
  return yield* bed(960, d, LOW_RATE, 0.05, function* (_r, side, n) {
    const x = new Float32Array(n),
      own = seeded(961);
    for (const s of singers)
      for (let at = own() * 0.3; at < d - 0.05; at += s.every) {
        if (own() < 0.12) continue;
        yield;
        for (let p = 0; p < 4; p++) {
          const y = wave(0.021, LOW_RATE),
            hz = s.hz * between(own, 0.995, 1.005);
          for (let i = 0; i < y.length; i++)
            y[i] = Math.sin((2 * Math.PI * hz * i) / LOW_RATE) * Math.sin((Math.PI * i) / y.length) ** 2;
          wrap(
            x,
            y,
            s.gain * (side ? s.pan : 1 - s.pan) * [0.5, 0.8, 1, 0.8][p],
            Math.floor((at + p * 0.034) * LOW_RATE),
          );
        }
      }
    return x;
  });
}
export function* fireBed(): Making {
  const d = 9.5,
    breath = drift(d, 13, [2, 5, 9]);
  return yield* bed(980, d, RATE, 0.1, function* (r, _side, n) {
    const x = yield* shape(yield* lowpass(yield* noise(n, r), RATE, 210, 2, true), RATE, (t) => 0.7 + 1.2 * breath(t));
    yield* highpass(x, RATE, 70, 1, true);
    yield* mix(
      x,
      yield* shape(
        yield* bandSweep(yield* noise(n, r), RATE, () => 700, 0.6, true),
        RATE,
        (t) => 0.06 + 0.14 * breath(t),
      ),
    );
    for (let i = 0; i < 120; i++) {
      const strong = r() ** 5,
        hz = between(r, 700, 2600);
      wrap(
        x,
        yield* bandSweep(yield* click(0.003 + 0.007 * strong, RATE, 400, 5000, r), RATE, () => hz, 1.6),
        0.15 + 2.2 * strong,
        Math.floor(r() * n),
      );
    }
    return x;
  });
}
/** A full room behind a door: many throats, no words. */
export function* crowdBed(): Making {
  const d = 13,
    vowels = [
      [480, 1150],
      [620, 1050],
      [380, 1750],
      [520, 1500],
      [420, 820],
    ];
  return yield* bed(1000, d, LOW_RATE, 0.1, function* (_r, side, n) {
    const out = new Float32Array(n);
    for (let who = 0; who < 9; who++) {
      const r = seeded(1010 + who),
        place = r(),
        base = who % 3 === 0 ? between(r, 170, 230) : between(r, 92, 140),
        x = wave(1.6, LOW_RATE),
        near = Math.sqrt(side ? place : 1 - place) * between(r, 0.5, 1);
      for (let at = r(); at < d;) {
        const words = 2 + Math.floor(r() * 5);
        let t = 0;
        x.fill(0);
        let phase = 0;
        for (let w = 0; w < words && t < 1.3; w++) {
          const len = between(r, 0.09, 0.2),
            [f1, f2] = vowels[Math.floor(r() * 5)],
            hz = base * between(r, 0.88, 1.18) * (1 - 0.05 * w),
            from = Math.round(t * LOW_RATE),
            m = Math.round(len * LOW_RATE),
            y = new Float32Array(m);
          for (let i = 0; i < m; i++) {
            phase += (hz * (1 - 0.12 * (i / m))) / LOW_RATE;
            y[i] = ((phase % 1) - 0.5) * Math.sin((Math.PI * i) / m);
          }
          const z = yield* bandSweep(y.slice(), LOW_RATE, () => f1, 4);
          yield* mix(z, yield* bandSweep(y, LOW_RATE, () => f2, 6), 0.45, 0, LOW_RATE);
          for (let i = 0; i < m && from + i < x.length; i++) x[from + i] += z[i];
          t += len * between(r, 0.9, 1.4);
        }
        wrap(out, x, near, Math.floor(at * LOW_RATE));
        at += t + between(r, 0.2, 1.5);
        yield;
      }
    }
    return yield* lowpass(yield* highpass(out, LOW_RATE, 150, 1, true), LOW_RATE, 1500, 1, true);
  });
}

function* rumble(seed: number, near: boolean): Making {
  const r = seeded(seed),
    d = near ? 5.5 : 6.5,
    n = Math.round(d * LOW_RATE),
    rolls = Array.from({ length: near ? 7 : 9 }, (_, i) => ({
      at: (near ? 0.05 : 0.3) + i * between(r, 0.25, 0.55),
      gain: between(r, 0.35, 1) * 0.86 ** i,
      long: between(r, 0.18, 0.5),
    }));
  const sides: Wave[] = [];
  for (const side of [0, 1]) {
    const own = seeded(seed + 5 + side),
      x = yield* shape(
        yield* sweep(yield* noise(n, own), LOW_RATE, (t) => (near ? 900 : 300) * Math.exp(-t / 1.1) + 95),
        LOW_RATE,
        (t) =>
          rolls.reduce(
            (s, b) => s + (t < b.at ? Math.exp((t - b.at) / 0.06) : Math.exp((b.at - t) / b.long)) * b.gain,
            0,
          ) *
          (1 - smooth(d * 0.6, d, t)) *
          2,
      );
    if (near) {
      yield* mix(
        x,
        yield* shape(
          yield* lowpass(yield* noise(Math.round(0.5 * LOW_RATE), own), LOW_RATE, 3200),
          LOW_RATE,
          (t) => Math.exp(-t / 0.05) + 0.5 * Math.exp(-Math.abs(t - 0.13) / 0.03),
        ),
        1.1,
        0.01 + side * 0.006,
        LOW_RATE,
      );
    }
    sides.push(
      yield* shape(
        yield* highpass(x, LOW_RATE, 32),
        LOW_RATE,
        (t) => Math.min(1, t / 0.004) * (1 - smooth(d - 0.1, d, t)),
      ),
    );
  }
  return { rate: LOW_RATE, channels: yield* level(sides, LOW_RATE, near ? 0.3 : 0.2) };
}
/** Close enough to look up. */
export const thunder = (take: number): Making => rumble(1100 + take * 10, true);
/** Behind the horizon. */
export const farThunder = (take: number): Making => rumble(1140 + take * 10, false);

/** A tone that follows a curve: the throat of a bird. */
function* call(
  seconds: number,
  hz: (t: number) => number,
  loud: (t: number) => number,
  over: readonly number[],
): Making<Wave> {
  const x = wave(seconds, RATE);
  let p = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    p += (2 * Math.PI * hz(t)) / RATE;
    const a = loud(t);
    for (let n = 0; n < over.length; n++) x[i] += a * over[n] * Math.sin(p * (n + 1));
    if ((i & PAUSE) === PAUSE) yield;
  }
  return x;
}
export function* gull(take: number): Making {
  const r = seeded(1200 + take),
    x = wave(2.6, RATE),
    calls = 3 + take;
  let at = 0.02;
  for (let i = 0; i < calls; i++) {
    const d = between(r, 0.26, 0.34) * (i ? 1 : 1.5),
      top = between(r, 1180, 1320) * (1 - 0.035 * i),
      wobble = between(r, 26, 34);
    yield* mix(
      x,
      yield* call(
        d,
        (t) =>
          top *
          (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, t / d) ** 0.55)) *
          (1 + 0.012 * Math.sin(t * 2 * Math.PI * wobble)),
        (t) => Math.sin(Math.PI * Math.min(1, t / d)) ** 0.7 * (0.85 + 0.15 * Math.sin(t * 6.28 * wobble)),
        [0.7, 0.8, 0.4, 0.16, 0.07],
      ),
      1 - i * 0.12,
      at,
    );
    at += d + between(r, 0.05, 0.12);
  }
  return yield* finish(yield* lowpass(x, RATE, 3600), RATE, 0.14);
}
export function* owl(take: number): Making {
  const x = wave(3.2, RATE),
    hz = take ? 372 : 398,
    hoot = (d: number, shake: number): Making<Wave> =>
      call(
        d,
        (t) => hz * (0.965 + 0.05 * Math.sin((Math.PI * t) / d)),
        (t) => Math.sin(Math.PI * (t / d) ** 0.7) * (1 - shake * (0.5 + 0.5 * Math.sin(t * 6.28 * 13))),
        [1, 0.12, 0.05],
      );
  yield* mix(x, yield* hoot(0.62, 0), 0.9, 0.02);
  yield* mix(x, yield* hoot(0.14, 0), 0.5, 1.35);
  yield* mix(x, yield* hoot(1.15, 0.45), 0.9, 1.75);
  return yield* finish(x, RATE, 0.12);
}
/** A small bird on a branch: a few quick figures. */
export function* songbird(take: number): Making {
  const r = seeded(1240 + take),
    x = wave(1.9, RATE);
  let at = 0.02;
  while (at < 1.5) {
    const d = between(r, 0.05, 0.13),
      a = between(r, 2500, 3900),
      b = a * between(r, 0.75, 1.3),
      again = 1 + Math.floor(r() * 3);
    for (let k = 0; k < again && at < 1.6; k++) {
      yield* mix(
        x,
        yield* call(
          d,
          (t) => a + (b - a) * (t / d),
          (t) => Math.sin((Math.PI * t) / d) ** 1.5,
          [1, 0.06],
        ),
        between(r, 0.5, 1),
        at,
      );
      at += d + 0.03;
    }
    at += between(r, 0.04, 0.16);
  }
  return yield* finish(x, RATE, 0.09);
}
