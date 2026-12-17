import {
  BellIcon,
  BellRingIcon,
  HourglassIcon,
  type LucideIcon,
  MailIcon,
  MegaphoneIcon,
  MessageSquareReplyIcon,
  MessageSquareTextIcon,
  SplitIcon,
  SquareCheckIcon,
  StarIcon,
  TagIcon,
  UsersIcon,
} from "lucide-react";
import { percent } from "@/lib/format";
import type { AutomationCategory, AutomationStep, AutomationStepType } from "@/types";

/** Category order for the filter chips (labels come from AUTOMATION_CATEGORY). */
export const CATEGORY_ORDER: readonly AutomationCategory[] = ["follow_up", "reminder", "notification", "review", "internal"];

export const CATEGORY_ICON: Record<AutomationCategory, LucideIcon> = {
  follow_up: MessageSquareReplyIcon,
  reminder: BellRingIcon,
  notification: MegaphoneIcon,
  review: StarIcon,
  internal: UsersIcon,
};

export const STEP_META: Record<AutomationStepType, { icon: LucideIcon; label: string }> = {
  sms: { icon: MessageSquareTextIcon, label: "Text message" },
  email: { icon: MailIcon, label: "Email" },
  wait: { icon: HourglassIcon, label: "Wait" },
  task: { icon: SquareCheckIcon, label: "Task" },
  tag: { icon: TagIcon, label: "Tag" },
  condition: { icon: SplitIcon, label: "Condition" },
  notify_team: { icon: BellIcon, label: "Team alert" },
};

const UNIT_SHORT: Record<string, string> = { minute: "m", hour: "h", day: "d", week: "w" };

/** "10 minutes" → "10m" · "3 days" → "3d" · "until 2 hours before the appointment" → "2h before". */
export function shortWait(detail: string): string {
  const plain = /^(\d+)\s*(minute|hour|day|week)s?$/i.exec(detail.trim());
  if (plain) return `${plain[1]}${UNIT_SHORT[plain[2].toLowerCase()]}`;
  const until = /until\s+(\d+)\s*(minute|hour|day|week)s?\s+before/i.exec(detail);
  if (until) return `${until[1]}${UNIT_SHORT[until[2].toLowerCase()]} before`;
  return "Wait";
}

/** "Subject: Your estimate is ready. View it online…" → its subject line and the rest. */
export function splitEmail(detail: string): { subject?: string; body: string } {
  const match = /^Subject:\s*(.+?[.?!])(?:\s+([\s\S]*))?$/.exec(detail.trim());
  if (!match) return { body: detail };
  // A subject line keeps a question mark but drops a closing full stop.
  const subject = match[1].endsWith(".") ? match[1].slice(0, -1) : match[1];
  return { subject, body: match[2] ?? "" };
}

/** Customer-facing messages a run sends: steps after a condition only go out for some contacts, so they count half. */
export function messagesPerRun(steps: readonly AutomationStep[]): number {
  let gated = false;
  let total = 0;
  for (const step of steps) {
    if (step.type === "condition") gated = true;
    else if (step.type === "sms" || step.type === "email") total += gated ? 0.5 : 1;
  }
  return total;
}

/** 0.986 → "98.6%" · 1 → "100%". */
export function formatSuccess(rate: number): string {
  return rate >= 0.9995 ? "100%" : percent(rate, 1);
}

/** One-line summary of the steps for screen readers and hover titles. */
export function describeSteps(steps: readonly AutomationStep[]): string {
  return steps.map((step) => step.label).join(", then ");
}
