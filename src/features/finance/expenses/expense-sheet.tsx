import { format } from "date-fns";
import { type ReactElement, useState } from "react";
import { DateField } from "@/components/shared/date-fields";
import { FormField, FormRow } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { MoneyInput, useSelectPopupPlacement } from "@/components/shared/inputs";
import { JobPicker } from "@/components/shared/pickers";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EXPENSE_CATEGORY, PAYMENT_METHOD } from "@/data/labels";
import { PAYMENT_METHODS, type PaymentMethod } from "@/features/finance/labels";
import { EXPENSE_CATEGORIES } from "@/features/finance/model/expenses";
import { type FormErrors, hasErrors, useSheetForm } from "@/features/field/today/use-sheet-form";
import { stampOnDay } from "@/features/jobs/lib/dates";
import { money } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useLookups, useWorkspaceActions } from "@/store";
import type { ExpenseCategory } from "@/types";
import { ChoiceSegment } from "./choice-segment";
import { JobImpact } from "./job-impact";
import { ReceiptDrop } from "./receipt-drop";

interface ExpenseDraft {
  vendor: string;
  amount: number | undefined;
  date: Date | undefined;
  category: ExpenseCategory;
  description: string;
  jobId: string | undefined;
  paymentMethod: PaymentMethod;
  hasReceipt: boolean;
}

const CATEGORY_ITEMS = Object.fromEntries(EXPENSE_CATEGORIES.map((category) => [category, EXPENSE_CATEGORY[category].label]));

const PAYMENT_OPTIONS = PAYMENT_METHODS.map((value) => ({ value, label: PAYMENT_METHOD[value] }));

/** "receipt-johnstone-supply-dec-3.jpg" — what an attached photo is called until real uploads exist. */
function receiptName(vendor: string, date: Date | undefined): string {
  const slug = (vendor.trim() || "expense").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `receipt-${slug}-${format(date ?? new Date(), "MMM-d").toLowerCase()}.jpg`;
}

export interface ExpenseSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Starts the expense as a cost of this job (the `?new=expense&job=` deep link). */
  jobId?: string;
}

/**
 * "Add expense" from the office. The owner logs it, so it is approved on the
 * spot. Charged to a job it lands in that job's costs, and the hint under the
 * job shows what that does to the job's margin before it is saved.
 */
export function ExpenseSheet({ open, onOpenChange, jobId }: ExpenseSheetProps): ReactElement {
  const actions = useWorkspaceActions();
  const lookups = useLookups();
  // The latest date an expense can carry: today, as of when the sheet mounted (render stays pure).
  const [today] = useState(() => new Date());
  const placement = useSelectPopupPlacement();
  const { draft, update, errors, setErrors } = useSheetForm<ExpenseDraft>(open, () => ({
    vendor: "",
    amount: undefined,
    date: new Date(),
    category: "materials",
    description: "",
    jobId,
    paymentMethod: "card",
    hasReceipt: false,
  }));

  const job = lookups.job(draft.jobId);

  const submit = (): boolean | undefined => {
    const vendor = draft.vendor.trim();
    const found: FormErrors<ExpenseDraft> = {
      vendor: vendor ? undefined : "Who was paid?",
      amount: draft.amount && draft.amount > 0 ? undefined : "Enter the amount.",
      date: draft.date ? undefined : "Pick the day it was paid.",
    };
    if (!draft.amount || !draft.date || hasErrors(found)) {
      setErrors(found);
      return false;
    }
    actions.addExpense({
      date: stampOnDay(draft.date),
      category: draft.category,
      vendor,
      description: draft.description.trim() || EXPENSE_CATEGORY[draft.category].label,
      amount: draft.amount,
      jobId: job?.id,
      paymentMethod: draft.paymentMethod,
      hasReceipt: draft.hasReceipt,
      status: "approved",
    });
    notify.success(
      "Expense added",
      `${money(draft.amount, { cents: true })} at ${vendor}${job ? `, charged to ${job.number}` : ""}.`,
    );
    return undefined;
  };

  const jobHint = job ? (
    <JobImpact amount={draft.amount} category={draft.category} job={job} />
  ) : EXPENSE_CATEGORY[draft.category].jobCost ? (
    "Leave it empty for costs shared across jobs, like field payroll or a supplier statement."
  ) : (
    "Leave it empty for overhead: it keeps the business running and is not charged to a job."
  );

  return (
    <FormSheet
      description="Logged by you and approved. Charged to a job, it counts toward that job's margin."
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Add expense"
      title="Add expense"
    >
      <FormRow>
        <FormField error={errors.vendor} label="Vendor">
          <Input
            onChange={(event) => update({ vendor: event.target.value })}
            placeholder="Ferguson, Home Depot…"
            value={draft.vendor}
          />
        </FormField>
        <FormField error={errors.amount} label="Amount">
          <MoneyInput onChange={(amount) => update({ amount })} placeholder="0.00" value={draft.amount} />
        </FormField>
      </FormRow>
      <FormRow>
        <FormField error={errors.date} label="Date">
          <DateField max={today} onChange={(date) => update({ date })} value={draft.date} />
        </FormField>
        <FormField label="Category">
          <Select
            items={CATEGORY_ITEMS}
            onValueChange={(category: ExpenseCategory | null) => category && update({ category })}
            value={draft.category}
          >
            <SelectTrigger className="min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectPopup {...placement}>
              {EXPENSE_CATEGORIES.map((category) => (
                <SelectItem key={category} value={category}>
                  {EXPENSE_CATEGORY[category].label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </FormField>
      </FormRow>
      <FormField label="What was it for?" optional>
        <Input
          onChange={(event) => update({ description: event.target.value })}
          placeholder="Condenser fan motor, permit fee…"
          value={draft.description}
        />
      </FormField>
      <FormField hint={jobHint} label="Job" optional>
        <JobPicker
          className="min-w-0"
          clearable
          onChange={(next) => update({ jobId: next })}
          placeholder="Not for one job"
          value={draft.jobId}
        />
      </FormField>
      <FormField label="Paid with">
        <ChoiceSegment
          onChange={(paymentMethod) => update({ paymentMethod })}
          options={PAYMENT_OPTIONS}
          value={draft.paymentMethod}
        />
      </FormField>
      <FormField label="Receipt" optional>
        <ReceiptDrop
          attached={draft.hasReceipt}
          fallbackName={receiptName(draft.vendor, draft.date)}
          onChange={(hasReceipt) => update({ hasReceipt })}
        />
      </FormField>
    </FormSheet>
  );
}
