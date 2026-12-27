import type { StorageAdapter } from '@dicewars/shared';

/** What the rules expect to be a list of records. They read it back without a look at what it is. */
const LISTS = new Set(['dicewars_achievements', 'dicewars_match_history']);

const isList = (raw: string): boolean => {
  try {
    const saved: unknown = JSON.parse(raw);
    return Array.isArray(saved) && saved.every((entry) => typeof entry === 'object' && entry !== null);
  } catch {
    return false;
  }
};

/**
 * The browser's storage as the rules see it. Something unreadable counts as nothing saved, and a browser that
 * forbids storage has nothing saved either: neither may keep the game from opening.
 */
export function browserStorage(store: () => Storage = () => localStorage): StorageAdapter {
  return {
    getItem(key) {
      try {
        const raw = store().getItem(key);
        return raw !== null && LISTS.has(key) && !isList(raw) ? null : raw;
      } catch {
        return null;
      }
    },
    // throws when full: the rules make room and try again
    setItem: (key, value) => store().setItem(key, value),
    removeItem(key) {
      try {
        store().removeItem(key);
      } catch {
        /* nothing saved, nothing to remove */
      }
    },
  };
}
