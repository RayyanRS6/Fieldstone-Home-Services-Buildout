import { startOfMonth, subMonths } from "date-fns";
import { BuildingIcon, EllipsisIcon, PlusIcon, PowerIcon, StoreIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { ToneBadge } from "@/components/shared/status-badge";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { OPEN_STAGE_IDS } from "@/data/pipeline";
import { PLAN_BY_ID } from "@/data/plans";
import { buildPeriodSource, totalsBetween } from "@/features/dashboard/period";
import { number, plural, shortDate } from "@/lib/format";
import { useCompanies, usePlatformStore, useSwitchCompany, useWorkspaceStore } from "@/store";
import type { Company, IndustryModule } from "@/types";
import { type ModuleScope, moduleActivatedAt, moduleScope } from "../selectors";
import { useModuleSwitch } from "../use-module-switch";
import { ActivateSheet } from "./activate-sheet";

interface Row {
  company: Company;
  scope: ModuleScope;
  since: string;
  openLeads: number;
  /** Revenue from this industry over the last 12 months, month to date included. */
  revenue: number;
}

const OPEN = new Set<string>(OPEN_STAGE_IDS);

/** Who runs the module, how much of it, since when, and what it brings them. */
function useRows(mod: IndustryModule, companies: readonly Company[]): Row[] {
  const workspaces = useWorkspaceStore((s) => s.byCompany);
  const auditEvents = usePlatformStore((s) => s.auditEvents);
  // The 12-month window is fixed when the tab opens; the totals follow the store from there.
  const [now] = useState(() => new Date());
  return useMemo(() => {
    const from = startOfMonth(subMonths(now, 11));
    return companies
      .filter((company) => company.modules.includes(mod.id))
      .map((company) => {
        const ws = workspaces[company.id];
        const revenue = ws ? (totalsBetween(buildPeriodSource(ws, now), from, now).revenueByModule[mod.id] ?? 0) : 0;
        return {
          company,
          scope: moduleScope(company, mod),
          since: moduleActivatedAt(company, mod.id, auditEvents),
          openLeads: ws ? ws.leads.filter((lead) => lead.moduleId === mod.id && OPEN.has(lead.stage)).length : 0,
          revenue: Math.round(revenue),
        };
      });
  }, [companies, workspaces, auditEvents, mod, now]);
}

function RowMenu({
  row,
  mod,
  onTurnOff,
}: {
  row: Row;
  mod: IndustryModule;
  onTurnOff: (company: Company) => void;
}): ReactElement {
  const navigate = useNavigate();
  const switchCompany = useSwitchCompany();
  const label = `Actions for ${row.company.name}`;
  return (
    <Menu>
      <Tooltip>
        <TooltipTrigger
          render={<MenuTrigger render={<Button aria-label={label} size="icon-sm" variant="ghost" />} />}
        >
          <EllipsisIcon aria-hidden="true" />
        </TooltipTrigger>
        <TooltipPopup>Actions</TooltipPopup>
      </Tooltip>
      <MenuPopup align="end" className={MENU_POPUP}>
        <MenuItem onClick={() => void navigate(paths.admin.company(row.company.id))}>
          <BuildingIcon aria-hidden="true" />
          View company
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
        <MenuSeparator />
        <MenuItem onClick={() => onTurnOff(row.company)} variant="destructive">
          <PowerIcon aria-hidden="true" />
          Turn off {mod.name}
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}

function ScopeCell({ scope }: { scope: ModuleScope }): ReactElement {
  return scope.scoped ? (
    <ToneBadge tone="info">{scope.label}</ToneBadge>
  ) : (
    <span className="text-muted-foreground">{scope.label}</span>
  );
}

export function CompaniesTab({ module: mod }: { module: IndustryModule }): ReactElement {
  const companies = useCompanies();
  const navigate = useNavigate();
  const moduleSwitch = useModuleSwitch();
  const [activating, setActivating] = useState(false);
  const rows = useRows(mod, companies);
  const candidates = useMemo(
    () => companies.filter((company) => !company.modules.includes(mod.id)),
    [companies, mod.id],
  );
  const narrowed = rows.filter((row) => row.scope.scoped).length;

  const columns = useMemo<DataTableColumn<Row>[]>(
    () => [
      {
        id: "company",
        header: "Company",
        cell: (row) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <CompanyAvatar company={row.company} size="sm" />
            <div className="min-w-0">
              <Link
                className="block truncate rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                to={paths.admin.company(row.company.id)}
              >
                {row.company.name}
              </Link>
              <div className="truncate text-muted-foreground text-xs">
                {row.company.city}, {row.company.state}
              </div>
            </div>
          </div>
        ),
        sortValue: (row) => row.company.name,
        // Takes whatever the nowrap columns leave; `max-w-0` lets the name truncate instead of pushing.
        className: "max-w-0 w-full min-w-48",
      },
      {
        id: "plan",
        header: "Plan",
        cell: (row) => PLAN_BY_ID[row.company.plan].name,
        sortValue: (row) => PLAN_BY_ID[row.company.plan].priceMonthly,
        hideBelow: "xl",
      },
      {
        id: "scope",
        header: "Service lines",
        cell: (row) => <ScopeCell scope={row.scope} />,
        sortValue: (row) => row.scope.granted,
      },
      {
        id: "since",
        header: "Since",
        cell: (row) => <span className="nums text-muted-foreground">{shortDate(row.since)}</span>,
        sortValue: (row) => row.since,
        hideBelow: "xl",
      },
      {
        id: "leads",
        header: "Open leads",
        cell: (row) => <span className="nums">{number(row.openLeads)}</span>,
        sortValue: (row) => row.openLeads,
        align: "right",
        hideBelow: "md",
      },
      {
        id: "revenue",
        header: "Revenue, 12 mo",
        cell: (row) =>
          row.revenue > 0 ? <Money className="font-medium" value={row.revenue} /> : <span className="text-muted-foreground">—</span>,
        sortValue: (row) => row.revenue,
        align: "right",
      },
      {
        id: "menu",
        header: <span className="sr-only">Actions</span>,
        cell: (row) => <RowMenu mod={mod} onTurnOff={(company) => moduleSwitch.request(company, mod.id)} row={row} />,
        align: "right",
        className: "w-12",
      },
    ],
    [mod, moduleSwitch],
  );

  const activate = (
    <ActivateButton
      disabled={candidates.length === 0}
      moduleName={mod.name}
      onClick={() => setActivating(true)}
    />
  );

  return (
    <>
      <SectionCard
        action={rows.length > 0 ? activate : undefined}
        description={
          rows.length > 0
            ? `${plural(rows.length, "company", "companies")}${narrowed > 0 ? ` · ${number(narrowed)} narrowed to some service lines` : ""}`
            : undefined
        }
        flush
        title={`Companies running ${mod.name}`}
      >
        <DataTable
          columns={columns}
          empty={
            <EmptyState
              action={activate}
              description={`Activate ${mod.name} for a company and its workspace gets the services, price book, templates and calculator.`}
              icon={BuildingIcon}
              title="No company runs this yet"
            />
          }
          getRowId={(row) => row.company.id}
          initialSort={{ id: "revenue", direction: "desc" }}
          mobileCard={(row) => (
            <div className="flex items-center gap-3">
              <CompanyAvatar company={row.company} size="md" />
              {/* Phone width: the revenue shares the name's line, so the meta gets the full width; nothing is cut off. */}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-pretty wrap-break-word font-medium text-sm">{row.company.name}</span>
                  {row.revenue > 0 && <Money className="shrink-0 font-medium text-sm" compact value={row.revenue} />}
                </div>
                <div className="text-pretty text-muted-foreground text-xs">
                  {row.scope.label}&nbsp;· <span className="whitespace-nowrap">{plural(row.openLeads, "open lead")}</span>
                </div>
              </div>
              <RowMenu mod={mod} onTurnOff={(company) => moduleSwitch.request(company, mod.id)} row={row} />
            </div>
          )}
          onRowClick={(row) => void navigate(paths.admin.company(row.company.id))}
          rows={rows}
        />
      </SectionCard>
      <ActivateSheet
        candidates={candidates}
        module={mod}
        onActivate={(company) => moduleSwitch.request(company, mod.id)}
        onOpenChange={setActivating}
        open={activating}
      />
      {moduleSwitch.dialog}
    </>
  );
}

function ActivateButton({
  disabled,
  moduleName,
  onClick,
}: {
  disabled: boolean;
  moduleName: string;
  onClick: () => void;
}): ReactElement {
  const button = (
    <Button data-testid="activate-module" disabled={disabled} onClick={onClick} size="sm" variant="outline">
      <PlusIcon aria-hidden="true" />
      <span className="sm:hidden">Activate</span>
      <span className="max-sm:hidden">Activate for a company</span>
    </Button>
  );
  if (!disabled) return button;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" tabIndex={0} />}>{button}</TooltipTrigger>
      <TooltipPopup>Every company already runs {moduleName}</TooltipPopup>
    </Tooltip>
  );
}
