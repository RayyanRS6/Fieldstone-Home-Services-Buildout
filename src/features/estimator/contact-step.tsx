import { ArrowRightIcon, LockIcon } from "lucide-react";
import { type ChangeEvent, type FormEvent, type ReactElement, useEffect, useId, useRef, useState } from "react";
import { FormField, FormRow, FormSection } from "@/components/shared/form-field";
import { AddressFields, type AddressPart, PhoneInput } from "@/components/shared/inputs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { RadioGroupPrimitive, RadioPrimitive } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { CalcResult, CalcService } from "@/types";
import { PriceRange } from "./estimate-parts";
import { scrollMarginClass, useEstimatorContext } from "./estimator-context";
import { useFocusHeading, useRevealOnMove } from "./focus";
import { BackButton, STEP_HEADING } from "./step-chrome";
import type { ContactDetails, ContactTime } from "./use-submit-estimate";
import type { EstimatorFlowModel } from "./use-estimator-flow";

/** A short pause on "Sending…", so the hand-off reads as a hand-off. */
const SEND_DELAY_MS = 650;

const TIME_OPTIONS: { value: ContactTime; label: string }[] = [
  { value: "anytime", label: "Any time" },
  { value: "morning", label: "Mornings" },
  { value: "afternoon", label: "Afternoons" },
  { value: "evening", label: "Evenings" },
];

type Errors = Partial<Record<"name" | "phone" | "email", string>> & { address?: Partial<Record<AddressPart, string>> };

/** Each part of the address that is missing or wrong, with what to do about it. */
function addressErrors({ line1, city, zip }: ContactDetails["address"]): Partial<Record<AddressPart, string>> | undefined {
  const errors: Partial<Record<AddressPart, string>> = {};
  if (!line1.trim()) errors.line1 = "Enter the street address";
  if (!city.trim()) errors.city = "Enter the city";
  if (!/^\d{5}(-\d{4})?$/.test(zip)) errors.zip = "Enter a 5-digit ZIP code";
  return Object.keys(errors).length > 0 ? errors : undefined;
}

function validate(contact: ContactDetails): Errors {
  const errors: Errors = {};
  if (contact.name.trim().length < 2) errors.name = "Enter your name";
  if (contact.phone.replace(/\D/g, "").length !== 10) errors.phone = "Enter a 10-digit phone number";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email.trim())) errors.email = "Enter an email like jordan@example.com";
  const address = addressErrors(contact.address);
  if (address) errors.address = address;
  return errors;
}

/** "Best time to reach you" as a row of chips in the company's colour, like the rest of the estimator's choices. */
function TimeChips({
  value,
  onChange,
  labelledBy,
}: {
  value: ContactTime;
  onChange: (value: ContactTime) => void;
  labelledBy: string;
}): ReactElement {
  return (
    <RadioGroupPrimitive<ContactTime>
      aria-labelledby={labelledBy}
      // Two by two on phones, one row where there is room.
      className="grid grid-cols-2 gap-2 @sm/step:flex @sm/step:flex-wrap"
      onValueChange={(next) => onChange(next)}
      value={value}
    >
      {TIME_OPTIONS.map((option) => (
        <RadioPrimitive.Root
          className="relative inline-flex h-9 cursor-pointer select-none items-center justify-center rounded-full border bg-background px-3.5 font-medium text-sm outline-none transition-[background-color,border-color,scale] duration-150 ease-(--ease-out-quint) pointer-coarse:after:absolute pointer-coarse:after:-inset-y-1 pointer-coarse:after:inset-x-0 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-tenant active:scale-[0.97] data-checked:border-tenant data-checked:bg-tenant/8 data-checked:hover:bg-tenant/8 dark:bg-input/32 dark:data-checked:bg-tenant/16 dark:data-checked:hover:bg-tenant/16"
          key={option.value}
          value={option.value}
        >
          {option.label}
        </RadioPrimitive.Root>
      ))}
    </RadioGroupPrimitive>
  );
}

/** Beside the form on wide screens: what is being sent. */
export function RecapPanel({
  service,
  result,
  answeredCount,
  onReview,
}: {
  service: CalcService;
  result: CalcResult;
  answeredCount: number;
  onReview: () => void;
}): ReactElement {
  const Icon = service.icon;
  return (
    <Card className="animate-enter gap-5 p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-tenant/10 text-tenant dark:bg-tenant/20"
        >
          <Icon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-medium text-sm leading-5">{service.name}</p>
          <p className="text-muted-foreground text-xs">
            {answeredCount} {answeredCount === 1 ? "answer" : "answers"} · {service.duration}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-muted-foreground text-sm">Your price range</p>
        <PriceRange className="font-semibold text-2xl leading-8 tracking-tight" high={result.high} low={result.low} />
      </div>
      <Button className="w-full" onClick={onReview} variant="outline">
        Review my estimate
      </Button>
    </Card>
  );
}

export interface ContactStepProps {
  flow: EstimatorFlowModel;
  /** Record the estimate request and move to the success screen. */
  onSend: (contact: ContactDetails) => void;
}

/** "Where should we send it?" — the short form that turns the estimate into a request. */
export function ContactStep({ flow, onSend }: ContactStepProps): ReactElement | null {
  const { company, embedded } = useEstimatorContext();
  const rootRef = useRevealOnMove(flow.nav);
  const headingRef = useFocusHeading(flow.nav);
  const formRef = useRef<HTMLFormElement>(null);
  const timeLabelId = useId();
  const [contact, setContact] = useState<ContactDetails>(() => ({
    name: "",
    phone: "",
    email: "",
    address: { line1: "", city: "", state: company.state, zip: "" },
    time: "anytime",
    notes: "",
  }));
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const errors = checked ? validate(contact) : {};
  const set = <K extends keyof ContactDetails>(key: K, value: ContactDetails[K]): void =>
    setContact((current) => ({ ...current, [key]: value }));

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (sending) return;
    // The builder's preview sends nothing, so it does not insist on real details either.
    if (!embedded) {
      const found = validate(contact);
      setChecked(true);
      if (Object.keys(found).length > 0) {
        // Let the errors render, then put the customer on the first one, in the order of the form.
        window.requestAnimationFrame(() => {
          formRef.current?.querySelector<HTMLElement>("[aria-invalid='true'], [data-invalid] input")?.focus();
        });
        return;
      }
    }
    setSending(true);
    timer.current = window.setTimeout(() => onSend(contact), SEND_DELAY_MS);
  };

  const { service, result } = flow;
  if (!service || !result) return null;

  return (
    <div className={cn("flex flex-col gap-6", scrollMarginClass(embedded))} ref={rootRef}>
      <div className="flex flex-col gap-3">
        <BackButton onClick={flow.back} />
        <div className="flex flex-col gap-1.5">
          <h2 className={STEP_HEADING} ref={headingRef} tabIndex={-1}>
            Where should we send your estimate?
          </h2>
          <p className="text-pretty text-[15px] text-muted-foreground leading-6">
            We'll email you a copy and get in touch to set up a free visit. It takes less than a minute.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl border bg-muted/40 px-4 py-3 @4xl/estimator:hidden dark:bg-input/24">
        <span className="min-w-0 truncate font-medium text-sm">{service.name}</span>
        <PriceRange className="shrink-0 font-semibold text-sm" high={result.high} low={result.low} />
      </div>

      <form className="flex flex-col gap-6" noValidate onSubmit={submit} ref={formRef}>
        <FormSection title="Your details">
          <FormField error={errors.name} label="Full name">
            <Input
              autoComplete="name"
              onChange={(event: ChangeEvent<HTMLInputElement>) => set("name", event.target.value)}
              placeholder="Jordan Avery"
              value={contact.name}
            />
          </FormField>
          <FormRow>
            <FormField error={errors.phone} label="Mobile phone">
              <PhoneInput near={company} onChange={(phone) => set("phone", phone)} value={contact.phone} />
            </FormField>
            <FormField error={errors.email} label="Email">
              <Input
                autoComplete="email"
                inputMode="email"
                onChange={(event: ChangeEvent<HTMLInputElement>) => set("email", event.target.value)}
                placeholder="jordan@example.com"
                type="email"
                value={contact.email}
              />
            </FormField>
          </FormRow>
        </FormSection>

        <FormSection description="Where the work would happen." title="Project address">
          <AddressFields
            errors={errors.address}
            near={company}
            onChange={(address) => set("address", address)}
            value={contact.address}
          />
        </FormSection>

        <FormSection title="Anything else?">
          <div className="flex flex-col gap-2">
            <p className="font-medium text-sm leading-4" id={timeLabelId}>
              Best time to reach you
            </p>
            <TimeChips labelledBy={timeLabelId} onChange={(time) => set("time", time)} value={contact.time} />
          </div>
          <FormField label="Notes for our team" optional>
            <Textarea
              onChange={(event: ChangeEvent<HTMLTextAreaElement>) => set("notes", event.target.value)}
              placeholder="Gate code, pets, the best way to reach you…"
              value={contact.notes}
            />
          </FormField>
        </FormSection>

        <div className="flex flex-col gap-4 border-t pt-6">
          <p className="flex gap-2 text-pretty text-muted-foreground text-xs leading-5">
            <LockIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            Your details go only to {company.name}, to send your estimate and arrange the visit. No spam, and we
            never share or sell your information.
          </p>
          <Button className="w-full @md/step:w-auto @md/step:self-end" loading={sending} size="xl" type="submit">
            Send my estimate
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        </div>
      </form>
    </div>
  );
}
