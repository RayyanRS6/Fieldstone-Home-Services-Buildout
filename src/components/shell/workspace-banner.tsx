/**
 * A slim strip under the workspace top bar when the open company is not in a
 * normal state — trial, onboarding, past due, suspended, GoHighLevel down.
 * One at a time, the most serious first; dismissible per company and state.
 */
import { differenceInCalendarDays, parseISO } from "date-fns";
import type { LucideIcon } from "lucide-react";
import { ArrowRightIcon, CreditCardIcon, HourglassIcon, PauseCircleIcon, PlugZapIcon, UnplugIcon, XIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { create } from "zustand";
import { paths } from "@/app/paths";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { PLAN_BY_ID } from "@/data/plans";
import { cn } from "@/lib/utils";
import { useCurrentCompany } from "@/store";
import type { Company } from "@/types";

type NoticeTone = "info" | "warning" | "error" | "neutral";

export interface WorkspaceNotice {
  /** Company + state, so dismissing one never hides another. */
  id: string;
  tone: NoticeTone;
  icon: LucideIcon;
  title: string;
  /** The same message for phones. */
  short: string;
  /** Second sentence, shown on wide screens. */
  detail?: string;
  action?: { label: string; to: string };
}

const TONE: Record<NoticeTone, { strip: string; ink: string }> = {
  info: { strip: "bg-info/6 dark:bg-info/12", ink: "text-info-foreground" },
  warning: { strip: "bg-warning/8 dark:bg-warning/14", ink: "text-warning-foreground" },
  error: { strip: "bg-destructive/6 dark:bg-destructive/14", ink: "text-destructive-foreground" },
  neutral: { strip: "bg-muted", ink: "text-muted-foreground" },
};

function trialTitle(daysLeft: number): string {
  if (daysLeft > 1) return `Trial ends in ${daysLeft} days`;
  return daysLeft === 1 ? "Trial ends tomorrow" : "Trial ends today";
}

function noticeFor(company: Company): WorkspaceNotice | undefined {
  const id = (state: string): string => `${company.id}:${state}`;
  const integrations = paths.app.settingsTab("integrations");
  if (company.status === "suspended") {
    // A billing suspension pauses GoHighLevel sync, automations and everything customer-facing; the team keeps
    // working here and its changes queue until the account is reinstated.
    return {
      id: id("suspended"),
      tone: "neutral",
      icon: PauseCircleIcon,
      title: "This workspace is suspended",
      // Beside "Manage in admin" on a phone, the longer title would be cut short.
      short: "Suspended",
      detail: "Sync, automations and online estimates are paused — your changes are queued.",
      action: { label: "Manage in admin", to: paths.admin.company(company.id) },
    };
  }
  if (company.status === "past_due") {
    return {
      id: id("past_due"),
      tone: "error",
      icon: CreditCardIcon,
      title: "Payment is past due",
      short: "Payment is past due",
      detail: "Update billing to avoid an interruption.",
    };
  }
  if (company.ghl.status === "disconnected") {
    return {
      id: id("ghl_disconnected"),
      tone: "warning",
      icon: UnplugIcon,
      title: "GoHighLevel is disconnected — changes are being queued",
      short: "GoHighLevel disconnected",
      action: { label: "Reconnect", to: integrations },
    };
  }
  // Only until it is connected: an onboarding company that connected through the wizard has nothing left to do here.
  if (company.ghl.status === "pending") {
    return {
      id: id("ghl_pending"),
      tone: "info",
      icon: PlugZapIcon,
      title: "Connect GoHighLevel to start syncing",
      short: "GoHighLevel isn't connected",
      detail: "Leads, contacts and appointments sync once it is.",
      action: { label: "Connect", to: integrations },
    };
  }
  if (company.status === "trial" && company.trialEndsAt) {
    const title = trialTitle(differenceInCalendarDays(parseISO(company.trialEndsAt), new Date()));
    return {
      id: id("trial"),
      tone: "info",
      icon: HourglassIcon,
      title,
      short: title,
      detail: `You're trying the ${PLAN_BY_ID[company.plan].name} plan.`,
    };
  }
  return undefined;
}

/** Notices dismissed this session. */
const useDismissed = create<{ ids: readonly string[] }>()(() => ({ ids: [] }));

/** The notice the open company should show, unless it was dismissed. */
export function useWorkspaceNotice(): WorkspaceNotice | undefined {
  const company = useCurrentCompany();
  const dismissed = useDismissed((s) => s.ids);
  const notice = noticeFor(company);
  return notice && !dismissed.includes(notice.id) ? notice : undefined;
}

export function WorkspaceBanner({ notice }: { notice: WorkspaceNotice }): ReactElement {
  const Icon = notice.icon;
  const tone = TONE[notice.tone];
  return (
    <div
      className={cn("flex h-10 shrink-0 items-center gap-2.5 border-b ps-4 pe-2 text-sm md:ps-5 print:hidden", tone.strip)}
      role="status"
    >
      <Icon aria-hidden="true" className={cn("size-4 shrink-0", tone.ink)} />
      <p className="min-w-0 flex-1 truncate">
        <span className="font-medium max-sm:hidden">{notice.title}</span>
        <span className="font-medium sm:hidden">{notice.short}</span>
        {notice.detail && (
          <span className="text-muted-foreground max-lg:hidden">
            <span aria-hidden="true" className="mx-2 opacity-60">
              ·
            </span>
            {notice.detail}
          </span>
        )}
      </p>
      {notice.action && (
        <Link
          className={cn(
            // 28px tall inside the 40px strip, with an invisible 44px hit area on touch screens.
            "group/action relative inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 font-medium outline-none transition-colors pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2 hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring",
            tone.ink,
          )}
          to={notice.action.to}
        >
          {notice.action.label}
          <ArrowRightIcon
            aria-hidden="true"
            className="size-3.5 transition-transform duration-200 ease-(--ease-out-quint) group-hover/action:translate-x-0.5"
          />
        </Link>
      )}
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="Dismiss"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => useDismissed.setState((s) => ({ ids: [...s.ids, notice.id] }))}
              size="icon-xs"
              variant="ghost"
            />
          }
        >
          <XIcon />
        </TooltipTrigger>
        <TooltipPopup>Dismiss</TooltipPopup>
      </Tooltip>
    </div>
  );
}
