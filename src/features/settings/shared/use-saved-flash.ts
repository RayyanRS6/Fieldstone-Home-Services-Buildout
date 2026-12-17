import { useCallback, useEffect, useState } from "react";

const VISIBLE_MS = 2000;

export interface SavedFlash {
  saved: boolean;
  /** Call after a change has been written to the store. */
  markSaved: () => void;
}

/** Drives a `SavedIndicator`: visible for two seconds after the last change. */
export function useSavedFlash(): SavedFlash {
  const [tick, setTick] = useState(0);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (tick === 0) return;
    const timer = window.setTimeout(() => setSaved(false), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [tick]);

  const markSaved = useCallback(() => {
    setSaved(true);
    setTick((n) => n + 1);
  }, []);

  return { saved, markSaved };
}
