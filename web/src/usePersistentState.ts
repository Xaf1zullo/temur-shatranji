import { useEffect, useState } from 'react';

/**
 * State that is still there on the next visit. `restore` turns whatever was stored back into a
 * valid value, since it may come from an older version of the game.
 */
export function usePersistentState<T>(key: string, restore: (stored: unknown) => T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return restore(JSON.parse(localStorage.getItem(key) ?? 'null'));
    } catch {
      return restore(null);
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage may be full or forbidden; the choice then lasts for this visit only
    }
  }, [key, value]);

  return [value, setValue] as const;
}

/** For a choice from a fixed list: the stored one if it still exists, otherwise the default */
export const oneOf =
  <T extends string>(options: readonly T[], fallback: T) =>
  (stored: unknown): T =>
    options.find((option) => option === stored) ?? fallback;
