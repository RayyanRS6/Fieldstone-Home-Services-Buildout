import { createContext, type ReactElement, type ReactNode, useContext, useEffect, useId, useState } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Fieldset, FieldsetLegend } from "@/components/ui/fieldset";
import { cn } from "@/lib/utils";

export interface FormFieldState {
  /** Id of the visible label — point `aria-labelledby` at it from controls that are not native inputs. */
  labelId: string;
  /** Ids of the hint and error currently shown, ready for `aria-describedby`. */
  describedBy: string | undefined;
  invalid: boolean;
  /** Points the label at a control Base UI does not know about; pass `undefined` to release it. */
  claimLabel: (controlId: string | undefined) => void;
}

const FormFieldContext = createContext<FormFieldState | null>(null);

/** Base UI inputs style themselves from the field's invalid state; select triggers need the hint. */
const INVALID_SELECT =
  "[&_[data-slot=select-trigger]]:border-destructive/36 [&_[data-slot=select-trigger]:focus-visible]:border-destructive/64 [&_[data-slot=select-trigger]:focus-visible]:ring-destructive/16 dark:[&_[data-slot=select-trigger]:focus-visible]:ring-destructive/24";

/**
 * The surrounding `FormField`, for controls that are not Base UI inputs (date
 * trigger, tag input) and so wire their label, hint and error by hand.
 * `null` outside a field.
 *
 * @example
 * const field = useFormField();
 * <button aria-labelledby={field?.labelId} aria-describedby={field?.describedBy} aria-invalid={field?.invalid || undefined} />
 */
// oxlint-disable-next-line react/only-export-components -- the hook belongs next to the field that provides it
export function useFormField(): FormFieldState | null {
  return useContext(FormFieldContext);
}

/**
 * Makes the surrounding `FormField` label point at `controlId`, so clicking the
 * label reaches a custom control. No-op outside a field.
 *
 * @example
 * const triggerId = id ?? generatedId;
 * useFormFieldLabelFor(triggerId);
 */
// oxlint-disable-next-line react/only-export-components -- the hook belongs next to the field that provides it
export function useFormFieldLabelFor(controlId: string): void {
  const claim = useContext(FormFieldContext)?.claimLabel;
  useEffect(() => {
    if (!claim) return;
    claim(controlId);
    return () => claim(undefined);
  }, [claim, controlId]);
}

export interface FormFieldProps {
  label: ReactNode;
  /**
   * Id of the control to label. Base UI controls inside (Input, Textarea,
   * Select, NumberField) and every control of the kit are wired
   * automatically — pass it, with the same `id` on the control, only for
   * anything else.
   */
  htmlFor?: string;
  /** Quiet help text under the control. Replaced by `error` while there is one. */
  hint?: ReactNode;
  /** Marks the control invalid and shows the message (announced to screen readers). */
  error?: ReactNode;
  /** Adds a subtle asterisk. Validation stays with the form. */
  required?: boolean;
  /** Adds a quiet "Optional" marker — prefer this over marking every required field. */
  optional?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * One label / control / hint / error stack — the unit every form in the
 * product is built from. Clicking the label focuses (or opens) the control.
 *
 * @example
 * <FormField label="Vendor" error={errors.vendor} hint="As it appears on the receipt">
 *   <Input value={vendor} onChange={(e) => setVendor(e.target.value)} />
 * </FormField>
 * <FormField label="Notes" optional>
 *   <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
 * </FormField>
 */
export function FormField({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  optional = false,
  className,
  children,
}: FormFieldProps): ReactElement {
  const id = useId();
  const [claimedId, setClaimedId] = useState<string | undefined>(undefined);
  const labelId = `${id}label`;
  const messageId = `${id}message`;
  const invalid = error !== undefined && error !== null && error !== false && error !== "";
  const message = invalid ? error : hint;
  const labelFor = htmlFor ?? claimedId;

  return (
    <FormFieldContext
      value={{ claimLabel: setClaimedId, describedBy: message ? messageId : undefined, invalid, labelId }}
    >
      <Field className={cn("w-full min-w-0 gap-2", invalid && INVALID_SELECT, className)} invalid={invalid}>
        <FieldLabel
          className="gap-1.5 text-sm/4"
          // Only when known: an explicit `htmlFor={undefined}` would wipe the id Base UI wires up.
          {...(labelFor ? { htmlFor: labelFor } : {})}
          id={labelId}
        >
          {label}
          {required && (
            <>
              <span aria-hidden className="-ms-1 text-muted-foreground">
                *
              </span>
              <span className="sr-only"> (required)</span>
            </>
          )}
          {optional && (
            <>
              {" "}
              <span className="font-normal text-muted-foreground text-xs">Optional</span>
            </>
          )}
        </FieldLabel>
        {children}
        {invalid ? (
          <FieldError className="text-pretty" id={messageId} match role="alert">
            {error}
          </FieldError>
        ) : (
          hint && (
            <FieldDescription className="text-pretty" id={messageId}>
              {hint}
            </FieldDescription>
          )
        )}
      </Field>
    </FormFieldContext>
  );
}

export interface FormRowProps {
  children: ReactNode;
  className?: string;
}

/**
 * Pairs fields side by side; stacks when its own width is phone-sized (a
 * container query, so it also stacks inside drawers and the phone frame).
 *
 * @example
 * <FormRow>
 *   <FormField label="Date"><DateField value={date} onChange={setDate} /></FormField>
 *   <FormField label="Amount"><MoneyInput value={amount} onChange={setAmount} /></FormField>
 * </FormRow>
 */
export function FormRow({ children, className }: FormRowProps): ReactElement {
  return (
    <div className="@container min-w-0">
      <div className={cn("grid gap-x-4 gap-y-5 @sm:grid-cols-2", className)}>{children}</div>
    </div>
  );
}

export interface FormSectionProps {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * A titled group of fields for long forms, set off by a hairline. The first
 * section in a stack drops its divider.
 *
 * @example
 * <FormSection title="Service address" description="Where the crew will work.">
 *   <AddressFields value={address} onChange={setAddress} />
 * </FormSection>
 */
export function FormSection({ title, description, children, className }: FormSectionProps): ReactElement {
  return (
    <Fieldset className={cn("flex min-w-0 flex-col gap-5 border-t pt-5 first:border-t-0 first:pt-0", className)}>
      <div className="-mb-1 flex flex-col gap-1">
        <FieldsetLegend className="text-sm leading-5">{title}</FieldsetLegend>
        {description && <p className="text-pretty text-muted-foreground text-xs">{description}</p>}
      </div>
      {children}
    </Fieldset>
  );
}
