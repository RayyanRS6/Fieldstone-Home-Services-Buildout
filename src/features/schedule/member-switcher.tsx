import type { ReactElement } from "react";
import { PersonAvatar } from "@/components/shared/person";
import { firstName, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TeamMember } from "@/types";

export interface MemberSwitcherProps {
  members: readonly TeamMember[];
  /** Stops per person on the day in view. */
  counts: ReadonlyMap<string, number>;
  value: string | undefined;
  onChange: (memberId: string) => void;
}

/** On phones the day board shows one person at a time: a sideways row of faces to switch between them. */
export function MemberSwitcher({ members, counts, value, onChange }: MemberSwitcherProps): ReactElement {
  return (
    <div
      aria-label="Technician"
      className="no-scrollbar mask-fade-x -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-6 sm:px-6"
      data-testid="schedule-member-switcher"
      role="radiogroup"
    >
      {members.map((member) => {
        const selected = member.id === value;
        const count = counts.get(member.id) ?? 0;
        return (
          <button
            aria-checked={selected}
            aria-label={`${member.name}, ${plural(count, "stop")}`}
            className={cn(
              "flex min-h-11 shrink-0 items-center gap-2 rounded-full border py-1 ps-1 pe-3.5 outline-none transition-[background-color,border-color,color] duration-150 ease-(--ease-out-quint) focus-visible:ring-2 focus-visible:ring-ring",
              selected ? "border-foreground bg-foreground text-background" : "bg-background hover:bg-accent/60 dark:bg-input/32",
            )}
            key={member.id}
            onClick={() => onChange(member.id)}
            role="radio"
            type="button"
          >
            <PersonAvatar
              className={cn(selected && "[--avatar-ring:var(--foreground)]")}
              hue={member.hue}
              initials={member.initials}
              name={member.name}
              size="sm"
              status={member.status}
            />
            <span className="font-medium text-sm">{firstName(member.name)}</span>
            <span className={cn("nums text-xs", selected ? "opacity-72" : "text-muted-foreground")}>{count}</span>
          </button>
        );
      })}
    </div>
  );
}
