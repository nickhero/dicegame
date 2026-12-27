import type { MoodName } from '../../../world/contract';
import { during, tune, type Part, type Section, type Theme } from '../theme';

/** The tunes of a match. They are written in steps, so every time of day tells them in its own key. */
const TUNES = {
  realm:
    '1:3 2:1 3:2 5:2 | 4:5 3:1 2:2 | 3:3 1:1 7,:2 1:2 | 2:6 5,:2 | 1:3 2:1 3:2 5:2 | 6:5 5:1 4:2 | 3:3 2:1 1:2 7,:2 | 1:8',
  road: "5:2 6:1 5:1 4:2 3:2 | 4:3 5:1 3:2 1:2 | 2:3 3:1 4:2 5:2 | 5:4 1':2 7:2 | 1':3 7:1 6:2 5:2 | 4:3 3:1 4:2 5:2 | 3:4 2:2 1:2 | 1:6 -:2",
  /** Realm and road for the bright keys, where the seventh step would rub. */
  brightRealm:
    '1:3 2:1 3:2 5:2 | 4:5 3:1 2:2 | 3:3 1:1 6,:2 1:2 | 2:6 5,:2 | 1:3 2:1 3:2 5:2 | 6:5 5:1 4:2 | 3:3 2:1 1:2 7,:2 | 1:8',
  brightRoad:
    "5:2 6:1 5:1 4:2 3:2 | 4:3 5:1 6:2 4:2 | 2:3 3:1 4:2 5:2 | 5:4 7:2 6:2 | 1':3 7:1 6:2 5:2 | 4:3 3:1 4:2 5:2 | 3:4 2:2 1:2 | 1:6 -:2",
  watch: "5:4 3:4 | 4:2 2:2 -:4 | 3:4 1:4 | 2:8 | 5:4 1':4 | 7:3 6:1 5:4 | 4:2 3:2 2:4 | 1:6 -:2",
  far: "3:2 5:2 1':3 7:1 | 7:3 5:1 4:4 | 4:2 6:2 1':3 7:1 | 6:1 5:5 3:2 | 3:2 5:2 1':3 2':1 | 2':3 1':1 7:4 | 6:2 1':2 7:2 5:2 | 5:6 -:2",
  lull: '1:6 2:2 | 3:4 5:4 | 4:8 | 4:2 3:2 2:4 | 3:6 1:2 | 7,:4 1:4 | 2:8 | -:8',
  waking: "1:3 2:1 3:2 5:2 | 4:6 3:2 | 3:3 2:1 1:2 5,:2 | 2:8 | 1:3 2:1 3:2 5:2 | 6:3 7:1 1':4 | 7:3 5:1 4:2 2:2 | 3:8",
  strike:
    "1:2 1:1 2:1 3:4 | 2:2 2:1 3:1 4:4 | 5:3 4:1 3:2 2:2 | 1:8 | 5:2 5:1 6:1 1':4 | 7:3 6:1 5:2 4:2 | 3:2 4:2 2:4 | 1:8",
  call: '-:8 | -:8 | 1:3 2:1 3:2 5:2 | 4:8 | -:8 | -:8 | -:8 | -:8',
};
const told = (name: keyof typeof TUNES, chords: string, under?: string): Section => ({
  chords,
  tunes: { lead: TUNES[name], ...(under ? { under } : {}) },
});
/** Ways of the music for a while without a tune: only the place itself and a few notes. */
const open = (chords: string): Section => ({ chords, tunes: { lead: TUNES.call } });

const slowly = (slow: boolean, a: string, b: readonly string[]): string | readonly string[] => (slow ? a : b);
/** What grows with the tension of a match: a low pulse first, then drums, voices, and in the end a tone that does not fit. */
const danger = (sour: string, slow = false): Part[] => [
  {
    play: 'figure',
    figure: slowly(slow, '0:2 0:2 2:2 1:2', ['0:1 0 2 0 0 2 1 0', '0:1 0 0 2 0 0 1 2', '0:1 0 2:2 0:1 0 1:2']),
    by: 'cello',
    from: 38,
    gain: 0.7,
    tense: [0.25, 0.75],
  },
  {
    play: 'beat',
    on: 'war',
    pattern: slowly(slow, 'X.......|X.....x.', [
      'X.....x.|X.......',
      'X..x....|X.....x.',
      'X.......|..x...x.',
      'X..x..x.|X.......',
    ]),
    fill: slow ? 'X...x.x.' : 'X..x.xxx',
    gain: 0.85,
    tense: [0.3, 0.75],
  },
  {
    play: 'beat',
    on: 'dum',
    pattern: slowly(slow, '......x...x.....|........x.......', [
      'x..ox..ox..ox.ox|x..ox..ox.......',
      'x..o..x.x..o..xx|x..o..x.x.......',
      '....x..ox..o....|x..ox..ox..ox.xx',
    ]),
    gain: 0.6,
    tense: [0.5, 0.85],
  },
  {
    play: 'beat',
    on: 'tak',
    pattern: ['..x...xx', '..x..x.x|..x.....'],
    gain: 0.6,
    tense: [0.6, 0.95],
    chance: slow ? 0.3 : 0.75,
  },
  {
    play: 'figure',
    figure: ['0:1 2 3 2 0 2 3 2', '3:1 2 0 2 3 2 1 2 | 3:1 2 0 2 3:2 -:2'],
    by: 'dulcimer',
    from: 57,
    gain: 0.42,
    tense: [0.5, 0.9],
    chance: slow ? 0 : 0.7,
  },
  ...dread(sour, true),
];
/** The same for passages that breathe: no drums, only what lies underneath. */
const dread = (sour: string, below = false): Part[] => [
  ...(below
    ? []
    : ([
        {
          play: 'figure',
          figure: ['0:3 0:1 2:4 | 0:3 0:1 1:4', '0:6 0:2 | 2:6 1:2'],
          by: 'cello',
          from: 38,
          gain: 0.7,
          tense: [0.25, 0.7],
        },
        { play: 'beat', on: 'war', pattern: 'x.......|........', gain: 0.8, tense: [0.35, 0.8] },
      ] as const)),
  { play: 'beat', on: 'heart', pattern: 'x.o.....', gain: 0.8, tense: [0.55, 0.95] },
  { play: 'chord', by: 'choir', low: 43, high: 58, voices: 2, gain: 0.8, tense: [0.45, 0.9] },
  { play: 'steps', steps: `${sour}:8 | ${sour}:8 | -:8 | -:8`, by: 'strings', gain: 0.8, tense: [0.65, 1] },
];

const DAY: Theme = {
  name: 'day',
  key: { root: 62, mode: 'dorian' },
  tempo: 92,
  beat: 2,
  bar: 8,
  swing: 0.06,
  level: 1.5,
  sections: {
    open: open('1 | 7/1 | 1 | 4/1 | 1 | 7/1 | 5 | 1'),
    realm: told(
      'realm',
      '1 | 4 | 3 | 5 | 1 | 4 | 7 | 1',
      '5,:8 | 6,:4 1:4 | 7,:4 5,:4 | 7,:4 5,:4 | 1:4 3:4 | 1:4 6,:4 | 7,:4 4,:4 | 5,:4 3,:4',
    ),
    road: told(
      'road',
      '1 | 4 | 7 | 3 | 4 | 7 | 1 5 | 1',
      '3:4 1:4 | 1:4 6,:4 | 7,:4 2:4 | 3:4 5:4 | 4:4 2:4 | 2:4 7,:4 | 1:4 7,:4 | 5,:6 -:2',
    ),
    far: told(
      'far',
      '3 | 7 | 4 | 1 | 3 | 7 | 4 5 | 5',
      '5,:4 1:4 | 7,:4 2:4 | 1:4 6,:4 | 1:8 | 1:4 3:4 | 2:4 4:4 | 4:4 2:4 | 7,:4 5,:4',
    ),
    watch: told('watch', '1 | 7 | 4 | 5 | 1 | 3 | 7 | 1'),
    vamp: {
      chords: '1 | 1 | 7 | 1 | 1 | 3 | 7 | 1',
      tunes: {
        lead: '1:1 1 5 4 3 4 2 7, | 1:3 5,:1 7,:2 1:2 | 2:1 2 4 3 2 3 7,:2 | 1:4 -:4 | 1:1 1 5 4 3 4 2 7, | 3:3 1:1 3:2 5:2 | 4:1 3 2 3 7,:2 2:2 | 1:4 -:4',
      },
    },
  },
  beds: {
    air: [
      {
        play: 'figure',
        figure: ['0:3 2:1 4:4 | -:8', '0:2 2 4 5 | -:8'],
        by: 'harp',
        from: 50,
        ring: true,
        gain: 0.65,
      },
    ],
    walk: [
      {
        play: 'figure',
        figure: ['0:1 3 2 4 1 3 2 3', '0:1 2 3 4 3 2 3 1', '0:1 3 4 3 2 3 4 3'],
        by: 'lute',
        from: 50,
        gain: 0.6,
        ring: true,
      },
      { play: 'bass', figure: '0:3 0:1 2:2 3:2 | 0:4 2:4', by: 'theorbo', from: 33, gain: 0.8 },
    ],
    harp: [
      {
        play: 'figure',
        figure: ['0:1 2 3 4 5 4 3 2', '0:2 2:1 3 4:2 3:1 2'],
        by: 'harp',
        from: 50,
        ring: true,
        gain: 0.6,
      },
      { play: 'bass', figure: '0:4 0:2 2:2', by: 'theorbo', from: 33, gain: 0.75 },
    ],
    step: [
      { play: 'beat', on: 'dum', pattern: ['x..o..x.', 'x...o.x.'], fill: 'x..ox.xo', gain: 0.62 },
      { play: 'beat', on: 'tak', pattern: ['..x...x.', '..x..ox.'], gain: 0.5 },
      { play: 'beat', on: 'shaker', pattern: 'o.o.o.o.', gain: 0.55, chance: 0.6 },
    ],
    warm: [{ play: 'chord', by: 'strings', low: 52, high: 69, voices: 3, gain: 0.6 }],
    breath: [{ play: 'chord', by: 'strings', low: 50, high: 64, voices: 2, gain: 0.4 }],
    danger: danger('b6'),
    dread: dread('b6'),
  },
  form: [
    { rest: true, section: 'open', beds: ['air', 'dread'], tunes: [tune('lead', 'horn', { gain: 0.55 })] },
    { section: 'realm', beds: ['walk', 'danger'], tunes: [tune('lead', 'whistle', { octave: 1, grace: 0.3 })] },
    { section: 'road', beds: ['walk', 'step', 'danger'], tunes: [tune('lead', 'dulcimer', { octave: 1, gain: 0.9 })] },
    {
      section: 'realm',
      beds: ['harp', 'step', 'warm', 'danger'],
      tunes: [tune('lead', 'lute', { gain: 1.1 }), tune('under', 'cello', { gain: 0.7 })],
    },
    {
      section: 'far',
      beds: ['harp', 'warm', 'danger'],
      tunes: [tune('lead', ['horn', 'strings'], { gain: 1 }), tune('under', 'cello', { gain: 0.7 })],
    },
    { section: 'watch', beds: ['air', 'dread'], tunes: [tune('lead', ['lute', 'whistle'], { octave: 0, gain: 0.9 })] },
    { section: 'vamp', beds: ['walk', 'step', 'danger'], tunes: [tune('lead', 'cello', { octave: -1, gain: 0.6 })] },
    {
      section: 'road',
      beds: ['walk', 'step', 'warm', 'danger'],
      tunes: [tune('lead', 'whistle', { octave: 1, gain: 0.9, grace: 0.35 }), tune('under', 'horn', { gain: 0.5 })],
    },
    { rest: true, section: 'open', beds: ['air', 'dread'] },
    {
      section: 'far',
      beds: ['walk', 'warm', 'danger'],
      tunes: [tune('lead', ['dulcimer', 'whistle']), tune('under', 'cello', { gain: 0.6 })],
    },
    { section: 'watch', beds: ['harp', 'dread'], tunes: [tune('lead', ['cello', 'horn'], { octave: 0, gain: 0.8 })] },
    {
      rest: true,
      section: 'open',
      beds: ['breath', 'dread'],
      tunes: [tune('lead', 'whistle', { octave: 1, gain: 0.5 })],
    },
  ],
  again: 1,
};

/** Shared with the opening: there the players of the next passage come in after four bars. */
const SUNLIT = {
  air: [
    { play: 'figure', figure: ['0:3 2:1 4:4 | -:8', '0:2 2 4 5 | -:8'], by: 'harp', from: 43, ring: true, gain: 0.65 },
  ],
  harp: [
    {
      play: 'figure',
      figure: ['0:1 2 3 4 5 4 3 2', '0:1 2 4 3 5 4 3 2'],
      by: 'harp',
      from: 47,
      ring: true,
      gain: 0.62,
    },
    { play: 'bass', figure: '0:6 2:2', by: 'theorbo', from: 31, gain: 0.8 },
  ],
  lute: [
    {
      play: 'figure',
      figure: ['0:2 2:1 3 4:2 3:2', '0:1 2 3 2 4 2 3 2'],
      by: 'lute',
      from: 48,
      ring: true,
      gain: 0.55,
    },
    { play: 'bass', figure: '0:4 2:4', by: 'theorbo', from: 31, gain: 0.75 },
  ],
  warm: [
    { play: 'chord', by: 'strings', low: 50, high: 67, voices: 3, gain: 0.7 },
    { play: 'bass', figure: '0:8', by: 'cello', from: 38, gain: 0.55 },
  ],
  pulse: [
    { play: 'beat', on: 'dum', pattern: 'x.....o.', gain: 0.5 },
    { play: 'beat', on: 'shaker', pattern: '..o...o.', gain: 0.6 },
  ],
} satisfies Record<string, Part[]>;

const GOLDEN: Theme = {
  name: 'golden',
  key: { root: 67, mode: 'ionian' },
  tempo: 80,
  beat: 2,
  bar: 8,
  level: 1,
  sections: {
    open: open('1 | 5/1 | 1 | 4/1 | 6 | 4 | 5s | 5'),
    realm: told(
      'brightRealm',
      '1 | 4 | 6 | 5 | 1/3 | 4 | 5 | 1',
      '3,:8 | 4,:4 6,:4 | 5,:4 3,:4 | 5,:4 7,:4 | 5,:8 | 6,:4 1:4 | 7,:4 5,:4 | 5,:8',
    ),
    road: told('brightRoad', '1 | 4 | 5 | 3 | 4 | 2 | 1 5 | 1'),
    far: told(
      'far',
      '1 | 5 | 4 | 1 | 6 | 5 | 4 5 | 5',
      '5,:8 | 5,:4 2,:4 | 4,:4 6,:4 | 5,:8 | 1:4 6,:4 | 7,:4 5,:4 | 1:4 7,:4 | 7,:8',
    ),
    watch: told('watch', '1 | 2 | 6 | 5 | 1 | 3 | 2 5 | 1'),
  },
  beds: {
    ...SUNLIT,
    first: [...during(0, 4, SUNLIT.air), ...during(4, 8, [...SUNLIT.harp, ...SUNLIT.warm])],
    danger: danger('b6'),
    dread: dread('b6'),
  },
  form: [
    { rest: true, section: 'open', beds: ['first', 'dread'], tunes: [tune('lead', 'horn', { octave: -1, gain: 0.6 })] },
    {
      section: 'realm',
      beds: ['harp', 'warm', 'danger'],
      tunes: [tune('lead', 'strings'), tune('under', 'cello', { gain: 0.6 })],
    },
    {
      section: 'far',
      beds: ['lute', 'pulse', 'danger'],
      tunes: [tune('lead', 'whistle', { grace: 0.3 }), tune('under', 'cello', { gain: 0.7 })],
    },
    { section: 'watch', beds: ['harp', 'dread'], tunes: [tune('lead', 'horn', { octave: 0, gain: 0.7 })] },
    { section: 'road', beds: ['lute', 'warm', 'pulse', 'danger'], tunes: [tune('lead', ['dulcimer', 'whistle'])] },
    { rest: true, section: 'open', beds: ['air', 'dread'] },
    {
      section: 'realm',
      beds: ['lute', 'warm', 'pulse', 'danger'],
      tunes: [
        tune('lead', 'horn', { gain: 0.9 }),
        tune('lead', 'whistle', { octave: 0, gain: 0.5 }),
        tune('under', 'cello', { gain: 0.7 }),
      ],
    },
    { section: 'watch', beds: ['air', 'dread'], tunes: [tune('lead', ['lute', 'cello'], { octave: -1 })] },
    { section: 'far', beds: ['harp', 'warm', 'danger'], tunes: [tune('lead', 'cello', { octave: -1, gain: 1.1 })] },
  ],
  again: 1,
};

const DUSK: Theme = {
  name: 'dusk',
  key: { root: 57, mode: 'aeolian' },
  tempo: 74,
  beat: 2,
  bar: 8,
  level: 1.5,
  sections: {
    open: open('1 | 6/1 | 1 | 4/1 | 1 | 6 | 5 | 1'),
    realm: told('realm', '1 | 4 | 6 | 5 | 1 | 4 | 7 | 1'),
    road: told(
      'road',
      '1 | 4 | 7 | 3 | 4 | 7 | 1 5 | 1',
      '3:4 1:4 | 1:4 6,:4 | 7,:4 2:4 | 3:4 5:4 | 4:4 2:4 | 2:4 7,:4 | 1:4 7,:4 | 5,:6 -:2',
    ),
    watch: told(
      'watch',
      '1 | 7 | 6 | 5 | 1 | 3 | 7 | 1',
      '1:8 | 7,:4 5,:4 | 6,:4 1:4 | 7,:8 | 1:4 3:4 | 3:4 1:4 | 7,:8 | 1:6 -:2',
    ),
    far: told('far', '3 | 7 | 4 | 1 | 3 | 7 | 6 5 | 5'),
  },
  beds: {
    air: [
      {
        play: 'figure',
        figure: ['0:2 2 3 4 | -:8', '0:3 3:1 4:4 | -:8'],
        by: 'harp',
        from: 45,
        ring: true,
        gain: 0.65,
      },
    ],
    harp: [
      {
        play: 'figure',
        figure: ['0:1 2 3 4 5 4 3 2', '0:2 2:1 3 4:2 3:2'],
        by: 'harp',
        from: 45,
        ring: true,
        gain: 0.6,
      },
      { play: 'bass', figure: '0:8', by: 'theorbo', from: 33, gain: 0.8 },
    ],
    voices: [{ play: 'chord', by: 'choir', low: 55, high: 72, voices: 3, gain: 0.7 }],
    warm: [{ play: 'chord', by: 'strings', low: 50, high: 67, voices: 3, gain: 0.6 }],
    slow: [
      { play: 'beat', on: 'dum', pattern: ['x.....o.', 'x..o....'], gain: 0.5 },
      { play: 'beat', on: 'war', pattern: 'o.......', gain: 0.5 },
    ],
    danger: danger('b2'),
    dread: dread('b2'),
  },
  form: [
    { rest: true, section: 'open', beds: ['air', 'voices', 'dread'], tunes: [tune('lead', 'cello', { gain: 0.7 })] },
    { section: 'watch', beds: ['harp', 'dread'], tunes: [tune('lead', 'dulcimer', { octave: 1, gain: 0.9 })] },
    { section: 'realm', beds: ['harp', 'warm', 'slow', 'danger'], tunes: [tune('lead', 'cello', { gain: 1.1 })] },
    {
      section: 'road',
      beds: ['harp', 'voices', 'danger'],
      tunes: [tune('lead', 'whistle', { octave: 1, gain: 0.8, grace: 0.25 }), tune('under', 'cello', { gain: 0.6 })],
    },
    { rest: true, section: 'open', beds: ['air', 'dread'] },
    {
      section: 'far',
      beds: ['harp', 'warm', 'slow', 'danger'],
      tunes: [tune('lead', ['horn', 'lute'], { gain: 0.9 })],
    },
    {
      section: 'watch',
      beds: ['voices', 'air', 'dread'],
      tunes: [tune('lead', ['lute', 'horn']), tune('under', 'cello', { gain: 0.5 })],
    },
    {
      section: 'realm',
      beds: ['harp', 'voices', 'danger'],
      tunes: [tune('lead', ['dulcimer', 'whistle'], { octave: 1, gain: 0.8 })],
    },
  ],
  again: 1,
};

const NIGHT: Theme = {
  name: 'night',
  key: { root: 62, mode: 'aeolian' },
  tempo: 60,
  beat: 2,
  bar: 8,
  level: 3.5,
  sections: {
    open: open('1 | 6/1 | 1 | 4/1 | 1 | 6 | 5 | 1'),
    lull: told('lull', '1 | 3 | 4 | 7 | 6 | 3 | 5 | 1', '5,:8 | 7,:8 | 6,:8 | 5,:4 4,:4 | 6,:8 | 5,:8 | 7,:8 | 5,:8'),
    watch: told(
      'watch',
      '1 | 7 | 6 | 5 | 1 | 3 | 7 | 1',
      '5,:8 | 4,:8 | 6,:4 5,:4 | 7,:8 | 5,:8 | 1:4 7,:4 | 7,:4 4,:4 | 5,:8',
    ),
    realm: told('realm', '1 | 4 | 6 | 5 | 1 | 4 | 7 | 1'),
  },
  beds: {
    drops: [
      { play: 'figure', figure: ['0:2 2 4 -', '0:3 4:5', '0:2 3 5 4'], by: 'harp', from: 50, ring: true, gain: 0.6 },
    ],
    deep: [
      { play: 'bass', figure: '0:8', by: 'cello', from: 38, gain: 0.55 },
      { play: 'chord', by: 'strings', low: 53, high: 68, voices: 2, gain: 0.45 },
    ],
    voices: [{ play: 'chord', by: 'choir', low: 53, high: 70, voices: 3, gain: 0.55 }],
    breath: [{ play: 'chord', by: 'choir', low: 50, high: 65, voices: 2, gain: 0.42 }],
    stars: [
      {
        play: 'figure',
        figure: ['-:5 4:3 | -:8', '-:3 5:1 4:4 | -:8', '-:6 6:2 | -:4 5:4'],
        by: 'glass',
        from: 62,
        ring: true,
        gain: 0.48,
        chance: 0.8,
      },
    ],
    danger: danger('b2', true),
    dread: dread('b2'),
  },
  form: [
    { rest: true, section: 'open', beds: ['drops', 'stars', 'dread'], tunes: [tune('lead', 'horn', { gain: 0.45 })] },
    { section: 'lull', beds: ['drops', 'deep', 'dread'], tunes: [tune('lead', 'glass', { octave: 1, gain: 1.08 })] },
    {
      section: 'watch',
      beds: ['drops', 'voices', 'dread'],
      tunes: [tune('lead', ['cello', 'lute'], { octave: 0, gain: 0.8 })],
    },
    { rest: true, section: 'open', beds: ['breath', 'stars', 'dread'] },
    { section: 'realm', beds: ['drops', 'deep', 'danger'], tunes: [tune('lead', 'lute', { gain: 0.8 })] },
    {
      section: 'lull',
      beds: ['voices', 'drops', 'dread'],
      tunes: [tune('lead', 'glass', { octave: 1, gain: 0.96 }), tune('under', 'cello', { gain: 0.6 })],
    },
    { rest: true, section: 'open', beds: ['deep', 'dread'] },
    {
      section: 'watch',
      beds: ['drops', 'stars', 'dread'],
      tunes: [tune('lead', 'horn', { gain: 0.55 }), tune('under', 'cello', { gain: 0.5 })],
    },
  ],
  again: 1,
};

const DAWN: Theme = {
  name: 'dawn',
  key: { root: 65, mode: 'lydian' },
  tempo: 78,
  beat: 2,
  bar: 8,
  level: 1.5,
  sections: {
    open: open('1 | 2/1 | 1 | 2/1 | 6 | 2 | 5 | 1'),
    waking: told(
      'waking',
      '1 | 2/1 | 6 | 5 | 1 | 6 | 5 2 | 1',
      '3,:8 | 4,:8 | 6,:4 1:4 | 7,:4 5,:4 | 5,:8 | 1:8 | 7,:4 6,:4 | 5,:8',
    ),
    realm: told('realm', '1 | 2 | 6 | 5 | 1 | 2 | 5 | 1'),
    far: {
      chords: '1 | 5 | 6 | 1 | 6 | 5 | 2 5 | 1',
      tunes: {
        lead: "3:2 5:2 1':3 7:1 | 7:3 5:1 2:4 | 3:2 6:2 1':3 7:1 | 6:1 5:5 3:2 | 3:2 6:2 1':3 2':1 | 2':3 1':1 7:4 | 6:2 4:2 7:2 5:2 | 5:6 -:2",
      },
    },
  },
  beds: {
    air: [
      {
        play: 'figure',
        figure: ['0:1 2 3 4 5 -:3 | -:8', '0:2 2 4 5 | -:8'],
        by: 'harp',
        from: 53,
        ring: true,
        gain: 0.6,
      },
    ],
    harp: [
      {
        play: 'figure',
        figure: ['0:1 2 3 4 5 4 3 2', '0:1 2 3 4 5 6 5 4'],
        by: 'harp',
        from: 50,
        ring: true,
        gain: 0.58,
      },
      { play: 'bass', figure: '0:8', by: 'theorbo', from: 33, gain: 0.7 },
    ],
    voices: [{ play: 'chord', by: 'choir', low: 57, high: 74, voices: 3, gain: 0.7 }],
    warm: [
      { play: 'chord', by: 'strings', low: 53, high: 72, voices: 3, gain: 0.6 },
      { play: 'bass', figure: '0:8', by: 'cello', from: 38, gain: 0.5 },
    ],
    stars: [
      {
        play: 'figure',
        figure: ['-:4 5:1 6 7 - | -:8', '-:2 7:1 6 -:4 | -:8'],
        by: 'glass',
        from: 60,
        ring: true,
        gain: 0.4,
        chance: 0.8,
      },
    ],
    danger: danger('b2'),
    dread: dread('b2'),
  },
  form: [
    {
      rest: true,
      section: 'open',
      beds: ['air', 'voices', 'dread'],
      tunes: [tune('lead', 'whistle', { octave: 1, gain: 0.5 })],
    },
    {
      section: 'waking',
      beds: ['harp', 'warm', 'danger'],
      tunes: [tune('lead', 'whistle', { octave: 1, gain: 0.75, grace: 0.3 })],
    },
    { section: 'realm', beds: ['harp', 'voices', 'stars', 'danger'], tunes: [tune('lead', ['lute', 'dulcimer'])] },
    { section: 'far', beds: ['harp', 'warm', 'danger'], tunes: [tune('lead', ['strings', 'horn'], { gain: 1 })] },
    { rest: true, section: 'open', beds: ['air', 'stars', 'dread'] },
    {
      section: 'waking',
      beds: ['harp', 'warm', 'voices', 'danger'],
      tunes: [tune('lead', 'dulcimer', { gain: 0.9 }), tune('under', 'cello', { gain: 0.7 })],
    },
  ],
  again: 1,
};

const STORM: Theme = {
  name: 'storm',
  key: { root: 62, mode: 'phrygian' },
  tempo: 104,
  beat: 2,
  bar: 8,
  level: 0,
  sections: {
    open: open('1 | 1 | 1 | 2/1 | 1 | 1 | 7 | 1'),
    strike: told(
      'strike',
      '1 | 2 | 3 2 | 1 | 1 | 3 | 7 | 1',
      '5,:8 | 2:4 7,:4 | 7,:4 4,:4 | 5,:8 | 1:4 3:4 | 1:4 7,:4 | 7,:8 | 5,:8',
    ),
    realm: told('realm', '1 | 2 | 3 | 7 | 1 | 2 | 7 | 1'),
    watch: told('watch', '1 | 2 | 6 | 7 | 1 | 3 | 7 | 1'),
  },
  beds: {
    drive: [
      { play: 'figure', figure: ['0:1 0 0 2 0 0 1 2', '0:1 0 2 0 3 2 1 0'], by: 'cello', from: 38, gain: 0.75 },
      { play: 'bass', figure: '0:3 0:3 2:2', by: 'theorbo', from: 33, gain: 0.8 },
    ],
    drums: [
      { play: 'beat', on: 'war', pattern: ['X..x..x.', 'X..x...x'], fill: 'X.xx.xxx', gain: 0.75 },
      { play: 'beat', on: 'dum', pattern: ['..x.xo..x.x.xoxo', 'x.oxx.oxx.oxx.xo'], gain: 0.5 },
    ],
    far: [{ play: 'beat', on: 'war', pattern: 'x.......|......o.', gain: 0.7 }],
    dark: [{ play: 'chord', by: 'strings', low: 50, high: 67, voices: 3, gain: 0.65 }],
    voices: [{ play: 'chord', by: 'choir', low: 50, high: 67, voices: 3, gain: 0.75 }],
    hold: [{ play: 'bass', figure: '0:8', by: 'cello', from: 38, gain: 0.7 }],
    danger: danger('#7,').filter((p) => p.play !== 'figure'),
    dread: dread('#7,').filter((p) => p.play !== 'figure'),
  },
  form: [
    { rest: true, section: 'open', beds: ['far', 'hold', 'dread'], tunes: [tune('lead', 'horn', { gain: 0.7 })] },
    {
      section: 'realm',
      beds: ['drive', 'far', 'dark', 'danger'],
      tunes: [tune('lead', 'dulcimer', { octave: 1, gain: 0.8 })],
    },
    {
      section: 'strike',
      beds: ['drive', 'drums', 'danger'],
      tunes: [tune('lead', 'horn', { gain: 1.1 }), tune('under', 'strings', { gain: 0.6 })],
    },
    {
      section: 'watch',
      beds: ['hold', 'voices', 'far', 'dread'],
      tunes: [tune('lead', ['cello', 'horn'], { gain: 0.8 })],
    },
    { rest: true, section: 'open', beds: ['far', 'dread'] },
    { section: 'strike', beds: ['drive', 'drums', 'voices', 'danger'], tunes: [tune('lead', ['strings', 'horn'])] },
    {
      section: 'realm',
      beds: ['drive', 'dark', 'danger'],
      tunes: [tune('lead', ['whistle', 'dulcimer'], { octave: 1, gain: 0.8 })],
    },
    { rest: true, section: 'open', beds: ['hold', 'dread'], tunes: [tune('lead', 'choir', { gain: 0.8 })] },
  ],
  again: 1,
};

export const BOARD: Record<MoodName, Theme> = {
  day: DAY,
  golden: GOLDEN,
  dusk: DUSK,
  night: NIGHT,
  dawn: DAWN,
  storm: STORM,
};
