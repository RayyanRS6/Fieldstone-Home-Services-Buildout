import { LayoutGridIcon, ListIcon, SearchXIcon, UserPlusIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { ModuleDot } from "@/components/shared/module-badge";
import { PageSection } from "@/components/shared/page";
import { SectionCard } from "@/components/shared/section-card";
import { ToneDot } from "@/components/shared/status-badge";
import { FilterSelect, SearchInput, Toolbar, ViewToggle } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { MEMBER_STATUS, ROLE } from "@/data/labels";
import { number, plural } from "@/lib/format";
import { useEnabledModules } from "@/store";
import type { MemberStatus, ModuleId, TeamRole } from "@/types";
import { ROLE_GROUP, ROLE_GROUP_LABEL, ROLE_GROUP_ORDER, ROLE_ORDER } from "../lib/roles";
import type { MemberSnapshot } from "../lib/selectors";
import { MemberCard } from "./member-card";
import { MembersTable } from "./members-table";

export type MembersView = "cards" | "table";

const VIEWS = [
  { value: "cards", label: "Cards", icon: LayoutGridIcon },
  { value: "table", label: "Table", icon: ListIcon },
] as const satisfies { value: MembersView; label: string; icon: typeof ListIcon }[];

const STATUSES: MemberStatus[] = ["available", "en_route", "on_job", "off_duty"];

function matches(snapshot: MemberSnapshot, query: string): boolean {
  if (!query) return true;
  const { member } = snapshot;
  const haystack = `${member.name} ${member.title} ${member.email} ${member.phone}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

export function MembersTab({
  roster,
  view,
  onViewChange,
  onInvite,
  canInvite,
}: {
  roster: ReadonlyMap<string, MemberSnapshot>;
  view: MembersView;
  onViewChange: (view: MembersView) => void;
  onInvite: () => void;
  canInvite: boolean;
}): ReactElement {
  const modules = useEnabledModules();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<TeamRole | "all">("all");
  const [status, setStatus] = useState<MemberStatus | "all">("all");
  const [skill, setSkill] = useState<ModuleId | "all">("all");

  const everyone = useMemo(
    () =>
      [...roster.values()].toSorted(
        (a, b) =>
          ROLE_ORDER.indexOf(a.member.role) - ROLE_ORDER.indexOf(b.member.role) ||
          a.member.name.localeCompare(b.member.name),
      ),
    [roster],
  );
  const shown = useMemo(
    () =>
      everyone.filter(
        (snapshot) =>
          (role === "all" || snapshot.member.role === role) &&
          (status === "all" || snapshot.member.status === status) &&
          (skill === "all" || snapshot.member.skills.includes(skill)) &&
          matches(snapshot, query.trim()),
      ),
    [everyone, role, status, skill, query],
  );

  const filtered = query.trim() !== "" || role !== "all" || status !== "all" || skill !== "all";
  const clear = (): void => {
    setQuery("");
    setRole("all");
    setStatus("all");
    setSkill("all");
  };

  const noMatches = (
    <EmptyState
      action={
        <Button onClick={clear} size="sm" variant="outline">
          Clear filters
        </Button>
      }
      compact
      description="Try another name, or clear the filters to see everyone."
      icon={SearchXIcon}
      title="No one matches"
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Toolbar>
        <SearchInput
          className="flex-[1_1_12rem] lg:w-64 lg:flex-none"
          onChange={setQuery}
          placeholder="Search people"
          value={query}
        />
        <ViewToggle className="sm:order-last sm:ml-auto" onChange={onViewChange} options={VIEWS} value={view} />
        <FilterSelect
          allLabel="All"
          label="Role"
          onChange={setRole}
          options={ROLE_ORDER.filter((value) => everyone.some((s) => s.member.role === value)).map((value) => ({
            value,
            label: ROLE[value].label,
          }))}
          value={role}
        />
        <FilterSelect
          allLabel="Any"
          label="Status"
          onChange={setStatus}
          options={STATUSES.map((value) => ({
            value,
            label: MEMBER_STATUS[value].label,
            icon: <ToneDot className="size-1.5" tone={MEMBER_STATUS[value].tone} />,
          }))}
          value={status}
        />
        {modules.length > 1 && (
          <FilterSelect
            allLabel="All"
            label="Skill"
            onChange={setSkill}
            options={modules.map((module) => ({
              value: module.id,
              label: module.name,
              icon: <ModuleDot moduleId={module.id} />,
            }))}
            value={skill}
          />
        )}
      </Toolbar>

      {view === "table" ? (
        <SectionCard
          description={filtered ? `${plural(shown.length, "match", "matches")} of ${number(everyone.length)}` : undefined}
          flush
          title={plural(everyone.length, "person", "people")}
        >
          <MembersTable empty={noMatches} rows={shown} />
        </SectionCard>
      ) : shown.length === 0 ? (
        <SectionCard>{noMatches}</SectionCard>
      ) : (
        <MemberGroups
          onInvite={onInvite}
          // A team without a crew (a brand-new workspace) gets a nudge to add one.
          showCrewHint={canInvite && !filtered && !everyone.some((snapshot) => snapshot.member.role === "technician")}
          snapshots={shown}
        />
      )}
    </div>
  );
}

function MemberGroups({
  snapshots,
  onInvite,
  showCrewHint,
}: {
  snapshots: MemberSnapshot[];
  onInvite: () => void;
  showCrewHint: boolean;
}): ReactElement {
  const groups = ROLE_GROUP_ORDER.map((group) => ({
    group,
    members: snapshots.filter((snapshot) => ROLE_GROUP[snapshot.member.role] === group),
  })).filter((entry) => entry.members.length > 0);
  let index = 0;

  return (
    <>
      {groups.map(({ group, members }) => (
        <PageSection
          description={groupDescription(members)}
          key={group}
          title={ROLE_GROUP_LABEL[group]}
        >
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 min-[1680px]:grid-cols-4">
            {members.map((snapshot) => (
              <MemberCard index={index++} key={snapshot.member.id} showRole={group === "office"} snapshot={snapshot} />
            ))}
          </div>
        </PageSection>
      ))}
      {showCrewHint && (
        <SectionCard>
          <EmptyState
            action={
              <Button onClick={onInvite} size="sm" variant="outline">
                <UserPlusIcon aria-hidden="true" />
                Invite a technician
              </Button>
            }
            compact
            description="Technicians get the field app: their day, directions, checklists, notes and photos."
            icon={UserPlusIcon}
            title="No technicians yet"
          />
        </SectionCard>
      )}
    </>
  );
}

function groupDescription(members: MemberSnapshot[]): string {
  const out = members.filter((snapshot) => snapshot.today.count > 0).length;
  const people = plural(members.length, "person", "people");
  return out > 0 ? `${people} · ${number(out)} with stops today` : people;
}
