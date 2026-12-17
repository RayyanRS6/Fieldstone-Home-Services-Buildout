import type { BlockFace } from "./appointment-block";

function sameItems<T>(a: readonly T[], b: readonly T[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

/**
 * Two faces that draw the same block: the same appointment object, place, names, crew and clashes. The board
 * rebuilds its faces after any change to the day; its block bodies and columns compare with this to skip renders.
 */
export function sameFace(a: BlockFace, b: BlockFace): boolean {
  return (
    a.appointment === b.appointment &&
    a.start === b.start &&
    a.end === b.end &&
    a.customer === b.customer &&
    a.city === b.city &&
    sameItems(a.crew, b.crew) &&
    sameItems(a.conflicts, b.conflicts)
  );
}
