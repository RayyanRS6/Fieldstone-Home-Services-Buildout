import { type ReactElement, useMemo } from "react";
import { type StatCardProps, StatStrip } from "@/components/shared/stat-card";
import { number, plural, relativeTime, shortDate } from "@/lib/format";
import { formatSuccess } from "./meta";
import { trendOf } from "./selectors";
import type { AutomationsModel } from "./use-automations";

/** Active workflows · runs · success rate · messages sent — the proof that GoHighLevel is doing the work. */
export function AutomationStats({ model }: { model: AutomationsModel }): ReactElement {
  const { totals, series, connection, views } = model;
  const ran = totals.runs > 0;
  const trend = useMemo(() => (ran ? trendOf(series) : undefined), [ran, series]);
  const lastRunAt = useMemo(
    () =>
      views.reduce<string | undefined>(
        (latest, { automation }) =>
          automation.lastRunAt && (!latest || automation.lastRunAt > latest) ? automation.lastRunAt : latest,
        undefined,
      ),
    [views],
  );
  const paused = totals.total - totals.enabled;

  const runsHint = connection.paused
    ? connection.lostAt
      ? `None since ${shortDate(connection.lostAt)}, when the workspace was suspended`
      : "Paused while the workspace is suspended"
    : !connection.live
      ? connection.lostAt
        ? `None since ${shortDate(connection.lostAt)}, when GoHighLevel disconnected`
        : "Workflows start once GoHighLevel is connected"
      : lastRunAt
        ? `Last run ${relativeTime(lastRunAt).replace(/^Yesterday$/, "yesterday")}`
        : "Nothing has triggered a workflow yet";

  const items: StatCardProps[] = [
    {
      label: "Active workflows",
      value: (
        <>
          {number(totals.enabled)}
          <span className="font-medium text-muted-foreground"> / {number(totals.total)}</span>
        </>
      ),
      hint: totals.total === 0 ? "None set up yet" : paused > 0 ? `${number(paused)} paused` : "Every workflow is on",
    },
    {
      label: "Runs in the last 30 days",
      value: number(totals.runs),
      trend,
      hint: runsHint,
    },
    {
      label: "Average success rate",
      value: totals.successRate === undefined ? "—" : formatSuccess(totals.successRate),
      hint: !ran
        ? "Shown once workflows have run"
        : totals.failedRuns > 0
          ? `${plural(totals.failedRuns, "run")} failed and retried`
          : "No failed runs",
    },
    {
      // A phone's two-up cell has room for the short label only.
      label: (
        <>
          <span className="sm:hidden">Automated messages</span>
          <span className="max-sm:hidden">Messages sent automatically</span>
        </>
      ),
      value: number(totals.messages),
      hint:
        totals.messages > 0
          ? `≈ ${plural(totals.hoursSaved, "hour")} of follow-up saved`
          : "Texts and emails workflows send add up here",
    },
  ];

  return <StatStrip items={items} />;
}
