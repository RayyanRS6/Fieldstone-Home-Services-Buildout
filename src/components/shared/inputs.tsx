import { PlusIcon, XIcon } from "lucide-react";
import {
  type ChangeEvent,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FormField, useFormField, useFormFieldLabelFor } from "@/components/shared/form-field";
import { usePhoneFramePortal } from "@/components/shared/phone-frame";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import {
  NumberField,
  NumberFieldContext,
  NumberFieldDecrement,
  NumberFieldGroup,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/ui/number-field";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { type LocalExample, type LocalTo, localExample } from "@/lib/local-example";
import { cn } from "@/lib/utils";
import { useCurrentCompany } from "@/store";
import type { Address } from "@/types";

/** Placeholders local to `near`, or to the open company when no other company is meant (the public estimator passes its own). */
function useLocalExample(near: LocalTo | undefined): LocalExample {
  const current = useCurrentCompany();
  const company = near ?? current;
  const { city, state, phone } = company;
  return useMemo(() => localExample({ city, state, phone }), [city, state, phone]);
}

/* ───────────────────────── Select popups ───────────────────────── */

type SelectPopupPlacement = Pick<ComponentProps<typeof SelectPopup>, "alignItemWithTrigger" | "className" | "portalProps">;

/**
 * Placement for the `SelectPopup` of a form control. Outside a `PhoneFrame` it
 * is the default. Inside, the list portals into the phone, anchors below the
 * trigger (item-aligned placement ignores the frame's scale) and stays short
 * enough to clear the phone's status bar.
 *
 * @example
 * const placement = useSelectPopupPlacement();
 * <SelectPopup {...placement}>…</SelectPopup>
 */
// oxlint-disable-next-line react/only-export-components -- shared by the kit's select-based controls
export function useSelectPopupPlacement(): SelectPopupPlacement {
  const container = usePhoneFramePortal();
  if (container === undefined) return {};
  return {
    alignItemWithTrigger: false,
    className: "max-h-[min(var(--available-height),18rem)]",
    portalProps: { container },
  };
}

/* ───────────────────────── Decimal text fields (money, percent) ───────────────────────── */

const formatters = new Map<string, Intl.NumberFormat>();

/** 1250.5 → "1,250.50" (fixed) or "1,250.5" (trimmed). */
function formatDecimal(value: number, decimals: number, fixed: boolean): string {
  const key = `${decimals}:${fixed}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      maximumFractionDigits: decimals,
      minimumFractionDigits: fixed ? decimals : 0,
    });
    formatters.set(key, formatter);
  }
  return formatter.format(value);
}

/**
 * Keeps digits, thousands commas and one decimal point with at most `decimals`
 * places. With no decimals allowed the point stays but digits after it are
 * ignored ("2500.75" → "2500.", never "250075").
 */
function sanitizeDecimal(text: string, decimals: number, allowNegative: boolean): string {
  let out = "";
  let seenPoint = false;
  let fractionDigits = 0;
  for (const char of text) {
    if (char >= "0" && char <= "9") {
      if (seenPoint) {
        if (fractionDigits >= decimals) continue;
        fractionDigits += 1;
      }
      out += char;
    } else if (char === "," && !seenPoint) {
      out += char;
    } else if (char === "." && !seenPoint) {
      seenPoint = true;
      out += char;
    }
  }
  return allowNegative && text.trimStart().startsWith("-") ? `-${out}` : out;
}

function parseDecimal(text: string): number | undefined {
  const plain = text.replaceAll(",", "");
  if (!/\d/.test(plain)) return undefined;
  const parsed = Number(plain);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function roundTo(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

function sameAmount(a: number | undefined, b: number | undefined, decimals: number): boolean {
  if (a === undefined || b === undefined) return a === b;
  return roundTo(a, decimals) === roundTo(b, decimals);
}

interface DecimalInputOptions {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  decimals: number;
  min: number;
  /** Pad to `decimals` places when not editing (money) instead of trimming zeros (percent). */
  fixed: boolean;
}

/**
 * Text-input behaviour shared by the money and percent fields: free typing with
 * live `onChange`, select-all on focus, clamp + round + format on blur.
 */
function useDecimalInput({ value, onChange, decimals, min, fixed }: DecimalInputOptions) {
  // The text being typed. `null` when not editing: the field then shows the formatted value.
  const [draft, setDraft] = useState<string | null>(null);
  // A click focuses and then its mouseup collapses the selection; swallow that one mouseup.
  const keepSelection = useRef(false);
  const formatted = value === undefined ? "" : formatDecimal(value, decimals, fixed);

  // The value changed from outside mid-edit (a form reset after Enter, say): show it instead of the stale text.
  if (draft !== null && draft !== formatted && !sameAmount(parseDecimal(draft), value, decimals)) {
    setDraft(formatted);
  }
  const display = draft ?? formatted;

  return {
    autoComplete: "off",
    inputMode: decimals > 0 ? ("decimal" as const) : ("numeric" as const),
    onBlur: () => {
      keepSelection.current = false;
      setDraft(null);
      const parsed = parseDecimal(display);
      const next = parsed === undefined ? undefined : roundTo(Math.max(min, parsed), decimals);
      if (next !== value) onChange(next);
    },
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      const next = sanitizeDecimal(event.target.value, decimals, min < 0);
      setDraft(next);
      const parsed = parseDecimal(next);
      if (parsed !== value) onChange(parsed);
    },
    onFocus: (event: FocusEvent<HTMLInputElement>) => {
      setDraft(display);
      keepSelection.current = true;
      event.currentTarget.select();
    },
    onKeyDown: () => {
      keepSelection.current = false;
    },
    onMouseUp: (event: MouseEvent<HTMLInputElement>) => {
      if (!keepSelection.current) return;
      keepSelection.current = false;
      event.preventDefault();
    },
    type: "text",
    value: display,
  };
}

export interface MoneyInputProps {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  placeholder?: string;
  /** Accept and show cents. Default true; false rounds to whole dollars. */
  cents?: boolean;
  /** Lowest accepted amount, applied when the field loses focus. Default 0. */
  min?: number;
  className?: string;
  id?: string;
  "aria-invalid"?: boolean;
}

/**
 * Dollar amount with a "$" addon. Numeric keyboard on phones, selects all on
 * focus, `onChange` on every keystroke, formats ("1,250.00") on blur. An empty
 * field is `undefined`.
 *
 * @example
 * const [amount, setAmount] = useState<number | undefined>();
 * <FormField label="Amount" error={errors.amount}>
 *   <MoneyInput value={amount} onChange={setAmount} />
 * </FormField>
 */
export function MoneyInput({
  value,
  onChange,
  placeholder,
  cents = true,
  min = 0,
  className,
  id,
  "aria-invalid": ariaInvalid,
}: MoneyInputProps): ReactElement {
  const decimals = cents ? 2 : 0;
  const inputProps = useDecimalInput({ decimals, fixed: true, min, onChange, value });

  return (
    <InputGroup className={className}>
      <InputGroupAddon>
        <InputGroupText>$</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput
        {...inputProps}
        {...(ariaInvalid ? { "aria-invalid": true } : {})}
        className="nums"
        id={id}
        placeholder={placeholder ?? (cents ? "0.00" : "0")}
      />
    </InputGroup>
  );
}

export interface PercentInputProps {
  /** A ratio: 0.0825 shows as 8.25. */
  value: number;
  onChange: (value: number) => void;
  /** Decimal places of the percentage. Default 2. */
  digits?: number;
  className?: string;
  id?: string;
}

/**
 * Percentage with a "%" addon, stored as a ratio (0.0825 ⇄ "8.25"). An empty
 * field means 0.
 *
 * @example
 * <FormField label="Sales tax">
 *   <PercentInput value={taxRate} onChange={setTaxRate} />
 * </FormField>
 */
export function PercentInput({ value, onChange, digits = 2, className, id }: PercentInputProps): ReactElement {
  const inputProps = useDecimalInput({
    decimals: digits,
    fixed: false,
    min: 0,
    onChange: (percent) => onChange(percent === undefined ? 0 : roundTo(percent / 100, digits + 2)),
    value: roundTo(value * 100, digits),
  });

  return (
    <InputGroup className={className}>
      <InputGroupInput {...inputProps} className="nums" id={id} placeholder="0" />
      <InputGroupAddon align="inline-end">
        <InputGroupText>%</InputGroupText>
      </InputGroupAddon>
    </InputGroup>
  );
}

/* ───────────────────────── Quantity ───────────────────────── */

export interface QuantityInputProps {
  value: number;
  onChange: (value: number) => void;
  /** Default 0. */
  min?: number;
  max?: number;
  /** Increment of the − / + buttons and arrow keys. Default 1. */
  step?: number;
  /** Shown after the number, e.g. "sq ft", "hrs", "units". */
  unit?: string;
  className?: string;
  id?: string;
}

/** The unit doubles as a label, so clicking it focuses the number. */
function QuantityUnit({ unit }: { unit: string }): ReactElement {
  const numberField = useContext(NumberFieldContext);
  return (
    <label className="shrink-0 cursor-text select-none text-muted-foreground" htmlFor={numberField?.fieldId}>
      {unit}
    </label>
  );
}

/**
 * Compact − / + stepper for counts and measures. Arrow keys step, Shift steps
 * by ten; typing works too.
 *
 * @example
 * <FormField label="Area">
 *   <QuantityInput value={area} onChange={setArea} min={1} step={10} unit="sq ft" />
 * </FormField>
 */
export function QuantityInput({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  unit,
  className,
  id,
}: QuantityInputProps): ReactElement {
  return (
    <NumberField
      className={cn("w-full", className)}
      id={id}
      max={max}
      min={min}
      onValueChange={(next) => onChange(next ?? min)}
      step={step}
      value={value}
    >
      <NumberFieldGroup>
        <NumberFieldDecrement aria-label="Decrease" />
        {unit ? (
          <div
            className="flex min-w-0 flex-1 cursor-text items-center justify-center gap-1"
            onMouseDown={(event) => {
              if (event.target !== event.currentTarget) return;
              event.preventDefault();
              event.currentTarget.querySelector("input")?.focus();
            }}
          >
            <NumberFieldInput className="w-auto min-w-[1ch] max-w-[10ch] grow-0 px-0 field-sizing-content" size={1} />
            <QuantityUnit unit={unit} />
          </div>
        ) : (
          <NumberFieldInput />
        )}
        <NumberFieldIncrement aria-label="Increase" />
      </NumberFieldGroup>
    </NumberField>
  );
}

/* ───────────────────────── Phone ───────────────────────── */

/** "5125550142" → "(512) 555-0142", progressively while typing. International ("+44 …") is left as typed. */
function formatPhone(text: string): string {
  const trimmed = text.trimStart();
  if (trimmed.startsWith("+") && !trimmed.startsWith("+1")) return trimmed.replace(/[^\d+()\-\s]/g, "");
  let digits = text.replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("1")) digits = digits.slice(1);
  digits = digits.slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/** Index just after the `count`-th digit of `text`. */
function caretAfterDigits(text: string, count: number): number {
  if (count === 0) return 0;
  let seen = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (/\d/.test(text[index] ?? "")) seen += 1;
    if (seen === count) return index + 1;
  }
  return text.length;
}

export interface PhoneInputProps {
  /** The formatted number, e.g. "(512) 555-0142" — what the store keeps. */
  value: string;
  onChange: (value: string) => void;
  /** Defaults to a number in the area code of `near`. */
  placeholder?: string;
  /** The company whose area the example number comes from. Defaults to the open company. */
  near?: LocalTo;
  className?: string;
  id?: string;
}

/**
 * US phone number, formatted as "(512) 555-0142" while typing (the caret stays
 * put). Phone keypad and contact autofill on phones.
 *
 * @example
 * <FormField label="Mobile">
 *   <PhoneInput value={phone} onChange={setPhone} />
 * </FormField>
 */
export function PhoneInput({ value, onChange, placeholder, near, className, id }: PhoneInputProps): ReactElement {
  const example = useLocalExample(near);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);

  // Formatting rewrites the text; put the caret back after the same digit.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (pendingCaret.current === null || !input || document.activeElement !== input) return;
    input.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [value]);

  return (
    <Input
      autoComplete="tel"
      className={className}
      id={id}
      inputMode="tel"
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        const raw = event.target.value;
        const caret = event.target.selectionStart ?? raw.length;
        const next = formatPhone(raw);
        pendingCaret.current = caretAfterDigits(next, raw.slice(0, caret).replace(/\D/g, "").length);
        onChange(next);
      }}
      placeholder={placeholder ?? example.phone}
      ref={inputRef}
      type="tel"
      value={value}
    />
  );
}

/* ───────────────────────── Tags ───────────────────────── */

export interface TagInputProps {
  value: string[];
  onChange: (value: string[]) => void;
  /** Offered as one-tap chips under the field while it has focus, filtered by what is typed. */
  suggestions?: readonly string[];
  placeholder?: string;
  className?: string;
  id?: string;
}

const MAX_SUGGESTIONS = 8;

function sameTag(a: string, b: string): boolean {
  return a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;
}

/**
 * Free-form tags as removable chips. Enter or comma adds (pasting "a, b" adds
 * both), Backspace in the empty field removes the last chip, leaving the field
 * keeps what was typed. Duplicates are ignored, case-insensitively.
 *
 * @example
 * <FormField label="Tags" optional>
 *   <TagInput value={tags} onChange={setTags} suggestions={["VIP", "Warranty", "Repeat customer"]} />
 * </FormField>
 */
export function TagInput({
  value,
  onChange,
  suggestions = [],
  placeholder = "Add a tag…",
  className,
  id,
}: TagInputProps): ReactElement {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const field = useFormField();
  const autoId = useId();
  const inputId = id ?? autoId;
  useFormFieldLabelFor(inputId);

  const add = (entries: readonly string[]): void => {
    const next = [...value];
    for (const entry of entries) {
      const typed = entry.trim().replace(/\s+/g, " ");
      // A typed "warranty" becomes the suggested "Warranty", so one tag never has two spellings.
      const tag = suggestions.find((suggestion) => sameTag(suggestion, typed)) ?? typed;
      if (tag && !next.some((existing) => sameTag(existing, tag))) next.push(tag);
    }
    if (next.length !== value.length) onChange(next);
  };

  const remove = (tag: string): void => {
    onChange(value.filter((existing) => existing !== tag));
    inputRef.current?.focus();
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    // Commas arrive here on every keyboard (Android reports no key), and from pastes.
    const parts = event.target.value.split(",");
    const rest = parts.pop() ?? "";
    if (parts.length > 0) add(parts);
    setDraft(rest);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && draft.trim()) {
      // Adds the tag instead of submitting the form; an empty field lets Enter submit.
      event.preventDefault();
      add([draft]);
      setDraft("");
    } else if (event.key === "Backspace" && draft === "" && value.length > 0) {
      event.preventDefault();
      onChange(value.slice(0, -1));
    }
  };

  const query = draft.trim().toLowerCase();
  const offered = suggestions
    .filter((tag) => !value.some((existing) => sameTag(existing, tag)) && tag.toLowerCase().includes(query))
    .slice(0, MAX_SUGGESTIONS);

  return (
    <div className={cn("group/tags flex w-full min-w-0 flex-col gap-2", className)}>
      <div
        className={cn(
          "relative flex min-h-9 w-full cursor-text flex-wrap items-center gap-1 rounded-lg border border-input bg-background not-dark:bg-clip-padding px-[calc(--spacing(1)-1px)] py-[calc(--spacing(1)-1px)] text-base shadow-xs/5 ring-ring/24 transition-shadow focus-within:border-ring focus-within:ring-[3px] sm:min-h-8 sm:text-sm dark:bg-input/32",
          field?.invalid &&
            "border-destructive/36 focus-within:border-destructive/64 focus-within:ring-destructive/16 dark:focus-within:ring-destructive/24",
        )}
        onMouseDown={(event) => {
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          inputRef.current?.focus();
        }}
      >
        {value.map((tag) => (
          <span
            className="inline-flex h-6 min-w-0 max-w-full items-center gap-0.5 rounded-md bg-muted ps-2 pe-0.5 text-foreground text-sm"
            key={tag}
          >
            <span className="truncate">{tag}</span>
            <button
              aria-label={`Remove ${tag}`}
              className="relative inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:size-11"
              onClick={() => remove(tag)}
              type="button"
            >
              <XIcon aria-hidden className="size-3.5" />
            </button>
          </span>
        ))}
        <input
          aria-describedby={field?.describedBy}
          aria-invalid={field?.invalid || undefined}
          className="h-7 min-w-16 flex-1 bg-transparent px-1.5 text-foreground outline-none placeholder:text-muted-foreground/72 sm:h-6"
          enterKeyHint="enter"
          id={inputId}
          onBlur={() => {
            if (!draft.trim()) return;
            add([draft]);
            setDraft("");
          }}
          onChange={onInputChange}
          onKeyDown={onKeyDown}
          placeholder={value.length === 0 ? placeholder : undefined}
          ref={inputRef}
          value={draft}
        />
      </div>
      {offered.length > 0 && (
        // Offered while the field has focus, so suggestions never crowd a form at rest.
        <div className="hidden flex-wrap items-center gap-1.5 group-focus-within/tags:flex">
          <span className="me-0.5 text-muted-foreground text-xs">Suggested</span>
          {offered.map((tag) => (
            <button
              className="relative inline-flex h-6 cursor-pointer items-center gap-1 rounded-md border border-dashed px-1.5 text-muted-foreground text-xs outline-none transition-colors hover:border-solid hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2.5"
              key={tag}
              onClick={() => add([tag])}
              onMouseDown={(event) => event.preventDefault()}
              type="button"
            >
              <PlusIcon aria-hidden className="size-3" />
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Address ───────────────────────── */

const US_STATES: Record<string, string> = {
  AK: "Alaska",
  AL: "Alabama",
  AR: "Arkansas",
  AZ: "Arizona",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DC: "District of Columbia",
  DE: "Delaware",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  IA: "Iowa",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  MA: "Massachusetts",
  MD: "Maryland",
  ME: "Maine",
  MI: "Michigan",
  MN: "Minnesota",
  MO: "Missouri",
  MS: "Mississippi",
  MT: "Montana",
  NC: "North Carolina",
  ND: "North Dakota",
  NE: "Nebraska",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NV: "Nevada",
  NY: "New York",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VA: "Virginia",
  VT: "Vermont",
  WA: "Washington",
  WI: "Wisconsin",
  WV: "West Virginia",
  WY: "Wyoming",
};

/** Sorted by name, the order people scan in. */
const STATE_OPTIONS = Object.entries(US_STATES).sort(([, a], [, b]) => a.localeCompare(b));

export type AddressPart = "line1" | "city" | "state" | "zip";

export interface AddressFieldsProps {
  value: Address;
  onChange: (value: Address) => void;
  /** A message under each part that is missing or wrong; the part turns red and the message is announced. */
  errors?: Partial<Record<AddressPart, string>>;
  /** The company whose metro the placeholder street and ZIP come from. Defaults to the open company. */
  near?: LocalTo;
  className?: string;
}

/**
 * Street, unit, city, state and ZIP with browser autofill hints, laid out by
 * the space it gets: one column on phones, street + unit and city / state / ZIP
 * rows from ~24rem.
 *
 * @example
 * <FormSection title="Service address">
 *   <AddressFields value={address} onChange={setAddress} errors={{ zip: "Enter a 5-digit ZIP code" }} />
 * </FormSection>
 */
export function AddressFields({ value, onChange, errors, near, className }: AddressFieldsProps): ReactElement {
  const id = useId();
  const placement = useSelectPopupPlacement();
  const example = useLocalExample(near);
  const set = (patch: Partial<Address>): void => onChange({ ...value, ...patch });

  return (
    <div className={cn("@container min-w-0", className)}>
      <div className="grid grid-cols-2 gap-x-3 gap-y-5 @sm:grid-cols-6">
        <FormField className="col-span-2 @sm:col-span-4" error={errors?.line1} label="Street address">
          <Input
            autoComplete="address-line1"
            id={`${id}line1`}
            onChange={(event: ChangeEvent<HTMLInputElement>) => set({ line1: event.target.value })}
            placeholder={example.line1}
            value={value.line1}
          />
        </FormField>
        <FormField className="col-span-2" label="Apt, suite" optional>
          <Input
            autoComplete="address-line2"
            id={`${id}line2`}
            onChange={(event: ChangeEvent<HTMLInputElement>) => set({ line2: event.target.value || undefined })}
            value={value.line2 ?? ""}
          />
        </FormField>
        <FormField className="col-span-2" error={errors?.city} label="City">
          <Input
            autoComplete="address-level2"
            id={`${id}city`}
            onChange={(event: ChangeEvent<HTMLInputElement>) => set({ city: event.target.value })}
            placeholder={example.city}
            value={value.city}
          />
        </FormField>
        <FormField className="@sm:col-span-2" error={errors?.state} label="State">
          <Select
            autoComplete="address-level1"
            items={US_STATES}
            onValueChange={(state: string | null) => set({ state: state ?? "" })}
            value={value.state || null}
          >
            <SelectTrigger className="min-w-0" id={`${id}state`}>
              <SelectValue placeholder="Select" />
            </SelectTrigger>
            <SelectPopup {...placement}>
              {STATE_OPTIONS.map(([code, name]) => (
                <SelectItem key={code} value={code}>
                  {name}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </FormField>
        <FormField className="@sm:col-span-2" error={errors?.zip} label="ZIP code">
          <Input
            autoComplete="postal-code"
            className="nums"
            id={`${id}zip`}
            inputMode="numeric"
            maxLength={10}
            onChange={(event: ChangeEvent<HTMLInputElement>) => set({ zip: event.target.value.replace(/[^\d-]/g, "") })}
            placeholder={example.zip}
            value={value.zip}
          />
        </FormField>
      </div>
    </div>
  );
}
