/**
 * Seeded randomness for the demo-data generator. Everything a workspace
 * contains is drawn from one of these, so the same company always produces
 * the same records — never use Math.random in src/data/gen.
 */

/** Same alphabet as `ghlId()` in src/lib/id.ts, so seeded and runtime ids look alike. */
const GHL_ID_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789";
const HEX_CHARS = "0123456789abcdef";

/** FNV-1a hash of a string as an unsigned 32-bit integer. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface Rng {
  /** Uniform float in [0, 1). */
  next: () => number;
  /** Integer in [min, max], both ends included. */
  int: (min: number, max: number) => number;
  /** Float in [min, max). */
  float: (min: number, max: number) => number;
  /** True with probability `p`. */
  chance: (p: number) => boolean;
  /** One item, uniformly. The list must not be empty. */
  pick: <T>(items: readonly T[]) => T;
  /** One item, with probability proportional to its weight. The list must not be empty. */
  weighted: <T>(items: readonly T[], weight: (item: T, index: number) => number) => T;
  /** A shuffled copy. */
  shuffle: <T>(items: readonly T[]) => T[];
  /** Up to `count` distinct items, in random order. */
  sample: <T>(items: readonly T[], count: number) => T[];
  /**
   * Draws that never repeat until the whole list has been used once, then
   * start over in a new order. Keeps short text pools from showing the same
   * line twice in a row.
   */
  deck: <T>(items: readonly T[]) => () => T;
  /** An independent stream, so adding draws in one area never shifts another. */
  fork: (label: string) => Rng;
  /** 20-character GoHighLevel-style object id. */
  ghlId: () => string;
  /** UUID-shaped id (GoHighLevel workflow ids look like this). */
  uuid: () => string;
}

/** A deterministic random stream for `seed` (mulberry32 seeded from a hash of the string). */
export function createRng(seed: string): Rng {
  let state = hashString(seed) | 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number): number => min + Math.floor(next() * (max - min + 1));

  const shuffle = <T>(items: readonly T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const chars = (alphabet: string, length: number): string => {
    let out = "";
    for (let i = 0; i < length; i += 1) out += alphabet[Math.floor(next() * alphabet.length)];
    return out;
  };

  return {
    next,
    int,
    float: (min, max) => min + next() * (max - min),
    chance: (p) => next() < p,
    pick: (items) => items[Math.floor(next() * items.length)],
    weighted: (items, weight) => {
      const weights = items.map((item, index) => Math.max(0, weight(item, index)));
      const total = weights.reduce((sum, w) => sum + w, 0);
      if (total <= 0) return items[Math.floor(next() * items.length)];
      let roll = next() * total;
      for (let i = 0; i < items.length; i += 1) {
        roll -= weights[i];
        if (roll < 0) return items[i];
      }
      return items[items.length - 1];
    },
    shuffle,
    sample: (items, count) => shuffle(items).slice(0, Math.max(0, count)),
    deck: <T>(items: readonly T[]) => {
      let pile: T[] = [];
      return (): T => {
        if (pile.length === 0) pile = shuffle(items);
        return pile.pop() as T;
      };
    },
    fork: (label) => createRng(`${seed}/${label}`),
    ghlId: () => chars(GHL_ID_CHARS, 20),
    uuid: () => `${chars(HEX_CHARS, 8)}-${chars(HEX_CHARS, 4)}-4${chars(HEX_CHARS, 3)}-a${chars(HEX_CHARS, 3)}-${chars(HEX_CHARS, 12)}`,
  };
}

/** Split `total` into whole numbers proportional to `weights` (largest remainder), so the parts always add up. */
export function apportion(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const parts = exact.map(Math.floor);
  let left = total - parts.reduce((a, b) => a + b, 0);
  const order = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest);
  for (const { index } of order) {
    if (left <= 0) break;
    parts[index] += 1;
    left -= 1;
  }
  return parts;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
