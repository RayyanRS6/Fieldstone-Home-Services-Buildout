import { PlusIcon } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { linkParams } from "@/app/paths";
import { DateRangeSelect } from "@/components/shared/date-fields";
import type { DateRangePreset } from "@/components/shared/date-range";
import { Page, PageHeader } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { useCurrentCompany, useLookups } from "@/store";
import type { ExpenseCategory } from "@/types";
import { ExpenseSheet } from "./expenses/expense-sheet";
import { ExpensesTab } from "./expenses/expenses-tab";
import { JobsTab } from "./jobs/jobs-tab";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  type ExpenseFilters,
  type ExpenseStatus,
  NO_FILTERS,
} from "./model/expenses";
import { OverviewTab } from "./overview/overview-tab";
import { CATEGORY_PARAM, FINANCE_TABS, type FinanceTab, parseTab, STATUS_PARAM, TAB_PARAM } from "./tabs";
import { useFinancePeriod } from "./use-finance";

/** Params a link adds for one visit: applied once, then cleared. */
const ONE_SHOT_PARAMS = [linkParams.new, linkParams.job, CATEGORY_PARAM, STATUS_PARAM] as const;

const hasOneShotParams = (params: URLSearchParams): boolean => ONE_SHOT_PARAMS.some((key) => params.has(key));

const isCategory = (value: string | null): value is ExpenseCategory =>
  EXPENSE_CATEGORIES.some((category) => category === value);
const isStatus = (value: string | null): value is ExpenseStatus =>
  EXPENSE_STATUSES.some((status) => status === value);

interface SheetState {
  open: boolean;
  /** The job a deep link started the expense on. */
  jobId?: string;
}

/**
 * Finance — what the business earns, spends and keeps. The period select
 * drives every number on the page; the tab lives in the URL.
 */
export default function FinancePage(): ReactElement {
  const company = useCurrentCompany();
  const lookups = useLookups();
  const [searchParams, setSearchParams] = useSearchParams();
  // A deep link into the expense list lands on it — decided while rendering, so the tabs mount on the right one.
  const tab = parseTab(searchParams.get(TAB_PARAM) ?? (hasOneShotParams(searchParams) ? "expenses" : null));
  const [preset, setPreset] = useState<DateRangePreset>("30d");
  const period = useFinancePeriod(preset);
  const [filters, setFilters] = useState<ExpenseFilters>(NO_FILTERS);
  const [sheet, setSheet] = useState<SheetState>({ open: false });

  // One-shot deep links — ?new=expense&job=<id> opens the sheet on that job, ?category= / ?status= pre-filter the
  // expense list. Each is applied once and cleared from the URL, which keeps only the tab.
  useEffect(() => {
    if (!hasOneShotParams(searchParams)) return;
    const wantsExpense = searchParams.get(linkParams.new) === "expense";
    const category = searchParams.get(CATEGORY_PARAM);
    const status = searchParams.get(STATUS_PARAM);

    if (wantsExpense) {
      const jobId = searchParams.get(linkParams.job) ?? undefined;
      setSheet({ open: true, jobId: lookups.job(jobId) ? jobId : undefined });
    }
    if (category !== null || status !== null) {
      setFilters({
        ...NO_FILTERS,
        category: isCategory(category) ? category : "all",
        status: isStatus(status) ? status : "all",
      });
    }
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const key of ONE_SHOT_PARAMS) next.delete(key);
        if (!next.has(TAB_PARAM)) next.set(TAB_PARAM, "expenses");
        return next;
      },
      { replace: true },
    );
  }, [searchParams, setSearchParams, lookups]);

  const selectTab = (next: FinanceTab): void => {
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (next === "overview") params.delete(TAB_PARAM);
        else params.set(TAB_PARAM, next);
        return params;
      },
      { replace: true },
    );
  };

  const addExpense = (): void => setSheet({ open: true });

  return (
    <>
      <Tabs onValueChange={(value) => selectTab(parseTab(typeof value === "string" ? value : null))} value={tab}>
        {/* Each tab staggers its own cards, so the page's entrance only runs on the header. */}
        <Page className="*:nth-2:animate-none *:nth-3:animate-none">
          <PageHeader
            actions={
              <>
                <DateRangeSelect onChange={setPreset} value={preset} />
                <Button data-testid="finance-add-expense" onClick={addExpense}>
                  <PlusIcon aria-hidden="true" />
                  Add expense
                </Button>
              </>
            }
            description={`What ${company.name} earns, spends and keeps — overall and job by job.`}
            title="Finance"
          >
            <TabsList
              aria-label="Finance views"
              className="w-full justify-start gap-x-1 border-b px-0 py-0! *:data-[slot=tabs-tab]:grow-0 *:data-[slot=tabs-tab]:px-2.5"
              variant="underline"
            >
              {FINANCE_TABS.map((item) => (
                <TabsTab className="h-10 sm:h-9" key={item.value} value={item.value}>
                  {item.label}
                </TabsTab>
              ))}
            </TabsList>
          </PageHeader>
          <TabsPanel value="overview">
            <OverviewTab onAddExpense={addExpense} period={period} />
          </TabsPanel>
          <TabsPanel value="expenses">
            <ExpensesTab filters={filters} onAddExpense={addExpense} onFiltersChange={setFilters} period={period} />
          </TabsPanel>
          <TabsPanel value="jobs">
            <JobsTab period={period} />
          </TabsPanel>
        </Page>
      </Tabs>
      <ExpenseSheet
        jobId={sheet.jobId}
        onOpenChange={(open) => setSheet((current) => ({ ...current, open }))}
        open={sheet.open}
      />
    </>
  );
}
