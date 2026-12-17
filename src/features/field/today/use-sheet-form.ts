import { useState } from "react";

export type FormErrors<T> = Partial<Record<keyof T, string>>;

export interface SheetForm<T> {
  draft: T;
  /** Merge a change into the draft and clear the errors of the fields it touches. */
  update: (patch: Partial<T>) => void;
  errors: FormErrors<T>;
  setErrors: (errors: FormErrors<T>) => void;
}

/**
 * Draft + errors for a form in a sheet, started fresh each time the sheet
 * opens (and kept while it animates closed).
 *
 * @example
 * const { draft, update, errors, setErrors } = useSheetForm(open, () => ({ jobId, body: "" }));
 */
export function useSheetForm<T extends object>(open: boolean, initial: () => T): SheetForm<T> {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<FormErrors<T>>({});
  const [wasOpen, setWasOpen] = useState(open);

  // Reset while rendering when the sheet opens (React's "adjust state on a prop change" pattern).
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(initial());
      setErrors({});
    }
  }

  const update = (patch: Partial<T>): void => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch) as (keyof T)[]) delete next[key];
      return next;
    });
  };

  return { draft, update, errors, setErrors };
}

/** True when any field has an error. */
export function hasErrors<T>(errors: FormErrors<T>): boolean {
  return Object.values(errors).some(Boolean);
}
