import { isToday, startOfDay } from "date-fns";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router";
import { linkParams } from "@/app/paths";
import { useNow } from "@/components/shell/sync-clock";
import { useIsMobile } from "@/hooks/use-media-query";
import { dateKey, parseDateKey } from "./time";

export type ScheduleView = "day" | "week" | "list";

const VIEWS: readonly ScheduleView[] = ["day", "week", "list"];
/** `?date=YYYY-MM-DD` — the day in view. */
export const DATE_PARAM = "date";
const VIEW_PARAM = "view";

/**
 * Deep-link keys (see `useScheduleLinks`): handled once, then gone. The schedule's own URL writes drop them
 * too, because a write made before the cleared URL has landed still starts from the link.
 */
export const DEEP_LINK_KEYS = [linkParams.new, linkParams.lead, linkParams.job, linkParams.customer, linkParams.appointment];

export interface ScheduleParams {
  /** Midnight of the date in view (`?date=YYYY-MM-DD`, else today). */
  date: Date;
  isToday: boolean;
  /** `?view=`, else Day on desktop and List on phones. */
  view: ScheduleView;
  setDate: (date: Date) => void;
  setView: (view: ScheduleView, date?: Date) => void;
}

/** The schedule's own URL state: the date and the view. Deep links are handled by the page. */
export function useScheduleParams(): ScheduleParams {
  const [searchParams, setSearchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const rawDate = searchParams.get(DATE_PARAM);
  const rawView = searchParams.get(VIEW_PARAM);

  // Today (when no date is given) rolls over at midnight — and only then gets a new identity.
  const todayStamp = startOfDay(useNow(60_000)).getTime();
  const date = useMemo(() => parseDateKey(rawDate) ?? new Date(todayStamp), [rawDate, todayStamp]);
  const view: ScheduleView =
    rawView && (VIEWS as readonly string[]).includes(rawView) ? (rawView as ScheduleView) : isMobile ? "list" : "day";

  const setDate = useCallback(
    (next: Date) =>
      setSearchParams(
        (previous) => {
          const params = withoutDeepLink(previous);
          params.set(DATE_PARAM, dateKey(next));
          return params;
        },
        { replace: true },
      ),
    [setSearchParams],
  );

  const setView = useCallback(
    (next: ScheduleView, day?: Date) =>
      setSearchParams(
        (previous) => {
          const params = withoutDeepLink(previous);
          params.set(VIEW_PARAM, next);
          if (day) params.set(DATE_PARAM, dateKey(day));
          return params;
        },
        { replace: true },
      ),
    [setSearchParams],
  );

  return { date, isToday: isToday(date), view, setDate, setView };
}

function withoutDeepLink(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const key of DEEP_LINK_KEYS) next.delete(key);
  return next;
}
