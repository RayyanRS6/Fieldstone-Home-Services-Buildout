import type { ReactElement } from "react";
import { FormField, FormRow, FormSection } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { MoneyInput, PhoneInput } from "@/components/shared/inputs";
import { Input } from "@/components/ui/input";
import { useSheetForm } from "@/features/field/today/use-sheet-form";
import { number } from "@/lib/format";
import { useCurrentCompany, useEnabledModules, useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { ModuleId, TeamMember, TeamRole } from "@/types";
import { DEFAULT_HOURLY_RATE, defaultTitle, INVITABLE_ROLES, isFieldRole } from "../lib/roles";
import { isCompletePhone, isEmail, RoleSelect, SkillToggles } from "./member-fields";

interface InviteDraft {
  name: string;
  email: string;
  phone: string;
  role: TeamRole;
  title: string;
  skills: ModuleId[];
  hourlyRate: number | undefined;
  /** Once someone types a rate, a role change stops suggesting one. */
  rateEdited: boolean;
}

export function InviteMemberSheet({
  open,
  onOpenChange,
  onInvited,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvited?: (member: TeamMember) => void;
}): ReactElement {
  const company = useCurrentCompany();
  const team = useWorkspaceSlice("team");
  const modules = useEnabledModules();
  const actions = useWorkspaceActions();
  const singleTrade = modules.length === 1 ? modules[0] : undefined;

  const { draft, update, errors, setErrors } = useSheetForm<InviteDraft>(open, () => ({
    name: "",
    email: "",
    phone: "",
    role: "technician",
    title: "",
    skills: singleTrade ? [singleTrade.id] : [],
    hourlyRate: DEFAULT_HOURLY_RATE.technician,
    rateEdited: false,
  }));

  const withSkills = isFieldRole(draft.role);
  const moduleName = (id: ModuleId): string => modules.find((module) => module.id === id)?.name ?? "Service";
  const suggestedTitle = defaultTitle(draft.role, draft.skills, moduleName);
  const seatsAfter = company.seatsUsed + 1;

  const submit = (): boolean => {
    const name = draft.name.trim();
    const email = draft.email.trim();
    const found: Partial<Record<keyof InviteDraft, string>> = {};
    if (name.length < 2) found.name = "Enter their full name";
    if (!email) found.email = "Enter the email their invite goes to";
    else if (!isEmail(email)) found.email = "Enter an email like name@company.com";
    else if (team.some((member) => member.email.toLowerCase() === email.toLowerCase())) {
      found.email = "Someone on the team already uses this email";
    }
    if (draft.phone && !isCompletePhone(draft.phone)) found.phone = "Enter a 10-digit number";
    if (withSkills && draft.role === "technician" && draft.skills.length === 0) {
      found.skills = "Pick at least one trade so dispatch can match them to jobs";
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return false;

    const member = actions.addMember({
      name,
      email,
      phone: draft.phone,
      role: draft.role,
      title: draft.title.trim() || suggestedTitle,
      skills: withSkills ? draft.skills : [],
      hourlyRate: draft.hourlyRate,
    });
    // Undefined when the plan has no seat left (the store explains it in a toast); the sheet stays open.
    if (!member) return false;
    onInvited?.(member);
    return true;
  };

  return (
    <FormSheet
      description={
        draft.role === "technician"
          ? "They get an email to set up their account and the technician app."
          : "They get an email to set up their account."
      }
      footerStart={
        <span className="nums text-muted-foreground text-xs">
          {number(seatsAfter)} of {number(company.seatLimit)} seats after this invite
        </span>
      }
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Send invite"
      title="Invite a team member"
    >
      <FormField error={errors.name} label="Full name">
        <Input
          autoComplete="off"
          onChange={(event) => update({ name: event.target.value })}
          placeholder="Jordan Rivera"
          value={draft.name}
        />
      </FormField>
      <FormField error={errors.email} label="Email">
        <Input
          autoComplete="off"
          inputMode="email"
          onChange={(event) => update({ email: event.target.value })}
          placeholder="jordan@company.com"
          type="email"
          value={draft.email}
        />
      </FormField>
      <FormField error={errors.phone} label="Mobile" optional>
        <PhoneInput onChange={(phone) => update({ phone })} value={draft.phone} />
      </FormField>

      <FormSection description="What they can see and do follows the role’s permissions." title="Role and pay">
        <FormRow>
          <FormField label="Role">
            <RoleSelect
              onChange={(role) =>
                update({
                  role,
                  ...(draft.rateEdited ? {} : { hourlyRate: DEFAULT_HOURLY_RATE[role] }),
                })
              }
              roles={INVITABLE_ROLES}
              value={draft.role}
            />
          </FormField>
          <FormField label="Job title" optional>
            <Input
              onChange={(event) => update({ title: event.target.value })}
              placeholder={suggestedTitle}
              value={draft.title}
            />
          </FormField>
        </FormRow>
        {withSkills && !singleTrade && (
          <FormField
            error={errors.skills}
            hint={draft.role === "technician" ? "Dispatch matches technicians to jobs by trade." : "The trades they quote."}
            label="Skills"
          >
            <SkillToggles onChange={(skills) => update({ skills })} value={draft.skills} />
          </FormField>
        )}
        <FormField hint="Used for job costing and labor reports." label="Hourly rate">
          <MoneyInput
            cents={false}
            onChange={(hourlyRate) => update({ hourlyRate, rateEdited: true })}
            value={draft.hourlyRate}
          />
        </FormField>
      </FormSection>
    </FormSheet>
  );
}
