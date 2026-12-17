/**
 * Platform brand. "Fieldstone" is a working title — change it here and it
 * updates everywhere (shell, launcher, PWA manifest reads the same values in
 * vite.config.ts).
 */
export const BRAND = {
  name: "Fieldstone",
  tagline: "The operating system for home services",
  description:
    "Leads, estimates, scheduling, field teams and job costing in one place — powered by GoHighLevel.",
  supportEmail: "support@fieldstone.app",
  /** Company that operates the platform (shown in the admin console). */
  operator: "Fieldstone Platform",
} as const;

export type Brand = typeof BRAND;
