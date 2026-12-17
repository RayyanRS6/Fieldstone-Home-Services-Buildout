import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_COMPANY_ID } from "@/data/companies";

/**
 * Who is "signed in" for the demo. Persisted so a refresh keeps you in the
 * same workspace.
 */
export interface SessionState {
  /** The company workspace currently open in /app, /field and settings. */
  companyId: string;
  /** Technician persona used in the field app, per company. */
  fieldMemberByCompany: Record<string, string>;
  setCompanyId: (companyId: string) => void;
  setFieldMember: (companyId: string, memberId: string) => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      companyId: DEFAULT_COMPANY_ID,
      fieldMemberByCompany: {},
      setCompanyId: (companyId) => set({ companyId }),
      setFieldMember: (companyId, memberId) =>
        set((s) => ({
          fieldMemberByCompany: { ...s.fieldMemberByCompany, [companyId]: memberId },
        })),
    }),
    { name: "fieldstone.session", version: 1 },
  ),
);
