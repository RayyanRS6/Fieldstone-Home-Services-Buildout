/**
 * Light / dark / system theme. The class is applied to <html> before first
 * paint by the inline script in index.html; this module keeps it in sync after.
 */
import { useSyncExternalStore } from "react";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const STORAGE_KEY = "fieldstone.theme";
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === "light" || value === "dark" || value === "system") return value;
  } catch {
    /* storage unavailable */
  }
  return "system";
}

function systemTheme(): ResolvedTheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function resolve(preference: ThemePreference): ResolvedTheme {
  return preference === "system" ? systemTheme() : preference;
}

function apply(preference: ThemePreference): void {
  const resolved = resolve(preference);
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", resolved === "dark" ? "#161616" : "#ffffff");
}

let current: ThemePreference = typeof window === "undefined" ? "system" : readPreference();

if (typeof window !== "undefined") {
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (current === "system") {
      apply(current);
      for (const l of listeners) l();
    }
  });
}

export function setTheme(preference: ThemePreference): void {
  current = preference;
  try {
    localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    /* storage unavailable */
  }
  apply(preference);
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `theme` is the saved preference, `resolved` is what is actually on screen. */
export function useTheme(): {
  theme: ThemePreference;
  resolved: ResolvedTheme;
  setTheme: (preference: ThemePreference) => void;
  toggle: () => void;
} {
  const theme = useSyncExternalStore(subscribe, () => current);
  const resolved = useSyncExternalStore(subscribe, () => resolve(current));
  return {
    theme,
    resolved,
    setTheme,
    toggle: () => setTheme(resolved === "dark" ? "light" : "dark"),
  };
}
