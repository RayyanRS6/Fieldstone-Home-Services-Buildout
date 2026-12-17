import { useState } from "react";

export interface SettingsDraft<T> {
  value: T;
  set: <K extends keyof T>(key: K, next: T[K]) => void;
  dirty: boolean;
  save: () => void;
  reset: () => void;
  /** True from a save until the next edit — drives the quiet "Saved" note. */
  justSaved: boolean;
}

/**
 * A settings section's form: edits stay a draft until saved, and the section
 * knows whether it has unsaved changes. Platform settings live in this page
 * only (the prototype has no settings backend).
 */
export function useSettingsDraft<T extends object>(initial: T): SettingsDraft<T> {
  const [saved, setSaved] = useState<T>(initial);
  const [value, setValue] = useState<T>(initial);
  const [justSaved, setJustSaved] = useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved);
  return {
    value,
    set: (key, next) => {
      setValue((current) => ({ ...current, [key]: next }));
      setJustSaved(false);
    },
    dirty,
    save: () => {
      setSaved(value);
      setJustSaved(true);
    },
    reset: () => setValue(saved),
    justSaved,
  };
}
