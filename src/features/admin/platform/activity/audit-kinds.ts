import {
  BlocksIcon,
  Building2Icon,
  CreditCardIcon,
  type LucideIcon,
  PlugZapIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "lucide-react";
import type { AuditEvent, Company } from "@/types";

export type AuditKind = AuditEvent["kind"];

/** The one name and icon of each audit kind — the console's nav icons, wherever an entry is shown. */
export const AUDIT_KIND: Record<AuditKind, { label: string; icon: LucideIcon }> = {
  company: { label: "Account", icon: Building2Icon },
  module: { label: "Industry", icon: BlocksIcon },
  billing: { label: "Billing", icon: CreditCardIcon },
  integration: { label: "GoHighLevel", icon: PlugZapIcon },
  user: { label: "Users", icon: UsersIcon },
  security: { label: "Security", icon: ShieldCheckIcon },
};

export const KIND_ORDER: AuditKind[] = ["company", "module", "billing", "integration", "user", "security"];

/** Automated entries are written by "System". */
export const SYSTEM_ACTOR = "System";

/** One audit entry with its company resolved and the company name taken out of the target. */
export interface AuditRow {
  event: AuditEvent;
  company?: Company;
  detail: string;
}
