import { ChevronRightIcon, PauseCircleIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { FieldScreen, FieldSection } from "@/components/shell/field-screen";
import { InstallBanner } from "@/components/shell/install-banner";
import { useFieldFullScreen } from "@/components/shell/field-viewport";
import { useNow } from "@/components/shell/sync-clock";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useMyDay } from "@/features/field/lib/use-my-stops";
import { useCurrentCompany } from "@/store";
import { DayDoneCard } from "./today/day-done-card";
import { DayProgress, DayTimeline } from "./today/day-timeline";
import { NextStopCard } from "./today/next-stop-card";
import { QuickActions } from "./today/quick-actions";
import { TodayHeader } from "./today/today-header";
import { TomorrowPreview, WeekStats } from "./today/week-and-tomorrow";

/**
 * The office shows a suspended workspace on every page; the crew's home screen says it too.
 * A billing suspension pauses GoHighLevel (sync, automatic customer texts); the crew keeps working.
 */
function SuspendedNotice(): ReactElement | null {
  const company = useCurrentCompany();
  if (company.status !== "suspended") return null;
  return (
    <div className="flex items-start gap-3 rounded-2xl border bg-muted/48 px-4 py-3" role="status">
      <PauseCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <p className="text-pretty text-sm leading-5">
        <span className="font-medium">Workspace suspended.</span>{" "}
        <span className="text-muted-foreground">
          Sync and automatic customer texts are paused — your updates are saved and queued.
        </span>
      </p>
    </div>
  );
}

function ScheduleLink(): ReactElement {
  return (
    <Link
      className="-my-2.5 -me-1.5 inline-flex h-11 items-center gap-0.5 rounded-lg px-1.5 font-medium text-foreground/80 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:bg-accent"
      to={paths.field.schedule}
    >
      Schedule
      <ChevronRightIcon aria-hidden="true" className="size-4 opacity-64" />
    </Link>
  );
}

/**
 * Today — the technician app's home. Where to go next and what to do there,
 * the shape of the day, and quick ways to log what happens on site.
 */
export default function FieldTodayPage(): ReactElement {
  const now = useNow();
  const day = useMyDay(now);
  const { next, stops, summary, tomorrow, member } = day;
  // On touch phones the field layout already pins the install card above the tab bar; never show two.
  const fullScreen = useFieldFullScreen();
  const touch = useMediaQuery({ pointer: "coarse" });
  const layoutOffersInstall = fullScreen && touch;

  return (
    <FieldScreen header={<TodayHeader day={day} now={now} />}>
      <SuspendedNotice />
      {!layoutOffersInstall && <InstallBanner />}

      {next ? <NextStopCard now={now} stop={next} /> : <DayDoneCard summary={summary} tomorrowFirst={tomorrow[0]} />}

      {stops.length > 0 && (
        <FieldSection title="Your day">
          <DayProgress currentId={next?.id} stops={stops} summary={summary} />
          <DayTimeline currentId={next?.id} now={now} stops={stops} />
        </FieldSection>
      )}

      <FieldSection title="Quick actions">
        <QuickActions customerId={next?.customerId} jobId={next?.jobId} near={next?.address} />
      </FieldSection>

      <FieldSection title="This week">
        <WeekStats member={member} now={now} />
      </FieldSection>

      <FieldSection action={<ScheduleLink />} title="Tomorrow">
        <TomorrowPreview stops={tomorrow} />
      </FieldSection>
    </FieldScreen>
  );
}
