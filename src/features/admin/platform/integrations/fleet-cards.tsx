import { KeyRoundIcon, RefreshCwIcon, ShieldCheckIcon, TimerIcon, WebhookIcon } from "lucide-react";
import type { ReactElement } from "react";
import { AreaTrend, chartColor } from "@/components/charts";
import { Delta } from "@/components/shared/delta";
import { GhlChip } from "@/components/shared/ghl";
import { SectionCard } from "@/components/shared/section-card";
import { PLATFORM_METRICS } from "@/data/platform";
import { change, compact, number, percent } from "@/lib/format";

const CHART_HEIGHT = 200;
const CALLS = chartColor(0);
// The strong neutral series: the pale one (chart-3) reads as disabled, above all in dark mode.
const ERRORS = chartColor(1);

const CALL_SERIES = [{ key: "syncCalls", label: "API calls", color: CALLS }] as const;
const ERROR_SERIES = [{ key: "syncErrorRate", label: "Error rate", color: ERRORS }] as const;

const errorRate = (value: number): string => percent(value, 2);
const errorAxis = (value: number): string => percent(value, 1);

/** The month's figure above its chart, with the change against last month. */
function Headline({
  value,
  label,
  delta,
  invert = false,
  testId,
}: {
  value: string;
  label: string;
  delta?: number;
  invert?: boolean;
  testId?: string;
}): ReactElement {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span className="nums font-semibold text-2xl tracking-tight sm:text-3xl" data-testid={testId}>
        {value}
      </span>
      {delta !== undefined && <Delta invert={invert} value={delta} />}
      <span className="text-muted-foreground text-xs">{label}</span>
    </div>
  );
}

/** Monthly calls to GoHighLevel across every tenant, and the share that failed. */
export function TrafficCards(): ReactElement {
  const latest = PLATFORM_METRICS.at(-1);
  const previous = PLATFORM_METRICS.at(-2);
  const first = PLATFORM_METRICS[0];
  const span = first && latest ? `${first.label} – ${latest.label}` : "Last 12 months";

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <SectionCard
        contentClassName="flex flex-col gap-4"
        description={`${span} · calls from every tenant’s sync`}
        title="API traffic"
      >
        {latest && (
          <Headline
            delta={previous ? change(latest.syncCalls, previous.syncCalls) : undefined}
            // A monthly run rate at the snapshot (PLATFORM_METRICS), not the count so far this month.
            label="calls a month at the current pace"
            value={compact(latest.syncCalls)}
          />
        )}
        <AreaTrend
          axisFormat={compact}
          data={PLATFORM_METRICS}
          format={number}
          height={CHART_HEIGHT}
          series={CALL_SERIES}
          xKey="label"
        />
      </SectionCard>
      <SectionCard
        contentClassName="flex flex-col gap-4"
        description={`${span} · failed calls as a share of all calls`}
        title="Platform error rate"
      >
        {latest && (
          <Headline
            delta={previous ? change(latest.syncErrorRate, previous.syncErrorRate) : undefined}
            invert
            label="this month"
            testId="platform-error-rate"
            value={errorRate(latest.syncErrorRate)}
          />
        )}
        <AreaTrend
          axisFormat={errorAxis}
          data={PLATFORM_METRICS}
          format={errorRate}
          height={CHART_HEIGHT}
          series={ERROR_SERIES}
          variant="line"
          xKey="label"
        />
      </SectionCard>
    </div>
  );
}

const PRACTICES = [
  {
    icon: TimerIcon,
    title: "Paced to the rate limits",
    text: "Requests are queued per sub-account and sent at a pace GoHighLevel’s API limits allow, so a busy tenant slows down instead of failing.",
  },
  {
    icon: RefreshCwIcon,
    title: "Retries with backoff",
    text: "A rejected push is retried automatically, waiting longer each time. Only what still fails lands in the company’s sync log for review.",
  },
  {
    icon: WebhookIcon,
    title: "Webhooks, with a safety net",
    text: "Changes made in GoHighLevel arrive by webhook within moments. If webhooks stop, a scheduled pull catches the sub-account up.",
  },
];

/** How tenants authenticate and why their data never mixes — plus how the sync stays inside GoHighLevel’s limits. */
export function TenancyExplainer(): ReactElement {
  return (
    <SectionCard action={<GhlChip />} title="How the connection works">
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <KeyRoundIcon aria-hidden="true" className="size-4" />
            </span>
            <h3 className="font-semibold text-sm">One company, one sub-account</h3>
          </div>
          <p className="text-pretty text-muted-foreground text-sm">
            Each company links its own GoHighLevel sub-account with a Private Integration Token created inside that
            sub-account. The token is stored encrypted, carries only the scopes the sync needs, and is used for that
            company’s requests alone.
          </p>
          <p className="text-pretty text-muted-foreground text-sm">
            Every request is made with the tenant’s own token against its own location, so contacts, opportunities
            and calendars can never cross from one company to another. Rotating or revoking a token affects that
            company and nobody else.
          </p>
          <p className="flex items-center gap-2 text-muted-foreground text-xs">
            <ShieldCheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
            After a token is saved, only its last four characters are ever shown.
          </p>
        </div>
        <ul className="flex flex-col gap-4">
          {PRACTICES.map((practice) => (
            <li className="flex gap-3" key={practice.title}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <practice.icon aria-hidden="true" className="size-4" />
              </span>
              <div>
                <h3 className="font-medium text-sm">{practice.title}</h3>
                <p className="mt-0.5 text-pretty text-muted-foreground text-sm">{practice.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </SectionCard>
  );
}
