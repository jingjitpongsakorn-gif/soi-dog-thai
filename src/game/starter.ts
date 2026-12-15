// First-open starter roll: a new player gets one of the free breeds at random.
// Mutt (0) always stays available because it is the default Ranked breed; rolling the Golden (4)
// is the "lucky" outcome that unlocks it for Solo/Battle. Odds are shown in the reveal screen.
import type { BreedId } from './stats';

export const STARTER_STORAGE_KEY = 'soi_starter_v1';
export const STARTER_POOL: readonly BreedId[] = [0, 4];

/** Pick a starter from the pool; `rand` returns [0, 1). */
export function rollStarter(rand: () => number = Math.random): BreedId {
  const i = Math.min(STARTER_POOL.length - 1, Math.floor(rand() * STARTER_POOL.length));
  return STARTER_POOL[i];
}

export function isStarter(v: unknown): v is BreedId {
  return typeof v === 'number' && (STARTER_POOL as readonly number[]).includes(v);
}

export function loadStarter(storage: Pick<Storage, 'getItem'> | undefined = safeStorage()): BreedId | null {
  try {
    const raw = storage?.getItem(STARTER_STORAGE_KEY);
    if (raw == null || !/^\d+$/.test(raw)) return null; // Number('') would read as Mutt
    const n = Number(raw);
    return isStarter(n) ? n : null;
  } catch {
    return null;
  }
}

export function saveStarter(b: BreedId, storage: Pick<Storage, 'setItem'> | undefined = safeStorage()) {
  try {
    storage?.setItem(STARTER_STORAGE_KEY, String(b));
  } catch {
    // private mode etc: the roll just is not remembered
  }
}

function safeStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}
