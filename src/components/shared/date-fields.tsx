import { addMinutes, differenceInMinutes, isAfter, isBefore, isSameDay, set, startOfDay } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { type ReactElement, useId, useRef, useState } from "react";
import { DATE_RANGE_PRESETS, type DateRangePreset, resolveDateRange } from "@/components/shared/date-range";
import { useFormField, useFormFieldLabelFor } from "@/components/shared/form-field";
import { useSelectPopupPlacement } from "@/components/shared/inputs";
import { usePhoneFramePortal } from "@/components/shared/phone-frame";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field } from "@/components/ui/field";
import { Popover, PopoverPopup, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue, selectTriggerVariants } from "@/components/ui/select";
import { dateTime, longDate, shortDate, time } from "@/lib/format";
import { cn } from "@/lib/utils";

export { DATE_RANGE_PRESETS, type DateRangePreset, type ResolvedDateRange, resolveDateRange } from "@/components/shared/date-range";

/* ───────────────────────── Date ───────────────────────── */

export interface DateFieldProps {
  value: Date | undefined;
  /** Picking a day keeps the time of day of the current value. */
  onChange: (value: Date | undefined) => void;
  /** Earliest selectable day. */
  min?: Date;
  /** Latest selectable day. */
  max?: Date;
  placeholder?: string;
  className?: string;
  id?: string;
}

/** Focus the chosen day, else today, when the calendar opens, so arrow keys work straight away. */
function dayToFocus(popup: HTMLElement | null): HTMLElement | true {
  const day = (cell: string) => popup?.querySelector<HTMLElement>(`[${cell}] button:not(:disabled)`);
  return day("data-selected") ?? day("data-today") ?? true;
}

/**
 * A date as a button ("Wed, Dec 3") that opens a calendar. Closes on pick;
 * arrow keys move between days, PageUp / PageDown between months; a "Today"
 * shortcut sits under the calendar.
 *
 * @example
 * <FormField label="Date">
 *   <DateField value={date} onChange={setDate} max={new Date()} />
 * </FormField>
 */
export function DateField({
  value,
  onChange,
  min,
  max,
  placeholder = "Pick a date",
  className,
  id,
}: DateFieldProps): ReactElement {
  const [open, setOpen] = useState(false);
  const container = usePhoneFramePortal();
  const field = useFormField();
  const autoId = useId();
  const triggerId = id ?? `${autoId}trigger`;
  const valueId = `${autoId}value`;
  const popupRef = useRef<HTMLDivElement>(null);
  useFormFieldLabelFor(triggerId);

  // As of when the calendar opens (render stays pure).
  const [today, setToday] = useState(() => startOfDay(new Date()));
  const first = min && startOfDay(min);
  const last = max && startOfDay(max);
  const todayAllowed = !(first && isBefore(today, first)) && !(last && isAfter(today, last));
  const disabled = [...(first ? [{ before: first }] : []), ...(last ? [{ after: last }] : [])];

  const pick = (day: Date): void => {
    onChange(value ? set(day, { hours: value.getHours(), minutes: value.getMinutes() }) : day);
    setOpen(false);
  };

  return (
    <Popover
      onOpenChange={(next) => {
        if (next) setToday(startOfDay(new Date()));
        setOpen(next);
      }}
      open={open}
    >
      <PopoverTrigger
        aria-describedby={field?.describedBy}
        aria-invalid={field?.invalid || undefined}
        aria-labelledby={field ? `${field.labelId} ${valueId}` : undefined}
        className={cn(selectTriggerVariants(), "min-w-0 cursor-pointer justify-start data-popup-open:bg-accent/50", className)}
        id={triggerId}
        type="button"
      >
        <CalendarIcon aria-hidden className="text-muted-foreground" />
        <span className={cn("flex-1 truncate nums", !value && "text-muted-foreground/72")} id={valueId}>
          {value ? longDate(value) : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverPopup
        align="start"
        initialFocus={() => dayToFocus(popupRef.current)}
        portalProps={{ container }}
        ref={popupRef}
      >
        <Calendar
          defaultMonth={value ?? (todayAllowed ? today : first ?? last)}
          disabled={disabled}
          endMonth={last}
          mode="single"
          onSelect={pick}
          required
          selected={value}
          startMonth={first}
        />
        <div className="-mx-2 mt-2 flex items-center justify-between gap-3 border-t px-2 pt-2">
          <Button disabled={!todayAllowed} onClick={() => pick(today)} size="sm" variant="ghost">
            Today
          </Button>
          <span className="pe-1 text-muted-foreground text-xs nums">{longDate(today)}</span>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

/* ───────────────────────── Time ───────────────────────── */

/** "14:30" → 870; undefined when malformed. */
function minutesOfDay(value: string): number | undefined {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return undefined;
  return Number(match[1]) * 60 + Number(match[2]);
}

function toClock(minutes: number): string {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** 870 → "2:30 PM" */
function clockLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60) % 24;
  return `${hours % 12 === 0 ? 12 : hours % 12}:${String(minutes % 60).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

export interface TimeSelectProps {
  /** 24-hour "HH:mm", e.g. "14:30". */
  value: string;
  onChange: (value: string) => void;
  /** Minutes between options. Default 30. */
  step?: 15 | 30 | 60;
  /** First hour offered (0–23). Default 7 (7:00 AM). */
  from?: number;
  /** Last hour offered (1–24). Default 19 (7:00 PM). */
  to?: number;
  className?: string;
  id?: string;
  "aria-label"?: string;
}

/**
 * A time of day within business hours, shown as "2:30 PM". A value off the
 * grid (say "07:10") still shows and stays selectable.
 *
 * @example
 * <FormField label="Arrival window starts">
 *   <TimeSelect value={startTime} onChange={setStartTime} step={30} from={7} to={18} />
 * </FormField>
 */
export function TimeSelect({
  value,
  onChange,
  step = 30,
  from = 7,
  to = 19,
  className,
  id,
  "aria-label": ariaLabel,
}: TimeSelectProps): ReactElement {
  const placement = useSelectPopupPlacement();
  const current = minutesOfDay(value);
  const grid: number[] = [];
  for (let minutes = from * 60; minutes <= to * 60; minutes += step) grid.push(minutes);
  if (current !== undefined && !grid.includes(current)) grid.push(current);
  grid.sort((a, b) => a - b);
  const items = Object.fromEntries(grid.map((minutes) => [toClock(minutes), clockLabel(minutes)]));

  return (
    <Select items={items} onValueChange={(next: string | null) => next && onChange(next)} value={value || null}>
      <SelectTrigger aria-label={ariaLabel} className={cn("min-w-0 nums", className)} id={id}>
        <SelectValue placeholder="Time" />
      </SelectTrigger>
      <SelectPopup {...placement}>
        {grid.map((minutes) => (
          <SelectItem className="nums" key={minutes} value={toClock(minutes)}>
            {clockLabel(minutes)}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

/* ───────────────────────── Duration ───────────────────────── */

const HALF_DAY = 240;
const FULL_DAY = 480;
const DEFAULT_DURATIONS: readonly number[] = [30, 60, 90, 120, 180, HALF_DAY, FULL_DAY];

/** 90 → "1 h 30 min" · 240 → "Half day" · 480 → "Full day" */
function durationLabel(minutes: number): string {
  if (minutes === HALF_DAY) return "Half day";
  if (minutes === FULL_DAY) return "Full day";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours && rest) return `${hours} h ${rest} min`;
  return hours ? `${hours} h` : `${rest} min`;
}

export interface DurationSelectProps {
  /** Minutes. */
  value: number;
  onChange: (value: number) => void;
  /** Minutes offered. Default 30 min, 1 h, 1 h 30 min, 2 h, 3 h, half day (4 h), full day (8 h). */
  options?: readonly number[];
  className?: string;
  id?: string;
  "aria-label"?: string;
}

/**
 * How long a visit or job takes: "30 min", "1 h 30 min", "Half day". A value
 * that is not among the options still shows.
 *
 * @example
 * <FormField label="Duration">
 *   <DurationSelect value={minutes} onChange={setMinutes} />
 * </FormField>
 */
export function DurationSelect({
  value,
  onChange,
  options = DEFAULT_DURATIONS,
  className,
  id,
  "aria-label": ariaLabel,
}: DurationSelectProps): ReactElement {
  const placement = useSelectPopupPlacement();
  const choices = (options.includes(value) ? [...options] : [...options, value]).sort((a, b) => a - b);
  const items = choices.map((minutes) => ({ label: durationLabel(minutes), value: minutes }));

  return (
    <Select items={items} onValueChange={(next: number | null) => next !== null && onChange(next)} value={value}>
      <SelectTrigger aria-label={ariaLabel} className={cn("min-w-0", className)} id={id}>
        <SelectValue />
      </SelectTrigger>
      <SelectPopup {...placement}>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <span className="flex items-baseline justify-between gap-4">
              {item.label}
              {(item.value === HALF_DAY || item.value === FULL_DAY) && (
                <span className="text-muted-foreground text-xs nums">{item.value / 60} h</span>
              )}
            </span>
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

/* ───────────────────────── Date + time + duration ───────────────────────── */

const FALLBACK_DURATION = 60;

export interface DateTimeRangeFieldProps {
  start: Date;
  end: Date;
  onChange: (range: { start: Date; end: Date }) => void;
  className?: string;
}

/**
 * When something happens: day, start time and duration in one row (stacked on
 * phones), with the end time spelled out underneath. Changing the day or the
 * start keeps the duration, so `end` is always after `start`.
 *
 * @example
 * <FormField label="When">
 *   <DateTimeRangeField start={start} end={end} onChange={({ start, end }) => { setStart(start); setEnd(end); }} />
 * </FormField>
 */
export function DateTimeRangeField({ start, end, onChange, className }: DateTimeRangeFieldProps): ReactElement {
  const span = differenceInMinutes(end, start);
  const duration = span > 0 ? span : FALLBACK_DURATION;
  const finish = addMinutes(start, duration);
  const emit = (nextStart: Date, minutes: number): void =>
    onChange({ end: addMinutes(nextStart, minutes), start: nextStart });

  return (
    <div className={cn("@container w-full min-w-0", className)}>
      <div className="grid grid-cols-2 gap-3 @sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <DateField className="col-span-2 @sm:col-span-1" onChange={(day) => day && emit(day, duration)} value={start} />
        {/* Own fields, so the surrounding label names the row (and the date) rather than claiming the time select. */}
        <Field className="contents">
          <TimeSelect
            aria-label="Start time"
            onChange={(clock) => {
              const minutes = minutesOfDay(clock) ?? 0;
              emit(set(start, { hours: Math.floor(minutes / 60), milliseconds: 0, minutes: minutes % 60, seconds: 0 }), duration);
            }}
            value={toClock(start.getHours() * 60 + start.getMinutes())}
          />
        </Field>
        <Field className="contents">
          <DurationSelect aria-label="Duration" onChange={(minutes) => emit(start, minutes)} value={duration} />
        </Field>
      </div>
      <p className="mt-2 text-muted-foreground text-xs nums">
        Ends {isSameDay(start, finish) ? time(finish) : dateTime(finish)}
      </p>
    </div>
  );
}

/* ───────────────────────── Period filter ───────────────────────── */

const PRESET_LABELS = Object.fromEntries(DATE_RANGE_PRESETS.map((preset) => [preset.value, preset.label]));

/** "Dec 3" · "Nov 4 – Dec 3" */
function spanLabel(start: Date, end: Date): string {
  return isSameDay(start, end) ? shortDate(start) : `${shortDate(start)} – ${shortDate(end)}`;
}

export interface DateRangeSelectProps {
  value: DateRangePreset;
  onChange: (value: DateRangePreset) => void;
  className?: string;
}

/**
 * The standard period filter for dashboards, reports and finance. Each option
 * previews its dates; resolve the choice with `resolveDateRange`.
 *
 * @example
 * const [period, setPeriod] = useState<DateRangePreset>("30d");
 * const range = resolveDateRange(period);
 * <PageHeader title="Reports" actions={<DateRangeSelect value={period} onChange={setPeriod} />} />
 */
export function DateRangeSelect({ value, onChange, className }: DateRangeSelectProps): ReactElement {
  const placement = useSelectPopupPlacement();
  // The options preview their dates as of when the list opens (render stays pure).
  const [now, setNow] = useState(() => new Date());

  return (
    <Select
      items={PRESET_LABELS}
      onOpenChange={(open) => {
        if (open) setNow(new Date());
      }}
      onValueChange={(next: DateRangePreset | null) => next && onChange(next)}
      value={value}
    >
      <SelectTrigger aria-label="Period" className={cn("w-fit min-w-0 gap-2", className)}>
        <CalendarIcon aria-hidden className="text-muted-foreground" />
        <SelectValue />
      </SelectTrigger>
      <SelectPopup {...placement} alignItemWithTrigger={false}>
        {DATE_RANGE_PRESETS.map((preset) => {
          const range = resolveDateRange(preset.value, now);
          return (
            <SelectItem key={preset.value} value={preset.value}>
              <span className="flex items-baseline justify-between gap-6">
                {preset.label}
                <span className="text-muted-foreground text-xs nums">{spanLabel(range.start, range.end)}</span>
              </span>
            </SelectItem>
          );
        })}
      </SelectPopup>
    </Select>
  );
}
