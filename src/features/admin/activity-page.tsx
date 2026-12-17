import { DownloadIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Page, PageHeader } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { FilterChips, FilterSelect, SearchInput, Toolbar } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { number, plural } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useCompanies, usePlatformStore } from "@/store";
import { AUDIT_KIND, type AuditKind, type AuditRow, KIND_ORDER, SYSTEM_ACTOR } from "./platform/activity/audit-kinds";
import { AuditTable } from "./platform/activity/audit-log";
import { auditDetail } from "./platform/selectors";

type KindFilter = AuditKind | "all";

function matches(row: AuditRow, query: string): boolean {
  if (!query) return true;
  const haystack = [row.event.action, row.event.target, row.event.actor, row.company?.name ?? ""].join(" ").toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

export default function AdminActivityPage(): ReactElement {
  const companies = useCompanies();
  const auditEvents = usePlatformStore((s) => s.auditEvents);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [companyId, setCompanyId] = useState<string>("all");
  const [showSystem, setShowSystem] = useState(true);

  const rows = useMemo<AuditRow[]>(() => {
    const byId = new Map(companies.map((company) => [company.id, company]));
    return auditEvents.map((event) => ({
      event,
      company: event.companyId ? byId.get(event.companyId) : undefined,
      detail: auditDetail(event),
    }));
  }, [companies, auditEvents]);

  const companyOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of rows) if (row.company) seen.set(row.company.id, row.company.name);
    return [...seen.entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([value, label]) => ({ value, label }));
  }, [rows]);

  // Everything but the kind filter, so each chip can say how many of the current results it holds.
  const narrowed = useMemo(
    () =>
      rows.filter(
        (row) =>
          (showSystem || row.event.actor !== SYSTEM_ACTOR) &&
          (companyId === "all" || row.event.companyId === companyId) &&
          matches(row, query.trim()),
      ),
    [rows, showSystem, companyId, query],
  );
  const visible = useMemo(
    () => (kind === "all" ? narrowed : narrowed.filter((row) => row.event.kind === kind)),
    [narrowed, kind],
  );

  const kindOptions = [
    { value: "all" as const, label: "All", count: narrowed.length },
    ...KIND_ORDER.map((value) => ({
      value,
      label: AUDIT_KIND[value].label,
      count: narrowed.filter((row) => row.event.kind === value).length,
    })),
  ];
  const systemCount = rows.filter((row) => row.event.actor === SYSTEM_ACTOR).length;

  return (
    <Page>
      <PageHeader
        actions={
          <Button
            onClick={() =>
              notify.success("Export started", `We’ll email you a CSV of the ${plural(visible.length, "event")} shown.`)
            }
            variant="outline"
          >
            <DownloadIcon aria-hidden="true" />
            Export
          </Button>
        }
        description="Every change to companies, modules, billing, integrations and staff access over the last 30 days — who made it, and when."
        title="Activity log"
      >
        {/* On phones the strip runs to the screen edges and fades where chips continue. */}
        <FilterChips
          className="max-sm:-mx-4 max-sm:px-4 max-sm:mask-fade-x"
          onChange={setKind}
          options={kindOptions}
          value={kind}
        />
      </PageHeader>

      <SectionCard
        action={<span className="nums text-muted-foreground text-xs">{plural(visible.length, "event")}</span>}
        description="Newest first, last 30 days"
        flush
        title="Events"
      >
        <div className="border-b px-4 py-3 sm:px-5">
          <Toolbar>
            <SearchInput className="flex-[1_1_12rem] lg:w-72 lg:flex-none" onChange={setQuery} placeholder="Search events" value={query} />
            <FilterSelect
              allLabel="All companies"
              label="Company"
              onChange={setCompanyId}
              options={companyOptions}
              value={companyId}
            />
            <label className="flex h-9 items-center gap-2.5 text-sm sm:ml-auto sm:h-8" htmlFor="audit-system">
              <Switch checked={showSystem} id="audit-system" onCheckedChange={setShowSystem} />
              System events
              <span className="nums text-muted-foreground text-xs">{number(systemCount)}</span>
            </label>
          </Toolbar>
        </div>
        <AuditTable rows={visible} />
      </SectionCard>
    </Page>
  );
}
