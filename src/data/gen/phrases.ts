/**
 * Picking copy that fits. Most lines a trade can say are about one kind of
 * job ("the old tank is drained and out" belongs on a water-heater job), so
 * each line can carry a pattern for the job titles it fits. A phrasebook
 * prefers fitting lines, falls back to the neutral ones, and spreads its picks
 * so a workspace does not repeat itself.
 */
import type { Rng } from "./rng";

/** A piece of copy and the kinds of job it fits. Without a pattern it fits any job in the trade. */
export interface Tagged<T = string> {
  fits?: RegExp;
  /** Titles the line does not suit even though `fits` matches: "new condenser is set" fits an AC replacement, not an AC repair. */
  unless?: RegExp;
  value: T;
}

export type Pool<T = string> = readonly Tagged<T>[];

/** Copy for jobs whose title matches `fits`. */
export const on = <T>(fits: RegExp, value: T): Tagged<T> => ({ fits, value });
/** An `on` that skips titles matching `unless`: `const install = except(/repair|tune-up/i)`. */
export const except =
  (unless: RegExp) =>
  <T>(fits: RegExp, value: T): Tagged<T> => ({ fits, unless, value });
/** Copy that suits any job in the trade. */
export const any = <T>(value: T): Tagged<T> => ({ value });

/** Whether a tagged line is written for this job title (neutral lines are not: they suit everything). */
export const fitsSubject = (line: Tagged<unknown>, subject: string): boolean =>
  line.fits !== undefined && line.fits.test(subject) && !line.unless?.test(subject);

/**
 * The values of a pool that suit a company selling `selling` (its category names, "Bathroom remodels"): the
 * neutral lines and those tagged with work it sells. For copy about the company rather than one job.
 */
export const forSelling = <T>(pool: Pool<T>, selling: string): T[] =>
  pool.filter((line) => !line.fits || fitsSubject(line, selling)).map((line) => line.value);

/**
 * A title as it reads in the middle of a sentence: "Gas furnace replacement" → "gas furnace replacement".
 * Acronyms and names keep their capitals ("AC repair", "Comfort Club maintenance visit").
 */
export function inSentence(title: string): string {
  const first = title.split(" ", 1)[0] ?? "";
  const acronym = first.length > 1 && first === first.toUpperCase();
  const name = /^[A-Z][a-z]+ [A-Z][a-z]/.test(title);
  return acronym || name ? title : title.charAt(0).toLowerCase() + title.slice(1);
}

export interface Phrasebook {
  /** One value for `subject` (a job title), or nothing when the pool is empty. */
  pick: <T>(pool: Pool<T>, subject: string) => T | undefined;
  /** Up to `count` different values for `subject`, fitting ones first. */
  take: <T>(pool: Pool<T>, subject: string, count: number) => T[];
}

/** A phrasebook for one workspace. Lines used least so far are preferred. */
export function createPhrasebook(rng: Rng): Phrasebook {
  const uses = new Map<object, number>();

  const ranked = <T>(pool: Pool<T>, subject: string): Tagged<T>[] => {
    const order = (lines: Tagged<T>[]): Tagged<T>[] =>
      lines
        .map((line) => ({ line, used: uses.get(line) ?? 0, tie: rng.next() }))
        .sort((a, b) => a.used - b.used || a.tie - b.tie)
        .map((entry) => entry.line);
    const fitting = order(pool.filter((line) => fitsSubject(line, subject)));
    const neutral = order(pool.filter((line) => !line.fits));
    return [...fitting, ...neutral];
  };

  const take = <T>(pool: Pool<T>, subject: string, count: number): T[] => {
    const chosen = ranked(pool, subject).slice(0, Math.max(0, count));
    for (const line of chosen) uses.set(line, (uses.get(line) ?? 0) + 1);
    return chosen.map((line) => line.value);
  };

  return {
    take,
    pick: (pool, subject) => {
      const candidates = ranked(pool, subject);
      if (candidates.length === 0) return undefined;
      // Usually the least-used fitting line. A neutral one takes its turn now and then, and whenever the fitting
      // lines have been used clearly more than the neutral ones: a job type with one line of its own must not
      // put that line on every record.
      const fitting = candidates.filter((line) => line.fits);
      const neutral = candidates.filter((line) => !line.fits);
      const used = (lines: Tagged<unknown>[]): number => uses.get(lines[0]) ?? 0;
      const useNeutral = neutral.length > 0 && (fitting.length === 0 || used(fitting) > used(neutral) + 1 || rng.chance(0.18));
      const line = useNeutral ? neutral[0] : fitting[0];
      uses.set(line, (uses.get(line) ?? 0) + 1);
      return line.value;
    },
  };
}
