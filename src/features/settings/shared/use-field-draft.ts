import { type FocusEvent, type KeyboardEvent, useRef, useState } from "react";

export interface FieldDraftOptions<T> {
  /** The saved value, straight from the store. */
  value: T;
  /** Writes a changed, valid value. Not called when nothing changed. */
  onCommit: (next: T) => void;
  /** An error message keeps the draft open instead of saving it. */
  validate?: (next: T) => string | undefined;
  /** Tidies the value before it is checked and saved (trim, upper-case…). */
  normalize?: (next: T) => T;
}

export interface FieldDraft<T> {
  value: T;
  onChange: (next: T) => void;
  error: string | undefined;
  /** Spread on an element around the control: saves on blur and Enter, Escape puts the saved value back. */
  containerProps: {
    onBlur: (event: FocusEvent<HTMLElement>) => void;
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  };
}

/**
 * An auto-saving field: what is typed stays a draft while the control has
 * focus and is written when it loses it (or on Enter). The draft is transient
 * UI state — the store remains the only copy of the saved value.
 */
export function useFieldDraft<T>({ value, onCommit, validate, normalize }: FieldDraftOptions<T>): FieldDraft<T> {
  const [draft, setDraft] = useState<{ value: T } | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  // Blur handlers run before React re-renders, so the latest keystroke is kept here as well.
  const latest = useRef<{ value: T } | null>(null);

  const reset = (): void => {
    latest.current = null;
    setDraft(null);
    setError(undefined);
  };

  const commit = (): void => {
    const pending = latest.current;
    if (!pending) return;
    const next = normalize ? normalize(pending.value) : pending.value;
    const problem = validate?.(next);
    if (problem) {
      setError(problem);
      return;
    }
    reset();
    if (!Object.is(next, value)) onCommit(next);
  };

  return {
    value: draft ? draft.value : value,
    onChange: (next) => {
      latest.current = { value: next };
      setDraft({ value: next });
      // Clear a shown error as soon as the input becomes valid again.
      if (error) setError(validate?.(normalize ? normalize(next) : next));
    },
    error,
    containerProps: {
      onBlur: (event) => {
        // Moving between parts of the same control (an input and its clear button) is not leaving it.
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
        commit();
      },
      onKeyDown: (event) => {
        if (event.key === "Enter" && !(event.target instanceof HTMLTextAreaElement)) {
          event.preventDefault();
          if (event.target instanceof HTMLElement) event.target.blur();
          else commit();
        } else if (event.key === "Escape" && latest.current) {
          event.preventDefault();
          event.stopPropagation();
          reset();
        }
      },
    },
  };
}
