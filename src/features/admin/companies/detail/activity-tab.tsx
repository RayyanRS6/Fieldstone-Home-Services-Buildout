import { HistoryIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { type DataTableColumn, DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { FilterChips } from "@/components/shared/toolbar";
import { Badge } from "@/components/ui/badge";
import { dateTime, plural, relativeTime } from "@/lib/format";
import { usePlatformStore } from "@/store";
import type { AuditEvent, Company } from "@/types";
import { AUDIT_KIND, type AuditKind, KIND_ORDER } from "../../platform/activity/audit-kinds";
import { auditDetail } from "../../platform/selectors";
import { AuditKindIcon, auditFor } from "../audit";

const COLUMNS: DataTableColumn<AuditEvent>[] = [
  {
    id: "time",
    header: "Time",
    cell: (event) => (
      <span className="flex flex-col">
        <span className="nums text-sm">{relativeTime(event.at)}</span>
        <span className="nums text-muted-foreground text-xs">{dateTime(event.at)}</span>
      </span>
    ),
    sortValue: (event) => event.at,
    className: "w-40",
  },
  {
    id: "action",
    header: "Action",
    cell: (event) => (
      <span className="flex min-w-0 items-center gap-3">
        <AuditKindIcon kind={event.kind} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-sm">{event.action}</span>
          <span className="truncate text-muted-foreground text-xs">{auditDetail(event)}</span>
        </span>
      </span>
    ),
    // Takes the width the other (fixed or nowrap) columns leave; `max-w-0` lets its text truncate.
    className: "max-w-0 w-full",
  },
  {
    id: "actor",
    header: "By",
    cell: (event) => <span className="text-sm">{event.actor}</span>,
    sortValue: (event) => event.actor,
    hideBelow: "md",
  },
  {
    id: "kind",
    header: "Kind",
    cell: (event) => <Badge variant="outline">{AUDIT_KIND[event.kind].label}</Badge>,
    sortValue: (event) => event.kind,
    hideBelow: "lg",
    align: "right",
  },
];

/** Our audit log, narrowed to this company, filterable by kind. */
export function ActivityTab({ company }: { company: Company }): ReactElement {
  const auditEvents = usePlatformStore((s) => s.auditEvents);
  const events = useMemo(() => auditFor(auditEvents, company.id), [auditEvents, company.id]);
  const [kind, setKind] = useState<AuditKind | "all">("all");
  const kinds = KIND_ORDER.filter((k) => events.some((event) => event.kind === k));
  const rows = kind === "all" ? events : events.filter((event) => event.kind === kind);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {kinds.length > 1 && (
        <FilterChips
          className="max-sm:-mx-4 max-sm:px-4 max-sm:mask-fade-x"
          onChange={setKind}
          options={[
            { value: "all", label: "All", count: events.length },
            ...kinds.map((k) => ({ value: k, label: AUDIT_KIND[k].label, count: events.filter((e) => e.kind === k).length })),
          ]}
          value={kind}
        />
      )}
      <SectionCard
        description={events.length > 0 ? `${plural(rows.length, "event")} in the last 30 days` : "Last 30 days"}
        flush
        title="Admin activity"
      >
        <DataTable
          columns={COLUMNS}
          empty={
            <EmptyState
              compact
              description="Plan changes, industry switches, billing runs and GoHighLevel events for this company appear here."
              icon={HistoryIcon}
              title="No admin activity in the last 30 days"
            />
          }
          getRowId={(event) => event.id}
          initialSort={{ id: "time", direction: "desc" }}
          mobileCard={(event) => (
            <div className="flex items-start gap-3">
              <AuditKindIcon kind={event.kind} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="font-medium text-sm">{event.action}</span>
                <span className="text-muted-foreground text-xs">
                  {auditDetail(event)} · {event.actor}
                </span>
              </div>
              <span className="nums shrink-0 text-muted-foreground text-xs">{relativeTime(event.at)}</span>
            </div>
          )}
          pageSize={12}
          rows={rows}
        />
      </SectionCard>
    </div>
  );
}
