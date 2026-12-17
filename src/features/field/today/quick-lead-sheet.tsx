import { UserPlusIcon, UsersIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { PhoneInput } from "@/components/shared/inputs";
import { CustomerPicker, ModulePicker } from "@/components/shared/pickers";
import { useFieldActions } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LEAD_SOURCE } from "@/data/labels";
import { money } from "@/lib/format";
import { useCatalog, useCurrentCompany, useFieldMember } from "@/store";
import type { Address, JobType, LeadSource, ModuleId } from "@/types";
import { useTradeExamples } from "@/features/field/lib/use-trade-examples";
import { type ChoiceOption, ChoiceChips, ChoiceList } from "./choice-chips";
import { type FormErrors, hasErrors, useSheetForm } from "./use-sheet-form";

type FieldSource = Extract<LeadSource, "referral" | "phone">;

const SOURCES: readonly ChoiceOption<FieldSource>[] = [
  { value: "referral", label: LEAD_SOURCE.referral },
  { value: "phone", label: LEAD_SOURCE.phone },
];

interface LeadDraft {
  notes: string;
  /** An existing customer… */
  customerId: string | undefined;
  /** …or someone new (`creating`), with their details. */
  creating: boolean;
  name: string;
  phone: string;
  street: string;
  source: FieldSource;
  moduleId: ModuleId | undefined;
  /** Service category NAME, as leads store it. */
  category: string | undefined;
  /** Job type NAME. */
  jobType: string | undefined;
}

/** Job types sell over a range; a new lead starts at its middle, rounded to $50. */
function midpoint(jobType: JobType): number {
  return Math.round((jobType.priceFrom + jobType.priceTo) / 2 / 50) * 50;
}

function priceRange(jobType: JobType): string {
  return jobType.priceFrom === jobType.priceTo
    ? money(jobType.priceFrom)
    : `${money(jobType.priceFrom)}–${money(jobType.priceTo)}`;
}

const LINK_BUTTON = "-ms-2 h-9 self-start px-2 text-[13px] text-muted-foreground sm:h-9 sm:text-[13px]";

export interface QuickLeadSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselects the customer — usually the one at the stop in hand. */
  customerId?: string;
  /** Where the technician is: someone new gets this city, state and ZIP. */
  near?: Address;
}

/**
 * "New lead" from the field: the technician spotted an opportunity on site —
 * for this customer or a neighbour — and hands it to the office pipeline.
 * Trades, services and job types come from what this company sells
 * (`useCatalog()`), as thumb-sized chips.
 *
 * @example
 * <QuickLeadSheet open={open} onOpenChange={setOpen} customerId={stop.customerId} near={stop.address} />
 */
export function QuickLeadSheet({ open, onOpenChange, customerId, near }: QuickLeadSheetProps): ReactElement {
  const member = useFieldMember();
  const company = useCurrentCompany();
  const catalog = useCatalog();
  const examples = useTradeExamples();
  const actions = useFieldActions();
  const { draft, update, errors, setErrors } = useSheetForm<LeadDraft>(open, () => ({
    notes: "",
    customerId,
    creating: false,
    name: "",
    phone: "",
    street: "",
    source: "referral",
    moduleId: undefined,
    category: undefined,
    jobType: undefined,
  }));

  const categories = draft.moduleId ? (catalog.byModule[draft.moduleId]?.categories ?? []) : [];
  // A trade narrowed to one service (Luxe sells bathroom remodels only) has nothing to choose.
  const category =
    categories.length === 1 ? categories[0] : categories.find((option) => option.name === draft.category);
  const jobType = category?.jobTypes.find((option) => option.name === draft.jobType);

  const submit = (): boolean | undefined => {
    const notes = draft.notes.trim();
    const name = draft.name.trim();
    const street = draft.street.trim();
    const found: FormErrors<LeadDraft> = draft.creating
      ? {
          name: name ? undefined : "Enter their name.",
          phone: draft.phone.replace(/\D/g, "").length === 10 ? undefined : "Enter a 10-digit phone number.",
          street: street ? undefined : "Enter the street address.",
        }
      : { customerId: draft.customerId ? undefined : "Choose who it's for, or add someone new." };
    found.notes = notes ? undefined : "Tell the office what you spotted.";
    found.moduleId = draft.moduleId ? undefined : "Choose a trade.";
    found.category = !draft.moduleId || category ? undefined : "Choose the service they need.";
    if (!draft.moduleId || !category || hasErrors(found)) {
      setErrors(found);
      return false;
    }

    const leadCustomerId = draft.creating
      ? actions.addCustomer({
          name,
          email: "",
          phone: draft.phone,
          address: {
            line1: street,
            city: near?.city ?? company.city,
            state: near?.state ?? company.state,
            zip: near?.zip ?? "",
          },
          source: draft.source,
        }).id
      : draft.customerId;
    if (!leadCustomerId) return false;

    actions.addLead({
      customerId: leadCustomerId,
      title: jobType?.name ?? category.name,
      moduleId: draft.moduleId,
      serviceCategory: category.name,
      value: jobType ? midpoint(jobType) : 0,
      source: draft.source,
      notes: `Spotted on site by ${member.name}: ${notes}`,
      tags: ["From the field"],
    });
    return undefined;
  };

  const tradePicker = (
    <ModulePicker
      className="w-full"
      onChange={(moduleId) => {
        if (moduleId !== draft.moduleId) update({ moduleId, category: undefined, jobType: undefined });
      }}
      value={draft.moduleId}
    />
  );

  return (
    <FormSheet
      description="It goes straight to the office pipeline, credited to you."
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Add lead"
      title="New lead"
    >
      <FormField error={errors.notes} label="What did you spot?">
        <Textarea
          onChange={(event) => update({ notes: event.target.value })}
          placeholder={examples.job ? `e.g. ${examples.job} — the owner wants a quote.` : "What you saw, and what they asked for."}
          rows={3}
          value={draft.notes}
        />
      </FormField>

      {draft.creating ? (
        <div className="flex flex-col gap-5">
          <FormRow>
            <FormField error={errors.name} label="Name">
              <Input
                autoComplete="off"
                onChange={(event) => update({ name: event.target.value })}
                placeholder="Jordan Ellis"
                value={draft.name}
              />
            </FormField>
            <FormField error={errors.phone} label="Phone">
              <PhoneInput onChange={(phone) => update({ phone })} value={draft.phone} />
            </FormField>
          </FormRow>
          <FormField
            error={errors.street}
            hint={near ? `In ${near.city}, ${near.state}. The office can fix it later.` : undefined}
            label="Street address"
          >
            <Input
              autoComplete="off"
              onChange={(event) => update({ street: event.target.value })}
              placeholder="418 Oak Ridge Dr"
              value={draft.street}
            />
          </FormField>
          <Button className={LINK_BUTTON} onClick={() => update({ creating: false })} size="sm" variant="ghost">
            <UsersIcon aria-hidden="true" />
            Choose an existing customer instead
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <FormField error={errors.customerId} label="Customer">
            <CustomerPicker
              onChange={(next) => update({ customerId: next })}
              onCreate={(typed) => update({ creating: true, name: typed })}
              placeholder="Search customers"
              value={draft.customerId}
            />
          </FormField>
          <Button className={LINK_BUTTON} onClick={() => update({ creating: true })} size="sm" variant="ghost">
            <UserPlusIcon aria-hidden="true" />
            Someone new — a neighbor or referral
          </Button>
        </div>
      )}

      <FormField label="How it came up">
        <ChoiceChips aria-label="How it came up" onChange={(source) => update({ source })} options={SOURCES} value={draft.source} />
      </FormField>

      {catalog.modules.length > 1 ? (
        <FormField error={errors.moduleId} label="Trade">
          {tradePicker}
        </FormField>
      ) : (
        // A one-trade company has nothing to choose: the picker renders nothing and selects it.
        tradePicker
      )}

      {categories.length > 0 && (
        <FormField error={errors.category} label="Service">
          <ChoiceChips
            aria-label="Service"
            onChange={(name) => update({ category: name, jobType: undefined })}
            options={categories.map((option) => ({ value: option.name, label: option.name }))}
            value={category?.name ?? ""}
          />
        </FormField>
      )}

      {category && category.jobTypes.length > 0 && (
        <FormField hint="Gives the lead a starting value: the middle of the usual range." label="Job type" optional>
          <ChoiceList
            aria-label="Job type"
            onChange={(name) => update({ jobType: name })}
            options={category.jobTypes.map((option) => ({
              value: option.name,
              label: option.name,
              meta: priceRange(option),
            }))}
            value={jobType?.name ?? ""}
          />
        </FormField>
      )}
    </FormSheet>
  );
}
