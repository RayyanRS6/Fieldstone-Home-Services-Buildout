/**
 * Dev bench for the top-bar tools — open /__preview/shell.
 * A mock top bar with the real command menu, GoHighLevel sync indicator and
 * notification bell, plus buttons that run real store actions against the
 * selected company so every state can be seen without the full shell.
 */
import {
  ArrowRightIcon,
  CalculatorIcon,
  CircleCheckIcon,
  CommandIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { type ReactElement, useState } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import { Page, PageHeader } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { CommandMenu, CommandMenuTrigger } from "@/components/shell/command-menu";
import type { CommandSurface } from "@/components/shell/command-menu-sections";
import { useCommandMenu } from "@/components/shell/command-menu-store";
import { NotificationsPanel } from "@/components/shell/notifications-panel";
import { NotificationsPopover } from "@/components/shell/notifications-popover";
import { SyncIndicator } from "@/components/shell/sync-indicator";
import { Button } from "@/components/ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OPEN_STAGE_IDS } from "@/data/pipeline";
import { relativeTime } from "@/lib/format";
import { notify } from "@/lib/notify";
import {
  useCatalog,
  useCompanies,
  useCurrentCompany,
  useSwitchCompany,
  useSyncStatus,
  useWorkspace,
  useWorkspaceActions,
} from "@/store";

function CompanyPicker(): ReactElement {
  const companies = useCompanies();
  const company = useCurrentCompany();
  const switchCompany = useSwitchCompany();
  return (
    <Select
      items={companies.map((c) => ({ value: c.id, label: c.name }))}
      onValueChange={(value) => {
        if (typeof value === "string") switchCompany(value);
      }}
      value={company.id}
    >
      <SelectTrigger aria-label="Company" className="w-44 sm:w-60" data-testid="bench-company">
        <SelectValue />
      </SelectTrigger>
      <SelectPopup>
        {companies.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            {c.name}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

function StoreActions(): ReactElement {
  const { leads, customers, estimates, syncEvents } = useWorkspace();
  const catalog = useCatalog();
  const actions = useWorkspaceActions();
  const setMenuOpen = useCommandMenu((state) => state.setOpen);

  function moveLead(): void {
    const last = OPEN_STAGE_IDS.length - 1;
    const lead = [...leads]
      .filter((l) => {
        const at = OPEN_STAGE_IDS.indexOf(l.stage);
        return at >= 0 && at < last;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (!lead) {
      notify.info("No open lead to move");
      return;
    }
    actions.moveLead(lead.id, OPEN_STAGE_IDS[OPEN_STAGE_IDS.indexOf(lead.stage) + 1]);
  }

  function calculatorLead(): void {
    const entry = catalog.modules[0];
    const category = entry?.categories[0];
    const customer = customers[0];
    if (!entry || !category || !customer) {
      notify.info("This company sells nothing yet");
      return;
    }
    actions.addLead({
      customerId: customer.id,
      title: category.name,
      moduleId: entry.module.id,
      serviceCategory: category.name,
      value: 9800,
      source: "calculator",
      notes: "Built their own estimate in the price calculator.",
    });
  }

  function acceptEstimate(): void {
    const estimate = estimates.find((e) => e.status === "sent" || e.status === "viewed");
    if (!estimate) {
      notify.info("No sent estimate to accept");
      return;
    }
    actions.setEstimateStatus(estimate.id, "accepted");
  }

  /** Resolve every conflict and retry every failed push, to see the calm "Synced" state. */
  function clearSyncIssues(): void {
    for (const event of syncEvents) {
      if (event.status === "conflict" && !event.conflict?.resolved) actions.resolveConflict(event.id, "app");
      else if (event.status === "failed") actions.retrySync(event.id);
    }
  }

  return (
    <SectionCard description="Each button runs a real action on the selected company." title="Store actions">
      <div className="flex flex-wrap gap-2">
        <Button data-testid="bench-move-lead" onClick={moveLead} variant="outline">
          <ArrowRightIcon />
          Move a lead forward
        </Button>
        <Button data-testid="bench-calculator-lead" onClick={calculatorLead} variant="outline">
          <CalculatorIcon />
          Calculator lead
        </Button>
        <Button data-testid="bench-accept-estimate" onClick={acceptEstimate} variant="outline">
          <CircleCheckIcon />
          Accept an estimate
        </Button>
        <Button data-testid="bench-sync-now" onClick={() => actions.syncNow()} variant="outline">
          <RefreshCwIcon />
          Sync now
        </Button>
        <Button data-testid="bench-clear-issues" onClick={clearSyncIssues} variant="outline">
          <ShieldCheckIcon />
          Clear sync issues
        </Button>
        <Button data-testid="bench-open-menu" onClick={() => setMenuOpen(true)} variant="outline">
          <CommandIcon />
          Open command menu
        </Button>
      </div>
    </SectionCard>
  );
}

function SyncReadout(): ReactElement {
  const status = useSyncStatus();
  const company = useCurrentCompany();
  const rows: Array<[string, string]> = [
    ["Connection", company.ghl.status],
    ["State", status.state],
    ["In flight", String(status.inFlight)],
    ["Issues", `${status.issues} (${status.conflicts} conflicts, ${status.failed} failed)`],
    ["Retrying", String(status.retrying)],
    ["Last sync", status.lastSyncAt ? relativeTime(status.lastSyncAt) : "never"],
  ];
  return (
    <SectionCard description="useSyncStatus() for the selected company." title="Sync status">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div className="contents" key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-mono text-xs leading-5" data-testid={`bench-${label.toLowerCase().replace(/\s/g, "-")}`}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}

export default function PreviewShell(): ReactElement {
  const [surface, setSurface] = useState<CommandSurface>("workspace");
  const company = useCurrentCompany();

  return (
    <div className="min-h-svh bg-canvas">
      <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background/88 px-3 backdrop-blur sm:gap-3 sm:px-4">
        <BrandMark className="max-sm:hidden" />
        <CompanyPicker />
        <div className="flex flex-1 justify-end md:justify-center">
          <CommandMenuTrigger />
        </div>
        <SyncIndicator />
        <NotificationsPopover />
      </header>
      <CommandMenu surface={surface} />

      <Page width="narrow">
        <PageHeader
          description="The command menu, the GoHighLevel sync indicator and the notification bell, on the live store."
          eyebrow="Dev bench"
          title="Top bar tools"
        />
        <div className="grid gap-4">
          <StoreActions />
          <div className="grid gap-4 md:grid-cols-2">
            <SyncReadout />
            <SectionCard description="Which groups ⌘K offers." title="Command menu surface">
              <div className="flex flex-wrap gap-2">
                {(["workspace", "admin"] as const).map((value) => (
                  <Button
                    aria-pressed={surface === value}
                    className="max-w-full"
                    data-testid={`bench-surface-${value}`}
                    key={value}
                    onClick={() => setSurface(value)}
                    variant={surface === value ? "secondary" : "outline"}
                  >
                    <span className="truncate">
                      {value === "workspace" ? `Workspace · ${company.name}` : "Platform admin"}
                    </span>
                  </Button>
                ))}
              </div>
            </SectionCard>
          </div>
          <SectionCard description="What the bell shows for a company with no news yet." title="Notifications — empty">
            <div className="mx-auto w-full max-w-sm rounded-lg border bg-popover p-4 shadow-lg/5" data-testid="bench-empty-notifications">
              <NotificationsPanel notifications={[]} onMarkAllRead={() => undefined} onOpen={() => undefined} />
            </div>
          </SectionCard>
        </div>
      </Page>
    </div>
  );
}
