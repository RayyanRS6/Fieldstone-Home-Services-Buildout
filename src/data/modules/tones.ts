import type { ModuleId, ModuleTone } from "@/types";

/**
 * One colour identity per industry module. Class strings are written out in
 * full so Tailwind can see them. `color` is for charts (CSS variable defined
 * in src/index.css, already theme-aware).
 */
export const MODULE_TONES: Record<ModuleId, ModuleTone> = {
  hvac: {
    text: "text-sky-700 dark:text-sky-300",
    bg: "bg-sky-500/10 dark:bg-sky-400/15",
    solid: "bg-module-hvac",
    border: "border-sky-500/25",
    color: "var(--module-hvac)",
  },
  plumbing: {
    text: "text-teal-700 dark:text-teal-300",
    bg: "bg-teal-500/10 dark:bg-teal-400/15",
    solid: "bg-module-plumbing",
    border: "border-teal-500/25",
    color: "var(--module-plumbing)",
  },
  roofing: {
    text: "text-slate-700 dark:text-slate-300",
    bg: "bg-slate-500/10 dark:bg-slate-400/15",
    solid: "bg-module-roofing",
    border: "border-slate-500/25",
    color: "var(--module-roofing)",
  },
  renovation: {
    text: "text-violet-700 dark:text-violet-300",
    bg: "bg-violet-500/10 dark:bg-violet-400/15",
    solid: "bg-module-renovation",
    border: "border-violet-500/25",
    color: "var(--module-renovation)",
  },
  electrical: {
    text: "text-yellow-700 dark:text-yellow-300",
    bg: "bg-yellow-500/12 dark:bg-yellow-400/15",
    solid: "bg-module-electrical",
    border: "border-yellow-500/30",
    color: "var(--module-electrical)",
  },
  landscaping: {
    text: "text-green-700 dark:text-green-300",
    bg: "bg-green-500/10 dark:bg-green-400/15",
    solid: "bg-module-landscaping",
    border: "border-green-500/25",
    color: "var(--module-landscaping)",
  },
  pest_control: {
    text: "text-rose-700 dark:text-rose-300",
    bg: "bg-rose-500/10 dark:bg-rose-400/15",
    solid: "bg-module-pest-control",
    border: "border-rose-500/25",
    color: "var(--module-pest-control)",
  },
  cleaning: {
    text: "text-cyan-700 dark:text-cyan-300",
    bg: "bg-cyan-500/10 dark:bg-cyan-400/15",
    solid: "bg-module-cleaning",
    border: "border-cyan-500/25",
    color: "var(--module-cleaning)",
  },
  garage_door: {
    text: "text-indigo-700 dark:text-indigo-300",
    bg: "bg-indigo-500/10 dark:bg-indigo-400/15",
    solid: "bg-module-garage-door",
    border: "border-indigo-500/25",
    color: "var(--module-garage-door)",
  },
  painting: {
    text: "text-fuchsia-700 dark:text-fuchsia-300",
    bg: "bg-fuchsia-500/10 dark:bg-fuchsia-400/15",
    solid: "bg-module-painting",
    border: "border-fuchsia-500/25",
    color: "var(--module-painting)",
  },
};
