import type { ReactElement } from "react";
import { AvatarStack, PersonAvatar } from "@/components/shared/person";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { SelectButton } from "@/components/ui/select";
import { ROLE } from "@/data/labels";
import { cn } from "@/lib/utils";
import type { TeamMember } from "@/types";

export interface TechnicianFilterProps {
  /** Everyone who goes out on calls. */
  people: readonly TeamMember[];
  /** Chosen ids; empty = everyone. */
  value: readonly string[];
  onChange: (memberIds: string[]) => void;
  className?: string;
}

/** Narrow the schedule to some people: a multi-select menu with faces, reading "Team: Everyone" when open. */
export function TechnicianFilter({ people, value, onChange, className }: TechnicianFilterProps): ReactElement {
  const chosen = people.filter((member) => value.includes(member.id));
  const technicians = people.filter((member) => member.role === "technician");
  const others = people.filter((member) => member.role !== "technician");

  const toggle = (memberId: string, checked: boolean): void =>
    onChange(checked ? [...value, memberId] : value.filter((id) => id !== memberId));

  const row = (member: TeamMember): ReactElement => (
    <MenuCheckboxItem
      checked={value.includes(member.id)}
      key={member.id}
      onCheckedChange={(checked) => toggle(member.id, checked)}
    >
      <span className="flex min-w-0 items-center gap-2">
        <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="xs" status={member.status} />
        <span className="truncate">{member.name}</span>
        <span className="ms-auto shrink-0 ps-3 text-muted-foreground text-xs">
          {member.role === "technician" ? member.title.replace(/ technician$/i, "") : ROLE[member.role].label}
        </span>
      </span>
    </MenuCheckboxItem>
  );

  return (
    <Menu>
      <MenuTrigger
        data-testid="schedule-team-filter"
        render={<SelectButton className={cn("w-auto max-w-full", className)} />}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 text-muted-foreground">Team:</span>
          {chosen.length === 0 ? (
            <span className="font-medium">Everyone</span>
          ) : chosen.length === 1 ? (
            <>
              <PersonAvatar hue={chosen[0].hue} initials={chosen[0].initials} name={chosen[0].name} size="xs" />
              <span className="truncate font-medium">{chosen[0].name}</span>
            </>
          ) : (
            <>
              <AvatarStack max={3} people={chosen} size="xs" />
              <span className="nums font-medium">{chosen.length} people</span>
            </>
          )}
        </span>
      </MenuTrigger>
      <MenuPopup align="start" className={cn(MENU_POPUP, "w-80 max-w-[calc(100vw-2rem)]")}>
        <MenuCheckboxItem checked={value.length === 0} onCheckedChange={() => onChange([])}>
          Everyone
        </MenuCheckboxItem>
        <MenuSeparator />
        {technicians.length > 0 && (
          <MenuGroup>
            <MenuGroupLabel>Technicians</MenuGroupLabel>
            {technicians.map(row)}
          </MenuGroup>
        )}
        {others.length > 0 && (
          <MenuGroup>
            <MenuGroupLabel>Also on calls</MenuGroupLabel>
            {others.map(row)}
          </MenuGroup>
        )}
      </MenuPopup>
    </Menu>
  );
}
