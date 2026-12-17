import { ArrowUpRightIcon, SendIcon } from "lucide-react";
import type { ReactElement } from "react";
import { GhlChip } from "@/components/shared/ghl";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { ToneBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { AUTOMATION_CATEGORY } from "@/data/labels";
import { firstName } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useCurrentUser } from "@/store";
import type { Automation, TeamMember } from "@/types";
import { CATEGORY_ICON } from "./meta";
import { PerformanceSection, RecentRuns, SheetSection } from "./run-history";
import { StepFlow } from "./step-flow";
import type { AutomationView, Connection } from "./use-automations";

export interface AutomationSheetProps {
  /** The workflow to show; kept while the sheet animates closed. */
  view: AutomationView | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connection: Connection;
  onToggle: (automationId: string) => void;
  now: number;
}

/** One workflow in full: its switch, the trigger and steps as GoHighLevel runs them, how it performs, and its last runs. */
export function AutomationSheet({ view, open, onOpenChange, connection, onToggle, now }: AutomationSheetProps): ReactElement {
  const company = useCurrentCompany();
  const user = useCurrentUser();
  const automation = view?.automation;

  return (
    <ResponsiveSheet
      className="flex flex-col gap-7"
      description={automation?.description}
      footer={automation && <SheetActions automation={automation} connection={connection} user={user} />}
      onOpenChange={onOpenChange}
      open={open && view !== undefined}
      size="lg"
      title={automation?.name ?? "Workflow"}
    >
      {view && automation && (
        <>
          <Overview automation={automation} connection={connection} onToggle={onToggle} />
          <SheetSection
            description="What GoHighLevel does, in order, each time the trigger happens"
            title="How it runs"
          >
            <StepFlow automation={automation} senderName={company.name} />
          </SheetSection>
          <PerformanceSection connection={connection} now={now} view={view} />
          <RecentRuns connection={connection} view={view} />
        </>
      )}
    </ResponsiveSheet>
  );
}

/** What the switch means right now, in one line. */
function statusLine(automation: Automation, connection: Connection): string {
  if (connection.paused) {
    return automation.enabled
      ? "Not running while the workspace is suspended. It picks up again once it’s reactivated."
      : "Paused. Switch it on and it runs once the workspace is reactivated.";
  }
  if (!automation.enabled) {
    return connection.status === "pending"
      ? "Paused. Switch it on and it runs once GoHighLevel is connected."
      : "Paused. GoHighLevel ignores its trigger until it’s back on.";
  }
  if (connection.live) return "Published in GoHighLevel and running on its own.";
  return connection.status === "pending"
    ? "Ready to run once GoHighLevel is connected."
    : "Not running while GoHighLevel is disconnected.";
}

function Overview({
  automation,
  connection,
  onToggle,
}: {
  automation: Automation;
  connection: Connection;
  onToggle: (automationId: string) => void;
}): ReactElement {
  const CategoryIcon = CATEGORY_ICON[automation.category];
  const switchId = `automation-switch-${automation.id}`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToneBadge tone="neutral">
          <CategoryIcon aria-hidden="true" />
          {AUTOMATION_CATEGORY[automation.category]}
        </ToneBadge>
        <GhlChip className="max-w-full">
          <span className="truncate">{automation.ghlWorkflowName}</span>
        </GhlChip>
      </div>
      <div
        className={cn(
          "flex items-center justify-between gap-4 rounded-xl border px-3.5 py-3 transition-colors duration-200",
          automation.enabled && connection.live && "border-success/32 bg-success/4",
        )}
      >
        <label className="min-w-0 flex-1 cursor-pointer" htmlFor={switchId}>
          <span className="block font-medium text-sm leading-5">
            {automation.enabled ? "On" : "Paused"}
          </span>
          <span className="block text-pretty text-muted-foreground text-xs leading-4">{statusLine(automation, connection)}</span>
        </label>
        <Switch
          checked={automation.enabled}
          className="relative pointer-coarse:after:absolute pointer-coarse:after:-inset-3"
          id={switchId}
          onCheckedChange={() => onToggle(automation.id)}
        />
      </div>
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-muted-foreground text-xs leading-4">
        GoHighLevel workflow ID
        <span className="min-w-0 break-all font-mono text-foreground">{automation.ghlWorkflowId}</span>
      </p>
    </div>
  );
}

function SheetActions({
  automation,
  connection,
  user,
}: {
  automation: Automation;
  connection: Connection;
  user: TeamMember;
}): ReactElement {
  const sendTest = (): void => {
    const first = automation.steps.find((step) => step.type === "sms" || step.type === "email" || step.type === "notify_team");
    const what =
      first?.type === "sms"
        ? `a text to ${user.phone}`
        : first?.type === "email"
          ? `an email to ${user.email}`
          : first?.type === "notify_team"
            ? `the team alert to ${firstName(user.name)}`
            : "a test run";
    notify.success(
      `Test of “${automation.name}” sent`,
      `GoHighLevel is sending ${what}. Tests skip the waits and don’t count as runs.`,
    );
  };
  const editInGhl = (): void => {
    notify.info(
      "Edit it in GoHighLevel",
      `Steps, timing and message copy for “${automation.ghlWorkflowName}” are edited in GoHighLevel’s workflow builder (${connection.locationName}). Changes show up here after the next sync.`,
    );
  };

  return (
    <>
      {!connection.live && (
        <p className="text-pretty text-muted-foreground text-xs leading-4 sm:me-auto sm:self-center">
          {connection.paused
            ? "Tests can be sent once the workspace is reactivated."
            : connection.status === "pending"
              ? "Tests can be sent once GoHighLevel is connected."
              : "Reconnect GoHighLevel to send a test."}
        </p>
      )}
      {connection.status !== "pending" && (
        <Button onClick={editInGhl} variant="outline">
          Edit in GoHighLevel
          <ArrowUpRightIcon aria-hidden="true" />
        </Button>
      )}
      <Button disabled={!connection.live} onClick={sendTest}>
        <SendIcon aria-hidden="true" />
        Send test
      </Button>
    </>
  );
}
