import { MailIcon, PhoneIcon, StarIcon } from "lucide-react";
import type { CSSProperties, ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { PersonAvatar } from "@/components/shared/person";
import { ToneDot } from "@/components/shared/status-badge";
import { Card } from "@/components/ui/card";
import { shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dayLine, loadLabel, ratingLabel } from "../lib/labels";
import { isFieldRole } from "../lib/roles";
import type { MemberSnapshot } from "../lib/selectors";
import { MemberSkills, RoleBadge } from "../role-badge";
import { ShareBar } from "../share-bar";

const CARD_LINK =
  "group/card h-full min-w-0 gap-4 p-4 outline-none transition-[background-color,box-shadow] duration-150 ease-(--ease-out-quint) hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_3%)] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background sm:p-5";

/**
 * One person in the members grid: who they are, what they do, and — for the
 * people who go out — how today looks and the number that matters for their role.
 */
export function MemberCard({
  snapshot,
  index,
  showRole,
}: {
  snapshot: MemberSnapshot;
  index: number;
  /** In a group of one role the chip would repeat the heading; the office group mixes roles. */
  showRole: boolean;
}): ReactElement {
  const { member, today, upcoming } = snapshot;
  const field = isFieldRole(member.role);
  const line = dayLine(today, upcoming);
  const skills = <MemberSkills max={3} skills={member.skills} />;

  return (
    <Card
      className={cn(CARD_LINK, index < 8 && "animate-enter")}
      render={<Link aria-label={`${member.name}, ${member.title}`} to={paths.app.member(member.id)} />}
      style={{ "--i": index } as CSSProperties}
    >
      <div className="flex min-w-0 items-start gap-3">
        <PersonAvatar hue={member.hue} initials={member.initials} name={member.name} size="lg" status={member.status} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-sm leading-5">{member.name}</span>
          <span className="truncate text-muted-foreground text-xs leading-4">{member.title}</span>
        </div>
        {field && (
          <span className="nums flex shrink-0 items-center gap-1 text-muted-foreground text-xs leading-5">
            <StarIcon aria-hidden="true" className="size-3" />
            <span className="font-medium text-foreground">{ratingLabel(member.stats.rating)}</span>
            <span className="sr-only">rating out of 5</span>
          </span>
        )}
      </div>

      {(showRole || member.skills.length > 0) && (
        <div className="flex min-h-5 min-w-0 flex-wrap items-center gap-1 empty:hidden">
          {showRole && <RoleBadge role={member.role} />}
          {skills}
        </div>
      )}

      {field ? (
        <div className="flex min-w-0 flex-col gap-1 text-xs leading-4">
          <span className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Today</span>
            <span className="nums font-medium">{loadLabel(today.count, today.minutes)}</span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <ToneDot className="size-1.5" tone={line.tone} />
            <span className="truncate">
              <span className="nums text-foreground">{line.lead}</span>
              {line.detail && <> · {line.detail}</>}
            </span>
          </span>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-1 text-muted-foreground text-xs leading-4">
          <span className="flex min-w-0 items-center gap-1.5">
            <PhoneIcon aria-hidden="true" className="size-3 shrink-0" />
            <span className="nums truncate">{member.phone}</span>
          </span>
          <span className="flex min-w-0 items-center gap-1.5">
            <MailIcon aria-hidden="true" className="size-3 shrink-0" />
            <span className="truncate">{member.email}</span>
          </span>
        </div>
      )}

      <div className="mt-auto">
        {member.role === "technician" ? (
          <ShareBar label="Utilization" value={member.stats.utilization} />
        ) : field ? (
          <ShareBar label="Close rate" value={member.stats.closeRate} />
        ) : (
          <p className="border-t pt-3 text-muted-foreground text-xs leading-4">Joined {shortDate(member.joinedAt)}</p>
        )}
      </div>
    </Card>
  );
}
