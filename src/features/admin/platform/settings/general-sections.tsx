import type { ReactElement } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { QuantityInput } from "@/components/shared/inputs";
import { ModuleIcon } from "@/components/shared/module-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { BRAND } from "@/config/brand";
import { LIVE_MODULES } from "@/data/modules";
import { PLANS } from "@/data/plans";
import type { ModuleId, PlanId } from "@/types";
import { SettingsCard, SwitchRow } from "./settings-card";
import { useSettingsDraft } from "./use-settings-draft";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function BrandingSection(): ReactElement {
  const draft = useSettingsDraft<{ supportEmail: string; whiteLabel: boolean }>({
    supportEmail: BRAND.supportEmail,
    whiteLabel: true,
  });
  const emailError = EMAIL.test(draft.value.supportEmail.trim()) ? undefined : "Enter an email address";

  return (
    <SettingsCard
      canSave={!emailError}
      description="How the platform presents itself to companies and their customers"
      draft={draft}
      testId="settings-branding"
      title="Branding"
    >
      <FormRow>
        <FormField
          hint="Changes ship with a release, so the apps, emails and install prompts always agree"
          htmlFor="platform-name"
          label="Platform name"
        >
          <Input disabled id="platform-name" readOnly value={BRAND.name} />
        </FormField>
        <FormField error={emailError} htmlFor="support-email" label="Support email">
          <Input
            id="support-email"
            onChange={(event) => draft.set("supportEmail", event.target.value)}
            type="email"
            value={draft.value.supportEmail}
          />
        </FormField>
      </FormRow>
      <SwitchRow
        control={
          <Switch
            checked={draft.value.whiteLabel}
            id="white-label"
            onCheckedChange={(checked) => draft.set("whiteLabel", checked)}
          />
        }
        description="Companies on Scale and Enterprise show their own logo and colours on the estimator, proposals and customer emails."
        id="white-label"
        title="White-label per company"
      />
    </SettingsCard>
  );
}

const PLAN_ITEMS = PLANS.map((plan) => ({ value: plan.id, label: plan.name }));

export function OnboardingSection(): ReactElement {
  const draft = useSettingsDraft<{ trialDays: number; plan: PlanId; modules: ModuleId[] }>({
    trialDays: 14,
    plan: "growth",
    modules: [],
  });
  const toggleModule = (moduleId: ModuleId, on: boolean): void =>
    draft.set(
      "modules",
      on ? LIVE_MODULES.map((mod) => mod.id).filter((id) => id === moduleId || draft.value.modules.includes(id)) : draft.value.modules.filter((id) => id !== moduleId),
    );

  return (
    <SettingsCard
      description="Where a company created in the console starts. Its workspace begins empty either way."
      draft={draft}
      testId="settings-onboarding"
      title="Onboarding defaults"
    >
      <FormRow>
        <FormField hint="Seats and industries follow the plan during the trial" label="Trial length">
          <QuantityInput
            max={60}
            min={7}
            onChange={(value) => draft.set("trialDays", value)}
            unit="days"
            value={draft.value.trialDays}
          />
        </FormField>
        <FormField htmlFor="default-plan" label="Default plan">
          <Select
            items={PLAN_ITEMS}
            onValueChange={(value) => {
              if (value) draft.set("plan", value);
            }}
            value={draft.value.plan}
          >
            <SelectTrigger id="default-plan">
              <SelectValue />
            </SelectTrigger>
            <SelectPopup>
              {PLAN_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </FormField>
      </FormRow>
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 font-medium text-sm">Default industries</legend>
        <p className="-mt-1.5 mb-1 text-muted-foreground text-xs">
          Pre-selected in the new company wizard. Leave all clear to choose every time.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {LIVE_MODULES.map((mod) => {
            const id = `default-module-${mod.id}`;
            return (
              <label
                className="flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors hover:bg-accent/48 has-data-checked:border-foreground/24 has-data-checked:bg-accent/48"
                htmlFor={id}
                key={mod.id}
              >
                <Checkbox
                  checked={draft.value.modules.includes(mod.id)}
                  id={id}
                  onCheckedChange={(checked) => toggleModule(mod.id, checked)}
                />
                <ModuleIcon moduleId={mod.id} size="sm" />
                <span className="font-medium">{mod.name}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </SettingsCard>
  );
}

const TIMEOUTS = [
  { value: "30", label: "30 minutes" },
  { value: "60", label: "1 hour" },
  { value: "240", label: "4 hours" },
  { value: "480", label: "8 hours" },
  { value: "1440", label: "24 hours" },
];

export function SecuritySection(): ReactElement {
  const draft = useSettingsDraft({
    requireTwoFactor: true,
    sessionTimeout: "240",
    allowList: "203.0.113.0/24\n198.51.100.17",
  });

  return (
    <SettingsCard
      description="Who can reach the platform console, and for how long"
      draft={draft}
      testId="settings-security"
      title="Security"
    >
      <SwitchRow
        control={
          <Switch
            checked={draft.value.requireTwoFactor}
            id="require-2fa"
            onCheckedChange={(checked) => draft.set("requireTwoFactor", checked)}
          />
        }
        description="Platform staff confirm every sign-in with an authenticator app or security key."
        id="require-2fa"
        title="Require two-factor authentication"
      />
      <FormRow>
        <FormField hint="Staff are signed out after this long without activity" htmlFor="session-timeout" label="Session timeout">
          <Select
            items={TIMEOUTS}
            onValueChange={(value) => {
              if (value) draft.set("sessionTimeout", value);
            }}
            value={draft.value.sessionTimeout}
          >
            <SelectTrigger id="session-timeout">
              <SelectValue />
            </SelectTrigger>
            <SelectPopup>
              {TIMEOUTS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        </FormField>
      </FormRow>
      <FormField
        hint="One IP address or CIDR range per line. Leave it empty to allow any network."
        htmlFor="ip-allow-list"
        label="IP allow-list"
      >
        <Textarea
          className="font-mono"
          id="ip-allow-list"
          onChange={(event) => draft.set("allowList", event.target.value)}
          rows={3}
          spellCheck={false}
          value={draft.value.allowList}
        />
      </FormField>
    </SettingsCard>
  );
}
