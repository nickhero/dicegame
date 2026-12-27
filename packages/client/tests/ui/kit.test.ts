import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  arrowKeys,
  button,
  choice,
  closeAllDialogs,
  closeTopDialog,
  confirm,
  dialog,
  emptyState,
  h,
  isDialogOpen,
  select,
  setKitAudio,
  slider,
  tabs,
  textField,
  toast,
  toggle,
} from '../../src/ui/kit';

const ui = () => document.querySelector<HTMLElement>('#ui')!;
const press = (el: Element, key: string, more: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more });
  el.dispatchEvent(e);
  return e;
};
const windows = () => [...document.querySelectorAll('.dw-dialog')].map((d) => d.getAttribute('aria-label'));

beforeEach(() => {
  closeAllDialogs();
  document.body.innerHTML = '<div id="ui"></div>';
  document.documentElement.className = 'calm';
});

describe('dialogs', () => {
  it('lie on top of each other; Escape closes one at a time from the top', () => {
    const gone: string[] = [];
    dialog({ title: 'First', onDismiss: () => gone.push('First') });
    dialog({ title: 'Second', onDismiss: () => gone.push('Second') });
    expect(windows()).toEqual(['First', 'Second']);
    expect(closeTopDialog()).toBe(true);
    expect(windows()).toEqual(['First']);
    expect(gone).toEqual(['Second']);
    expect(closeTopDialog()).toBe(true);
    expect(isDialogOpen()).toBe(false);
    expect(closeTopDialog()).toBe(false);
    expect(gone).toEqual(['Second', 'First']);
  });

  it('keep the focus inside and give it back afterwards', () => {
    const outside = button('Outside', { onClick: () => {} });
    ui().append(outside);
    outside.focus();
    const d = dialog({ title: 'Trap', actions: [{ label: 'No' }, { label: 'Yes', kind: 'primary' }] }),
      [close, no, yes] = d.el.querySelectorAll('button');
    expect(document.activeElement).toBe(yes);
    press(yes, 'Tab');
    expect(document.activeElement).toBe(close);
    press(close, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(yes);
    press(yes, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(no);
    d.close();
    expect(document.activeElement).toBe(outside);
  });

  it('start in the first text field, and leave out what is disabled', () => {
    const field = textField({ label: 'Name' }),
      d = dialog({
        title: 'Form',
        body: [field.el, button('Off', { disabled: true, onClick: () => {} })],
        actions: [{ label: 'Send', kind: 'primary' }],
      });
    expect(document.activeElement).toBe(field.input);
    press(field.input, 'Tab');
    expect(document.activeElement).toBe(d.el.querySelector('footer button'));
  });

  it('that must be answered ignore Escape and clicks beside them', () => {
    const d = dialog({ title: 'Answer', dismissable: false, actions: [{ label: 'Go' }] });
    expect(closeTopDialog()).toBe(true);
    d.el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(windows()).toEqual(['Answer']);
    expect(d.el.querySelector('.dw-x')).toBeNull();
    d.el.querySelector<HTMLButtonElement>('footer button')!.click();
    expect(isDialogOpen()).toBe(false);
  });

  it('scroll with the arrow keys when nothing else wants them', () => {
    const d = dialog({ title: 'Long', body: 'Text', actions: [{ label: 'Close' }] }),
      body = d.el.querySelector<HTMLElement>('.dw-body')!;
    Object.defineProperty(body, 'clientHeight', { value: 100 });
    press(d.el.querySelector('footer button')!, 'PageDown');
    expect(body.scrollTop).toBe(85);
    press(d.el.querySelector('footer button')!, 'ArrowUp');
    expect(body.scrollTop).toBe(70);
  });

  it('close before their action runs, unless the action keeps them', async () => {
    const seen: boolean[] = [];
    dialog({
      title: 'A',
      actions: [
        {
          label: 'Go',
          onClick: () => {
            seen.push(isDialogOpen());
          },
        },
      ],
    })
      .el.querySelector<HTMLButtonElement>('footer button')!
      .click();
    dialog({
      title: 'B',
      actions: [
        {
          label: 'Go',
          keep: true,
          onClick: () => {
            seen.push(isDialogOpen());
          },
        },
      ],
    })
      .el.querySelector<HTMLButtonElement>('footer button')!
      .click();
    expect(seen).toEqual([false, true]);
  });

  it('confirm answers yes, no, and no for Escape', async () => {
    const ask = () => confirm({ title: 'Sure?', text: 'Really?', yes: 'Yes', no: 'No' }),
      click = (label: string) =>
        [...document.querySelectorAll<HTMLButtonElement>('.dw-dialog footer button')]
          .find((b) => b.textContent === label)!
          .click();
    let answer = ask();
    click('Yes');
    expect(await answer).toBe(true);
    answer = ask();
    click('No');
    expect(await answer).toBe(false);
    answer = ask();
    closeTopDialog();
    expect(await answer).toBe(false);
  });
});

describe('controls', () => {
  it('a choice tells about changes only, and shows which one holds', () => {
    const onChange = vi.fn(),
      c = choice({
        label: 'Size',
        options: [
          { value: 1, label: 'S' },
          { value: 2, label: 'M' },
        ],
        value: 1,
        onChange,
      }),
      [s, m] = c.el.querySelectorAll('button');
    s.click();
    expect(onChange).not.toHaveBeenCalled();
    m.click();
    expect(onChange.mock.calls).toEqual([[2]]);
    expect(c.get()).toBe(2);
    expect([s, m].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    c.set(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(s.classList.contains('on')).toBe(true);
    c.setDisabled(true);
    m.click();
    expect(c.get()).toBe(1);
  });

  it('arrow keys walk through a choice and around its ends', () => {
    const c = choice({ options: ['a', 'b', 'c'].map((v) => ({ value: v, label: v })), value: 'a', onChange: () => {} });
    ui().append(c.el);
    const [a, b, last] = c.el.querySelectorAll('button');
    a.focus();
    press(a, 'ArrowRight');
    expect(document.activeElement).toBe(b);
    press(b, 'ArrowLeft');
    press(a, 'ArrowLeft');
    expect(document.activeElement).toBe(last);
  });

  it('arrow keys leave sliders and texts alone', () => {
    const s = slider({ label: 'Volume', min: 0, max: 10, value: 5, onChange: () => {} }),
      box = h('div', {}, s.el, button('Next', { onClick: () => {} }));
    arrowKeys(box, 'both');
    ui().append(box);
    const input = box.querySelector('input')!;
    input.focus();
    expect(press(input, 'ArrowRight').defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(input);
    press(input, 'ArrowDown');
    expect(document.activeElement).toBe(box.querySelector('button'));
  });

  it('a toggle is a switch', () => {
    const onChange = vi.fn(),
      t = toggle({ label: 'Fog', value: false, onChange });
    expect(t.el.getAttribute('role')).toBe('switch');
    t.el.click();
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(t.el.getAttribute('aria-checked')).toBe('true');
    t.set(false);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(t.get()).toBe(false);
    t.setDisabled(true);
    t.el.click();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('a slider shows its value in words', () => {
    const onChange = vi.fn(),
      s = slider({ label: 'Volume', min: 0, max: 100, value: 0, format: (v) => (v ? `${v} %` : 'Off'), onChange }),
      input = s.el.querySelector('input')!,
      out = s.el.querySelector('output')!;
    expect(out.textContent).toBe('Off');
    input.value = '40';
    input.dispatchEvent(new Event('input'));
    expect(onChange).toHaveBeenCalledWith(40);
    expect(out.textContent).toBe('40 %');
    expect(input.style.getPropertyValue('--fill')).toBe('0.4');
  });

  it('a select and a text field report what is entered', () => {
    const picked = vi.fn(),
      s = select({
        options: [
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ],
        value: 'b',
        onChange: picked,
      }),
      el = s.el.querySelector('select')!;
    expect(s.get()).toBe('b');
    el.value = 'a';
    el.dispatchEvent(new Event('change'));
    expect(picked).toHaveBeenCalledWith('a');
    const entered = vi.fn(),
      sent = vi.fn(),
      f = textField({ label: 'Name', onInput: entered, onEnter: sent }),
      outer = vi.fn();
    const box = h('div', { onKeydown: outer }, f.el);
    f.input.value = 'Ada';
    f.input.dispatchEvent(new Event('input'));
    expect(entered).toHaveBeenCalledWith('Ada');
    press(f.input, 'Enter');
    expect(sent).toHaveBeenCalledWith('Ada');
    expect(outer).not.toHaveBeenCalled();
    expect(box.contains(f.input)).toBe(true);
    f.setError('Too short');
    expect(f.input.getAttribute('aria-invalid')).toBe('true');
    expect(f.el.textContent).toContain('Too short');
    f.setError(null);
    expect(f.input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('tabs are a choice; a button without a label is named by its title', () => {
    const t = tabs({
      tabs: [
        { value: 'x', label: 'X' },
        { value: 'y', label: 'Y' },
      ],
      value: 'x',
      onChange: () => {},
    });
    t.el.querySelectorAll('button')[1].click();
    expect(t.get()).toBe('y');
    expect(button('', { icon: 'die', title: 'Roll', onClick: () => {} }).getAttribute('aria-label')).toBe('Roll');
    expect(emptyState('scroll', 'Nothing here').textContent).toBe('Nothing here');
  });

  it('buttons make their sound, and none while they are disabled', () => {
    const play = vi.fn();
    setKitAudio({ play } as unknown as Parameters<typeof setKitAudio>[0]);
    const b = button('Back', { cue: 'ui.back', onClick: () => {} });
    b.click();
    expect(play.mock.calls[0][0]).toBe('ui.back');
    b.disabled = true;
    play.mockClear();
    b.click();
    b.dispatchEvent(new Event('pointerenter'));
    expect(play).not.toHaveBeenCalled();
  });
});

describe('toasts', () => {
  it('are at most four, go by themselves or with a click', () => {
    vi.useFakeTimers();
    for (let i = 1; i <= 6; i++) toast(`News ${i}`);
    const texts = () => [...document.querySelectorAll('.dw-toast')].map((t) => t.textContent);
    expect(texts()).toEqual(['News 3', 'News 4', 'News 5', 'News 6']);
    document.querySelector<HTMLElement>('.dw-toast')!.click();
    expect(texts()).toHaveLength(3);
    vi.advanceTimersByTime(3100);
    expect(texts()).toEqual([]);
    vi.useRealTimers();
  });
});
