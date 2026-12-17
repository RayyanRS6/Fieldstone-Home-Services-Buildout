import { PlusIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { Page, PageHeader } from "@/components/shared/page";
import { useNow } from "@/components/shell/sync-clock";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/config/brand";
import { fullDate, plural } from "@/lib/format";
import { useCompanies } from "@/store";
import { AdoptionCard } from "./companies/overview/adoption-card";
import { AttentionCard } from "./companies/overview/attention-card";
import { GrowthCard } from "./companies/overview/growth-card";
import { PlanMixCard } from "./companies/overview/plan-mix-card";
import { PlatformKpis } from "./companies/overview/platform-kpis";
import { RecentActivityCard } from "./companies/overview/recent-activity-card";
import { TopAccountsCard } from "./companies/overview/top-accounts-card";
import { NewCompanyDialog } from "./companies/wizard/new-company-dialog";

/*
 * One grid, three shapes (phone order = source order):
 *
 *   KPI strip ··························································· 12
 *   MRR growth ·································· 8 │ needs attention ········ 4
 *   industry adoption ········· 4 │ plan mix ··········· 4 │ recent activity · 4
 *   top accounts ························································· 12
 */
const PLACE = {
  kpis: "animate-enter [--i:1] md:col-span-2 xl:col-span-12",
  growth: "animate-enter [--i:2] md:col-span-2 xl:col-span-8",
  attention: "animate-enter [--i:3] md:col-span-2 xl:col-span-4",
  adoption: "animate-enter [--i:4] xl:col-span-4",
  plans: "animate-enter [--i:5] xl:col-span-4",
  activity: "animate-enter [--i:6] md:col-span-2 xl:col-span-4",
  accounts: "animate-enter [--i:7] md:col-span-2 xl:col-span-12",
} as const;

export default function AdminOverviewPage(): ReactElement {
  const companies = useCompanies();
  const now = useNow(60_000);
  const [creating, setCreating] = useState(false);

  return (
    <>
      <Page className="*:nth-2:animate-none">
        <PageHeader
          actions={
            <Button onClick={() => setCreating(true)}>
              <PlusIcon aria-hidden="true" />
              New company
            </Button>
          }
          description={
            <>
              How {BRAND.name} is doing across {plural(companies.length, "company", "companies")}{" "}—{" "}
              <span className="whitespace-nowrap">{fullDate(new Date(now))}</span>
            </>
          }
          title="Platform overview"
        />
        <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-12">
          <PlatformKpis className={PLACE.kpis} />
          <GrowthCard className={PLACE.growth} />
          <AttentionCard className={PLACE.attention} />
          <AdoptionCard className={PLACE.adoption} />
          <PlanMixCard className={PLACE.plans} />
          <RecentActivityCard className={PLACE.activity} />
          <TopAccountsCard className={PLACE.accounts} />
        </div>
      </Page>
      <NewCompanyDialog onOpenChange={setCreating} open={creating} />
    </>
  );
}
