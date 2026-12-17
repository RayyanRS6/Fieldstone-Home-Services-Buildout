import type { ChangeEvent, ReactElement, ReactNode } from "react";
import { FormField } from "@/components/shared/form-field";
import { PhoneInput } from "@/components/shared/inputs";
import { Input } from "@/components/ui/input";
import { type FieldDraftOptions, useFieldDraft } from "../shared/use-field-draft";

interface TextSettingProps extends Pick<FieldDraftOptions<string>, "validate" | "normalize"> {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  hint?: ReactNode;
  optional?: boolean;
  placeholder?: string;
  type?: "text" | "email" | "url";
  autoComplete?: string;
  maxLength?: number;
  className?: string;
  inputClassName?: string;
}

const trim = (value: string): string => value.trim();

/** A text field that saves itself when it loses focus (or on Enter); Escape puts the saved value back. */
export function TextSetting({
  label,
  value,
  onCommit,
  validate,
  normalize = trim,
  hint,
  optional,
  placeholder,
  type = "text",
  autoComplete,
  maxLength,
  className,
  inputClassName,
}: TextSettingProps): ReactElement {
  const field = useFieldDraft({ value, onCommit, validate, normalize });
  return (
    <FormField className={className} error={field.error} hint={hint} label={label} optional={optional}>
      <div className="w-full" {...field.containerProps}>
        <Input
          autoComplete={autoComplete}
          className={inputClassName}
          maxLength={maxLength}
          onChange={(event: ChangeEvent<HTMLInputElement>) => field.onChange(event.target.value)}
          placeholder={placeholder}
          spellCheck={type === "text"}
          type={type}
          value={field.value}
        />
      </div>
    </FormField>
  );
}

interface PhoneSettingProps {
  label: string;
  value: string;
  onCommit: (next: string) => void;
  hint?: ReactNode;
}

function validatePhone(value: string): string | undefined {
  return value.replace(/\D/g, "").length === 10 ? undefined : "Enter a 10-digit phone number";
}

/** The formatted US phone field, saved on blur. */
export function PhoneSetting({ label, value, onCommit, hint }: PhoneSettingProps): ReactElement {
  const field = useFieldDraft({ value, onCommit, validate: validatePhone });
  return (
    <FormField error={field.error} hint={hint} label={label}>
      <div className="w-full" {...field.containerProps}>
        <PhoneInput onChange={field.onChange} value={field.value} />
      </div>
    </FormField>
  );
}
