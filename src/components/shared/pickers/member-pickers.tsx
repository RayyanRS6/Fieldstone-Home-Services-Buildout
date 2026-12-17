import { type ReactElement, useMemo, useState } from "react";
import { PersonAvatar } from "@/components/shared/person";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxList,
} from "@/components/ui/combobox";
import { MEMBER_STATUS, ROLE } from "@/data/labels";
import { MODULE_BY_ID } from "@/data/modules";
import { plural } from "@/lib/format";
import { useLookups, useWorkspaceSlice } from "@/store";
import type { ModuleId, TeamMember, TeamRole } from "@/types";
import { OptionText, PickerCombobox, PickerEmpty, PickerOption, PickerPopup, PickerValue } from "./parts";
import { filterGroups, type PickerGroup, searchIndex } from "./search";

const memberLabel = (member: TeamMember): string => member.name;

const memberIndex = (member: TeamMember): string =>
  searchIndex(member.name, member.title, ROLE[member.role].label, member.email, member.phone);

/** Presence shows as the avatar's dot but reads after the name and title: "Abby Brennan, Lead HVAC technician, On a job". */
function MemberOption({ member }: { member: TeamMember }): ReactElement {
  return (
    <>
      <span aria-hidden="true" className="inline-flex shrink-0">
        <PersonAvatar
          hue={member.hue}
          initials={member.initials}
          name={member.name}
          size="md"
          status={member.status}
          statusLabel={false}
        />
      </span>
      <OptionText primary={member.name} secondary={member.title} />
      <span className="sr-only">{MEMBER_STATUS[member.status].label}</span>
    </>
  );
}

const renderOption = (member: TeamMember): ReactElement => <MemberOption member={member} />;

const renderValue = (member: TeamMember): ReactElement => (
  <PickerValue leading={<PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="xs" />}>
    {member.name}
  </PickerValue>
);

/**
 * The team, narrowed to `roles` and sorted by name. With a `skill`, the people
 * skilled in it come first under their own heading.
 */
function useMemberGroups(roles: TeamRole[] | undefined, skill: ModuleId | undefined): PickerGroup<TeamMember>[] {
  const team = useWorkspaceSlice("team");
  // A joined key, so an inline `roles={["technician"]}` does not rebuild the list on every render.
  const roleKey = roles && roles.length > 0 ? roles.join(",") : undefined;

  return useMemo(() => {
    const allowed = roleKey === undefined ? undefined : new Set(roleKey.split(","));
    const eligible = team
      .filter((member) => !allowed || allowed.has(member.role))
      .toSorted((a, b) => a.name.localeCompare(b.name));
    if (!skill) return [{ label: "", items: eligible }];
    return [
      { label: `Skilled in ${MODULE_BY_ID[skill].name}`, items: eligible.filter((m) => m.skills.includes(skill)) },
      { label: "Other team members", items: eligible.filter((m) => !m.skills.includes(skill)) },
    ];
  }, [team, roleKey, skill]);
}

/* ── single ────────────────────────────────────────────────────────────── */

export interface MemberPickerProps {
  /** Team member id. */
  value: string | undefined;
  onChange: (memberId: string | undefined) => void;
  /** Only offer people with these roles. */
  roles?: TeamRole[];
  /** List the people skilled in this module first, under "Skilled in <module>". */
  skill?: ModuleId;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * Choose one team member. Rows show presence, name and job title.
 *
 * @example
 * <MemberPicker id="owner" value={ownerId} onChange={setOwnerId} roles={["owner", "sales"]} />
 * <MemberPicker value={techId} onChange={setTechId} roles={["technician"]} skill={job.moduleId} />
 */
export function MemberPicker({
  value,
  onChange,
  roles,
  skill,
  placeholder = "Select a team member",
  disabled,
  className,
  id,
}: MemberPickerProps): ReactElement {
  const lookups = useLookups();
  const groups = useMemberGroups(roles, skill);
  return (
    <PickerCombobox
      className={className}
      disabled={disabled}
      emptyHint="Search by name, title or role."
      emptyMessage="No one on the team fits here yet"
      getLabel={memberLabel}
      getSearchIndex={memberIndex}
      groups={groups}
      id={id}
      noun="team members"
      onChange={onChange}
      placeholder={placeholder}
      renderOption={renderOption}
      renderValue={renderValue}
      resolve={lookups.member}
      searchPlaceholder="Search the team…"
      value={value}
    />
  );
}

/* ── multiple ──────────────────────────────────────────────────────────── */

export interface MemberMultiPickerProps {
  /** Team member ids, in the order they were added. */
  value: string[];
  onChange: (memberIds: string[]) => void;
  roles?: TeamRole[];
  skill?: ModuleId;
  /** At most this many people. Further rows are disabled until someone is removed. */
  max?: number;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

/**
 * Choose several team members — a crew, a set of assignees. Chosen people
 * show as removable chips; type in the field to search; Backspace removes the last chip.
 *
 * @example
 * <MemberMultiPicker value={crewIds} onChange={setCrewIds} roles={["technician"]} skill={job.moduleId} max={4} />
 */
export function MemberMultiPicker({
  value,
  onChange,
  roles,
  skill,
  max,
  placeholder = "Add people",
  disabled,
  className,
  id,
}: MemberMultiPickerProps): ReactElement {
  const lookups = useLookups();
  const groups = useMemberGroups(roles, skill);
  const [query, setQuery] = useState("");
  const trimmed = query.trim();

  const sections = useMemo(() => groups.filter((group) => group.items.length > 0), [groups]);
  const visible = useMemo(() => filterGroups(sections, trimmed, memberIndex), [sections, trimmed]);
  const selected = useMemo(() => value.flatMap((memberId) => lookups.member(memberId) ?? []), [value, lookups]);
  const full = max !== undefined && selected.length >= max;

  return (
    <Combobox<TeamMember, true>
      autoHighlight
      disabled={disabled}
      filteredItems={visible}
      inputValue={query}
      isItemEqualToValue={(a, b) => a.id === b.id}
      items={sections}
      itemToStringLabel={memberLabel}
      multiple
      onInputValueChange={(next) => setQuery(next)}
      onValueChange={(next) => onChange(next.map((member) => member.id))}
      value={selected}
    >
      <ComboboxChips className={className}>
        {selected.map((member) => (
          <ComboboxChip aria-label={member.name} key={member.id}>
            <PersonAvatar
              className="-ms-1.5 me-1.5"
              hue={member.hue}
              initials={member.initials}
              name={member.name}
              size="xs"
            />
            {member.name}
          </ComboboxChip>
        ))}
        <ComboboxChipsInput
          aria-label={placeholder}
          id={id}
          placeholder={selected.length > 0 ? undefined : placeholder}
        />
      </ComboboxChips>
      <PickerPopup>
        <ComboboxEmpty>
          <PickerEmpty
            hint="Search by name, title or role."
            message="No one on the team fits here yet"
            noun="team members"
            query={trimmed}
          />
        </ComboboxEmpty>
        <ComboboxList>
          {(group: PickerGroup<TeamMember>) => (
            <ComboboxGroup items={group.items} key={group.label || "members"}>
              {group.label && <ComboboxGroupLabel>{group.label}</ComboboxGroupLabel>}
              <ComboboxCollection>
                {(member: TeamMember) => (
                  <PickerOption
                    disabled={full && !value.includes(member.id)}
                    key={member.id}
                    value={member}
                  >
                    <MemberOption member={member} />
                  </PickerOption>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
        {max !== undefined && (
          <p className="shrink-0 border-t px-3 py-2 text-muted-foreground text-xs">
            <span className="nums">
              {selected.length} of {plural(max, "person", "people")}
            </span>
            {full && " · remove someone to add another"}
          </p>
        )}
      </PickerPopup>
    </Combobox>
  );
}
