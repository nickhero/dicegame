import './settings.css';
import type { App } from '../app/app';
import type { SoundBus } from '../world/contract';
import { choice, cue, dialog, h, slider, toggle, type Dialog } from './kit';

const BUSES: readonly { bus: SoundBus; label: string; icon: 'sound' | 'music' | 'swords' | 'wind' }[] = [
  { bus: 'master', label: 'Everything', icon: 'sound' },
  { bus: 'music', label: 'Music', icon: 'music' },
  { bus: 'effects', label: 'Battle and dice', icon: 'swords' },
  { bus: 'ambience', label: 'Wind and sea', icon: 'wind' },
];

/** Sound and picture. Everything takes effect at once and is kept in this browser. */
export function openSettings(app: Pick<App, 'settings'>): Dialog {
  const { settings } = app,
    now = settings.get();
  let last = 0;
  const volumes = BUSES.map(({ bus, label, icon }) =>
    slider({
      label,
      icon,
      min: 0,
      max: 100,
      step: 5,
      value: Math.round(now.volumes[bus] * 100),
      format: (v) => (v ? `${v} %` : 'Off'),
      onChange: (v) => {
        settings.set({ volumes: { [bus]: v / 100 }, ...(settings.get().muted && v > 0 && { muted: false }) });
        mute.set(settings.get().muted);
        if (performance.now() - last > 120) {
          last = performance.now();
          cue(bus === 'effects' || bus === 'master' ? 'dice.settle' : 'ui.toggle');
        }
      },
    }),
  );
  const mute = toggle({
    label: 'Silence',
    icon: 'mute',
    value: now.muted,
    hint: 'Turns all sound off (M during a match)',
    onChange: (muted) => settings.set({ muted }),
  });
  const cinematic = toggle({
    label: 'Cinematic battles',
    icon: 'eye',
    value: now.cinematic,
    hint: 'In the 3D world the camera flies to your battles',
    onChange: (v) => settings.set({ cinematic: v }),
  });
  const calm = toggle({
    label: 'Reduced motion',
    icon: 'hourglass',
    value: now.calm,
    hint: 'No shaking, no flashes, short transitions',
    onChange: (v) => settings.set({ calm: v }),
  });
  const look = choice({
    label: 'Board',
    value: now.look,
    options: [
      {
        value: 'map' as const,
        label: '2D map',
        icon: 'map' as const,
        title: 'Tiles from above: everything at a glance',
      },
      {
        value: 'diorama' as const,
        label: '3D world',
        icon: 'eye' as const,
        title: 'The living land with its towers of dice',
      },
    ],
    onChange: (v) => settings.set({ look: v }),
  });
  const quality = choice({
    label: 'Detail',
    value: now.quality,
    options: [
      { value: 'high' as const, label: 'Splendid', title: 'All reflections, finest pixels' },
      { value: 'low' as const, label: 'Swift', title: 'For slower computers: no reflections, larger pixels' },
    ],
    onChange: (v) => settings.set({ quality: v }),
  });
  return dialog({
    title: 'Settings',
    icon: 'settings',
    wide: true,
    class: 'settings',
    actions: [{ label: 'Done', kind: 'primary', icon: 'check' }],
    body: [
      h(
        'div',
        { class: 'settings-part' },
        h('h3', {}, 'Sound'),
        volumes.map((v) => v.el),
        mute.el,
      ),
      h('div', { class: 'settings-part' }, h('h3', {}, 'Picture'), look.el, quality.el, cinematic.el, calm.el),
    ],
  });
}
