import { ArrowRightIcon, HistoryIcon, PauseCircleIcon, PlugZapIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { BarSeries } from "@/components/charts";
import { EmptyState } from "@/components/shared/empty-state";
import { PersonAvatar } from "@/components/shared/person";
import { SyncEventBadge } from "@/components/shell/sync-panel";
import { dateTime, number, plural, relativeTime, shortDate } from "@/lib/format";
import { useLookups, useWorkspaceSlice } from "@/store";
import { formatSuccess } from "./meta";
import { latestSentMessage, seriesDays, successShare } from "./selectors";
import type { AutomationView, Connection } from "./use-automations";

/** Heading of a section inside the detail sheet. */
export function SheetSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div>
        <h3 className="font-semibold text-sm leading-5">{title}</h3>
        {description && <p className="text-muted-foreground text-xs leading-4">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function Figure({ label, value, muted = false }: { label: string; value: ReactNode; muted?: boolean }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-2 py-3 sm:px-3.5">
      <dt className="text-muted-foreground text-xs leading-4">{label}</dt>
      <dd className={muted ? "text-muted-foreground text-sm leading-6" : "nums font-semibold text-lg leading-6 tracking-tight"}>
        {value}
      </dd>
    </div>
  );
}

export function PerformanceSection({
  view,
  connection,
  now,
}: {
  view: AutomationView;
  connection: Connection;
  now: number;
}): ReactElement {
  const { automation, series } = view;
  const success = successShare(automation);
  const ran = success !== undefined;
  const day = new Date(now).toDateString();
  const data = useMemo(() => {
    const days = seriesDays(new Date(day));
    return series.map((runs, index) => ({ label: shortDate(days[index]), runs }));
  }, [series, day]);

  return (
    <SheetSection description="Last 30 days" title="Performance">
      <dl className="grid grid-cols-3 gap-2 *:rounded-xl *:border *:bg-card *:shadow-xs/5">
        <Figure label="Runs" muted={!ran} value={ran ? number(automation.runs30d) : automation.lastRunAt ? "None" : "Never run"} />
        <Figure label="Success rate" muted={!ran} value={success === undefined ? "—" : formatSuccess(success)} />
        <Figure
          label="Last run"
          muted={!automation.lastRunAt}
          value={
            automation.lastRunAt ? (
              <time dateTime={automation.lastRunAt} title={dateTime(automation.lastRunAt)}>
                {relativeTime(automation.lastRunAt)}
              </time>
            ) : (
              "Never"
            )
          }
        />
      </dl>
      {ran ? (
        <BarSeries
          axisFormat={number}
          data={data}
          format={(value) => plural(value, "run")}
          height={150}
          series={[{ key: "runs", label: "Runs", color: automation.enabled ? "var(--chart-1)" : "var(--chart-3)" }]}
          xKey="label"
        />
      ) : (
        <EmptyState
          className="rounded-xl border border-dashed"
          compact
          description={
            connection.paused
              ? "Workflows are paused while the workspace is suspended."
              : connection.live
                ? "It runs the next time its trigger happens."
                : connection.lostAt
                  ? "GoHighLevel has been disconnected since before this month’s runs would have started."
                  : "Runs begin once GoHighLevel is connected."
          }
          icon={connection.paused ? PauseCircleIcon : connection.live ? HistoryIcon : PlugZapIcon}
          title={automation.lastRunAt ? "No runs in the last 30 days" : "Never run"}
        />
      )}
      {ran && connection.lostAt && (
        <p className="text-muted-foreground text-xs leading-4">
          {connection.paused
            ? `No runs since ${shortDate(connection.lostAt)}: workflows are paused while the workspace is suspended.`
            : `No runs since ${shortDate(connection.lostAt)}: workflows can’t start while GoHighLevel is disconnected.`}
        </p>
      )}
    </SheetSection>
  );
}

const RECENT_LIMIT = 6;

export function RecentRuns({ view, connection }: { view: AutomationView; connection: Connection }): ReactElement {
  const conversations = useWorkspaceSlice("conversations");
  const lookups = useLookups();
  const latest = useMemo(
    () => latestSentMessage(conversations, view.automation.ghlWorkflowName),
    [conversations, view.automation.ghlWorkflowName],
  );
  const runs = view.runs.slice(0, RECENT_LIMIT);
  const offline = !connection.live;
  const total = view.runs.length;

  return (
    <SheetSection
      description={
        total > RECENT_LIMIT
          ? `Latest ${RECENT_LIMIT} of ${number(total)} in the GoHighLevel sync log`
          : total > 0
            ? "From the GoHighLevel sync log"
            : undefined
      }
      title="Recent runs"
    >
      {runs.length > 0 ? (
        <ul aria-label="Recent runs" className="-my-1 flex flex-col">
          {runs.map((run) => (
            <li className="flex min-h-12 items-center gap-3 py-1.5" key={run.id} title={run.event.detail}>
              <PersonAvatar name={run.who} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm leading-5">{run.who}</p>
                <p className="truncate text-muted-foreground text-xs leading-4">
                  <time className="nums" dateTime={run.at}>
                    {dateTime(run.at)}
                  </time>
                </p>
              </div>
              <SyncEventBadge className="shrink-0" event={run.event} offline={offline} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed px-3.5 py-3 text-muted-foreground text-xs leading-4">
          {view.automation.lastRunAt
            ? `None in the recent sync log. Its last run was ${dateTime(view.automation.lastRunAt)}.`
            : connection.live
              ? "Runs show up here the moment GoHighLevel starts one."
              : "Nothing has run yet, so the sync log has no runs for it."}
        </p>
      )}
      {latest && (
        <div className="flex flex-col gap-2 rounded-xl border p-3.5">
          <div className="flex items-center justify-between gap-3 text-xs leading-4">
            <span className="min-w-0 truncate text-muted-foreground">
              Latest in the inbox · {lookups.customer(latest.conversation.customerId)?.name ?? "Customer"} ·{" "}
              <time dateTime={latest.message.at}>{relativeTime(latest.message.at)}</time>
            </span>
            <Link
              className="group inline-flex shrink-0 items-center gap-1 rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              to={paths.app.conversation(latest.conversation.id)}
            >
              Open
              <ArrowRightIcon
                aria-hidden="true"
                className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
              />
            </Link>
          </div>
          <p className="max-w-[26rem] text-pretty rounded-2xl rounded-tl-md bg-muted px-3.5 py-2.5 text-[13px] leading-5">
            {latest.message.body}
          </p>
        </div>
      )}
    </SheetSection>
  );
}
