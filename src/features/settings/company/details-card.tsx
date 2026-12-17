import { type ReactElement, useMemo } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { useSelectPopupPlacement } from "@/components/shared/inputs";
import { SectionCard } from "@/components/shared/section-card";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { initials } from "@/lib/format";
import { usePlatformStore } from "@/store";
import type { Company } from "@/types";
import { SavedIndicator } from "../shared/saved-indicator";
import { useSavedFlash } from "../shared/use-saved-flash";
import { PhoneSetting, TextSetting } from "./text-setting";
import { US_TIME_ZONES } from "./time-zones";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEBSITE = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i;

const required =
  (message: string) =>
  (value: string): string | undefined =>
    value ? undefined : message;

/** "summithomeatx.com/" → "https://summithomeatx.com" — kept as a full address like the seeded ones. */
function normalizeWebsite(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function DetailsCard({ company }: { company: Company }): ReactElement {
  const updateCompany = usePlatformStore((s) => s.updateCompany);
  const { saved, markSaved } = useSavedFlash();
  const placement = useSelectPopupPlacement();

  const save = (patch: Parameters<typeof updateCompany>[1]): void => {
    updateCompany(company.id, patch);
    markSaved();
  };

  const zones = useMemo(() => {
    const known = US_TIME_ZONES.some((zone) => zone.value === company.timezone);
    return known ? US_TIME_ZONES : [...US_TIME_ZONES, { value: company.timezone, label: company.timezone }];
  }, [company.timezone]);
  const zoneItems = useMemo(() => Object.fromEntries(zones.map((zone) => [zone.value, zone.label])), [zones]);

  return (
    <SectionCard
      action={<SavedIndicator corner saved={saved} />}
      description="Printed on estimates and invoices, and used when GoHighLevel texts and emails your customers."
      title="Company details"
    >
      <div className="flex flex-col gap-5">
        <FormRow>
          <TextSetting
            autoComplete="organization"
            label="Company name"
            onCommit={(name) => save({ name, initials: initials(name) })}
            validate={required("Enter your company name")}
            value={company.name}
          />
          <TextSetting
            label="Tagline"
            onCommit={(tagline) => save({ tagline })}
            optional
            placeholder="Heating, cooling and plumbing in Austin"
            value={company.tagline}
          />
          <PhoneSetting label="Main phone" onCommit={(phone) => save({ phone })} value={company.phone} />
          <TextSetting
            autoComplete="email"
            label="Office email"
            onCommit={(email) => save({ email })}
            type="email"
            validate={(value) => (EMAIL.test(value) ? undefined : "Enter an email like office@example.com")}
            value={company.email}
          />
          <TextSetting
            autoComplete="url"
            label="Website"
            normalize={normalizeWebsite}
            onCommit={(website) => save({ website })}
            optional
            placeholder="https://example.com"
            type="url"
            validate={(value) => (!value || WEBSITE.test(value) ? undefined : "Enter a web address like example.com")}
            value={company.website}
          />
          <FormField hint="Schedules, reminders and reports follow this time zone." label="Time zone">
            <Select
              items={zoneItems}
              onValueChange={(next: string | null) => {
                if (next && next !== company.timezone) save({ timezone: next });
              }}
              value={company.timezone}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup {...placement}>
                {zones.map((zone) => (
                  <SelectItem key={zone.value} value={zone.value}>
                    {zone.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </FormField>
          <TextSetting
            autoComplete="address-level2"
            label="City"
            onCommit={(city) => save({ city })}
            validate={required("Enter the city you work from")}
            value={company.city}
          />
          <TextSetting
            autoComplete="address-level1"
            inputClassName="uppercase"
            label="State"
            maxLength={2}
            normalize={(value) => value.trim().toUpperCase()}
            onCommit={(state) => save({ state })}
            placeholder="TX"
            validate={(value) => (/^[A-Z]{2}$/.test(value) ? undefined : "Use the two-letter code, like TX")}
            value={company.state}
          />
        </FormRow>
      </div>
    </SectionCard>
  );
}
