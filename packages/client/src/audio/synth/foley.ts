/** Things of wood, stone, steel, cloth and paper. */
import {
  RATE,
  bandSweep,
  between,
  click,
  finish,
  highpass,
  lowpass,
  mix,
  noise,
  seeded,
  shape,
  smooth,
  struck,
  wave,
  type Making,
  type Mode,
  type Rand,
  type Wave,
} from './dsp';

const modes = (base: number, ratios: readonly number[], ring: number, fall: number, r: Rand): Mode[] =>
  ratios.map((q, i) => ({
    hz: base * q * between(r, 0.985, 1.015),
    gain: fall ** i * between(r, 0.75, 1.15),
    ring: ring / (1 + i * 0.45),
  }));
const BAR = [1, 2.57, 4.2, 5.4, 7.1],
  BLOCK = [1, 1.62, 2.43, 3.36, 4.4, 5.7];

/** A finger on a small wooden button. */
export function* tick(take: number): Making {
  const r = seeded(500 + take),
    x = yield* struck(0.09, RATE, modes(between(r, 950, 1150), BAR, 0.045, 0.45, r), r);
  yield* mix(x, yield* click(0.004, RATE, 600, 3500, r), 0.4);
  return yield* finish(x, RATE, 0.12);
}
/** A knuckle on a table. */
export function* knock(take: number): Making {
  const r = seeded(520 + take),
    x = yield* struck(
      0.22,
      RATE,
      [...modes(between(r, 370, 430), BAR, 0.1, 0.5, r), { hz: 168, gain: 0.7, ring: 0.09 }],
      r,
    );
  yield* mix(x, yield* click(0.007, RATE, 250, 2400, r), 0.5);
  return yield* finish(x, RATE, 0.18);
}
/** A bolt sliding into its place. */
export function* latch(take: number): Making {
  const r = seeded(540 + take),
    x = yield* struck(0.24, RATE, modes(620, BLOCK, 0.05, 0.6, r), r);
  yield* mix(x, yield* struck(0.12, RATE, modes(880, BAR, 0.06, 0.5, r), r), 0.9, 0.055);
  yield* mix(x, yield* bandSweep(yield* click(0.05, RATE, 400, 3000, r), RATE, () => 1500, 1), 0.4, 0.01);
  return yield* finish(x, RATE, 0.15);
}

/** A carved die, half stone and half wood, on trodden ground. Hard hits are brighter, soft ones dull. */
export function* die(take: number, hard: boolean): Making {
  const r = seeded(560 + take * 3 + (hard ? 50 : 0)),
    x = yield* struck(0.3, RATE, modes(between(r, 520, 700), BLOCK, hard ? 0.09 : 0.055, hard ? 0.88 : 0.62, r), r);
  yield* mix(
    x,
    yield* struck(
      0.28,
      RATE,
      [
        { hz: between(r, 108, 126), gain: 1, ring: hard ? 0.2 : 0.11 },
        { hz: 205, gain: 0.4, ring: 0.08 },
      ],
      r,
      0.35,
      0.014,
    ),
    hard ? 0.75 : 0.4,
  );
  yield* mix(x, yield* click(hard ? 0.009 : 0.006, RATE, 500, hard ? 7000 : 3200, r), hard ? 2 : 0.8);
  if (hard) yield* mix(x, yield* bandSweep(yield* click(0.07, RATE, 200, 2600, r), RATE, () => 900, 0.7), 0.35, 0.006);
  return yield* finish(x, RATE, hard ? 0.27 : 0.17);
}
/** Dice shaken in two hands. */
export function* rattle(take: number): Making {
  const r = seeded(600 + take),
    x = wave(0.62, RATE);
  for (let at = 0.01; at < 0.46; at += between(r, 0.022, 0.06))
    yield* mix(
      x,
      yield* struck(0.12, RATE, modes(between(r, 620, 980), BLOCK, 0.045, 0.6, r), r),
      between(r, 0.3, 1) * smooth(0, 0.12, at) * (1 - smooth(0.3, 0.5, at) * 0.6),
      at,
    );
  return yield* finish(yield* lowpass(x, RATE, 3800), RATE, 0.17);
}
/** A die bursting: a crack, a deep blow, then splinters raining down. */
export function* shatter(take: number): Making {
  const r = seeded(620 + take),
    x = yield* struck(
      1.5,
      RATE,
      [
        { hz: 78, gain: 0.8, ring: 0.36 },
        { hz: 131, gain: 0.5, ring: 0.22 },
      ],
      r,
      0.6,
      0.03,
    );
  yield* mix(x, yield* click(0.02, RATE, 250, 4800, r), 1.6);
  yield* mix(x, yield* struck(0.3, RATE, modes(410, BLOCK, 0.12, 0.8, r), r), 0.8);
  for (let i = 0; i < 64; i++) {
    const at = 0.012 + 1.05 * r() ** 2.6;
    yield* mix(
      x,
      yield* struck(0.12, RATE, modes(between(r, 800, 3400), [1, 1.71, 2.6], between(r, 0.02, 0.07), 0.6, r), r),
      between(r, 0.2, 0.8) * Math.exp(-at / 0.55),
      at,
    );
  }
  yield* mix(
    x,
    yield* shape(
      yield* bandSweep(yield* noise(Math.round(0.9 * RATE), r), RATE, (t) => 1500 - 900 * t, 0.8),
      RATE,
      (t) => Math.exp(-t / 0.16),
    ),
    0.6,
  );
  return yield* finish(x, RATE, 0.32);
}
/** Blade against blade, over a thud of shields. */
export function* steel(take: number): Making {
  const r = seeded(640 + take),
    blade = (base: number): Mode[] =>
      [1, 1.58, 2.24, 2.92, 3.76, 4.9, 6.1, 7.7].map((q, i) => ({
        hz: base * q * between(r, 0.98, 1.02),
        gain: [0.7, 0.75, 0.75, 0.65, 0.5, 0.36, 0.22, 0.12][i],
        ring: between(r, 0.5, 0.9) / (1 + i * 0.28),
      }));
  const x = yield* struck(1.1, RATE, blade(between(r, 540, 620)), r);
  yield* mix(x, yield* struck(0.9, RATE, blade(between(r, 700, 790)), r), 0.7, 0.012);
  yield* mix(x, yield* click(0.012, RATE, 500, 6000, r), 1.3);
  yield* mix(
    x,
    yield* struck(
      0.4,
      RATE,
      [
        { hz: 118, gain: 1.2, ring: 0.16 },
        { hz: 190, gain: 0.8, ring: 0.12 },
      ],
      r,
      0.4,
      0.02,
    ),
    1,
  );
  yield* mix(
    x,
    yield* shape(
      yield* bandSweep(yield* noise(Math.round(0.3 * RATE), r), RATE, (t) => 1600 + 2600 * t, 2.2),
      RATE,
      (t) => Math.exp(-t / 0.07),
    ),
    0.5,
  );
  return yield* finish(yield* lowpass(x, RATE, 9000), RATE, 0.28);
}
/** Something heavy comes down. */
export function* thud(take: number): Making {
  const r = seeded(660 + take),
    x = yield* struck(
      0.7,
      RATE,
      [
        { hz: between(r, 62, 70), gain: 1, ring: 0.42 },
        { hz: 112, gain: 0.55, ring: 0.24 },
        { hz: 186, gain: 0.25, ring: 0.12 },
      ],
      r,
      0.6,
      0.025,
    );
  yield* mix(x, yield* click(0.03, RATE, 90, 1000, r), 0.8);
  return yield* finish(x, RATE, 0.28);
}
/** Wood or a rope giving way. */
export function* snap(take: number): Making {
  const r = seeded(680 + take),
    x = yield* struck(0.6, RATE, modes(310, BAR, 0.14, 0.75, r), r);
  yield* mix(x, yield* click(0.012, RATE, 300, 5000, r), 1.4);
  for (let i = 0; i < 11; i++)
    yield* mix(
      x,
      yield* struck(0.1, RATE, modes(between(r, 500, 1700), BAR, 0.035, 0.5, r), r),
      between(r, 0.15, 0.6),
      0.03 + 0.3 * r() ** 1.6,
    );
  return yield* finish(x, RATE, 0.24);
}
/** Air pushed aside. */
export function* whoosh(take: number): Making {
  const r = seeded(700 + take),
    d = 0.5,
    x = yield* bandSweep(
      yield* noise(Math.round(d * RATE), r),
      RATE,
      (t) => 260 + 1150 * Math.sin(Math.PI * Math.min(1, t / d)) ** 2,
      1.1,
    );
  return yield* finish(yield* shape(x, RATE, (t) => Math.sin(Math.PI * (t / d) ** 0.8) ** 2), RATE, 0.16);
}
/** A banner filling with wind: three beats of cloth. */
export function* cloth(take: number): Making {
  const r = seeded(720 + take),
    d = 0.8,
    beats = [0.05, 0.2 + 0.04 * r(), 0.38 + 0.06 * r()],
    x = yield* lowpass(yield* highpass(yield* noise(Math.round(d * RATE), r), RATE, 130), RATE, 1100, 2);
  return yield* finish(
    yield* shape(x, RATE, (t) =>
      beats.reduce((s, b, i) => s + (t < b ? Math.exp((t - b) / 0.02) : Math.exp((b - t) / 0.07)) * (1 - 0.22 * i), 0),
    ),
    RATE,
    0.18,
  );
}
/** Parchment unrolled or put away. */
export function* paper(take: number): Making {
  const r = seeded(740 + take),
    d = 0.26,
    x = wave(d, RATE);
  for (let i = 0; i < 34; i++) {
    const at = d * 0.8 * r(),
      hz = between(r, 1300, 3600);
    yield* mix(
      x,
      yield* bandSweep(yield* click(0.006, RATE, 600, 5200, r), RATE, () => hz, 1.4),
      between(r, 0.2, 1) * Math.sin(Math.PI * Math.min(1, at / (d * 0.8))),
      at,
    );
  }
  return yield* finish(x, RATE, 0.1);
}
/** A stroke of the pen. */
export function* quill(take: number): Making {
  const r = seeded(760 + take),
    d = 0.06,
    x = yield* bandSweep(yield* noise(Math.round(d * RATE), r), RATE, (t) => 2300 + 9000 * t, 1.2);
  return yield* finish(
    yield* shape(x, RATE, (t) => Math.sin((Math.PI * t) / d) * (0.6 + 0.4 * Math.sin(t * 900))),
    RATE,
    0.06,
  );
}
/** Land coming out of the sea: a deep grinding with gravel and running water. */
export function* rise(take: number): Making {
  const r = seeded(780 + take),
    d = 3.4,
    n = Math.round(d * RATE),
    hump = (t: number): number => smooth(0, 0.7, t) * (1 - smooth(1.6, d, t)),
    x: Wave = yield* shape(
      yield* lowpass(yield* noise(n, r), RATE, 130, 2),
      RATE,
      (t) => 5 * hump(t) * (0.8 + 0.2 * Math.sin(t * 31) * Math.sin(t * 7)),
    );
  yield* mix(
    x,
    yield* shape(
      yield* bandSweep(yield* noise(n, r), RATE, (t) => 500 + 380 * t, 0.6),
      RATE,
      (t) => 0.55 * smooth(0.3, 1.4, t) * (1 - smooth(1.8, d, t)),
    ),
  );
  for (let i = 0; i < 90; i++) {
    const at = between(r, 0.1, 2.5);
    yield* mix(
      x,
      yield* struck(0.1, RATE, modes(between(r, 260, 900), BLOCK, 0.04, 0.5, r), r),
      between(r, 0.05, 0.3) * hump(at),
      at,
    );
  }
  return yield* finish(x, RATE, 0.22);
}
/** Blocks set on one another. */
export function* masonry(take: number): Making {
  const r = seeded(800 + take),
    x = wave(0.95, RATE);
  for (const [i, at] of [0, 0.15, 0.3, 0.47].entries()) {
    yield* mix(
      x,
      yield* struck(
        0.4,
        RATE,
        [...modes(between(r, 330, 450), BLOCK, 0.08, 0.6, r), { hz: 96, gain: 1.2, ring: 0.18 }],
        r,
        0.2,
        0.012,
      ),
      0.6 + 0.16 * i,
      at,
    );
    yield* mix(x, yield* click(0.018, RATE, 250, 2800, r), 0.6, at);
  }
  return yield* finish(x, RATE, 0.24);
}
/** Sparks jumping: many small cracks that come faster and faster. */
export function* sparks(take: number): Making {
  const r = seeded(820 + take),
    x = wave(0.95, RATE);
  for (let i = 0; i < 46; i++) {
    const p = r(),
      at = 0.62 * (1 - (1 - p) ** 1.9);
    yield* mix(
      x,
      yield* bandSweep(yield* click(0.004, RATE, 700, 6000, r), RATE, () => 1500 + 2200 * p, 2),
      0.15 + 0.8 * p * r(),
      at,
    );
  }
  yield* mix(
    x,
    yield* shape(
      yield* bandSweep(yield* noise(Math.round(0.75 * RATE), r), RATE, (t) => 400 + 3000 * t * t, 3),
      RATE,
      (t) => smooth(0, 0.6, t) * (1 - smooth(0.62, 0.75, t)),
    ),
    0.9,
  );
  return yield* finish(x, RATE, 0.17);
}
/** Mugs meeting. */
export function* clink(take: number): Making {
  const r = seeded(840 + take),
    hit = (): Making<Wave> => struck(0.5, RATE, modes(between(r, 1150, 1500), [1, 1.53, 2.31, 3.2], 0.22, 0.55, r), r),
    x = yield* hit();
  yield* mix(x, yield* hit(), 0.6, between(r, 0.04, 0.09));
  yield* mix(x, yield* struck(0.2, RATE, [{ hz: 280, gain: 0.7, ring: 0.09 }], r));
  return yield* finish(x, RATE, 0.12);
}
/** A ship's timber under load: it sticks and slips. */
export function* creak(take: number): Making {
  const r = seeded(860 + take),
    x = wave(1.3, RATE);
  for (let at = 0.05; at < 1.05;) {
    const p = at / 1.05;
    yield* mix(
      x,
      yield* struck(0.06, RATE, modes(between(r, 290, 310) * (1 + 0.25 * Math.sin(p * 3)), BAR, 0.03, 0.6, r), r),
      Math.sin(Math.PI * p) * between(r, 0.5, 1),
      at,
    );
    at += (1 / (24 + 46 * Math.sin(Math.PI * p * 0.8))) * between(r, 0.85, 1.2);
  }
  return yield* finish(yield* lowpass(x, RATE, 1500), RATE, 0.1);
}
