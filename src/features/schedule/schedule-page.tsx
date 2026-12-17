import { addDays, startOfDay } from "date-fns";
import { type ReactElement, useCallback, useState } from "react";
import { Page } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { useIsMobile, useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useEnabledModules } from "@/store";
import type { Appointment } from "@/types";
import { AgendaList } from "./agenda-list";
import { AppointmentSheet } from "./appointment-sheet";
import { DayView } from "./day-view";
import { describeAgenda, describeDay, describeWeek } from "./describe";
import type { NewAppointmentSeed } from "./new-appointment-draft";
import { NewAppointmentSheet } from "./new-appointment-sheet";
import { applyFilters, NO_FILTERS, type ScheduleFilters } from "./selectors";
import { ScheduleHeader } from "./schedule-header";
import { ScheduleToolbar } from "./schedule-toolbar";
import { TodayRail, TodayStrip } from "./today-panel";
import { useHighlight } from "./use-highlight";
import { AGENDA_DAYS, useScheduleData } from "./use-schedule-data";
import { useScheduleLinks } from "./use-schedule-links";
import { useScheduleParams } from "./use-schedule-params";
import { WeekStrip } from "./week-strip";
import { WeekView } from "./week-view";

interface BookingState {
  seed: NewAppointmentSeed;
  open: boolean;
  /** Bumped per opening, so every booking starts from a fresh draft. */
  session: number;
}

/**
 * The office's schedule: a dispatch board (Day), the week at a glance (Week)
 * and a two-week agenda (List, the phone default), with today's live numbers
 * beside them. Appointment changes go through the store, which syncs them to
 * the company's GoHighLevel calendar.
 */
function ScheduleScreen(): ReactElement {
  const isMobile = useIsMobile();
  // Today's rail sits beside the view from xl, a strip above it below: only the one on screen is rendered (it
  // re-reads everyone's whereabouts after every change to the day).
  const wide = useMediaQuery("(min-width: 80rem)");
  const modules = useEnabledModules();
  const { date, isToday, view, setDate, setView } = useScheduleParams();
  const [filters, setFilters] = useState<ScheduleFilters>(NO_FILTERS);
  const [sheet, setSheet] = useState<{ id: string; open: boolean }>();
  const [booking, setBooking] = useState<BookingState>({ seed: {}, open: false, session: 0 });
  const [phoneMemberId, setPhoneMemberId] = useState<string>();
  const [highlightId, highlight] = useHighlight();
  const data = useScheduleData(filters, date);

  const openAppointment = useCallback((id: string) => setSheet({ id, open: true }), []);
  const openBooking = useCallback(
    (seed: NewAppointmentSeed = {}) => setBooking((previous) => ({ seed, open: true, session: previous.session + 1 })),
    [],
  );
  useScheduleLinks({ onOpenAppointment: openAppointment, onBook: openBooking });

  /** After booking: show its day (and its person on phones), clear filters that would hide it, ring it. */
  const booked = (appointment: Appointment): void => {
    if (applyFilters([appointment], filters).length === 0) setFilters(NO_FILTERS);
    setDate(startOfDay(new Date(appointment.start)));
    setPhoneMemberId(appointment.assigneeIds[0]);
    highlight(appointment.id);
  };

  const step = (direction: -1 | 1): void => setDate(addDays(date, direction * (view === "week" ? 7 : 1)));
  // Board and week fill the screen and scroll inside their card; on phones the page itself scrolls.
  const fullHeight = !isMobile && (view === "day" || view === "week");
  // The week needs the width; the rail sits beside the board and the agenda.
  const showRail = view !== "week";
  const description =
    view === "day"
      ? describeDay(date, data.day)
      : view === "week"
        ? describeWeek(date, data.filtered)
        : describeAgenda(date, data.agenda, AGENDA_DAYS);

  return (
    <>
      <Page className={cn(fullHeight && "h-shell min-h-[38rem]")} width="wide">
        <ScheduleHeader
          compact={isMobile}
          date={date}
          description={description}
          isToday={isToday}
          onDateChange={setDate}
          onNew={() => openBooking()}
          onStep={step}
          step={view === "week" ? "week" : "day"}
        />
        <ScheduleToolbar
          filters={filters}
          modules={modules}
          onFiltersChange={setFilters}
          onViewChange={(next) => setView(next)}
          people={data.people}
          view={view}
        />
        <div
          className={cn("grid min-h-0 min-w-0 gap-4", fullHeight && "flex-1", showRail && wide && "grid-cols-[minmax(0,1fr)_18rem]")}
        >
          <div className={cn("flex min-h-0 min-w-0 flex-col gap-4", fullHeight && "h-full")}>
            {/* The phone's week navigation in every view (the compact header has no arrows); the week view
                already lists each day, so there a pill opens that day, like the day headings below. */}
            {isMobile && (
              <WeekStrip
                appointments={data.filtered}
                date={date}
                onSelect={(day) => (view === "week" ? setView("day", day) : setDate(day))}
                onStep={(direction) => setDate(addDays(date, direction * 7))}
              />
            )}
            {showRail && !isMobile && !wide && (
              <TodayStrip onOpen={openAppointment} people={data.railPeople} today={data.today} />
            )}
            {view === "day" && (
              <DayView
                appointments={data.day}
                date={date}
                highlightId={highlightId}
                isMobile={isMobile}
                isToday={isToday}
                memberFiltered={filters.memberIds.length > 0}
                members={data.members}
                onOpen={openAppointment}
                onPhoneMemberChange={setPhoneMemberId}
                people={data.people}
                phoneMemberId={phoneMemberId}
                stopsByMember={data.stopsByMember}
              />
            )}
            {view === "week" && (
              <SectionCard className="min-h-0 flex-1" contentClassName="flex min-h-0 flex-col" flush>
                <WeekView
                  appointments={data.filtered}
                  date={date}
                  highlightId={highlightId}
                  onOpen={openAppointment}
                  onOpenDay={(day) => setView("day", day)}
                />
              </SectionCard>
            )}
            {view === "list" && (
              <AgendaList
                days={data.agenda}
                highlightId={highlightId}
                onNew={() => openBooking()}
                onOpen={openAppointment}
                showModule={modules.length > 1}
              />
            )}
          </div>
          {showRail && wide && (
            <TodayRail
              className={cn(
                // Under the top bar only: a status banner scrolls away, so it is part of neither the sticky offset
                // nor the height the stuck rail may take.
                !fullHeight &&
                  "sticky top-[calc(var(--shell-sticky-top)+1.5rem)] max-h-[calc(100dvh-var(--shell-sticky-top)-3rem)] self-start",
              )}
              fill={fullHeight}
              onOpen={openAppointment}
              people={data.railPeople}
              today={data.today}
            />
          )}
        </div>
      </Page>
      <AppointmentSheet
        appointmentId={sheet?.id}
        onBookAgain={(seed) => {
          setSheet((previous) => previous && { ...previous, open: false });
          openBooking(seed);
        }}
        onOpenChange={(open) => setSheet((previous) => previous && { ...previous, open })}
        open={sheet?.open ?? false}
      />
      <NewAppointmentSheet
        key={booking.session}
        onCreated={booked}
        onOpenChange={(open) => setBooking((previous) => ({ ...previous, open }))}
        open={booking.open}
        seed={booking.seed}
      />
    </>
  );
}

/** Keyed by company, so filters and open sheets never leak into another workspace. */
export default function SchedulePage(): ReactElement {
  const company = useCurrentCompany();
  return <ScheduleScreen key={company.id} />;
}
