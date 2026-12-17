import { create } from "zustand";

export type AlertChannel = "app" | "email" | "sms";

export const CHANNELS: { id: AlertChannel; label: string }[] = [
  { id: "app", label: "In-app" },
  { id: "email", label: "Email" },
  { id: "sms", label: "SMS" },
];

export type AlertEvent =
  | "new_lead"
  | "calculator_submission"
  | "visit_completed"
  | "estimate_viewed"
  | "estimate_accepted"
  | "job_status"
  | "expense_pending"
  | "sync_issue";

export interface AlertEventMeta {
  id: AlertEvent;
  label: string;
  hint: string;
}

export const ALERT_EVENTS: AlertEventMeta[] = [
  { id: "new_lead", label: "New lead", hint: "A lead lands in the pipeline from any source" },
  { id: "calculator_submission", label: "Estimator submission", hint: "A homeowner prices a job on your public estimator" },
  { id: "visit_completed", label: "Site visit completed", hint: "A technician wraps up a visit in the field app" },
  { id: "estimate_viewed", label: "Estimate viewed", hint: "A customer opens an estimate you sent" },
  { id: "estimate_accepted", label: "Estimate accepted", hint: "A customer signs and the job is ready to plan" },
  { id: "job_status", label: "Job status change", hint: "A job starts, goes on hold or is completed" },
  { id: "expense_pending", label: "Expense awaiting approval", hint: "Someone logs an expense that needs a yes" },
  { id: "sync_issue", label: "GoHighLevel sync issue", hint: "A change fails to sync or two edits conflict" },
];

export type AlertMatrix = Record<AlertEvent, Record<AlertChannel, boolean>>;

export interface NotificationPrefs {
  alerts: AlertMatrix;
  digest: { enabled: boolean; time: string };
}

const on = (app: boolean, email: boolean, sms: boolean): Record<AlertChannel, boolean> => ({ app, email, sms });

/** Loud for money and customers, quiet for routine updates. */
export const DEFAULT_PREFS: NotificationPrefs = {
  alerts: {
    new_lead: on(true, true, false),
    calculator_submission: on(true, true, true),
    visit_completed: on(true, false, false),
    estimate_viewed: on(true, false, false),
    estimate_accepted: on(true, true, true),
    job_status: on(true, false, false),
    expense_pending: on(true, true, false),
    sync_issue: on(true, true, false),
  },
  digest: { enabled: true, time: "07:00" },
};

interface PrefsState {
  byCompany: Record<string, NotificationPrefs>;
  setAlert: (companyId: string, event: AlertEvent, channel: AlertChannel, enabled: boolean) => void;
  setDigest: (companyId: string, digest: Partial<NotificationPrefs["digest"]>) => void;
}

const prefsOf = (state: PrefsState, companyId: string): NotificationPrefs => state.byCompany[companyId] ?? DEFAULT_PREFS;

/**
 * Alert preferences for the prototype. They are this screen's own state (no
 * workspace field holds them), kept per company for the session so they
 * survive switching settings tabs.
 */
export const useNotificationPrefs = create<PrefsState>()((set) => ({
  byCompany: {},
  setAlert: (companyId, event, channel, enabled) =>
    set((state) => {
      const current = prefsOf(state, companyId);
      const alerts = { ...current.alerts, [event]: { ...current.alerts[event], [channel]: enabled } };
      return { byCompany: { ...state.byCompany, [companyId]: { ...current, alerts } } };
    }),
  setDigest: (companyId, digest) =>
    set((state) => {
      const current = prefsOf(state, companyId);
      return { byCompany: { ...state.byCompany, [companyId]: { ...current, digest: { ...current.digest, ...digest } } } };
    }),
}));

/** The current company's preferences (defaults until something is changed). */
export function useCompanyPrefs(companyId: string): NotificationPrefs {
  return useNotificationPrefs((state) => state.byCompany[companyId] ?? DEFAULT_PREFS);
}
