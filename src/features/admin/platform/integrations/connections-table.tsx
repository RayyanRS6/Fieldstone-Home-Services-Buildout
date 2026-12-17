import { EllipsisIcon, PlugZapIcon, ShieldCheckIcon, StoreIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { GhlStatusBadge, ToneDot } from "@/components/shared/status-badge";
import { FilterChips } from "@/components/shared/toolbar";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { GHL_STATUS, type Tone } from "@/data/labels";
import { compact, dateTime, number, plural, relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSwitchCompany } from "@/store";
import type { GhlConnection, GhlStatus } from "@/types";
import { type ConnectionRow, STATUS_RANK } from "./connections";

type StatusFilter = GhlStatus | "all";

const FILTER_ORDER: GhlStatus[] = ["disconnected", "degraded", "pending", "connected"];

const WEBHOOKS: Record<GhlConnection["webhooks"], { label: string; tone: Tone }> = {
  healthy: { label: "Healthy", tone: "success" },
  failing: { label: "Failing", tone: "error" },
  not_configured: { label: "Not set up", tone: "neutral" },
};

/** Quiet at zero, amber once errors appear, red when they pile up. */
function errorTone(errors: number): string {
  if (errors === 0) return "text-muted-foreground";
  return errors >= 10 ? "text-destructive-foreground font-medium" : "text-warning-foreground font-medium";
}

function LastSync({ at }: { at?: string }): ReactElement {
  if (!at) return <span className="text-muted-foreground">Never</span>;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="nums cursor-default" />}>{relativeTime(at)}</TooltipTrigger>
      <TooltipPopup>{dateTime(at)}</TooltipPopup>
    </Tooltip>
  );
}

function SyncedObjects({ ghl }: { ghl: GhlConnection }): ReactElement {
  if (ghl.contactsSynced + ghl.opportunitiesSynced + ghl.appointmentsSynced === 0) {
    return <span className="text-muted-foreground">Nothing yet</span>;
  }
  return (
    <div className="nums whitespace-nowrap leading-5">
      <div>{number(ghl.contactsSynced)} contacts</div>
      <div className="text-muted-foreground text-xs">
        {compact(ghl.opportunitiesSynced)} opps · {compact(ghl.appointmentsSynced)} appts
      </div>
    </div>
  );
}

function Issues({ row }: { row: ConnectionRow }): ReactElement {
  const { ghl } = row;
  const note =
    row.queued > 0
      ? `${number(row.queued)} queued`
      : row.needsReview > 0
        ? `${number(row.needsReview)} to review`
        : undefined;
  return (
    <div className="nums leading-5">
      <div className={errorTone(ghl.errors24h)}>{ghl.status === "pending" ? "—" : number(ghl.errors24h)}</div>
      {note && <div className="text-muted-foreground text-xs">{note}</div>}
    </div>
  );
}

function RowMenu({ row }: { row: ConnectionRow }): ReactElement {
  const navigate = useNavigate();
  const switchCompany = useSwitchCompany();
  return (
    <Menu>
      <Tooltip>
        <TooltipTrigger
          render={
            <MenuTrigger
              render={<Button aria-label={`Actions for ${row.company.name}`} size="icon-sm" variant="ghost" />}
            />
          }
        >
          <EllipsisIcon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipPopup>Actions</TooltipPopup>
      </Tooltip>
      <MenuPopup align="end" className={MENU_POPUP}>
        <MenuItem onClick={() => void navigate(`${paths.admin.company(row.company.id)}?tab=ghl`)}>
          <ShieldCheckIcon aria-hidden="true" />
          Review connection
        </MenuItem>
        <MenuItem
          onClick={() => {
            switchCompany(row.company.id);
            void navigate(paths.app.root);
          }}
        >
          <StoreIcon aria-hidden="true" />
          Open workspace
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

/** One row per tenant, problems first, with the numbers an integrations engineer checks. */
export function ConnectionsTable({ rows }: { rows: readonly ConnectionRow[] }): ReactElement {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<StatusFilter>("all");

  const options = useMemo(
    () => [
      { value: "all" as const, label: "All", count: rows.length },
      ...FILTER_ORDER.map((status) => ({
        value: status,
        label: GHL_STATUS[status].label,
        count: rows.filter((row) => row.ghl.status === status).length,
      })).filter((option) => option.count > 0),
    ],
    [rows],
  );
  const visible = useMemo(
    () => (filter === "all" ? [...rows] : rows.filter((row) => row.ghl.status === filter)),
    [rows, filter],
  );

  const columns = useMemo<DataTableColumn<ConnectionRow>[]>(
    () => [
      {
        id: "company",
        header: "Company · sub-account",
        cell: (row) => (
          <div className="flex min-w-0 items-center gap-3">
            <CompanyAvatar company={row.company} />
            <div className="min-w-0 leading-5">
              <Link
                className="block truncate rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                to={`${paths.admin.company(row.company.id)}?tab=ghl`}
              >
                {row.company.name}
              </Link>
              {/* The sub-account is named after the company, so only its id and token show: the id truncates, the token's last four always show. */}
              {row.ghl.locationId ? (
                <div className="flex gap-1.5 font-mono text-muted-foreground text-xs">
                  <span className="min-w-0 truncate">{row.ghl.locationId}</span>
                  <span
                    aria-label={row.ghl.tokenLast4 ? `Token ending ${row.ghl.tokenLast4}` : "No token yet"}
                    className="shrink-0"
                  >
                    · {row.ghl.tokenLast4 ? `••••${row.ghl.tokenLast4}` : "no token"}
                  </span>
                </div>
              ) : (
                <div className="text-muted-foreground text-xs">No sub-account linked</div>
              )}
            </div>
          </div>
        ),
        sortValue: (row) => row.company.name,
        // Takes whatever the nowrap columns leave; `max-w-0` lets the name truncate instead of pushing.
        className: "max-w-0 w-full min-w-52",
      },
      {
        id: "status",
        header: "Status",
        cell: (row) => <GhlStatusBadge status={row.ghl.status} />,
        sortValue: (row) => STATUS_RANK[row.ghl.status],
      },
      {
        id: "last",
        header: "Last sync",
        cell: (row) => <LastSync at={row.lastSyncAt} />,
        sortValue: (row) => row.lastSyncAt ?? "",
        hideBelow: "md",
      },
      {
        id: "objects",
        header: "Synced",
        cell: (row) => <SyncedObjects ghl={row.ghl} />,
        sortValue: (row) => row.ghl.contactsSynced,
        // Needs a full desktop width next to everything else (shown from 1440px).
        className: "max-[90rem]:hidden",
      },
      {
        id: "errors",
        header: "Errors, 24h",
        cell: (row) => <Issues row={row} />,
        sortValue: (row) => row.ghl.errors24h,
        align: "right",
      },
      {
        id: "latency",
        header: "Latency",
        cell: (row) =>
          row.ghl.avgLatencyMs > 0 ? (
            <span className={cn("nums", row.ghl.avgLatencyMs >= 1000 ? "text-warning-foreground" : "text-muted-foreground")}>
              {number(row.ghl.avgLatencyMs)} ms
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
        sortValue: (row) => row.ghl.avgLatencyMs,
        align: "right",
        hideBelow: "xl",
      },
      {
        id: "webhooks",
        header: "Webhooks",
        cell: (row) => (
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <ToneDot className="size-1.5" tone={WEBHOOKS[row.ghl.webhooks].tone} />
            {WEBHOOKS[row.ghl.webhooks].label}
          </span>
        ),
        sortValue: (row) => row.ghl.webhooks,
        hideBelow: "xl",
      },
      {
        id: "menu",
        header: <span className="sr-only">Actions</span>,
        cell: (row) => <RowMenu row={row} />,
        align: "right",
        className: "w-12",
      },
    ],
    [],
  );

  return (
    <SectionCard
      action={<span className="nums text-muted-foreground text-xs">{plural(rows.length, "tenant")}</span>}
      description="Each company’s link to its own sub-account. Problems sort first."
      flush
      title="Connections"
    >
      <div className="border-b px-4 py-3 sm:px-5">
        <FilterChips
          className="max-sm:-mx-4 max-sm:px-4 max-sm:mask-fade-x"
          onChange={setFilter}
          options={options}
          value={filter}
        />
      </div>
      <DataTable
        columns={columns}
        empty={<EmptyState compact icon={PlugZapIcon} title="No connections in this state" />}
        getRowId={(row) => row.company.id}
        mobileCard={(row) => (
          <div className="flex items-start gap-3">
            <CompanyAvatar company={row.company} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate font-medium text-sm">{row.company.name}</span>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <GhlStatusBadge size="sm" status={row.ghl.status} />
                <span className="nums text-muted-foreground text-xs">
                  {row.ghl.status === "pending"
                    ? "Waiting for a token"
                    : `${row.lastSyncAt ? relativeTime(row.lastSyncAt) : "Never synced"} · ${
                        row.queued > 0 ? `${number(row.queued)} queued` : plural(row.ghl.errors24h, "error")
                      }`}
                </span>
              </div>
            </div>
            <RowMenu row={row} />
          </div>
        )}
        onRowClick={(row) => void navigate(`${paths.admin.company(row.company.id)}?tab=ghl`)}
        rows={visible}
      />
    </SectionCard>
  );
}
