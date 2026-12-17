import { isThisWeek } from "date-fns";
import {
  BellIcon,
  CheckIcon,
  DownloadIcon,
  EllipsisIcon,
  LifeBuoyIcon,
  LogOutIcon,
  PhoneIcon,
  RefreshCwIcon,
  SunMoonIcon,
} from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { ModuleList } from "@/components/shared/module-badge";
import { PersonAvatar } from "@/components/shared/person";
import { StatCard } from "@/components/shared/stat-card";
import { ToneBadge, ToneDot } from "@/components/shared/status-badge";
import { FieldPersonaSelect } from "@/components/shell/field-demo-panel";
import {
  FieldCard,
  FieldIconButton,
  FieldList,
  FieldMenuPopup,
  FieldRow,
  FieldScreen,
  FieldSection,
  useFieldActions,
} from "@/components/shell/field-screen";
import { experienceLinks } from "@/components/shell/nav";
import { Button } from "@/components/ui/button";
import { Menu, MenuLinkItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { RadioGroupPrimitive, RadioPrimitive } from "@/components/ui/radio-group";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { BRAND } from "@/config/brand";
import { MEMBER_STATUS, type StatusMeta } from "@/data/labels";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { money, percent, relativeTime } from "@/lib/format";
import { notify } from "@/lib/notify";
import { type ThemePreference, useTheme } from "@/lib/theme";
import {
  type SyncStatusSummary,
  useCurrentCompany,
  useFieldMember,
  useSyncStatus,
  useWorkspaceSlice,
} from "@/store";
import type { AppointmentStatus, MemberStatus } from "@/types";

const APP_VERSION = "1.0.0";

/* ── who ───────────────────────────────────────────────────────────────── */

function ProfileHero(): ReactElement {
  const member = useFieldMember();
  const company = useCurrentCompany();
  return (
    <div className="flex flex-col items-center gap-3 pt-3 text-center">
      <PersonAvatar
        className="[--avatar-ring:var(--background)] [&_[data-slot=avatar]]:[--avatar-size:--spacing(20)]"
        hue={member.hue}
        initials={member.initials}
        name={member.name}
        size="xl"
        status={member.status}
      />
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="truncate font-semibold text-xl tracking-tight">{member.name}</h2>
        <p className="truncate text-muted-foreground text-sm">{member.title}</p>
      </div>
      <span className="inline-flex max-w-full items-center gap-2 rounded-full border bg-card py-1 ps-1 pe-3 text-sm shadow-xs/5">
        <CompanyAvatar className="rounded-full" company={company} size="sm" />
        <span className="truncate">{company.name}</span>
      </span>
    </div>
  );
}

/* ── availability ──────────────────────────────────────────────────────── */

const AVAILABILITY: MemberStatus[] = ["available", "en_route", "on_job", "off_duty"];

function AvailabilityPicker(): ReactElement {
  const member = useFieldMember();
  const actions = useFieldActions();

  return (
    <RadioGroupPrimitive
      aria-label="Availability"
      className="grid grid-cols-2 gap-2"
      onValueChange={(status: MemberStatus) => {
        if (status === member.status) return;
        actions.updateMember(member.id, { status });
        notify.success(`You're ${MEMBER_STATUS[status].label.toLowerCase()}`, "Dispatch sees it on the board.");
      }}
      value={member.status}
    >
      {AVAILABILITY.map((status) => (
        <RadioPrimitive.Root
          className="group flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border bg-card px-3.5 text-left font-medium text-[15px] shadow-xs/5 outline-none transition-[background-color,border-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] data-checked:border-foreground/24 data-checked:bg-accent"
          key={status}
          value={status}
        >
          <ToneDot tone={MEMBER_STATUS[status].tone} />
          <span className="min-w-0 flex-1 truncate">{MEMBER_STATUS[status].label}</span>
          <CheckIcon
            aria-hidden="true"
            className="size-4 shrink-0 opacity-0 transition-opacity duration-150 group-data-checked:opacity-100"
          />
        </RadioPrimitive.Root>
      ))}
    </RadioGroupPrimitive>
  );
}

/* ── numbers ───────────────────────────────────────────────────────────── */

const OPEN_STATUSES: ReadonlySet<AppointmentStatus> = new Set(["scheduled", "confirmed", "en_route", "in_progress"]);

/** Stops this calendar week: done, and still to go. Live — completing a visit moves it. */
function useWeekStops(memberId: string): { done: number; left: number } {
  const appointments = useWorkspaceSlice("appointments");
  return useMemo(() => {
    let done = 0;
    let left = 0;
    for (const appointment of appointments) {
      if (!appointment.assigneeIds.includes(memberId) || !isThisWeek(new Date(appointment.start))) continue;
      if (appointment.status === "completed") done += 1;
      else if (OPEN_STATUSES.has(appointment.status)) left += 1;
    }
    return { done, left };
  }, [appointments, memberId]);
}

/** What the week's stop count means: still to go, all done, or nothing booked at all. */
function weekHint({ done, left }: { done: number; left: number }): string {
  if (left > 0) return `${left} still to go`;
  return done > 0 ? "All done this week" : "Nothing booked";
}

function ProfileStats(): ReactElement {
  const member = useFieldMember();
  const week = useWeekStops(member.id);
  const { stats } = member;
  // Someone new has no arrivals or reviews yet: a dash, never "0%" or "0.0 / 5".
  const rated = stats.rating > 0;
  const timed = stats.onTimeRate > 0;

  return (
    <div className="grid grid-cols-2 gap-3">
      <StatCard size="sm" hint={weekHint(week)} label="Stops this week" value={week.done + week.left} />
      <StatCard size="sm" hint="Jobs you led" label="Revenue this month" value={money(stats.revenueMtd)} />
      <StatCard
        size="sm"
        hint={timed ? "Arrival windows kept" : "No arrivals yet"}
        label="On time"
        value={timed ? percent(stats.onTimeRate) : "—"}
      />
      <StatCard
        size="sm"
        hint={rated ? "Customer reviews" : "No reviews yet"}
        label="Rating"
        value={
          rated ? (
            <>
              {stats.rating.toFixed(1)}
              <span className="font-normal text-base text-muted-foreground"> / 5</span>
            </>
          ) : (
            "—"
          )
        }
      />
    </div>
  );
}

/* ── app settings ──────────────────────────────────────────────────────── */

function InstallRow(): ReactElement {
  const { canInstall, install, isStandalone, isIos } = useInstallPrompt();
  const subtitle = isStandalone
    ? "Installed on this device"
    : canInstall
      ? "Add it to your home screen"
      : isIos
        ? "Tap Share, then Add to Home Screen"
        : "Open this page on your phone to install";

  return (
    <FieldRow
      leading={<DownloadIcon />}
      subtitle={subtitle}
      title="Install app"
      trailing={
        isStandalone ? (
          <ToneBadge dot tone="success">
            Installed
          </ToneBadge>
        ) : canInstall ? (
          <Button onClick={() => void install()} size="sm" variant="outline">
            Install
          </Button>
        ) : undefined
      }
    />
  );
}

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

function ThemeRow(): ReactElement {
  const { theme, setTheme } = useTheme();
  return (
    <FieldRow
      leading={<SunMoonIcon />}
      title="Theme"
      trailing={
        <SegmentedControl aria-label="Theme" size="sm">
          {THEMES.map((option) => (
            <SegmentedControlItem
              aria-pressed={theme === option.value}
              data-pressed={theme === option.value ? "" : undefined}
              key={option.value}
              onClick={() => setTheme(option.value)}
            >
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      }
    />
  );
}

function AlertsRow(): ReactElement {
  // A device preference of the prototype: nothing to sync, so it stays on this screen.
  const [alerts, setAlerts] = useState(true);
  return (
    <FieldRow
      leading={<BellIcon />}
      subtitle="New stops and changes"
      title="Job alerts"
      trailing={<Switch aria-label="Job alerts" checked={alerts} onCheckedChange={setAlerts} />}
    />
  );
}

const SYNC_STATE: Record<SyncStatusSummary["state"], StatusMeta> = {
  syncing: { label: "Syncing", tone: "info" },
  synced: { label: "Up to date", tone: "success" },
  attention: { label: "Needs attention", tone: "warning" },
  disconnected: { label: "Queued", tone: "error" },
  pending: { label: "Not connected", tone: "neutral" },
};

/** A suspended workspace pauses sync on purpose: a quiet dot, not an outage. */
const PAUSED: StatusMeta = { label: "Paused", tone: "neutral" };

function SyncRow(): ReactElement {
  const sync = useSyncStatus();
  const meta = sync.paused ? PAUSED : SYNC_STATE[sync.state];
  const detail = sync.paused
    ? "queued until reactivated"
    : sync.state === "disconnected"
      ? "syncs when it's back"
      : sync.state === "pending"
        ? "saved here for now"
        : sync.lastSyncAt
          ? `last synced ${relativeTime(sync.lastSyncAt)}`
          : "no sync yet";

  // The state rides in the subtitle with its dot, so the title keeps the row's width on a 360px phone.
  return (
    <FieldRow
      leading={<RefreshCwIcon className={sync.state === "syncing" ? "animate-spin" : undefined} />}
      subtitle={
        <>
          <ToneDot className="me-1.5" tone={meta.tone} />
          <span className="font-medium text-foreground">{meta.label}</span> · {detail}
        </>
      }
      title="GoHighLevel sync"
    />
  );
}

/* ── demo ──────────────────────────────────────────────────────────────── */

function DemoSection(): ReactElement {
  const company = useCurrentCompany();
  const links = useMemo(
    () => experienceLinks(company.slug).filter((link) => link.to !== paths.field.root),
    [company.slug],
  );

  return (
    <FieldSection title="Demo">
      <FieldCard className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <p className="font-medium text-[15px]">Technician persona</p>
          <p className="text-muted-foreground text-sm">Switch to see another technician's day.</p>
        </div>
        <FieldPersonaSelect className="w-full" label="Technician persona" />
      </FieldCard>
      <FieldList>
        {links.map((link) => (
          <FieldRow key={link.to} leading={<link.icon />} title={link.title} to={link.to} />
        ))}
      </FieldList>
    </FieldSection>
  );
}

/* ── page ──────────────────────────────────────────────────────────────── */

function ProfileMenu(): ReactElement {
  const company = useCurrentCompany();
  return (
    <Menu>
      <MenuTrigger render={<FieldIconButton icon={<EllipsisIcon />} label="More options" />} />
      <FieldMenuPopup align="end" className="min-w-52">
        <MenuLinkItem href={`tel:${company.phone.replace(/[^\d+]/g, "")}`}>
          <PhoneIcon />
          Call the office
        </MenuLinkItem>
        <MenuLinkItem href={`mailto:${BRAND.supportEmail}`}>
          <LifeBuoyIcon />
          Report a problem
        </MenuLinkItem>
        <MenuSeparator />
        <MenuLinkItem render={<Link to={paths.home} />}>
          <LogOutIcon />
          Sign out
        </MenuLinkItem>
      </FieldMenuPopup>
    </Menu>
  );
}

export default function FieldProfilePage(): ReactElement {
  const member = useFieldMember();

  return (
    <FieldScreen action={<ProfileMenu />} title="Profile">
      <ProfileHero />

      <FieldSection title="Availability">
        <AvailabilityPicker />
      </FieldSection>

      <FieldSection title="Your numbers">
        <ProfileStats />
      </FieldSection>

      {member.skills.length > 0 && (
        <FieldSection title="Skills">
          <ModuleList moduleIds={member.skills} withIcon />
        </FieldSection>
      )}

      <FieldSection title="App">
        <FieldList>
          <InstallRow />
          <ThemeRow />
          <AlertsRow />
          <SyncRow />
        </FieldList>
      </FieldSection>

      <DemoSection />

      <p className="nums text-center text-muted-foreground text-xs">
        {BRAND.name} for technicians · Version {APP_VERSION}
      </p>
    </FieldScreen>
  );
}
