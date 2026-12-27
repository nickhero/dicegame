/** Echoes: what a clap leaves behind in a hall and in a small room. */
import { PAUSE, RATE, between, highpass, lowpass, mix, noise, seeded, shape, type Making, type Wave } from './dsp';

/** The same at another rate: as long as before, and as loud, since more points in a second would add up to more. */
function* atRate(x: Wave, rate: number): Making<Wave> {
  const out = new Float32Array(Math.round((x.length * rate) / RATE)),
    step = RATE / rate;
  for (let i = 0; i < out.length; i++) {
    const p = i * step,
      k = Math.floor(p),
      a = x[k] ?? 0;
    out[i] = step * (a + ((x[k + 1] ?? 0) - a) * (p - k));
    if ((i & PAUSE) === PAUSE) yield;
  }
  return out;
}
/** Deep, middle and high sound die at their own pace, as in a real room. */
function* echo(
  rate: number,
  seed: number,
  seconds: number,
  wait: number,
  rings: readonly [number, number, number],
  early: number,
): Making {
  const n = Math.round(seconds * RATE),
    fade =
      (ring: number) =>
      (t: number): number =>
        (t < wait ? 0 : Math.min(1, (t - wait) / 0.012) * Math.exp((-6.908 * (t - wait)) / ring)) *
        Math.min(1, (seconds - t) / 0.05);
  const channels: Wave[] = [];
  for (const side of [0, 1]) {
    const r = seeded(seed + side),
      low = yield* lowpass(yield* noise(n, r), RATE, 420),
      mid = yield* highpass(yield* lowpass(yield* noise(n, r), RATE, 2600), RATE, 420),
      high = yield* highpass(yield* lowpass(yield* noise(n, r), RATE, 6500), RATE, 2600);
    const x: Wave = yield* shape(low, RATE, fade(rings[0]));
    yield* mix(x, yield* shape(mid, RATE, fade(rings[1])), 0.8);
    yield* mix(x, yield* shape(high, RATE, fade(rings[2])), 0.5);
    for (let i = 0; i < 9; i++)
      x[Math.round((0.006 + wait * 0.4 + early * r()) * RATE)] += between(r, -1, 1) * 0.9 * 0.85 ** i;
    channels.push(yield* highpass(x, RATE, 150));
  }
  let power = 0;
  for (const c of channels) {
    for (const v of c) power += v * v;
    yield;
  }
  const g = 1 / Math.sqrt(power / 2);
  for (const c of channels) for (let i = 0; i < n; i++) c[i] *= g;
  if (rate !== RATE) for (const i of [0, 1]) channels[i] = yield* atRate(channels[i], rate);
  return { rate, channels };
}
export const hall = (rate = RATE): Making => echo(rate, 1300, 2.9, 0.022, [2.3, 2.5, 1.3], 0.07);
export const room = (rate = RATE): Making => echo(rate, 1320, 0.55, 0.004, [0.38, 0.42, 0.28], 0.025);
