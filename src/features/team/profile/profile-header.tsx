import { differenceInCalendarDays, format } from "date-fns";
import { ArrowLeftIcon, MailIcon, PencilIcon, PhoneIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { PersonAvatar } from "@/components/shared/person";
import { ToneDot } from "@/components/shared/status-badge";
import { FilterSelect } from "@/components/shared/toolbar";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { MEMBER_STATUS } from "@/data/labels";
import { telHref } from "@/features/field/lib/links";
import { shortDate } from "@/lib/format";
import { useWorkspaceActions } from "@/store";
import type { MemberStatus, TeamMember } from "@/types";
import { MemberSkills, RoleBadge } from "../role-badge";

const STATUSES: MemberStatus[] = ["available", "en_route", "on_job", "off_duty"];

const STATUS_OPTIONS = STATUSES.map((value) => ({
  value,
  label: MEMBER_STATUS[value].label,
  icon: <ToneDot className="size-1.5" tone={MEMBER_STATUS[value].tone} />,
}));

function joinedLabel(joinedAt: string): string {
  const days = differenceInCalendarDays(new Date(), new Date(joinedAt));
  return days < 60 ? `Joined ${shortDate(joinedAt)}` : `Joined ${format(new Date(joinedAt), "MMMM yyyy")}`;
}

function IconLink({ label, href, icon: Icon }: { label: string; href: string; icon: typeof PhoneIcon }): ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button aria-label={label} render={<a href={href} />} size="icon" variant="outline" />}>
        <Icon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  );
}

/**
 * Who this is: a large avatar with live status, name, title, role and trades,
 * with the ways to reach them and to change their status or details.
 */
export function ProfileHeader({ member, onEdit }: { member: TeamMember; onEdit: () => void }): ReactElement {
  const actions = useWorkspaceActions();

  return (
    <header className="flex min-w-0 flex-col gap-4" data-slot="page-header">
      <Link
        className="group relative -ms-0.5 inline-flex w-fit items-center gap-1 rounded-sm text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2"
        to={paths.app.team}
      >
        <ArrowLeftIcon
          aria-hidden="true"
          className="size-4 transition-transform duration-200 ease-(--ease-out-quint) group-hover:-translate-x-0.5"
        />
        Team
      </Link>
      <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-start md:justify-between md:gap-6">
        <div className="flex min-w-0 items-center gap-4">
          <PersonAvatar
            className="[--avatar-ring:var(--background)]"
            hue={member.hue}
            initials={member.initials}
            name={member.name}
            size="xl"
            status={member.status}
          />
          <div className="flex min-w-0 flex-col gap-2">
            <div className="min-w-0">
              <h1 className="truncate font-semibold text-xl tracking-tight sm:text-2xl">{member.name}</h1>
              <p className="mt-0.5 text-pretty text-muted-foreground text-sm">
                {member.title} · {joinedLabel(member.joinedAt)}
              </p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <RoleBadge role={member.role} />
              <MemberSkills skills={member.skills} />
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 md:justify-end">
          <FilterSelect
            label="Status"
            onChange={(status) => actions.updateMember(member.id, { status })}
            options={STATUS_OPTIONS}
            value={member.status}
          />
          {member.phone && <IconLink href={telHref(member.phone)} icon={PhoneIcon} label={`Call ${member.phone}`} />}
          <IconLink href={`mailto:${member.email}`} icon={MailIcon} label={`Email ${member.email}`} />
          <Button onClick={onEdit}>
            <PencilIcon aria-hidden="true" />
            Edit
          </Button>
        </div>
      </div>
    </header>
  );
}
