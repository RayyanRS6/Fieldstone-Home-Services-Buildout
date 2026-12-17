import {
  ArrowLeftRightIcon,
  CircleCheckIcon,
  FileClockIcon,
  type LucideIcon,
  PhoneCallIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CardScroll } from "./card-parts";
import type { AttentionItem, AttentionKind, AttentionSummary } from "./selectors";
import { useAttention } from "./use-dashboard-metrics";

const KIND_ICON: Record<AttentionKind, LucideIcon> = {
  sync: ArrowLeftRightIcon,
  job: TriangleAlertIcon,
  estimate: FileClockIcon,
  followUp: PhoneCallIcon,
};

/** The house tint recipe (8% light / 16% dark), as the status badges use it; routine items stay neutral. */
const TONE_TILE: Record<AttentionItem["tone"], string> = {
  error: "bg-destructive/8 text-destructive-foreground dark:bg-destructive/16",
  warning: "bg-warning/8 text-warning-foreground dark:bg-warning/16",
  info: "bg-info/8 text-info-foreground dark:bg-info/16",
  neutral: "bg-muted text-muted-foreground",
};

/** "21 follow-ups · 8 estimates · 1 job · GHL sync" — biggest pile first. */
function summary({ counts }: AttentionSummary): string {
  return [
    counts.followUp > 0 ? plural(counts.followUp, "follow-up") : undefined,
    counts.estimate > 0 ? plural(counts.estimate, "estimate") : undefined,
    counts.job > 0 ? plural(counts.job, "job") : undefined,
    counts.sync > 0 ? "GHL sync" : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function AttentionCard({ className }: { className?: string }): ReactElement {
  const attention = useAttention();
  const { items } = attention;

  return (
    <SectionCard
      className={className}
      contentClassName="flex flex-col"
      description={items.length > 0 ? summary(attention) : "Nothing waiting on you"}
      flush={items.length > 0}
      title="Needs attention"
    >
      {items.length > 0 ? (
        <CardScroll className="max-h-[22rem] flex-1">
          <ul className="flex flex-col py-1.5">
            {items.map((item) => (
              <AttentionRow item={item} key={item.id} />
            ))}
          </ul>
        </CardScroll>
      ) : (
        <EmptyState
          className="my-auto"
          compact
          description="No overdue follow-ups, stale estimates, jobs over budget or sync issues."
          icon={CircleCheckIcon}
          title="All clear"
        />
      )}
    </SectionCard>
  );
}

function AttentionRow({ item }: { item: AttentionItem }): ReactElement {
  const Icon = KIND_ICON[item.kind];
  return (
    <li>
      <Link
        className="flex min-h-14 items-center gap-3 px-4 py-2 outline-none transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5"
        to={item.href}
      >
        <span
          aria-hidden="true"
          className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", TONE_TILE[item.tone])}
        >
          <Icon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-sm leading-5">{item.title}</span>
          {/* Two lines before it gives up: "Contacts, pipeline and messages sync once it is connected" fits. */}
          <span className="line-clamp-2 text-pretty text-muted-foreground text-xs leading-4">{item.detail}</span>
        </span>
        {item.meta && (
          <span className="nums shrink-0 whitespace-nowrap text-muted-foreground text-xs">{item.meta}</span>
        )}
      </Link>
    </li>
  );
}
