import { rampCss, rampRgb, PLAYER_RAMPS } from '../../../world/core/ramps';
import { cue, h } from '../../kit';
import { drawCube } from '../../kit/cube';
import type { Brush } from '../../kit/paint';
import { setLetters, type Letter, type Lettering } from './letters';

/** Values of the picture before it gets colours: 0..7 are the steps of the gold ramp. */
const NONE = -1,
  LINE = 8,
  SHADOW = 9;
interface Plate extends Letter {
  ink: Int8Array;
  margin: number;
}

const smooth = (t: number) => 1 - (1 - t) ** 3;
/** Falls, hits the ground at 60 % of the time and hops twice. 1 = up in the air, 0 = down. */
const fall = (t: number): number =>
  t < 0.6
    ? 1 - (t / 0.6) ** 2
    : t < 0.84
      ? 0.1 * (1 - ((t - 0.72) / 0.12) ** 2)
      : t < 1
        ? 0.03 * (1 - ((t - 0.92) / 0.08) ** 2)
        : 0;

/** Turns a flat letter into a gold plate: bevel, bands of light, a side below it, outline and shadow. */
function forge(letter: Letter, k: number): Plate {
  const margin = 2 * k + 4,
    width = letter.width + margin * 2,
    height = letter.height + margin * 2 + k * 2,
    ink = new Int8Array(width * height).fill(NONE),
    depth = k * 2;
  const has = (x: number, y: number) =>
    x >= margin &&
    y >= margin &&
    x < margin + letter.width &&
    y < margin + letter.height &&
    !!letter.on[(y - margin) * letter.width + x - margin];
  const side = (x: number, y: number) => {
    for (let i = 1; i <= depth; i++) if (has(x, y - i)) return i;
    return 0;
  };
  const solid = (x: number, y: number) => has(x, y) || side(x, y) > 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      if (has(x, y)) {
        const v = (y - margin) / k,
          dither = (x + y) % 2 ? 0.6 : 0,
          row = v + dither;
        let step = row < 7 ? 6 : row < 13 ? 5 : row < 16 ? 4 : row < 18 ? 3 : row < 23 ? 4 : 5;
        for (let d = 1; d <= k; d++) {
          const lit = !has(x, y - d) || !has(x - d, y),
            dim = !has(x, y + d) || !has(x + d, y);
          if (lit) {
            step = d === 1 ? 7 : Math.min(7, step + 1);
            break;
          }
          if (dim) {
            step = d === 1 ? 2 : 3;
            break;
          }
        }
        ink[at] = step;
      } else {
        const s = side(x, y);
        if (s) ink[at] = s === 1 ? 1 : s === depth ? 0 : 1;
      }
    }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const at = y * width + x;
      if (ink[at] !== NONE) continue;
      let near = false;
      for (let j = -1; j <= 1 && !near; j++)
        for (let i = -1; i <= 1; i++)
          if (solid(x + i, y + j) || (k > 2 && solid(x + i * 2, y + j * 2) && !(i && j))) {
            near = true;
            break;
          }
      ink[at] = near ? LINE : solid(x, y - 4) || solid(x, y - 3) ? SHADOW : NONE;
    }
  return { ...letter, x: letter.x - margin, width, height, ink, margin };
}

const GOLD = Array.from({ length: 8 }, (_, i) => rampRgb('gold', i).map((v) => Math.round(v * 255)));
const RED = PLAYER_RAMPS[1];
/** How the die lies when it has come to rest; the sides you see are the crown of it all. */
const POSES = [
  [0.62, 0.72],
  [0.62, 0.72 + Math.PI / 2],
  [0.62, 0.72 + Math.PI],
  [0.62, 0.72 - Math.PI / 2],
] as const;

/** "DiceWars" in forged gold. The letters fall into place, a red die becomes the dot of the i, and now and then light runs over it. */
export class Logo {
  readonly el: HTMLElement;
  private readonly canvas = h('canvas', { class: 'menu-logo', 'aria-hidden': 'true' });
  private set: Lettering | null = null;
  private plates: Plate[] = [];
  private k = 0;
  private frame = 0;
  private born = 0;
  private sweep = -1;
  private roll: { from: number; to: number; start: number } | null = null;
  private pose = 0;
  private sky = 0;
  private landed = 0;
  private ready = false;

  constructor(private readonly calm: () => boolean) {
    this.el = h('h1', { class: 'menu-title', 'aria-label': 'DiceWars' }, this.canvas);
    this.canvas.addEventListener('pointerdown', () => this.throwDie());
  }

  /** `k` = pixels of the interface per pixel of the letters. */
  async resize(k: number): Promise<void> {
    if (k === this.k) return;
    this.k = k;
    await document.fonts?.load(`${43 * k}px "Jacquard 24"`, 'DiceWars');
    if (this.k !== k) return;
    this.set = setLetters('DiceWars', k);
    if (!this.set) return;
    this.plates = this.set.letters.map((l) => forge(l, k));
    this.sky = 9 * k;
    const m = this.plates[0].margin;
    this.canvas.width = this.set.width + m * 2 + k * 2;
    this.canvas.height = this.set.height + m * 2 + this.sky;
    this.canvas.style.width = `calc(var(--px) * ${this.canvas.width})`;
    this.canvas.style.height = `calc(var(--px) * ${this.canvas.height})`;
    this.canvas.style.margin = `calc(var(--px) * ${-5 * k}) 0 calc(var(--px) * ${-5 * k}) calc(var(--px) * ${-m})`;
    this.ready = true;
    this.draw(performance.now());
  }
  start(): void {
    this.born = performance.now();
    this.landed = 0;
    this.loop();
  }
  stop(): void {
    cancelAnimationFrame(this.frame);
  }

  private throwDie(): void {
    if (this.calm() || this.roll || !this.ready) return;
    const to = (this.pose + 1) % POSES.length;
    this.roll = { from: this.pose, to, start: performance.now() };
    cue('dice.throw');
  }

  private readonly loop = (): void => {
    this.frame = requestAnimationFrame(this.loop);
    if (!this.ready) {
      this.born = performance.now();
      return;
    }
    const now = performance.now(),
      age = (now - this.born) / 1000,
      calm = this.calm();
    if (calm) {
      if (this.landed !== 9) {
        this.landed = 9;
        this.draw(now);
      }
      return;
    }
    const beat = age - 2.4,
      phase = beat < 0 ? -1 : beat % 6;
    this.sweep = phase >= 0 && phase < 0.9 ? phase / 0.9 : -1;
    if (age < 2.2 || this.sweep >= 0 || this.roll || this.stale) this.draw(now);
  };
  /** One more picture after the last movement, so nothing is left standing in the air. */
  private stale = true;

  /** What falls comes out of thin air: its pixels thicken over the empty rows above the letters. */
  private thin(x: number, y: number): boolean {
    const { k } = this,
      row = Math.floor(y / k);
    return row < 8 && [1, 5, 7, 3][(Math.floor(x / k) % 2) + (row % 2) * 2] > row;
  }

  private draw(now: number): void {
    const g = this.canvas.getContext('2d');
    if (!g || !this.set) return;
    const { k } = this,
      w = this.canvas.width,
      hgt = this.canvas.height,
      image = g.createImageData(w, hgt),
      px = image.data,
      age = this.calm() ? 99 : (now - this.born) / 1000,
      m = this.plates[0].margin;
    const dieAt = 0.95,
      dieT = (age - dieAt) / 0.75,
      pressed = dieT > 0.6 && dieT < 0.78 ? k : 0;
    this.stale = age < 2.3 || this.sweep >= 0 || !!this.roll;
    const band = this.sweep * (w + hgt) * 1.15 - hgt * 0.2,
      put = (i: number, r: number, gr: number, b: number, a: number) => {
        px[i] = r;
        px[i + 1] = gr;
        px[i + 2] = b;
        px[i + 3] = a;
      };
    this.plates.forEach((p, n) => {
      const t = (age - 0.12 - n * 0.075) / 0.6;
      if (t <= 0) return;
      const drop = Math.round(fall(Math.min(1, t)) * -(hgt + 10)) + (n === 1 ? pressed : 0),
        ox = p.x + m + k,
        oy = this.sky + drop;
      if (t > 0.6 && this.landed <= n) {
        this.landed = n + 1;
        cue('dice.settle');
      }
      for (let y = 0; y < p.height; y++) {
        const ty = y + oy;
        if (ty < 0 || ty >= hgt) continue;
        for (let x = 0; x < p.width; x++) {
          const v = p.ink[y * p.width + x],
            tx = x + ox;
          if (v === NONE || tx < 0 || tx >= w || (t < 1 && this.thin(tx, ty))) continue;
          const i = (ty * w + tx) * 4;
          if (v === SHADOW) {
            if (!px[i + 3]) put(i, 7, 7, 15, 115);
            continue;
          }
          if (v === LINE) {
            if (px[i + 3] < 255) put(i, 14, 9, 28, 255);
            continue;
          }
          const glare =
              this.sweep < 0
                ? 0
                : Math.abs(tx + ty * 0.7 - band) < 4 * k
                  ? 2
                  : Math.abs(tx + ty * 0.7 - band) < 7 * k
                    ? 1
                    : 0,
            c = GOLD[v < 2 ? v : Math.min(7, v + glare)];
          put(i, c[0], c[1], c[2], 255);
        }
      }
    });
    g.putImageData(image, 0, 0);
    if (dieT <= 0) return;
    const size = 13 * k,
      brush: Brush = {
        w,
        h: hgt,
        px: (x, y, c) => {
          if (dieT < 1 && this.thin(x, y)) return;
          g.fillStyle = c;
          g.fillRect(x, y, 1, 1);
        },
        rect: () => {},
        art: () => {},
      };
    let [tilt, turn] = POSES[this.pose] as readonly [number, number],
      lift = 0;
    if (dieT < 1) {
      const t = smooth(Math.min(1, dieT));
      lift = fall(Math.max(0, dieT)) * (hgt + size);
      tilt += (1 - t) * 7;
      turn += (1 - t) * 5;
      if (dieT > 0.6 && this.landed < 10) {
        this.landed = 10;
        cue('dice.hit');
      }
    } else if (this.roll) {
      const t = Math.min(1, (now - this.roll.start) / 700),
        e = smooth(t),
        to = POSES[this.roll.to];
      lift = Math.sin(Math.min(1, t * 1.25) * Math.PI) * 5 * k;
      tilt = to[0] + (1 - e) * Math.PI * 2;
      turn = to[1] - (1 - e) * Math.PI * 2.5;
      if (t === 1) {
        this.pose = this.roll.to;
        this.roll = null;
        cue('dice.settle');
      }
    }
    drawCube(brush, {
      size,
      edge: 4.1 * k,
      tilt,
      turn,
      ramp: RED,
      pip: rampCss('bone', 7),
      line: rampCss('ink', 0),
      x: Math.round(this.set.dot.x + m + k - size / 2),
      y: Math.round(this.sky + this.set.dot.y + m - size * 0.86 - Math.max(0, lift)) + pressed,
    });
  }
}
