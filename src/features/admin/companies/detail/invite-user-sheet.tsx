import type { ReactElement } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { PhoneInput } from "@/components/shared/inputs";
import { ModuleIcon } from "@/components/shared/module-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE } from "@/data/labels";
import { MODULE_BY_ID } from "@/data/modules";
import { useSheetForm } from "@/features/field/today/use-sheet-form";
import { plural } from "@/lib/format";
import { createWorkspaceActions } from "@/store";
import type { Company, ModuleId, TeamRole } from "@/types";

/** Roles an admin can hand out — there is one owner per company. */
export const ASSIGNABLE_ROLES: readonly TeamRole[] = ["admin", "dispatcher", "sales", "technician"];

const DEFAULT_TITLE: Record<TeamRole, string> = {
  owner: "Owner",
  admin: "Office manager",
  dispatcher: "Dispatcher",
  sales: "Sales consultant",
  technician: "Service technician",
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Add a person to the company's workspace (one more seat). */
export function InviteUserSheet({
  company,
  open,
  onOpenChange,
}: {
  company: Company;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const multiModule = company.modules.length > 1;
  const { draft, update, errors, setErrors } = useSheetForm(open, () => ({
    name: "",
    email: "",
    phone: "",
    role: "technician" as TeamRole,
    title: "",
    skills: [...company.modules] as ModuleId[],
  }));

  const submit = (): boolean => {
    const next: typeof errors = {};
    if (!draft.name.trim()) next.name = "Enter their full name";
    if (!EMAIL.test(draft.email.trim())) next.email = "Enter an email like sam@example.com";
    if (draft.role === "technician" && draft.skills.length === 0) next.skills = "Pick at least one trade";
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return false;
    }
    const member = createWorkspaceActions(company.id).addMember({
      name: draft.name.trim(),
      email: draft.email.trim(),
      phone: draft.phone,
      role: draft.role,
      title: draft.title.trim() || DEFAULT_TITLE[draft.role],
      skills: multiModule ? draft.skills : [...company.modules],
    });
    // Undefined when the plan has no seat left (the store explains it in a toast); the sheet stays open.
    return member !== undefined;
  };

  return (
    <FormSheet
      description={
        company.seatLimit - company.seatsUsed <= 1
          ? `They get an email to join ${company.name}. This takes the last seat on the plan.`
          : `They get an email to join ${company.name}. ${plural(company.seatLimit - company.seatsUsed - 1, "seat")} left after this one.`
      }
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      size="md"
      submitLabel="Send invite"
      title="Invite user"
    >
      <FormField error={errors.name} label="Full name" required>
        <Input autoComplete="off" onChange={(event) => update({ name: event.target.value })} placeholder="Sam Ortega" value={draft.name} />
      </FormField>
      <FormRow>
        <FormField error={errors.email} label="Email" required>
          <Input
            autoComplete="off"
            inputMode="email"
            onChange={(event) => update({ email: event.target.value })}
            placeholder="sam@example.com"
            type="email"
            value={draft.email}
          />
        </FormField>
        <FormField label="Mobile" optional>
          {/* A number in this company's area code, not the open workspace's. */}
          <PhoneInput near={company} onChange={(phone) => update({ phone })} value={draft.phone} />
        </FormField>
      </FormRow>
      <FormRow>
        <FormField hint={ROLE[draft.role].description} label="Role">
          <Select
            onValueChange={(value) => {
              const role = ASSIGNABLE_ROLES.find((r) => r === value);
              if (role) update({ role });
            }}
            value={draft.role}
          >
            <SelectTrigger>
              <SelectValue>{() => ROLE[draft.role].label}</SelectValue>
            </SelectTrigger>
            <SelectPopup>
              {ASSIGNABLE_ROLES.map((role) => (
                <SelectItem key={role} value={role}>
                  {ROLE[role].label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </FormField>
        <FormField label="Job title" optional>
          <Input onChange={(event) => update({ title: event.target.value })} placeholder={DEFAULT_TITLE[draft.role]} value={draft.title} />
        </FormField>
      </FormRow>
      {multiModule && (
        <FormField error={errors.skills} hint="Which trades they work in — dispatch matches visits to it." label="Trades">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {company.modules.map((moduleId) => (
              <label className="flex cursor-pointer items-center gap-2 text-sm" key={moduleId}>
                <Checkbox
                  checked={draft.skills.includes(moduleId)}
                  onCheckedChange={(checked) =>
                    update({
                      skills: checked
                        ? company.modules.filter((id) => id === moduleId || draft.skills.includes(id))
                        : draft.skills.filter((id) => id !== moduleId),
                    })
                  }
                />
                <ModuleIcon moduleId={moduleId} size="sm" />
                {MODULE_BY_ID[moduleId].name}
              </label>
            ))}
          </div>
        </FormField>
      )}
    </FormSheet>
  );
}
