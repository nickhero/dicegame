import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getStorage, loadHistory, loadPreferences, loadUnlocked, setStorageAdapter } from '@dicewars/shared';
import { browserStorage } from '../../src/app/storage';

const LISTS = ['dicewars_achievements', 'dicewars_match_history'];
let before: ReturnType<typeof getStorage>;

beforeEach(() => {
  before = getStorage();
  localStorage.clear();
  setStorageAdapter(browserStorage());
});
afterEach(() => {
  setStorageAdapter(before);
  localStorage.clear();
});

describe('browserStorage', () => {
  it('gives the rules an empty list when what was saved is none', () => {
    for (const saved of ['null', '{}', '"x"', '7', '[null]', '[1]', '{broken', '']) {
      for (const key of LISTS) localStorage.setItem(key, saved);
      expect(loadUnlocked(), saved).toEqual([]);
      expect(loadHistory(), saved).toEqual([]);
    }
  });
  it('hands out good lists and everything else as saved', () => {
    localStorage.setItem(LISTS[0], '[{"id":"first_win","unlockedAt":5}]');
    localStorage.setItem('dicewars_preferences', '{"playerCount":3}');
    expect(loadUnlocked()).toEqual([{ id: 'first_win', unlockedAt: 5 }]);
    expect(loadPreferences().playerCount).toBe(3);
  });
  it('has nothing saved in a browser that forbids storage', () => {
    const none = browserStorage(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(none.getItem(LISTS[0])).toBeNull();
    expect(() => none.removeItem(LISTS[0])).not.toThrow();
    // the rules catch this themselves, and make room when the storage is full
    expect(() => none.setItem('a', 'b')).toThrow();
  });
});
