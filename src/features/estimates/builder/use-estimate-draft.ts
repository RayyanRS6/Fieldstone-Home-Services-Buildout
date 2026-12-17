import { useMemo, useState } from "react";
import type { EstimateLineItem } from "@/types";
import { editLine, moveWithinKind } from "../lib/lines";
import type { EstimateDraft } from "./draft";

export interface LineOps {
  add: (lines: EstimateLineItem[]) => void;
  edit: (id: string, changes: Partial<Omit<EstimateLineItem, "id">>) => void;
  remove: (id: string) => void;
  /** Drop `activeId` where `overId` is, inside their kind group. */
  move: (activeId: string, overId: string) => void;
  /** Swap the lines out wholesale (applying a template, starting from scratch). */
  replace: (lines: EstimateLineItem[]) => void;
}

export interface DraftState {
  draft: EstimateDraft;
  update: (changes: Partial<EstimateDraft>) => void;
  lines: LineOps;
}

/** The form draft and the line operations the editor needs. Stable callbacks. */
export function useEstimateDraft(initial: EstimateDraft): DraftState {
  const [draft, setDraft] = useState(initial);

  const ops = useMemo(() => {
    const setLines = (next: (lines: EstimateLineItem[]) => EstimateLineItem[]): void =>
      setDraft((current) => ({ ...current, lineItems: next(current.lineItems) }));
    const lines: LineOps = {
      add: (added) => setLines((current) => [...current, ...added]),
      edit: (id, changes) => setLines((current) => current.map((line) => (line.id === id ? editLine(line, changes) : line))),
      remove: (id) => setLines((current) => current.filter((line) => line.id !== id)),
      move: (activeId, overId) => setLines((current) => moveWithinKind(current, activeId, overId)),
      replace: (next) => setLines(() => next),
    };
    const update = (changes: Partial<EstimateDraft>): void => setDraft((current) => ({ ...current, ...changes }));
    return { lines, update };
  }, []);

  return { draft, update: ops.update, lines: ops.lines };
}
