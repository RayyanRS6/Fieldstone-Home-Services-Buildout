import { UserPlusIcon } from "lucide-react";
import { type ReactElement, useMemo, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { PersonAvatar } from "@/components/shared/person";
import { ToneBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BRAND } from "@/config/brand";
import { PLATFORM_STAFF } from "@/data/platform";
import { relativeTime } from "@/lib/format";
import { notify } from "@/lib/notify";
import { SettingsCard } from "./settings-card";

type StaffRole = "owner" | "admin" | "support" | "billing";

const ROLE: Record<StaffRole, { label: string; description: string }> = {
  owner: { label: "Owner", description: "Everything, including billing and staff" },
  admin: { label: "Admin", description: "Companies, modules, plans and integrations" },
  support: { label: "Support", description: "Read-only access to companies, with support sessions" },
  billing: { label: "Billing", description: "Plans, invoices and payment follow-up" },
};

const ROLE_ITEMS = (Object.keys(ROLE) as StaffRole[])
  .filter((role) => role !== "owner")
  .map((role) => ({ value: role, label: ROLE[role].label }));

interface StaffMember {
  name: string;
  title: string;
  email: string;
  role: StaffRole;
  /** Minutes since last seen; undefined while the invitation is open. */
  activeMinutesAgo?: number;
}

const DOMAIN = BRAND.supportEmail.split("@")[1];
const emailOf = (name: string): string => `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@${DOMAIN}`;

/** Roles for the people behind the audit log; the signed-in admin owns the account. */
const ACCESS: Record<string, { role: StaffRole; activeMinutesAgo: number }> = {
  "Daniel Reyes": { role: "admin", activeMinutesAgo: 38 },
  "Maya Okafor": { role: "support", activeMinutesAgo: 95 },
  "Priya Nair": { role: "billing", activeMinutesAgo: 60 * 26 },
  "Tom Lindqvist": { role: "support", activeMinutesAgo: 60 * 5 },
};

const TEAM: StaffMember[] = [
  { name: "Morgan Blake", title: "Platform admin", email: emailOf("Morgan Blake"), role: "owner", activeMinutesAgo: 0 },
  ...PLATFORM_STAFF.map((person) => ({
    name: person.name,
    title: person.role,
    email: emailOf(person.name),
    role: ACCESS[person.name]?.role ?? "support",
    activeMinutesAgo: ACCESS[person.name]?.activeMinutesAgo ?? 60 * 24,
  })),
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function lastSeen(member: StaffMember, now: number): string {
  if (member.activeMinutesAgo === undefined) return "Invitation sent";
  if (member.activeMinutesAgo === 0) return "Active now";
  return relativeTime(new Date(now - member.activeMinutesAgo * 60_000));
}

function InviteSheet({
  open,
  onOpenChange,
  onInvite,
  taken,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvite: (member: StaffMember) => void;
  taken: ReadonlySet<string>;
}): ReactElement {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("support");
  const [tried, setTried] = useState(false);

  const nameError = name.trim() === "" ? "Enter their name" : undefined;
  const emailError = !EMAIL.test(email.trim())
    ? "Enter a work email address"
    : taken.has(email.trim().toLowerCase())
      ? "This person is already on the team"
      : undefined;

  return (
    <FormSheet
      description="They get an email with a link to set a password and two-factor authentication."
      onOpenChange={(next) => {
        if (next) {
          setName("");
          setEmail("");
          setRole("support");
          setTried(false);
        }
        onOpenChange(next);
      }}
      onSubmit={() => {
        setTried(true);
        if (nameError || emailError) return false;
        onInvite({ name: name.trim(), title: ROLE[role].label, email: email.trim(), role });
        notify.success(`Invitation sent to ${name.trim()}`, email.trim());
      }}
      open={open}
      submitLabel="Send invite"
      title="Invite a staff member"
    >
      <FormField error={tried ? nameError : undefined} htmlFor="invite-name" label="Name" required>
        <Input
          autoComplete="off"
          id="invite-name"
          onChange={(event) => setName(event.target.value)}
          placeholder="Jordan Avery"
          value={name}
        />
      </FormField>
      <FormField error={tried ? emailError : undefined} htmlFor="invite-email" label="Work email" required>
        <Input
          autoComplete="off"
          id="invite-email"
          onChange={(event) => setEmail(event.target.value)}
          placeholder={`name@${DOMAIN}`}
          type="email"
          value={email}
        />
      </FormField>
      <FormField hint={ROLE[role].description} htmlFor="invite-role" label="Role">
        <Select
          items={ROLE_ITEMS}
          onValueChange={(value) => {
            if (value) setRole(value);
          }}
          value={role}
        >
          <SelectTrigger id="invite-role">
            <SelectValue />
          </SelectTrigger>
          <SelectPopup>
            {ROLE_ITEMS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </FormField>
    </FormSheet>
  );
}

/** Our own team: who can sign in to this console, with which role. */
export function StaffSection(): ReactElement {
  // Invitations sent from this page; they live as long as the page does.
  const [invited, setInvited] = useState<StaffMember[]>([]);
  const [inviting, setInviting] = useState(false);
  const [now] = useState(() => Date.now());
  const members = useMemo(() => [...TEAM, ...invited], [invited]);
  const taken = useMemo(() => new Set(members.map((member) => member.email.toLowerCase())), [members]);

  const columns = useMemo<DataTableColumn<StaffMember>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        cell: (member) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <PersonAvatar name={member.name} size="sm" />
            <div className="min-w-0 leading-5">
              <div className="truncate font-medium">
                {member.name}
                {member.role === "owner" && <span className="font-normal text-muted-foreground"> · you</span>}
              </div>
              <div className="truncate text-muted-foreground text-xs">{member.email}</div>
            </div>
          </div>
        ),
        className: "max-w-0 w-[44%]",
      },
      {
        id: "role",
        header: "Role",
        cell: (member) => (
          <div className="leading-5">
            <Badge variant={member.role === "owner" ? "default" : "secondary"}>{ROLE[member.role].label}</Badge>
            <div className="truncate text-muted-foreground text-xs">{member.title}</div>
          </div>
        ),
      },
      {
        id: "twoFactor",
        header: "Two-factor",
        cell: (member) =>
          member.activeMinutesAgo === undefined ? (
            <ToneBadge tone="neutral">Pending</ToneBadge>
          ) : (
            <ToneBadge dot tone="success">
              On
            </ToneBadge>
          ),
        hideBelow: "md",
      },
      {
        id: "seen",
        header: "Last active",
        cell: (member) => <span className="nums text-muted-foreground">{lastSeen(member, now)}</span>,
        align: "right",
        hideBelow: "sm",
      },
    ],
    [now],
  );

  return (
    <>
      <SettingsCard
        action={
          <Button className="-me-1" onClick={() => setInviting(true)} size="sm" variant="outline">
            <UserPlusIcon aria-hidden="true" />
            Invite
          </Button>
        }
        description={`People at ${BRAND.name} who can sign in to this console`}
        flush
        testId="settings-staff"
        title="Platform staff"
      >
        <div>
          <DataTable
            columns={columns}
            getRowId={(member) => member.email}
            mobileCard={(member) => (
              <div className="flex items-center gap-3">
                <PersonAvatar name={member.name} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-sm">{member.name}</div>
                  <div className="truncate text-muted-foreground text-xs">
                    {ROLE[member.role].label} · {lastSeen(member, now)}
                  </div>
                </div>
              </div>
            )}
            rows={members}
          />
        </div>
      </SettingsCard>
      <InviteSheet
        onInvite={(member) => setInvited((current) => [...current, member])}
        onOpenChange={setInviting}
        open={inviting}
        taken={taken}
      />
    </>
  );
}
