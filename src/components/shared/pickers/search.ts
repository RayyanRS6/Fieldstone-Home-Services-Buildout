/**
 * Search matching shared by every searchable picker: case- and accent-
 * insensitive, every word of the query must appear somewhere, and phone
 * numbers match however they are typed ("512 555", "5125550142", "(512) 555-0142").
 */

/** A labelled section of picker options. An empty label renders no heading (a flat list is one unlabelled group). */
export type PickerGroup<Item> = { label: string; items: Item[] };

function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function digitsOf(text: string): string {
  return text.replace(/\D/g, "");
}

/** Builds the text a record is searched by. Phone-like fields are also indexed as bare digits. */
export function searchIndex(...fields: Array<string | undefined>): string {
  const present = fields.filter((field): field is string => Boolean(field));
  const digitRuns = present.map(digitsOf).filter((digits) => digits.length >= 3);
  return normalize([...present, ...digitRuns].join(" • "));
}

/** Whether every word of `query` occurs in an index built by `searchIndex`. An empty query matches everything. */
export function matchesQuery(index: string, query: string): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return words.every((word) => {
    if (index.includes(word)) return true;
    // "512-555-0142" against "(512) 555-0142": compare the digits alone.
    const digits = digitsOf(word);
    return digits.length >= 3 && /^[\d\s().+-]+$/.test(word) && index.includes(digits);
  });
}

/** The groups narrowed to the items matching `query`, without empty groups. */
export function filterGroups<Item>(
  groups: PickerGroup<Item>[],
  query: string,
  indexOf: (item: Item) => string,
): PickerGroup<Item>[] {
  const nonEmpty = groups.filter((group) => group.items.length > 0);
  if (!query.trim()) return nonEmpty;
  return nonEmpty
    .map((group) => ({ label: group.label, items: group.items.filter((item) => matchesQuery(indexOf(item), query)) }))
    .filter((group) => group.items.length > 0);
}
