import { CheckIcon } from "lucide-react";
import type { ReactElement, Ref } from "react";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { FormField, FormRow, FormSection } from "@/components/shared/form-field";
import { PhoneInput } from "@/components/shared/inputs";
import { Input } from "@/components/ui/input";
import type { LocalTo } from "@/lib/local-example";
import { cn } from "@/lib/utils";
import { BRAND_SWATCHES, type CompanyDraft, companyInitials, type DraftErrors, slugify } from "./draft";

/** The place the step's placeholders describe (Desert Bath & Remodel · Scottsdale · AZ), so the phone is (480) too. */
const EXAMPLE_PLACE: LocalTo = { city: "Scottsdale", state: "AZ", phone: "" };

export interface StepProps {
  draft: CompanyDraft;
  update: (patch: Partial<CompanyDraft>) => void;
  errors: DraftErrors;
}

/** Step 1 — name (slug and initials follow live), location, owner and brand colour. */
export function StepCompany({
  draft,
  update,
  errors,
  nameRef,
}: StepProps & { nameRef?: Ref<HTMLInputElement> }): ReactElement {
  const slug = slugify(draft.name);
  const preview = {
    name: draft.name.trim() || "New company",
    initials: companyInitials(draft.name) || "NC",
    brandColor: draft.brandColor,
  };

  return (
    <div className="flex flex-col gap-6">
      <FormSection title="Business">
        <FormField
          error={errors.name}
          hint={
            slug ? (
              <>
                Estimator link <span className="font-mono text-foreground/80">/estimate/{slug}</span>
              </>
            ) : (
              "As customers know it — it heads their estimator and estimates."
            )
          }
          label="Company name"
          required
        >
          <Input
            autoComplete="organization"
            onChange={(event) => update({ name: event.target.value })}
            placeholder="Desert Bath & Remodel"
            ref={nameRef}
            value={draft.name}
          />
        </FormField>
        <FormRow className="@sm:grid-cols-[1fr_7rem]">
          <FormField error={errors.city} label="City" required>
            <Input
              autoComplete="address-level2"
              onChange={(event) => update({ city: event.target.value })}
              placeholder="Scottsdale"
              value={draft.city}
            />
          </FormField>
          <FormField error={errors.state} label="State" required>
            <Input
              autoComplete="address-level1"
              maxLength={2}
              onChange={(event) => update({ state: event.target.value.replace(/[^a-z]/gi, "").toUpperCase() })}
              placeholder="AZ"
              value={draft.state}
            />
          </FormField>
        </FormRow>
        <FormRow>
          <FormField error={errors.phone} label="Phone" optional>
            <PhoneInput near={EXAMPLE_PLACE} onChange={(phone) => update({ phone })} value={draft.phone} />
          </FormField>
          <FormField error={errors.website} label="Website" optional>
            <Input
              inputMode="url"
              onChange={(event) => update({ website: event.target.value })}
              placeholder="desertbathaz.com"
              value={draft.website}
            />
          </FormField>
        </FormRow>
      </FormSection>

      <FormSection description="Signs in first and gets the welcome email." title="Owner">
        <FormRow>
          <FormField error={errors.ownerName} label="Full name" required>
            <Input
              autoComplete="name"
              onChange={(event) => update({ ownerName: event.target.value })}
              placeholder="Elena Marsh"
              value={draft.ownerName}
            />
          </FormField>
          <FormField error={errors.ownerEmail} label="Email" required>
            <Input
              autoComplete="email"
              inputMode="email"
              onChange={(event) => update({ ownerEmail: event.target.value })}
              placeholder="elena@desertbathaz.com"
              type="email"
              value={draft.ownerEmail}
            />
          </FormField>
        </FormRow>
      </FormSection>

      <FormSection description="Tints the company's avatar and its customer-facing estimator." title="Brand colour">
        <div className="flex flex-wrap items-center gap-4">
          <CompanyAvatar company={preview} size="xl" />
          <div aria-label="Brand colour" className="flex flex-wrap gap-2" role="radiogroup">
            {BRAND_SWATCHES.map((swatch) => {
              const selected = swatch.value === draft.brandColor;
              return (
                <button
                  aria-checked={selected}
                  aria-label={swatch.name}
                  className={cn(
                    "relative flex size-8 items-center justify-center rounded-full outline-none ring-offset-2 ring-offset-background transition-[box-shadow,scale] duration-150 ease-(--ease-out-quint) hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring active:scale-95 pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5",
                    selected && "ring-2 ring-foreground/40",
                  )}
                  key={swatch.value}
                  onClick={() => update({ brandColor: swatch.value })}
                  role="radio"
                  style={{ backgroundColor: swatch.value }}
                  title={swatch.name}
                  type="button"
                >
                  {selected && <CheckIcon aria-hidden="true" className="size-4 text-white" />}
                </button>
              );
            })}
          </div>
        </div>
      </FormSection>
    </div>
  );
}
