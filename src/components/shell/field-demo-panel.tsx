/**
 * Desktop-only context around the technician app's phone frame: who you are
 * signed in as and what to try (left), and what the office sees as you work
 * on the phone (right). Between md and lg only the compact strip fits.
 */
import { isToday } from "date-fns";
import { ArrowRightIcon, ArrowUpRightIcon } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ActivityFeed } from "@/components/shared/activity-feed";
import { BrandLogo, BrandMark } from "@/components/shared/brand-mark";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { SyncDirectionIcon } from "@/components/shared/ghl";
import { PersonAvatar } from "@/components/shared/person";
import { Button } from "@/components/ui/button";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { ROLE, SYNC_ENTITY } from "@/data/labels";
import { useMediaQuery } from "@/hooks/use-media-query";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  useCurrentCompany,
  useFieldMember,
  useLookups,
  useSessionStore,
  useSyncStatus,
  useWorkspaceSlice,
} from "@/store";
import type { Appointment, AppointmentStatus, TeamMember } from "@/types";
import { FieldSelectPopup } from "./field-screen";
import { experienceLinks, type NavItem } from "./nav";
import { SyncEventBadge } from "./sync-panel";

const OPEN_STATUSES: ReadonlySet<AppointmentStatus> = new Set(["scheduled", "confirmed", "en_route", "in_progress"]);
const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

/** Wide and tall enough for the full panels; otherwise they show fewer rows and icon links. */
const useRoomyPanels = (): boolean => useMediaQuery("(min-width: 1280px) and (min-height: 820px)");

/** Technicians of the open company — everyone, if it has none. */
function useTechnicians(): TeamMember[] {
  const team = useWorkspaceSlice("team");
  return useMemo(() => {
    const techs = team.filter((m) => m.role === "technician");
    return techs.length > 0 ? techs : team;
  }, [team]);
}

/** Today's stops for the signed-in technician that are not done yet, earliest first. */
// oxlint-disable-next-line react/only-export-components -- shared with the field layout's tab badge
export function useOpenStopsToday(memberId: string): Appointment[] {
  const appointments = useWorkspaceSlice("appointments");
  return useMemo(
    () =>
      appointments.filter(
        (a) => a.assigneeIds.includes(memberId) && OPEN_STATUSES.has(a.status) && isToday(new Date(a.start)),
      ),
    [appointments, memberId],
  );
}

/* ── persona picker ────────────────────────────────────────────────────── */

function PersonaOption({ member }: { member: TeamMember }): ReactElement {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="sm" />
      <span className="min-w-0 truncate">
        {member.name}
        <span className="text-muted-foreground"> · {member.title || ROLE[member.role].label}</span>
      </span>
    </span>
  );
}

/**
 * "Signed in as" — switches the technician persona of the field app for the
 * open company. Its popup stays inside the phone frame when used on a field screen.
 *
 * @example
 * <FieldPersonaSelect className="w-full" />
 */
export function FieldPersonaSelect({ className, label = "Signed in as" }: { className?: string; label?: string }): ReactElement {
  const company = useCurrentCompany();
  const member = useFieldMember();
  const people = useTechnicians();
  const setFieldMember = useSessionStore((s) => s.setFieldMember);

  return (
    <Select
      onValueChange={(id: string | null) => {
        if (id) setFieldMember(company.id, id);
      }}
      value={member.id}
    >
      <SelectTrigger aria-label={label} className={cn("min-w-0", className)} size="lg">
        <SelectValue>{() => <PersonaOption member={member} />}</SelectValue>
      </SelectTrigger>
      <FieldSelectPopup alignItemWithTrigger={false}>
        {people.map((person) => (
          <SelectItem key={person.id} value={person.id}>
            <PersonaOption member={person} />
          </SelectItem>
        ))}
      </FieldSelectPopup>
    </Select>
  );
}

/* ── shared bits ───────────────────────────────────────────────────────── */

function PanelLabel({ children }: { children: ReactNode }): ReactElement {
  return <p className="font-medium text-muted-foreground text-xs">{children}</p>;
}

function useSurfaceLinks(): NavItem[] {
  const company = useCurrentCompany();
  return useMemo(
    () => experienceLinks(company.slug).filter((link) => link.to !== paths.field.root),
    [company.slug],
  );
}

/** The other surfaces as a row of icon buttons, for tight spaces. */
function SurfaceIconLinks({ links, className }: { links: NavItem[]; className?: string }): ReactElement {
  return (
    <nav aria-label="Other surfaces" className={cn("flex items-center gap-1", className)}>
      {links.map((link) => (
        <Tooltip key={link.to}>
          <TooltipTrigger
            render={<Button aria-label={link.title} render={<Link to={link.to} />} size="icon" variant="ghost" />}
          >
            <link.icon aria-hidden="true" />
          </TooltipTrigger>
          <TooltipPopup>{link.title}</TooltipPopup>
        </Tooltip>
      ))}
    </nav>
  );
}

/* ── left: guide ───────────────────────────────────────────────────────── */

function TryThisStep({ index, title, hint, to }: { index: number; title: string; hint: string; to?: string }): ReactElement {
  const body = (
    <>
      <span className="nums flex size-6 shrink-0 items-center justify-center rounded-full border bg-background font-medium text-xs">
        {index}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-sm">{title}</span>
        <span className="block text-muted-foreground text-xs">{hint}</span>
      </span>
      {to && <ArrowRightIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
    </>
  );
  return (
    <li>
      {to ? (
        <Link
          className="-mx-2 flex items-start gap-3 rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          to={to}
        >
          {body}
        </Link>
      ) : (
        <div className="flex items-start gap-3 py-1.5">{body}</div>
      )}
    </li>
  );
}

/**
 * Left of the phone (lg+): what the technician app is, who you are signed in
 * as, which company, a three-step tour and the other surfaces.
 */
export function FieldGuidePanel({ className }: { className?: string }): ReactElement {
  const company = useCurrentCompany();
  const member = useFieldMember();
  const nextStop = useOpenStopsToday(member.id)[0];
  const links = useSurfaceLinks();
  const roomy = useRoomyPanels();

  return (
    <aside aria-label="About the technician app" className={cn("flex w-full max-w-[22rem] flex-col gap-7", className)}>
      <div className="flex flex-col gap-4">
        <BrandLogo />
        <div className="flex flex-col gap-2">
          {/* The phone's screen owns the page's h1. */}
          <h2 className="font-semibold text-2xl tracking-tight">Technician app</h2>
          <p className="text-pretty text-muted-foreground text-sm leading-6">
            The installable mobile app crews run their day on: today's stops, site visits, checklists, notes and
            photos. Everything they do lands in the office and syncs to GoHighLevel.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <PanelLabel>Signed in as</PanelLabel>
        <FieldPersonaSelect className="w-full" />
        {/* Long names wrap beside the link; a 24px line keeps the first one centred on the avatar. */}
        <div className="flex items-start gap-2.5 pt-1">
          <CompanyAvatar company={company} size="sm" />
          <span className="min-w-0 flex-1 text-pretty font-medium text-sm leading-6">{company.name}</span>
          <Link
            className="shrink-0 text-muted-foreground text-xs leading-6 underline-offset-4 transition-colors hover:text-foreground hover:underline"
            to={paths.app.root}
          >
            Switch in workspace
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <PanelLabel>Try this</PanelLabel>
        <ol className="flex flex-col gap-1">
          <TryThisStep
            hint={nextStop ? "Tap it on the phone, or here" : "Pick any visit from the schedule"}
            index={1}
            title="Open your next stop"
            to={nextStop ? paths.field.appointment(nextStop.id) : paths.field.schedule}
          />
          <TryThisStep hint="Tick the checklist, add a note, finish up" index={2} title="Complete the visit" />
          <TryThisStep hint="The sync and the workflow it fires appear on the right" index={3} title="Watch the office update" />
        </ol>
      </div>

      <div className="flex flex-col gap-2">
        <PanelLabel>Explore the other surfaces</PanelLabel>
        {/* Named links either way: one per row when the window is tall, two per row (tighter) when it is short. */}
        <nav aria-label="Other surfaces">
          <ul className={cn("-mx-2 grid", roomy ? "grid-cols-1" : "grid-cols-2 gap-x-1")}>
            {links.map((link) => (
              <li className="min-w-0" key={link.to}>
                <Link
                  className={cn(
                    "group flex items-center rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                    roomy ? "gap-3 text-sm" : "gap-2 text-[13px]",
                  )}
                  to={link.to}
                >
                  <link.icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{link.title}</span>
                  {roomy && (
                    <ArrowUpRightIcon
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </aside>
  );
}

/* ── right: live at the office ─────────────────────────────────────────── */

/** Rows that fit next to the phone: roomy screens, then narrower or shorter ones. */
const ROWS = { roomy: { sync: 4, activity: 4 }, tight: { sync: 3, activity: 3 } } as const;

/**
 * Right of the phone (lg+): the company's latest GoHighLevel sync events and
 * office activity, newest first — what the office sees as the technician works.
 */
export function FieldLivePanel({ className }: { className?: string }): ReactElement {
  const syncEvents = useWorkspaceSlice("syncEvents");
  const activity = useWorkspaceSlice("activity");
  const { state } = useSyncStatus();
  const offline = state === "disconnected" || state === "pending";
  const lookups = useLookups();
  const roomy = useRoomyPanels();
  const rows = ROWS[roomy ? "roomy" : "tight"];
  const events = syncEvents.slice(0, rows.sync);
  const feed = useMemo(
    () => activity.slice(0, rows.activity).map((item) => ({ ...item, actor: lookups.member(item.actorId) })),
    [activity, lookups, rows.activity],
  );

  return (
    <aside aria-label="Live at the office" className={cn("flex w-full max-w-[24rem] flex-col gap-6", className)}>
      <div className="flex flex-col gap-1.5">
        <p className="flex items-center gap-2 font-medium text-muted-foreground text-xs">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
          Live
        </p>
        <h2 className="font-semibold text-xl tracking-tight">At the office</h2>
        <p className="text-pretty text-muted-foreground text-sm leading-6">
          What the office and GoHighLevel see while you work on the phone.
        </p>
      </div>

      <section aria-label="GoHighLevel sync" className="flex flex-col gap-2">
        <PanelLabel>GoHighLevel sync</PanelLabel>
        <MotionConfig reducedMotion="user">
          <ul aria-live="polite" className="flex flex-col divide-y rounded-2xl border bg-card px-4 shadow-xs/5">
            <AnimatePresence initial={false}>
              {events.map((event) => (
                <motion.li
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-start gap-3 py-3"
                  initial={{ opacity: 0, y: -8 }}
                  key={event.id}
                  layout="position"
                  transition={{ duration: 0.24, ease: EASE_OUT_QUINT }}
                >
                  {/* The same tile as a row of the top bar's sync popover: one look for the sync log everywhere. */}
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <SyncDirectionIcon className="size-3.5" direction={event.direction} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[13px] text-foreground leading-5">{event.summary}</span>
                    <span className="nums block truncate text-muted-foreground text-xs leading-5">
                      {SYNC_ENTITY[event.entity]} · {relativeTime(event.at)}
                    </span>
                  </span>
                  <SyncEventBadge className="mt-0.5 shrink-0" event={event} offline={offline} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </MotionConfig>
      </section>

      <section aria-label="Office activity" className="flex flex-col gap-2">
        <PanelLabel>Activity</PanelLabel>
        {/* A prepended item mounts as the new first row, so only it plays the entrance. */}
        <ActivityFeed className="[&>li:first-child]:animate-enter" dense items={feed} />
      </section>

      {roomy && (
        <Button className="self-start" render={<Link to={paths.app.root} />} size="sm" variant="outline">
          Open the office workspace
          <ArrowUpRightIcon aria-hidden="true" />
        </Button>
      )}
    </aside>
  );
}

/* ── md–lg: compact strip ──────────────────────────────────────────────── */

/** Above the phone between md and lg, where the side panels do not fit. */
export function FieldDemoStrip({ className }: { className?: string }): ReactElement {
  const links = useSurfaceLinks();
  return (
    <div className={cn("flex w-full max-w-2xl items-center justify-center gap-3", className)}>
      <span className="flex shrink-0 items-center gap-2">
        <BrandMark className="size-6" />
        <span className="font-semibold text-sm tracking-tight">Technician app</span>
      </span>
      <FieldPersonaSelect className="w-76 min-w-0" />
      <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
      <SurfaceIconLinks className="shrink-0" links={links} />
    </div>
  );
}
