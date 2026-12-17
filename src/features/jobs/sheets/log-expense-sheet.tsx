import { type ChangeEvent, type ReactElement, useState } from "react";
import { DateField } from "@/components/shared/date-fields";
import { FormField, FormRow } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { MoneyInput, useSelectPopupPlacement } from "@/components/shared/inputs";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EXPENSE_CATEGORY } from "@/data/labels";
import { money } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useWorkspaceActions } from "@/store";
import type { ExpenseCategory, Job } from "@/types";
import { stampOnDay } from "../lib/dates";

/** Job costs land in one of the budget's buckets; these are the categories that map onto them. */
const JOB_CATEGORIES: readonly ExpenseCategory[] = ["materials", "labor", "subcontractor", "equipment", "other"];

interface Draft {
  vendor: string;
  description: string;
  category: ExpenseCategory;
  amount: number | undefined;
  date: Date | undefined;
}

type Errors = Partial<Record<"vendor" | "amount" | "date", string>>;

const blank = (): Draft => ({ vendor: "", description: "", category: "materials", amount: undefined, date: new Date() });

export interface LogExpenseSheetProps {
  job: Job;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Logs a cost against this job; cost to date, profit and margin update as it saves. */
export function LogExpenseSheet({ job, open, onOpenChange }: LogExpenseSheetProps): ReactElement {
  const actions = useWorkspaceActions();
  const placement = useSelectPopupPlacement();
  const [draft, setDraft] = useState<Draft>(blank);
  const [errors, setErrors] = useState<Errors>({});
  // The latest date an expense can carry: today, as of when the sheet mounted (render stays pure).
  const [today] = useState(() => new Date());
  // A fresh form every time the sheet opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(blank());
      setErrors({});
    }
  }

  const update = (changes: Partial<Draft>): void => {
    setDraft((previous) => ({ ...previous, ...changes }));
    setErrors((previous) => {
      const next = { ...previous };
      for (const key of Object.keys(changes)) delete next[key as keyof Errors];
      return next;
    });
  };

  const submit = (): boolean => {
    const found: Errors = {};
    if (!draft.vendor.trim()) found.vendor = "Who was it paid to?";
    if (!draft.amount || draft.amount <= 0) found.amount = "Enter the amount on the receipt.";
    if (!draft.date) found.date = "Pick the date of the expense.";
    setErrors(found);
    if (Object.keys(found).length > 0 || !draft.amount || !draft.date) return false;
    const vendor = draft.vendor.trim();
    actions.addExpense({
      date: stampOnDay(draft.date),
      category: draft.category,
      vendor,
      description: draft.description.trim() || `${EXPENSE_CATEGORY[draft.category].label} for ${job.number}`,
      amount: draft.amount,
      jobId: job.id,
      // The office logs it here, as in Finance → Add expense: approved on the spot, not queued for itself.
      status: "approved",
    });
    notify.success("Expense logged", `${money(draft.amount, { cents: true })} at ${vendor} on ${job.number}`);
    return true;
  };

  return (
    <FormSheet
      description={`Adds to ${job.number}’s cost to date, so its profit and margin update as you save.`}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel="Log expense"
      title="Log expense"
    >
      <FormField error={errors.vendor} label="Vendor" required>
        <Input
          autoComplete="off"
          data-testid="expense-vendor"
          onChange={(event: ChangeEvent<HTMLInputElement>) => update({ vendor: event.target.value })}
          placeholder="Ferguson Supply"
          value={draft.vendor}
        />
      </FormField>
      <FormRow>
        <FormField error={errors.amount} label="Amount" required>
          <MoneyInput onChange={(amount) => update({ amount })} value={draft.amount} />
        </FormField>
        <FormField error={errors.date} label="Date" required>
          <DateField max={today} onChange={(date) => update({ date })} value={draft.date} />
        </FormField>
      </FormRow>
      <FormField hint="Equipment and other costs count toward the job’s “Other” budget." label="Category">
        <Select<ExpenseCategory>
          onValueChange={(category) => {
            if (category) update({ category });
          }}
          value={draft.category}
        >
          <SelectTrigger>
            <SelectValue>{() => EXPENSE_CATEGORY[draft.category].label}</SelectValue>
          </SelectTrigger>
          <SelectPopup {...placement}>
            {JOB_CATEGORIES.map((category) => (
              <SelectItem key={category} value={category}>
                {EXPENSE_CATEGORY[category].label}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </FormField>
      <FormField label="Description" optional>
        <Input
          autoComplete="off"
          onChange={(event: ChangeEvent<HTMLInputElement>) => update({ description: event.target.value })}
          placeholder="Copper fittings and solder"
          value={draft.description}
        />
      </FormField>
    </FormSheet>
  );
}
