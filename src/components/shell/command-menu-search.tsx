/**
 * The command menu's own search: token matching, ranking, per-group limits and
 * match highlighting. Kept free of store access so it stays easy to reason about.
 */
import type { ReactElement, ReactNode } from "react";

export interface CommandEntry {
  /** Unique across the menu, e.g. "goto:/app/pipeline" or "customer:cus_summit_004". */
  id: string;
  label: string;
  /** Muted second text: a page hint, a customer's street, a job's customer. Searched and highlighted. */
  hint?: string;
  /** Extra text the search matches but never prints (job numbers, emails, phone numbers). */
  keywords?: string;
  /** Leading visual, drawn inside a 24 px slot: a lucide icon, an avatar or a module tile. */
  icon: ReactNode;
  /** Trailing detail: a job number, a value, "Current", a check mark. */
  meta?: ReactNode;
  perform: () => void;
}

export interface CommandSection {
  /** Group heading, also the React key. */
  label: string;
  /** The whole search pool, best first when nothing is typed. */
  items: CommandEntry[];
  /** How many items show while the query is empty (default: all of them). */
  idle?: number;
}

/** At most this many results per group while searching. */
export const RESULTS_PER_GROUP = 6;

export function tokenize(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function isWordStart(text: string, index: number): boolean {
  return index === 0 || /[\s\-/·(#“"]/.test(text.charAt(index - 1));
}

/** Index of the first occurrence of `token` (lowercase) that starts a word in `text` (lowercase), or -1. */
function wordStartIndex(text: string, token: string): number {
  for (let at = text.indexOf(token); at >= 0; at = text.indexOf(token, at + 1)) {
    if (isWordStart(text, at)) return at;
  }
  return -1;
}

/**
 * 0 when any token is missing. Otherwise higher is better: a token at the start
 * of the label beats one at the start of a word in it, which beats one inside a
 * word, which beats a word in the hint or keywords. Hints and keywords only
 * match at word starts, so "ann" finds Ann Lee but not every Joanna on the street.
 */
function score(entry: CommandEntry, tokens: string[]): number {
  const label = entry.label.toLowerCase();
  const rest = `${entry.hint ?? ""} ${entry.keywords ?? ""}`.toLowerCase();
  let total = 0;
  for (const token of tokens) {
    const wordAt = wordStartIndex(label, token);
    if (wordAt === 0) total += 4;
    else if (wordAt > 0) total += 3;
    else if (label.includes(token)) total += 2;
    else if (wordStartIndex(rest, token) >= 0) total += 1;
    else return 0;
  }
  return total;
}

/** The tokens that do not already show up in `label` — what a hint should highlight. */
export function tokensMissingFrom(label: string, tokens: string[]): string[] {
  const lower = label.toLowerCase();
  return tokens.filter((token) => !lower.includes(token));
}

/** The sections to render for `query`: idle slices when empty, ranked and capped matches otherwise. Empty groups are dropped. */
export function searchSections(sections: CommandSection[], query: string): CommandSection[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) {
    return sections
      .map((section) => ({ ...section, items: section.items.slice(0, section.idle ?? section.items.length) }))
      .filter((section) => section.items.length > 0);
  }
  return sections
    .map((section) => {
      const ranked = section.items
        .map((item, index) => ({ item, index, score: score(item, tokens) }))
        .filter((hit) => hit.score > 0)
        .sort((a, b) => b.score - a.score || a.index - b.index);
      return { ...section, items: ranked.slice(0, RESULTS_PER_GROUP).map((hit) => hit.item) };
    })
    .filter((section) => section.items.length > 0);
}

/** [start, end) ranges of each token in `text` (at a word start when there is one), merged. */
function matchRanges(text: string, tokens: string[], wordStartsOnly: boolean): Array<[number, number]> {
  const lower = text.toLowerCase();
  const ranges: Array<[number, number]> = [];
  for (const token of tokens) {
    const wordAt = wordStartIndex(lower, token);
    const at = wordAt >= 0 || wordStartsOnly ? wordAt : lower.indexOf(token);
    if (at >= 0) ranges.push([at, at + token.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}

export interface HighlightProps {
  text: string;
  tokens: string[];
  /** Mark only matches at the start of a word — how hints are searched. */
  wordStartsOnly?: boolean;
}

/**
 * Prints `text` with the parts that match the query marked.
 *
 * @example
 * <Highlight text="Dana Whitfield" tokens={tokenize("whit")} />
 */
export function Highlight({ text, tokens, wordStartsOnly = false }: HighlightProps): ReactElement {
  const ranges = tokens.length ? matchRanges(text, tokens, wordStartsOnly) : [];
  if (ranges.length === 0) return <>{text}</>;
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const [start, end] of ranges) {
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(
      <mark
        className="rounded-[3px] bg-brand/14 text-current shadow-[0_0_0_1px_color-mix(in_srgb,var(--brand)_14%,transparent)] dark:bg-brand/24"
        key={start}
      >
        {text.slice(start, end)}
      </mark>,
    );
    cursor = end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}
