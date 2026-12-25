import { tune, type Theme } from '../theme';

/** "The Islands": the tune of the realm in full. Its first five notes (1 2 3 5 4) come back in every other piece. */
export const TITLE: Theme = {
  name: 'title',
  key: { root: 62, mode: 'ionian' },
  tempo: 74,
  beat: 2,
  bar: 8,
  level: -0.5,
  sections: {
    mist: { chords: '1 | b7/1 | 1 | 4/1', tunes: { call: '-:8 | -:8 | 1:3 2:1 3:2 5:2 | 4:8' } },
    realm: {
      chords: '1 | 4 | 6 | 5s 5 | 1/3 | 4 | 2 5 | 1',
      tunes: {
        lead: '1:3 2:1 3:2 5:2 | 4:5 3:1 2:2 | 3:3 1:1 6,:2 1:2 | 2:6 5,:2 | 1:3 2:1 3:2 5:2 | 6:5 5:1 4:2 | 3:3 2:1 1:2 7,:2 | 1:8',
        under: '5,:8 | 6,:4 1:4 | 1:8 | 1:4 7,:4 | 1:4 3:4 | 1:4 6,:4 | 6,:4 5,:4 | 5,:4 3:4',
      },
    },
    sails: {
      chords: '4 | 2 | 1/5 | b7 | 4 | 6 | 2 5 | 5s 5',
      tunes: {
        lead: "6:3 5:1 6:2 1':2 | 2':4 1':2 6:2 | 5:3 6:1 5:2 3:2 | 4:4 2:4 | 6:3 5:1 6:2 1':2 | 3':4 2':2 1':2 | 2':3 1':1 7:2 6:2 | 5:6 -:2",
        under: '1:8 | 2:4 4:4 | 3:4 1:4 | 2:8 | 1:4 4:4 | 3:4 1:4 | 4:4 2:4 | 1:4 7,:4',
      },
    },
    hush: {
      chords: '6 | 3 | 4 | 1 | 6 | 3 | b7 | 5s 5',
      tunes: { lead: '3:4 1:4 | 7,:6 1:1 2:1 | 1:4 6,:4 | 5,:8 | 3:4 5:4 | 7:4 6:2 5:2 | 4:4 2:4 | 2:4 5:4' },
    },
  },
  beds: {
    harp: [
      {
        play: 'figure',
        figure: ['0:1 2 3 4 5 4 3 2', '0:1 2 3 5 4 3 4 2'],
        by: 'harp',
        from: 50,
        ring: true,
        gain: 0.72,
      },
      { play: 'bass', figure: '0:5 0:1 2:2', by: 'theorbo', from: 33, gain: 0.8 },
    ],
    still: [{ play: 'figure', figure: '0:2 2 4 -', by: 'harp', from: 50, ring: true, gain: 0.7 }],
    air: [{ play: 'chord', by: 'choir', low: 57, high: 74, voices: 3, gain: 0.8 }],
    warm: [
      { play: 'chord', by: 'strings', low: 52, high: 69, voices: 3, gain: 0.8 },
      { play: 'bass', figure: '0:8', by: 'cello', from: 38, gain: 0.55 },
    ],
    stars: [
      {
        play: 'figure',
        figure: ['-:5 5:1 - 7 | -:3 6:1 -:4', '-:3 7:1 -:4 | -:6 5:1 6'],
        by: 'glass',
        from: 62,
        ring: true,
        gain: 0.5,
        chance: 0.85,
      },
    ],
    march: [
      { play: 'beat', on: 'war', pattern: 'X......o', fill: 'X...x.xx' },
      { play: 'beat', on: 'dum', pattern: '..x.o.x.', gain: 0.6 },
    ],
  },
  form: [
    { section: 'mist', beds: ['still', 'air'], tunes: [tune('call', 'horn', { gain: 0.6 })] },
    { section: 'realm', beds: ['harp', 'air'], tunes: [tune('lead', 'whistle', { octave: 1, grace: 0.25 })] },
    {
      section: 'realm',
      beds: ['harp', 'warm', 'stars'],
      tunes: [
        tune('lead', 'whistle', { octave: 1, grace: 0.35 }),
        tune('lead', 'lute', { gain: 0.8 }),
        tune('under', 'cello', { gain: 0.7 }),
      ],
    },
    {
      section: 'sails',
      beds: ['harp', 'warm', 'air', 'march'],
      tunes: [tune('lead', 'strings'), tune('under', 'horn', { gain: 0.6 })],
    },
    {
      section: 'realm',
      beds: ['harp', 'warm', 'air', 'march'],
      tunes: [
        tune('lead', 'horn', { gain: 1.1 }),
        tune('lead', 'whistle', { octave: 1, gain: 0.7 }),
        tune('under', 'strings', { gain: 0.6 }),
      ],
    },
    { section: 'hush', beds: ['still', 'air', 'stars'], tunes: [tune('lead', 'lute')] },
    {
      section: 'mist',
      beds: ['still', 'warm', 'stars'],
      tunes: [tune('call', ['whistle', 'horn'], { octave: 0, gain: 0.7 })],
    },
    {
      section: 'sails',
      beds: ['harp', 'warm', 'stars'],
      tunes: [tune('lead', ['dulcimer', 'whistle']), tune('under', 'cello', { gain: 0.8 })],
    },
    {
      section: 'realm',
      beds: ['harp', 'warm', 'air', 'march'],
      tunes: [
        tune('lead', 'strings'),
        tune('lead', 'dulcimer', { octave: 1, gain: 0.7 }),
        tune('under', 'horn', { gain: 0.6 }),
      ],
    },
    { section: 'hush', beds: ['harp', 'air'], tunes: [tune('lead', ['cello', 'horn'], { gain: 0.9 })] },
  ],
  again: 0,
};
