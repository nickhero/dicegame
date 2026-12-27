import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsStore } from '../../src/app/settings';
import { openHelp } from '../../src/ui/help';
import { closeAllDialogs, isDialogOpen } from '../../src/ui/kit';
import { openSettings } from '../../src/ui/settings';

const control = <T extends HTMLElement>(el: HTMLElement, name: string): T => {
  const c = [...el.querySelectorAll<T>('input, button')].find(
    (x) => (x.getAttribute('aria-label') ?? x.textContent) === name,
  );
  if (!c) throw new Error(`No control "${name}"`);
  return c;
};
const move = (input: HTMLInputElement, v: number) => {
  input.value = String(v);
  input.dispatchEvent(new Event('input'));
};

beforeEach(() => {
  closeAllDialogs();
  localStorage.clear();
  document.body.innerHTML = '<div id="ui"></div>';
});

describe('settings', () => {
  it('take effect at once and are kept', () => {
    const settings = new SettingsStore(),
      { el } = openSettings({ settings });
    move(control(el, 'Music'), 25);
    expect(settings.get().volumes).toMatchObject({ music: 0.25, master: 0.8 });
    control(el, 'Swift').click();
    control(el, 'Cinematic battles').click();
    control(el, 'Reduced motion').click();
    expect(settings.get()).toMatchObject({ quality: 'low', cinematic: false, calm: true });
    expect(new SettingsStore().get()).toEqual(settings.get());
  });

  it('turning a volume up ends the silence, turning it down to nothing does not', () => {
    const settings = new SettingsStore();
    settings.set({ muted: true });
    const { el } = openSettings({ settings }),
      silence = control(el, 'Silence');
    move(control(el, 'Music'), 0);
    expect(settings.get().muted).toBe(true);
    expect(silence.getAttribute('aria-checked')).toBe('true');
    move(control(el, 'Music'), 30);
    expect(settings.get().muted).toBe(false);
    expect(silence.getAttribute('aria-checked')).toBe('false');
  });
});

describe('help', () => {
  const page = (o: Parameters<typeof openHelp>[0]) => {
    const t = openHelp(o).el.textContent!;
    closeAllDialogs();
    return t;
  };
  it('lists only the keys that work', () => {
    const local = page({ page: 'keys' }),
      online = page({ page: 'keys', online: true }),
      watching = page({ page: 'keys', spectator: true });
    expect(local).toContain('Take back the last attack');
    expect(local).toContain('Start again');
    expect(local).not.toContain('Write to the others');
    expect(online).not.toContain('Take back');
    expect(online).not.toContain('Start again');
    expect(online).toContain('Write to the others');
    expect(watching).toContain('Pause and go on');
    expect(watching).not.toContain('Surrender');
    expect(page({ page: 'keys', undo: false })).not.toContain('Take back');
  });
  it('explains rules and extras, and H closes it', () => {
    expect(page({})).toContain('defender holds the land');
    expect(page({ page: 'powers' })).toContain('Shield');
    const { el } = openHelp();
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }));
    expect(isDialogOpen()).toBe(false);
  });
});
