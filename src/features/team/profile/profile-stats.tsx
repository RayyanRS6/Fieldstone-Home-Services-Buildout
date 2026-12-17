import { differenceInCalendarMonths, format } from "date-fns";
import {
  CalendarDaysIcon,
  CircleDollarSignIcon,
  ClipboardCheckIcon,
  ClockIcon,
  FunnelIcon,
  GaugeIcon,
  HammerIcon,
  HistoryIcon,
  PercentIcon,
  ShieldCheckIcon,
  StarIcon,
  TrophyIcon,
} from "lucide-react";
import type { ReactElement } from "react";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import { PERMISSION_KEYS } from "@/data/permissions";
import { money, moneyCompact, number, plural } from "@/lib/format";
import type { TeamMember } from "@/types";
import { ratingLabel, shareLabel } from "../lib/labels";
import type { SellerStats } from "../lib/selectors";

export interface ProfileStatsInput {
  member: TeamMember;
  seller: SellerStats | undefined;
  /** Workspace actions this person took in the last seven days. */
  actionsThisWeek: number;
  permissionCount: number;
  now: number;
}

function tenure(joinedAt: string, now: number): string {
  const months = differenceInCalendarMonths(now, new Date(joinedAt));
  if (months < 1) return "New this month";
  if (months < 12) return plural(months, "month");
  const years = Math.floor(months / 12);
  return plural(years, "year");
}

/** The numbers that describe someone's work — which ones depends on what their role does. */
export function profileStats({ member, seller, actionsThisWeek, permissionCount, now }: ProfileStatsInput): StatCardProps[] {
  const { stats } = member;
  const jobs: StatCardProps = { label: "Jobs completed", value: number(stats.jobsCompleted), hint: "All time", icon: HammerIcon };
  const visits: StatCardProps = {
    label: "Visits completed",
    value: number(stats.visitsCompleted),
    hint: "All time",
    icon: ClipboardCheckIcon,
  };
  const revenue: StatCardProps = {
    label: "Revenue MTD",
    value: money(stats.revenueMtd),
    hint: member.role === "technician" ? "Jobs led or crewed" : "Estimates accepted",
    icon: CircleDollarSignIcon,
  };
  const rating: StatCardProps = {
    label: "Rating",
    value: ratingLabel(stats.rating),
    hint: stats.rating > 0 ? "Customer reviews" : "No reviews yet",
    icon: StarIcon,
  };
  const closeRate: StatCardProps = {
    label: "Close rate",
    value: shareLabel(stats.closeRate),
    hint: stats.closeRate > 0 ? "Estimates won" : "No decided estimates",
    icon: PercentIcon,
  };
  const pipeline: StatCardProps = {
    label: "Open pipeline",
    value: moneyCompact(seller?.openValue ?? 0),
    hint: seller && seller.openCount > 0 ? plural(seller.openCount, "open lead") : "No open leads",
    icon: FunnelIcon,
  };
  // What this month's wins are worth is "Revenue MTD"; the leads on record only show the last few, so a
  // "won this month" from them would contradict it. The open pipeline is current, so its average is honest.
  const averageDeal: StatCardProps = {
    label: "Average deal",
    value: seller && seller.openCount > 0 ? moneyCompact(seller.openValue / seller.openCount) : "—",
    hint: seller && seller.openCount > 0 ? `Across ${plural(seller.openCount, "open lead")}` : "No open leads",
    icon: TrophyIcon,
  };

  switch (member.role) {
    case "technician":
      return [
        jobs,
        visits,
        revenue,
        rating,
        {
          label: "On-time rate",
          value: shareLabel(stats.onTimeRate),
          hint: stats.onTimeRate > 0 ? "Arrived in the window" : "No visits yet",
          icon: ClockIcon,
        },
        {
          label: "Utilization",
          value: shareLabel(stats.utilization),
          hint: stats.utilization > 0 ? "Booked hours billed" : "No booked hours yet",
          icon: GaugeIcon,
        },
      ];
    case "sales":
      return [visits, closeRate, pipeline, averageDeal, revenue, rating];
    case "owner":
      return [jobs, visits, closeRate, pipeline, averageDeal, revenue];
    case "admin":
    case "dispatcher":
      return [
        { label: "Actions this week", value: number(actionsThisWeek), hint: "In the activity feed", icon: HistoryIcon },
        {
          label: "Access",
          value: `${number(permissionCount)} of ${number(PERMISSION_KEYS.length)}`,
          hint: "Permissions in their role",
          icon: ShieldCheckIcon,
        },
        ...(seller && seller.openCount > 0 ? [pipeline] : []),
        {
          label: "On the team",
          value: tenure(member.joinedAt, now),
          hint: `Since ${format(new Date(member.joinedAt), "MMM yyyy")}`,
          icon: CalendarDaysIcon,
        },
      ];
  }
}

export function ProfileStats({ items }: { items: StatCardProps[] }): ReactElement {
  return <StatStrip items={items} size="sm" />;
}
