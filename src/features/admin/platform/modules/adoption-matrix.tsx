import { type CSSProperties, type ReactElement, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { ModuleIcon } from "@/components/shared/module-badge";
import { Money } from "@/components/shared/money";
import { SectionCard } from "@/components/shared/section-card";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { LIVE_MODULES } from "@/data/modules";
import { PLAN_BY_ID } from "@/data/plans";
import { COMPANY_STATUS } from "@/data/labels";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Company, IndustryModule, ModuleId } from "@/types";
import { moduleScope, mrrChange } from "../selectors";

type DotState = "full" | "scoped" | "off";

/** One dot drawn three ways, so switching animates between them instead of swapping elements. */
function Dot({ state, color }: { state: DotState; color: string }): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block size-3.5 rounded-full border-2 transition-[background-color,border-color,scale] duration-200 ease-(--ease-out-quint) group-active/dot:scale-85",
        state === "full" && "border-(--dot) bg-(--dot)",
        // Half filled: the module is narrowed to some of its service lines.
        state === "scoped" && "border-(--dot) bg-[linear-gradient(90deg,var(--dot)_50%,transparent_50%)]",
        state === "off" && "border-muted-foreground/24 group-hover/dot:border-(--dot)",
      )}
      style={{ "--dot": color } as CSSProperties}
    />
  );
}

function AdoptionDot({
  company,
  module: mod,
  onToggle,
}: {
  company: Company;
  module: IndustryModule;
  onToggle: (company: Company, moduleId: ModuleId) => void;
}): ReactElement {
  const active = company.modules.includes(mod.id);
  const scope = active ? moduleScope(company, mod) : undefined;
  const change = mrrChange(company, mod.id);
  const state: DotState = !active ? "off" : scope?.scoped ? "scoped" : "full";
  const tip = active
    ? `${scope?.label ?? "All service lines"} · click to turn off`
    : `Not active · ${change > 0 ? `+${money(change)}/mo` : "included in the plan"}`;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            aria-label={`${mod.name} for ${company.name}`}
            aria-pressed={active}
            className="group/dot relative inline-flex size-8 items-center justify-center rounded-lg outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5"
            data-module={mod.id}
            data-state={state}
            data-testid="adoption-dot"
            onClick={() => onToggle(company, mod.id)}
            type="button"
          />
        }
      >
        <Dot color={mod.tone.color} state={state} />
      </TooltipTrigger>
      <TooltipPopup>{tip}</TooltipPopup>
    </Tooltip>
  );
}

function CompanyCell({ company }: { company: Company }): ReactElement {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <CompanyAvatar company={company} size="sm" />
      <div className="min-w-0 max-w-36 sm:max-w-56">
        <Link
          className="block truncate rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          to={paths.admin.company(company.id)}
        >
          {company.name}
        </Link>
        <div className="truncate text-muted-foreground text-xs">
          {PLAN_BY_ID[company.plan].name}
          {company.status !== "active" && ` · ${COMPANY_STATUS[company.status].label}`}
        </div>
      </div>
    </div>
  );
}

function Legend(): ReactElement {
  const items: { state: DotState; label: string }[] = [
    { state: "full", label: "All service lines" },
    { state: "scoped", label: "Narrowed to some service lines" },
    { state: "off", label: "Not active" },
  ];
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {items.map((item) => (
          <li className="flex items-center gap-1.5" key={item.state}>
            <Dot color="var(--muted-foreground)" state={item.state} />
            {item.label}
          </li>
        ))}
      </ul>
      <span>Billing and seat limits follow every switch.</span>
    </div>
  );
}

/**
 * Companies × live industries in one grid: the whole landscape at a glance,
 * and every dot a switch. Sorted by name, so a row never jumps when it changes.
 */
export function AdoptionMatrix({
  companies,
  onToggle,
}: {
  companies: readonly Company[];
  onToggle: (company: Company, moduleId: ModuleId) => void;
}): ReactElement {
  const rows = useMemo(() => [...companies].sort((a, b) => a.name.localeCompare(b.name)), [companies]);

  const columns = useMemo<DataTableColumn<Company>[]>(
    () => [
      {
        id: "company",
        header: "Company",
        cell: (company) => <CompanyCell company={company} />,
        // Pinned while the industries scroll sideways on a phone.
        className: "sticky start-0 z-10 bg-card",
      },
      ...LIVE_MODULES.map<DataTableColumn<Company>>((mod) => ({
        id: mod.id,
        header: (
          <span className="inline-flex items-center gap-1.5">
            <ModuleIcon moduleId={mod.id} size="sm" />
            <span className="max-xl:sr-only">{mod.name}</span>
          </span>
        ),
        cell: (company) => <AdoptionDot company={company} module={mod} onToggle={onToggle} />,
        align: "center",
        className: "min-w-16",
      })),
      {
        id: "mrr",
        header: "MRR",
        cell: (company) => <Money className="font-medium" value={company.mrr} />,
        align: "right",
        className: "min-w-20",
      },
    ],
    [onToggle],
  );

  return (
    <SectionCard
      description="Every company and the industries it runs. Click a dot to switch an industry on or off."
      flush
      footer={<Legend />}
      title="Adoption matrix"
    >
      <div data-testid="adoption-matrix">
        <DataTable columns={columns} getRowId={(company) => company.id} rows={rows} />
      </div>
    </SectionCard>
  );
}
