import { addDays, format, set, startOfDay } from "date-fns";
import { MoonIcon, PlusIcon, ReceiptIcon, SunIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { paths } from "@/app/paths";
import {
  DateField,
  type DateRangePreset,
  DateRangeSelect,
  DateTimeRangeField,
  DurationSelect,
  resolveDateRange,
  TimeSelect,
} from "@/components/shared/date-fields";
import { FormField, FormRow, FormSection } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import {
  AddressFields,
  MoneyInput,
  PercentInput,
  PhoneInput,
  QuantityInput,
  TagInput,
  useSelectPopupPlacement,
} from "@/components/shared/inputs";
import { Page, PageHeader, PageSection } from "@/components/shared/page";
import { PhoneFrame } from "@/components/shared/phone-frame";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { EXPENSE_CATEGORY } from "@/data/labels";
import { longDate, money, shortDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useTheme } from "@/lib/theme";
import type { Address, ExpenseCategory } from "@/types";

/* ───────────────────────── Helpers ───────────────────────── */

function show(value: unknown): string {
  if (value === undefined) return "undefined";
  return JSON.stringify(value, function replace(this: Record<string, unknown>, key: string, current: unknown) {
    const raw = this[key];
    return raw instanceof Date ? format(raw, "yyyy-MM-dd HH:mm") : current;
  });
}

/** The live value under a control, so the gallery doubles as a contract test. */
function Echo({ name, value }: { name: string; value: unknown }): ReactElement {
  return (
    <p className="min-w-0 break-words font-mono text-[11px] text-muted-foreground leading-4">
      <span className="text-muted-foreground/72">{name} = </span>
      {show(value)}
    </p>
  );
}

function Names({ children }: { children: string }): ReactElement {
  return <span className="font-mono text-xs">{children}</span>;
}

function ThemeToggle(): ReactElement {
  const { resolved, toggle } = useTheme();
  const next = resolved === "dark" ? "light" : "dark";
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button aria-label={`Switch to ${next} theme`} onClick={toggle} size="icon" variant="ghost" />}
      >
        {resolved === "dark" ? <SunIcon /> : <MoonIcon />}
      </TooltipTrigger>
      <TooltipPopup>Switch to {next} theme</TooltipPopup>
    </Tooltip>
  );
}

const at = (hours: number, minutes = 0): Date => set(new Date(), { hours, milliseconds: 0, minutes, seconds: 0 });

/* ───────────────────────── Field layout ───────────────────────── */

function FieldLayoutCard(): ReactElement {
  const [first, setFirst] = useState("Dana");
  const [last, setLast] = useState("Whitfield");
  const [email, setEmail] = useState("dana.whitfield@");
  const [gate, setGate] = useState("");
  const emailError = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? undefined : "Enter an email like dana@example.com";

  return (
    <SectionCard
      contentClassName="flex flex-col gap-5"
      description="Label, control, hint or error — grouped into rows and titled sections."
      title="Field layout"
    >
      <FormSection description="How the office reaches the homeowner." title="Contact">
        <FormRow>
          <FormField label="First name" required>
            <Input autoComplete="given-name" onChange={(event) => setFirst(event.target.value)} value={first} />
          </FormField>
          <FormField label="Last name" required>
            <Input autoComplete="family-name" onChange={(event) => setLast(event.target.value)} value={last} />
          </FormField>
        </FormRow>
        <FormField error={emailError} hint="Estimates and invoices are sent here." label="Email">
          <Input inputMode="email" onChange={(event) => setEmail(event.target.value)} type="email" value={email} />
        </FormField>
      </FormSection>
      <FormSection title="Access">
        <FormField hint="Shared with the crew on the day of the visit." label="Gate or lockbox code" optional>
          <Input onChange={(event) => setGate(event.target.value)} placeholder="e.g. #4417" value={gate} />
        </FormField>
      </FormSection>
      <Echo name="contact" value={{ email, first, gate, last }} />
    </SectionCard>
  );
}

/* ───────────────────────── Numbers ───────────────────────── */

function NumbersCard(): ReactElement {
  const [price, setPrice] = useState<number | undefined>(14.5);
  const [area, setArea] = useState(320);
  const [tax, setTax] = useState(0.0825);
  const [deposit, setDeposit] = useState<number | undefined>(undefined);
  const subtotal = (price ?? 0) * area;
  const total = subtotal * (1 + tax);

  return (
    <SectionCard
      action={<span className="font-semibold text-brand text-sm nums">{money(total, { cents: true })}</span>}
      contentClassName="flex flex-col gap-5"
      description="Money, percent and quantity — numeric keyboards on phones."
      title="Numbers"
    >
      <FormRow>
        <FormField hint="Per square foot, installed." label="Unit price">
          <MoneyInput onChange={setPrice} value={price} />
        </FormField>
        <FormField label="Area">
          <QuantityInput min={1} onChange={setArea} step={10} unit="sq ft" value={area} />
        </FormField>
      </FormRow>
      <FormRow>
        <FormField hint="Travis County combined rate." label="Sales tax">
          <PercentInput onChange={setTax} value={tax} />
        </FormField>
        <FormField label="Deposit" optional>
          <MoneyInput cents={false} onChange={setDeposit} placeholder="Whole dollars" value={deposit} />
        </FormField>
      </FormRow>
      <div className="flex flex-col gap-1">
        <Echo name="price" value={price} />
        <Echo name="area" value={area} />
        <Echo name="tax" value={tax} />
        <Echo name="deposit" value={deposit} />
      </div>
    </SectionCard>
  );
}

/* ───────────────────────── Contact & address ───────────────────────── */

const TAG_SUGGESTIONS = ["VIP", "Repeat customer", "Warranty", "Has pets", "Gate code", "Financing", "Prefers text"];

function ContactCard(): ReactElement {
  const [phone, setPhone] = useState("(512) 555-0142");
  const [tags, setTags] = useState<string[]>(["Repeat customer", "Has pets"]);
  const [address, setAddress] = useState<Address>({
    city: "Austin",
    line1: "2104 Barton Hills Dr",
    state: "TX",
    zip: "78704",
  });

  return (
    <SectionCard
      contentClassName="flex flex-col gap-5"
      description="Formatted phone, free-form tags and a US address with autofill hints."
      title="Contact & address"
    >
      <FormRow>
        <FormField label="Mobile">
          <PhoneInput onChange={setPhone} value={phone} />
        </FormField>
        <FormField label="Tags" optional>
          <TagInput onChange={setTags} suggestions={TAG_SUGGESTIONS} value={tags} />
        </FormField>
      </FormRow>
      <FormSection title="Service address">
        <AddressFields onChange={setAddress} value={address} />
      </FormSection>
      <div className="flex flex-col gap-1">
        <Echo name="phone" value={phone} />
        <Echo name="tags" value={tags} />
        <Echo name="address" value={address} />
      </div>
    </SectionCard>
  );
}

/* ───────────────────────── Dates & times ───────────────────────── */

function DatesCard(): ReactElement {
  const [date, setDate] = useState<Date | undefined>(() => addDays(startOfDay(new Date()), 2));
  const [arrival, setArrival] = useState("08:30");
  const [minutes, setMinutes] = useState(90);
  const [followUp, setFollowUp] = useState<Date | undefined>(undefined);
  const [visit, setVisit] = useState(() => ({ end: at(15, 30), start: at(14) }));
  const [period, setPeriod] = useState<DateRangePreset>("30d");
  const range = resolveDateRange(period);

  return (
    <SectionCard
      action={<DateRangeSelect onChange={setPeriod} value={period} />}
      contentClassName="flex flex-col gap-5"
      description="Calendar, business-hour times and durations."
      title="Dates & times"
    >
      <FormRow>
        <FormField hint="From today on." htmlFor="pv-date" label="Visit date">
          <DateField id="pv-date" min={new Date()} onChange={setDate} value={date} />
        </FormField>
        <FormField label="Arrival">
          <TimeSelect id="pv-time" onChange={setArrival} value={arrival} />
        </FormField>
      </FormRow>
      <FormRow>
        <FormField label="Estimated duration">
          <DurationSelect id="pv-duration" onChange={setMinutes} value={minutes} />
        </FormField>
        <FormField hint="Empty until picked." label="Follow-up" optional>
          <DateField id="pv-followup" min={new Date()} onChange={setFollowUp} value={followUp} />
        </FormField>
      </FormRow>
      <FormField label="When">
        <DateTimeRangeField end={visit.end} onChange={setVisit} start={visit.start} />
      </FormField>
      <div className="flex flex-col gap-1">
        <Echo name="date" value={date} />
        <Echo name="arrival" value={arrival} />
        <Echo name="duration" value={minutes} />
        <Echo name="followUp" value={followUp} />
        <Echo name="visit" value={visit} />
        <Echo name={`period "${period}"`} value={`${shortDate(range.start)} – ${shortDate(range.end)}`} />
        <Echo
          name="previous"
          value={`${shortDate(range.previousStart)} – ${shortDate(range.previousEnd)} (${range.comparisonLabel})`}
        />
      </div>
    </SectionCard>
  );
}

/* ───────────────────────── Form sheet: add expense ───────────────────────── */

interface ExpenseDraft {
  date: Date | undefined;
  vendor: string;
  amount: number | undefined;
  category: ExpenseCategory | null;
  notes: string;
}

type ExpenseErrors = Partial<Record<"date" | "vendor" | "amount" | "category", string>>;

interface SavedExpense {
  id: number;
  date: Date;
  vendor: string;
  amount: number;
  category: ExpenseCategory;
}

const emptyExpense = (): ExpenseDraft => ({
  amount: undefined,
  category: null,
  date: startOfDay(new Date()),
  notes: "",
  vendor: "",
});

const CATEGORY_ITEMS = Object.fromEntries(
  Object.entries(EXPENSE_CATEGORY).map(([value, meta]) => [value, meta.label]),
) as Record<ExpenseCategory, string>;

function validateExpense(draft: ExpenseDraft): ExpenseErrors {
  const errors: ExpenseErrors = {};
  if (!draft.date) errors.date = "Pick the date on the receipt.";
  if (!draft.vendor.trim()) errors.vendor = "Who was paid? Enter the vendor.";
  if (!draft.amount) errors.amount = "Enter an amount above $0.";
  if (!draft.category) errors.category = "Choose a category so it lands in the right report.";
  return errors;
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

interface AddExpenseSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (expense: SavedExpense) => void;
}

function AddExpenseSheet({ open, onOpenChange, onSaved }: AddExpenseSheetProps): ReactElement {
  const [draft, setDraft] = useState<ExpenseDraft>(emptyExpense);
  const [errors, setErrors] = useState<ExpenseErrors>({});
  const [another, setAnother] = useState(false);
  const placement = useSelectPopupPlacement();

  const update = <K extends keyof ExpenseDraft>(key: K, value: ExpenseDraft[K]): void => {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const close = (next: boolean): void => {
    onOpenChange(next);
    if (!next) {
      setDraft(emptyExpense());
      setErrors({});
    }
  };

  const submit = async (): Promise<boolean> => {
    const found = validateExpense(draft);
    setErrors(found);
    const { amount, category, date } = draft;
    if (Object.keys(found).length > 0 || !amount || !category || !date) return false;
    await wait(900);
    const vendor = draft.vendor.trim();
    onSaved({ amount, category, date, id: Date.now(), vendor });
    notify.success("Expense added", `${vendor} · ${money(amount, { cents: true })}`);
    setDraft(emptyExpense());
    return !another;
  };

  return (
    <FormSheet
      description="Receipts land in job costing and sync to GoHighLevel."
      footerStart={
        <Label className="cursor-pointer font-normal text-muted-foreground">
          <Checkbox checked={another} onCheckedChange={(checked) => setAnother(checked)} />
          Create another
        </Label>
      }
      onOpenChange={close}
      onSubmit={submit}
      open={open}
      submitLabel="Add expense"
      title="Add expense"
    >
      <FormRow>
        <FormField error={errors.date} label="Date">
          <DateField max={new Date()} onChange={(value) => update("date", value)} value={draft.date} />
        </FormField>
        <FormField error={errors.amount} label="Amount">
          <MoneyInput onChange={(value) => update("amount", value)} value={draft.amount} />
        </FormField>
      </FormRow>
      <FormField error={errors.vendor} label="Vendor">
        <Input
          autoComplete="organization"
          onChange={(event) => update("vendor", event.target.value)}
          placeholder="e.g. Ferguson Plumbing Supply"
          value={draft.vendor}
        />
      </FormField>
      <FormField error={errors.category} label="Category">
        <Select
          items={CATEGORY_ITEMS}
          onValueChange={(value: ExpenseCategory | null) => update("category", value)}
          value={draft.category}
        >
          <SelectTrigger>
            <SelectValue placeholder="Choose a category" />
          </SelectTrigger>
          <SelectPopup {...placement}>
            {(Object.keys(CATEGORY_ITEMS) as ExpenseCategory[]).map((value) => (
              <SelectItem key={value} value={value}>
                {CATEGORY_ITEMS[value]}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </FormField>
      <FormField hint="Job number, what it was for — anything the bookkeeper should know." label="Notes" optional>
        <Textarea onChange={(event) => update("notes", event.target.value)} value={draft.notes} />
      </FormField>
    </FormSheet>
  );
}

function ExpenseList({ expenses }: { expenses: SavedExpense[] }): ReactElement {
  if (expenses.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nothing added yet. Submit the sheet empty to see validation, then fill it in — the save takes a moment so
        the loading state shows.
      </p>
    );
  }
  return (
    <ul className="flex flex-col divide-y">
      {expenses.map((expense) => (
        <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0" key={expense.id}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <ReceiptIcon className="size-4" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium text-sm">{expense.vendor}</span>
            <span className="text-muted-foreground text-xs">
              {EXPENSE_CATEGORY[expense.category].label} · {longDate(expense.date)}
            </span>
          </span>
          <span className="font-medium text-sm nums">{money(expense.amount, { cents: true })}</span>
        </li>
      ))}
    </ul>
  );
}

function FormSheetCard({ expenses, onAdd }: { expenses: SavedExpense[]; onAdd: () => void }): ReactElement {
  return (
    <SectionCard
      action={
        <Button onClick={onAdd} variant="outline">
          <PlusIcon />
          Add expense
        </Button>
      }
      description="Side sheet on desktop, bottom drawer on phones. Enter submits, Esc closes, the footer stays put."
      title="Form sheet"
    >
      <ExpenseList expenses={expenses} />
    </SectionCard>
  );
}

/* ───────────────────────── Inside the phone ───────────────────────── */

/** Rendered inside the PhoneFrame, so its popups and its sheet find the phone's portal. */
function PhoneScreen({ onSaved }: { onSaved: (expense: SavedExpense) => void }): ReactElement {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [period, setPeriod] = useState<DateRangePreset>("7d");
  const [date, setDate] = useState<Date | undefined>(() => addDays(startOfDay(new Date()), 1));
  const [arrival, setArrival] = useState("10:00");
  const [minutes, setMinutes] = useState(60);
  const [address, setAddress] = useState<Address>({ city: "Round Rock", line1: "811 Sundance Pkwy", state: "TX", zip: "78681" });

  return (
    <div className="flex min-h-full flex-col gap-6 px-5 pt-3 pb-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-xl tracking-tight">Follow-up</h2>
        <DateRangeSelect onChange={setPeriod} value={period} />
      </div>
      <div className="flex flex-col gap-5">
        <FormField label="Date">
          <DateField onChange={setDate} value={date} />
        </FormField>
        <FormRow>
          <FormField label="Arrival">
            <TimeSelect onChange={setArrival} value={arrival} />
          </FormField>
          <FormField label="Duration">
            <DurationSelect onChange={setMinutes} value={minutes} />
          </FormField>
        </FormRow>
        <AddressFields onChange={setAddress} value={address} />
      </div>
      <Button className="mt-auto" onClick={() => setSheetOpen(true)} size="lg" variant="outline">
        <ReceiptIcon />
        Log an expense
      </Button>
      <AddExpenseSheet onOpenChange={setSheetOpen} onSaved={onSaved} open={sheetOpen} />
    </div>
  );
}

function PhoneCard({ onSaved }: { onSaved: (expense: SavedExpense) => void }): ReactElement {
  return (
    <SectionCard
      contentClassName="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_26rem]"
      description="The same controls inside the technician app's PhoneFrame."
      title="Inside the phone"
    >
      <div className="flex max-w-md flex-col gap-3 text-muted-foreground text-sm">
        <p>
          Every control that opens a popup — date, time, duration, state, period — portals into the phone through{" "}
          <span className="font-mono text-foreground text-xs">usePhoneFramePortal()</span>, so menus and calendars
          stay on the device screen instead of floating over the page.
        </p>
        <p>
          Rows and the address grid respond to their own width with container queries: they stack on the phone even
          though the browser window is wide. The form sheet opens as a drawer inside the phone.
        </p>
      </div>
      <PhoneFrame className="[--phone-offset:6rem]" label="Technician app">
        <PhoneScreen onSaved={onSaved} />
      </PhoneFrame>
    </SectionCard>
  );
}

/* ───────────────────────── Page ───────────────────────── */

export default function PreviewForms(): ReactElement {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [expenses, setExpenses] = useState<SavedExpense[]>([]);
  const addSaved = (expense: SavedExpense): void => setExpenses((current) => [expense, ...current]);

  return (
    <Page>
      <PageHeader
        actions={<ThemeToggle />}
        backTo={{ label: "Launcher", to: paths.home }}
        description="Field layout, inputs, date controls and the form sheet that every create and edit flow is built from. Every control is live; its value is echoed underneath."
        eyebrow="Style guide"
        title="Form kit"
      />

      <PageSection description={<Names>FormField · FormRow · FormSection · MoneyInput · PercentInput · QuantityInput</Names>} title="Fields and numbers">
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <FieldLayoutCard />
          <NumbersCard />
        </div>
      </PageSection>

      <PageSection
        description={<Names>PhoneInput · TagInput · AddressFields · DateField · TimeSelect · DurationSelect · DateTimeRangeField · DateRangeSelect</Names>}
        title="Contact, dates and times"
      >
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <ContactCard />
          <DatesCard />
        </div>
      </PageSection>

      <PageSection description={<Names>FormSheet · PhoneFrame</Names>} title="Sheets and the phone">
        <div className="flex flex-col gap-4">
          <FormSheetCard expenses={expenses} onAdd={() => setSheetOpen(true)} />
          <PhoneCard onSaved={addSaved} />
        </div>
      </PageSection>

      <AddExpenseSheet onOpenChange={setSheetOpen} onSaved={addSaved} open={sheetOpen} />
    </Page>
  );
}
