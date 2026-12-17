import type { CSSProperties, ReactElement, ReactNode } from "react";
import { ToneDot } from "@/components/shared/status-badge";
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from "@/components/ui/avatar";
import { MEMBER_STATUS } from "@/data/labels";
import { initials as initialsOf } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MemberStatus } from "@/types";

export type PersonSize = "xs" | "sm" | "md" | "lg" | "xl";

/** Anyone with a name: a `TeamMember` or `Customer` can be passed as is. */
export interface PersonLike {
  name: string;
  initials?: string;
  /** 0–360. Derived from the name when missing, so the same person always gets the same tint. */
  hue?: number;
}

/** Sets the coss `--avatar-size` variable; small sizes get a slightly larger type ratio to stay legible. */
const AVATAR_SIZE: Record<PersonSize, string> = {
  xs: "[--avatar-size:--spacing(5)] text-[0.5625rem]/none",
  sm: "[--avatar-size:--spacing(6)] text-[0.625rem]/none",
  md: "[--avatar-size:--spacing(8)]",
  lg: "[--avatar-size:--spacing(10)]",
  xl: "[--avatar-size:--spacing(14)]",
};

/** One hue, two lightness pairs — a pastel chip in light mode, a deep chip with bright ink in dark mode. */
const AVATAR_TINT =
  "bg-[oklch(0.93_0.045_var(--avatar-hue))] text-[oklch(0.42_0.1_var(--avatar-hue))] dark:bg-[oklch(0.37_0.06_var(--avatar-hue))] dark:text-[oklch(0.91_0.06_var(--avatar-hue))]";

const STATUS_DOT_SIZE: Record<PersonSize, string> = {
  xs: "size-[5px] ring-[1.5px]",
  sm: "size-1.5 ring-[1.5px]",
  md: "size-2 ring-2",
  lg: "size-2.5 ring-2",
  xl: "size-3.5 ring-[2.5px]",
};

function hueFromName(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return hash % 360;
}

export interface PersonAvatarProps extends PersonLike {
  size?: PersonSize;
  /** Adds a presence dot. Its ring uses `--avatar-ring` (defaults to the card surface). */
  status?: MemberStatus;
  /**
   * Names the presence in a visually hidden label right after the dot (default). Turn it off where the row reads
   * the status itself after the name ("Abby Brennan, Lead HVAC technician, On a job").
   */
  statusLabel?: boolean;
  className?: string;
}

/**
 * Initials avatar tinted from the person's hue, readable in light and dark.
 * Spreading a whole `TeamMember` also passes its `status`, which adds the
 * presence dot — pass name / initials / hue only where that would be noise.
 *
 * @example
 * <PersonAvatar name={member.name} initials={member.initials} hue={member.hue} />
 * <PersonAvatar {...member} size="lg" />
 */
export function PersonAvatar({
  name,
  initials,
  hue,
  size = "md",
  status,
  statusLabel = true,
  className,
}: PersonAvatarProps): ReactElement {
  const avatar = (
    <Avatar
      className={cn(AVATAR_SIZE[size], !status && className)}
      style={{ "--avatar-hue": hue ?? hueFromName(name) } as CSSProperties}
      title={name}
    >
      <AvatarFallback className={cn("font-semibold tracking-normal", AVATAR_TINT)}>
        {initials ?? initialsOf(name)}
      </AvatarFallback>
    </Avatar>
  );

  if (!status) return avatar;

  const meta = MEMBER_STATUS[status];
  return (
    <span className={cn("relative inline-flex shrink-0 align-middle", className)} data-slot="person-avatar">
      {avatar}
      <ToneDot
        className={cn(
          "absolute end-0 bottom-0 ring-(--avatar-ring,var(--card))",
          // The neutral dot is translucent by default; here it overlaps the avatar, so it needs an opaque fill.
          meta.tone === "neutral" && "bg-[color-mix(in_srgb,var(--muted-foreground)_56%,var(--card))]",
          STATUS_DOT_SIZE[size],
        )}
        tone={meta.tone}
      />
      {statusLabel && <span className="sr-only">{meta.label}</span>}
    </span>
  );
}

export interface AvatarStackProps {
  people: PersonLike[];
  /** Show at most this many faces, then "+N". Default 4. */
  max?: number;
  size?: PersonSize;
  className?: string;
}

/**
 * Overlapping avatars for a crew or a list of assignees.
 *
 * @example
 * const crew = job.crewIds.flatMap((id) => lookups.member(id) ?? []);
 * <AvatarStack people={crew} max={3} size="sm" />
 */
export function AvatarStack({ people, max = 4, size = "md", className }: AvatarStackProps): ReactElement {
  const shown = people.slice(0, max);
  const hidden = people.length - shown.length;
  return (
    <AvatarGroup
      aria-label={people.map((person) => person.name).join(", ")}
      className={cn(AVATAR_SIZE[size], className)}
      role="img"
    >
      {shown.map((person, index) => (
        <PersonAvatar
          hue={person.hue}
          initials={person.initials}
          // Names are not guaranteed unique within a crew.
          key={`${index}-${person.name}`}
          name={person.name}
          size={size}
        />
      ))}
      {hidden > 0 && (
        <AvatarGroupCount className="font-medium">
          <span className="nums">+{hidden}</span>
        </AvatarGroupCount>
      )}
    </AvatarGroup>
  );
}

const CELL_TEXT: Record<PersonSize, { gap: string; name: string; secondary: string }> = {
  xs: { gap: "gap-1.5", name: "text-[13px] leading-5", secondary: "text-xs leading-4" },
  sm: { gap: "gap-2", name: "text-sm leading-5", secondary: "text-xs leading-4" },
  md: { gap: "gap-2.5", name: "text-sm leading-5", secondary: "text-xs leading-4" },
  lg: { gap: "gap-3", name: "text-sm leading-5", secondary: "text-[13px] leading-5" },
  xl: { gap: "gap-4", name: "text-base leading-6 font-semibold tracking-tight", secondary: "text-sm leading-5" },
};

export interface PersonCellProps extends PersonLike {
  /** Muted second line: a job title, phone number, address… */
  secondary?: ReactNode;
  size?: PersonSize;
  status?: MemberStatus;
  /** Name the full name (and a text second line) in a native tooltip — for a column that may still cut them. */
  titled?: boolean;
  /** Let both lines wrap instead of truncating — for a phone card where a control sits beside the person. */
  wrap?: boolean;
  className?: string;
}

/**
 * Avatar + name + optional muted line. Truncates inside tight cells — give the
 * parent a width (or `min-w-0` in a flex row).
 *
 * @example
 * <PersonCell {...customer} secondary={customer.phone} />
 * <PersonCell {...member} secondary={member.title} status={member.status} size="lg" />
 */
export function PersonCell({
  name,
  initials,
  hue,
  secondary,
  size = "md",
  status,
  titled = false,
  wrap = false,
  className,
}: PersonCellProps): ReactElement {
  const text = CELL_TEXT[size];
  const fit = wrap ? "text-pretty wrap-break-word" : "truncate";
  return (
    <span className={cn("flex min-w-0 items-center text-left", text.gap, className)} data-slot="person-cell">
      {/* The name is right next to it, so the avatar is decorative here. */}
      <span aria-hidden="true" className="inline-flex shrink-0">
        <PersonAvatar hue={hue} initials={initials} name={name} size={size} status={status} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={cn(fit, "font-medium text-foreground", text.name)} title={titled ? name : undefined}>
          {name}
        </span>
        {secondary !== undefined && secondary !== null && secondary !== "" && (
          <span
            className={cn(fit, "text-muted-foreground", text.secondary)}
            title={titled && typeof secondary === "string" ? secondary : undefined}
          >
            {secondary}
          </span>
        )}
      </span>
      {status && <span className="sr-only">{MEMBER_STATUS[status].label}</span>}
    </span>
  );
}
