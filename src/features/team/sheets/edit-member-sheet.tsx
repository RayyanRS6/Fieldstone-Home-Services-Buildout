import type { ReactElement } from "react";
import { FormField, FormRow, FormSection } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { MoneyInput, PhoneInput } from "@/components/shared/inputs";
import { Input } from "@/components/ui/input";
import { useSheetForm } from "@/features/field/today/use-sheet-form";
import { firstName } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useEnabledModules, useWorkspaceActions, useWorkspaceSlice } from "@/store";
import type { ModuleId, TeamMember, TeamRole } from "@/types";
import { INVITABLE_ROLES, isFieldRole } from "../lib/roles";
import { isCompletePhone, isEmail, RoleSelect, SkillToggles } from "./member-fields";

interface EditDraft {
  role: TeamRole;
  title: string;
  skills: ModuleId[];
  hourlyRate: number | undefined;
  email: string;
  phone: string;
}

export function EditMemberSheet({
  member,
  open,
  onOpenChange,
}: {
  member: TeamMember;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const team = useWorkspaceSlice("team");
  const modules = useEnabledModules();
  const actions = useWorkspaceActions();
  const isOwner = member.role === "owner";

  const { draft, update, errors, setErrors } = useSheetForm<EditDraft>(open, () => ({
    role: member.role,
    title: member.title,
    // Only the company's current trades can be edited; the rest are kept as they are.
    skills: member.skills.filter((skill) => modules.some((module) => module.id === skill)),
    hourlyRate: member.hourlyRate,
    email: member.email,
    phone: member.phone,
  }));

  const withSkills = isFieldRole(draft.role) && modules.length > 1;

  /**
   * Office roles carry no trades. A single-trade company has nothing to pick, so
   * field roles get its one trade; otherwise the toggles decide, and trades of
   * modules the company no longer has are left as they were.
   */
  const skillsFor = ({ role, skills }: EditDraft): ModuleId[] => {
    if (!isFieldRole(role)) return [];
    if (modules.length <= 1) return member.skills.length > 0 ? member.skills : modules.map((module) => module.id);
    const retired = member.skills.filter((skill) => !modules.some((module) => module.id === skill));
    return [...skills, ...retired];
  };

  const submit = (): boolean => {
    const email = draft.email.trim();
    const found: Partial<Record<keyof EditDraft, string>> = {};
    if (!draft.title.trim()) found.title = "Give them a job title";
    if (!isEmail(email)) found.email = "Enter an email like name@company.com";
    else if (team.some((other) => other.id !== member.id && other.email.toLowerCase() === email.toLowerCase())) {
      found.email = "Someone else on the team uses this email";
    }
    if (draft.phone && !isCompletePhone(draft.phone)) found.phone = "Enter a 10-digit number";
    if (draft.hourlyRate === undefined) found.hourlyRate = "Enter an hourly rate";
    setErrors(found);
    if (Object.keys(found).length > 0) return false;

    actions.updateMember(member.id, {
      role: draft.role,
      title: draft.title.trim(),
      skills: skillsFor(draft),
      hourlyRate: draft.hourlyRate,
      email,
      phone: draft.phone,
    });
    notify.success(`${firstName(member.name)}’s profile is updated`);
    return true;
  };

  return (
    <FormSheet
      description={`Role, trades and pay for ${member.name}.`}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Save changes"
      title="Edit team member"
    >
      <FormSection title="Role and pay">
        <FormRow>
          <FormField hint={isOwner ? "The account owner’s role can’t change." : undefined} label="Role">
            <RoleSelect
              disabled={isOwner}
              onChange={(role) => update({ role })}
              roles={isOwner ? ["owner"] : INVITABLE_ROLES}
              value={draft.role}
            />
          </FormField>
          <FormField error={errors.title} label="Job title">
            <Input onChange={(event) => update({ title: event.target.value })} value={draft.title} />
          </FormField>
        </FormRow>
        {withSkills && (
          <FormField hint="Dispatch matches people to jobs by trade." label="Skills">
            <SkillToggles onChange={(skills) => update({ skills })} value={draft.skills} />
          </FormField>
        )}
        <FormField error={errors.hourlyRate} hint="Used for job costing and labor reports." label="Hourly rate">
          <MoneyInput cents={false} onChange={(hourlyRate) => update({ hourlyRate })} value={draft.hourlyRate} />
        </FormField>
      </FormSection>

      <FormSection title="Contact">
        {/* Full width: work emails run long ("isabel@summithomeatx.com"). */}
        <FormField error={errors.email} label="Email">
          <Input
            inputMode="email"
            onChange={(event) => update({ email: event.target.value })}
            type="email"
            value={draft.email}
          />
        </FormField>
        <FormField error={errors.phone} label="Mobile" optional>
          <PhoneInput onChange={(phone) => update({ phone })} value={draft.phone} />
        </FormField>
      </FormSection>
    </FormSheet>
  );
}
