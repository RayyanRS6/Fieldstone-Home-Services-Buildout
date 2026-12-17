import { type FormEvent, type ReactElement, type ReactNode, useId, useState } from "react";
import { ResponsiveSheet, type ResponsiveSheetSize } from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";

export type FormSheetSubmitResult = void | boolean;

/** Controls marked invalid by `FormField` (Base UI select triggers carry `data-invalid` instead). */
const INVALID_CONTROL = "[aria-invalid='true'], [data-slot=select-trigger][data-invalid]";

/** The first text field, skipping the hidden inputs Base UI renders behind selects and checkboxes. */
const FIRST_FIELD =
  "input:not([type='hidden'], [type='checkbox'], [type='radio'], [aria-hidden='true'], [tabindex='-1'], :disabled), textarea:not([aria-hidden='true'], :disabled)";

/**
 * When the sheet stays open after a submit, take the user where they are needed
 * once the result has rendered: the first invalid field, else (a "create
 * another" reset) the first field.
 */
function refocus(form: HTMLFormElement): void {
  requestAnimationFrame(() => {
    const target = form.querySelector<HTMLElement>(INVALID_CONTROL) ?? form.querySelector<HTMLElement>(FIRST_FIELD);
    target?.focus();
  });
}

export interface FormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Default "Save". */
  submitLabel?: ReactNode;
  /** Default "Cancel". */
  cancelLabel?: ReactNode;
  /**
   * Runs on the submit button and on Enter in a field. The sheet closes
   * afterwards unless it returns (or resolves to) `false`: return `false`
   * after setting validation errors (focus moves to the first invalid field)
   * or to keep going ("Create another" — focus returns to the first field).
   * A returned promise shows the loading state until it settles.
   */
  onSubmit: () => FormSheetSubmitResult | Promise<FormSheetSubmitResult>;
  submitDisabled?: boolean;
  /** Forces the loading state, e.g. while something the form needs is saving. */
  busy?: boolean;
  /** Desktop width: sm 24rem · md 30rem (default) · lg 40rem · xl 56rem. Phones always get the full-width drawer. */
  size?: ResponsiveSheetSize;
  /** The fields. They stack with the house rhythm; group long forms with `FormSection`. */
  children: ReactNode;
  /** Left side of the footer, e.g. a "Create another" checkbox. */
  footerStart?: ReactNode;
}

/**
 * The scaffold of every create / edit interaction: a side sheet on desktop, a
 * bottom drawer on phones (and inside the phone frame), holding a real form.
 * Enter submits, Esc closes, focus starts in the first field, and the footer
 * with Cancel + the primary action stays pinned while the fields scroll.
 *
 * @example
 * <FormSheet
 *   open={open}
 *   onOpenChange={setOpen}
 *   title="Add expense"
 *   submitLabel="Add expense"
 *   onSubmit={() => {
 *     const found = validate(draft);
 *     setErrors(found);
 *     if (Object.keys(found).length > 0) return false;
 *     actions.addExpense(draft);
 *   }}
 * >
 *   <FormField label="Vendor" error={errors.vendor}>
 *     <Input value={draft.vendor} onChange={(e) => setDraft({ ...draft, vendor: e.target.value })} />
 *   </FormField>
 * </FormSheet>
 */
export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  submitLabel = "Save",
  cancelLabel = "Cancel",
  onSubmit,
  submitDisabled = false,
  busy = false,
  size = "md",
  children,
  footerStart,
}: FormSheetProps): ReactElement {
  const formId = useId();
  const [pending, setPending] = useState(false);
  const loading = busy || pending;

  const finish = (form: HTMLFormElement, result: FormSheetSubmitResult): void => {
    if (result === false) refocus(form);
    else onOpenChange(false);
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (loading || submitDisabled) return;
    const form = event.currentTarget;
    const result = onSubmit();
    if (!(result instanceof Promise)) {
      finish(form, result);
      return;
    }
    setPending(true);
    try {
      finish(form, await result);
    } finally {
      setPending(false);
    }
  };

  return (
    <ResponsiveSheet
      footer={
        <>
          {footerStart && (
            <div className="flex min-h-9 items-center max-sm:order-last sm:me-auto sm:min-h-8">{footerStart}</div>
          )}
          <Button onClick={() => onOpenChange(false)} variant="outline">
            {cancelLabel}
          </Button>
          <Button disabled={submitDisabled} form={formId} loading={loading} type="submit">
            {submitLabel}
          </Button>
        </>
      }
      description={description}
      onOpenChange={onOpenChange}
      open={open}
      size={size}
      title={title}
    >
      <form className="flex flex-col gap-5" id={formId} noValidate onSubmit={submit}>
        {children}
      </form>
    </ResponsiveSheet>
  );
}
