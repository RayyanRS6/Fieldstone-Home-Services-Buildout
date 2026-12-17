import { type ReactElement, useMemo } from "react";
import { paths } from "@/app/paths";
import { StatStrip } from "@/components/shared/stat-card";
import { money, moneyCompact, number, percent, plural } from "@/lib/format";
import { useCompanies } from "@/store";
import { platformKpis } from "../metrics";

/** MRR · companies · seats · GoHighLevel sync health, each against last month. */
export function PlatformKpis({ className }: { className?: string }): ReactElement {
  const companies = useCompanies();
  const kpis = useMemo(() => platformKpis(companies), [companies]);
  const seatShare = kpis.seatCapacity > 0 ? kpis.seatsUsed / kpis.seatCapacity : 0;

  return (
    <StatStrip
      className={className}
      items={[
        {
          label: "MRR",
          value: money(kpis.mrr),
          delta: kpis.mrrDelta,
          deltaLabel: "vs last month",
          hint: `${moneyCompact(kpis.mrr * 12)} annual run rate`,
          trend: kpis.mrrTrend,
          href: paths.admin.plans,
        },
        {
          label: "Companies",
          value: number(kpis.companies),
          delta: kpis.companiesDelta,
          deltaLabel: "vs last month",
          hint: `${number(kpis.active)} active · ${number(kpis.trial)} on trial`,
          trend: kpis.companiesTrend,
          href: paths.admin.companies,
        },
        {
          // Operating accounts only: a suspended account bills nothing, so its seats are not paid seats.
          label: "Paid seats in use",
          value: number(kpis.seatsUsed),
          delta: kpis.seatsDelta,
          deltaLabel: "vs last month",
          hint: `${percent(seatShare)} of ${plural(kpis.seatCapacity, "paid seat")}`,
          trend: kpis.seatsTrend,
        },
        {
          // One measure per tile: the share of GoHighLevel calls that failed, with the accounts syncing as context.
          label: "GHL error rate",
          value: percent(kpis.syncErrorRate, 2),
          delta: kpis.syncErrorDelta,
          invertDelta: true,
          deltaLabel: "vs last month",
          hint: `${number(kpis.connected)} of ${plural(kpis.companies, "account")} syncing`,
          trend: kpis.syncErrorTrend,
          href: paths.admin.integrations,
        },
      ]}
    />
  );
}
