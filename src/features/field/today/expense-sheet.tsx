import type { ReactElement } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { MoneyInput } from "@/components/shared/inputs";
import { JobPicker } from "@/components/shared/pickers";
import { useFieldActions } from "@/components/shell/field-screen";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EXPENSE_CATEGORY } from "@/data/labels";
import { useTradeExamples } from "@/features/field/lib/use-trade-examples";
import { money } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useFieldMember, useLookups } from "@/store";
import type { ExpenseCategory } from "@/types";
import { type ChoiceOption, ChoiceChips } from "./choice-chips";
import { type FormErrors, hasErrors, useSheetForm } from "./use-sheet-form";

/** What a technician buys on the road. */
const FIELD_CATEGORIES: readonly ExpenseCategory[] = ["materials", "fuel", "equipment", "other"];
const CATEGORY_OPTIONS: readonly ChoiceOption<ExpenseCategory>[] = FIELD_CATEGORIES.map((value) => ({
  value,
  label: EXPENSE_CATEGORY[value].label,
}));

interface ExpenseDraft {
  jobId: string | undefined;
  category: ExpenseCategory;
  amount: number | undefined;
  vendor: string;
  description: string;
  hasReceipt: boolean;
}

export interface ExpenseSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselects a job — the stop in hand, or the job screen's own job. */
  jobId?: string;
}

/**
 * "Log expense" against one of the technician's jobs. It goes to the office
 * as pending and lands in the job's costs.
 *
 * @example
 * <ExpenseSheet open={open} onOpenChange={setOpen} jobId={job.id} />
 */
export function ExpenseSheet({ open, onOpenChange, jobId }: ExpenseSheetProps): ReactElement {
  const member = useFieldMember();
  const actions = useFieldActions();
  const lookups = useLookups();
  const examples = useTradeExamples();
  const { draft, update, errors, setErrors } = useSheetForm<ExpenseDraft>(open, () => ({
    jobId,
    category: "materials",
    amount: undefined,
    vendor: "",
    description: "",
    hasReceipt: true,
  }));

  const submit = (): boolean | undefined => {
    const vendor = draft.vendor.trim();
    const found: FormErrors<ExpenseDraft> = {
      jobId: draft.jobId ? undefined : "Choose the job you bought it for.",
      amount: draft.amount && draft.amount > 0 ? undefined : "Enter the amount on the receipt.",
      vendor: vendor ? undefined : "Where did you buy it?",
    };
    if (!draft.jobId || !draft.amount || hasErrors(found)) {
      setErrors(found);
      return false;
    }
    actions.addExpense({
      date: new Date().toISOString(),
      category: draft.category,
      vendor,
      description: draft.description.trim() || EXPENSE_CATEGORY[draft.category].label,
      amount: draft.amount,
      jobId: draft.jobId,
      hasReceipt: draft.hasReceipt,
      paymentMethod: "card",
      status: "pending",
    });
    notify.success(
      "Expense logged",
      `${money(draft.amount, { cents: true })} at ${vendor} on ${lookups.job(draft.jobId)?.number ?? "the job"}, sent for approval.`,
    );
    return undefined;
  };

  return (
    <FormSheet
      description="Goes to the office for approval and counts toward the job's costs."
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Log expense"
      title="Log expense"
    >
      <FormField error={errors.jobId} label="Job">
        <JobPicker
          activeOnly
          memberId={member.id}
          onChange={(next) => update({ jobId: next })}
          placeholder="Choose one of your jobs"
          value={draft.jobId}
        />
      </FormField>
      <FormField label="Category">
        <ChoiceChips
          aria-label="Category"
          onChange={(category) => update({ category })}
          options={CATEGORY_OPTIONS}
          value={draft.category}
        />
      </FormField>
      <FormRow>
        <FormField error={errors.amount} label="Amount">
          <MoneyInput onChange={(amount) => update({ amount })} placeholder="0.00" value={draft.amount} />
        </FormField>
        <FormField error={errors.vendor} label="Vendor">
          <Input
            onChange={(event) => update({ vendor: event.target.value })}
            placeholder="Home Depot, a local supplier…"
            value={draft.vendor}
          />
        </FormField>
      </FormRow>
      <FormField label="What was it for?" optional>
        <Input
          onChange={(event) => update({ description: event.target.value })}
          placeholder={examples.material ? `e.g. ${examples.material}` : "Parts and supplies for the job"}
          value={draft.description}
        />
      </FormField>
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 rounded-xl border bg-background px-3.5 py-2.5 dark:bg-input/32">
        <span className="flex min-w-0 flex-col">
          <span className="font-medium text-[15px] leading-6">I have the receipt</span>
          <span className="text-pretty text-[13px] text-muted-foreground leading-5">Hand it in at the office this week.</span>
        </span>
        <Switch
          aria-label="I have the receipt"
          checked={draft.hasReceipt}
          onCheckedChange={(hasReceipt) => update({ hasReceipt })}
        />
      </label>
    </FormSheet>
  );
}
