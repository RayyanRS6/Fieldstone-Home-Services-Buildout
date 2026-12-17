import { KeyRoundIcon } from "lucide-react";
import type { ReactElement } from "react";
import { FormField, FormRow } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GHL_SCOPES } from "@/data/companies";
import { useSheetForm } from "@/features/field/today/use-sheet-form";
import { notify } from "@/lib/notify";
import { usePlatformStore } from "@/store";
import type { Company } from "@/types";
import { possessive } from "../metrics";
import { ghlFailure, sampleCredentials } from "../wizard/draft";

interface SheetProps {
  company: Company;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Location name and ID, pipeline and calendar of the sub-account. */
export function EditConnectionSheet({ company, open, onOpenChange }: SheetProps): ReactElement {
  const { draft, update, errors, setErrors } = useSheetForm(open, () => ({
    locationName: company.ghl.locationName,
    locationId: company.ghl.locationId,
    pipelineName: company.ghl.pipelineName,
    calendarName: company.ghl.calendarName,
  }));

  const submit = (): boolean => {
    const next: typeof errors = {};
    if (!draft.locationName.trim()) next.locationName = "Enter the location's name";
    if (draft.locationId.trim() && !/^[A-Za-z0-9]{16,24}$/.test(draft.locationId.trim())) {
      next.locationId = "Location IDs are 16–24 letters and digits";
    }
    if (!draft.pipelineName.trim()) next.pipelineName = "Enter the pipeline to sync leads into";
    if (!draft.calendarName.trim()) next.calendarName = "Enter the calendar to sync visits into";
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return false;
    }
    usePlatformStore.getState().updateGhl(company.id, {
      locationName: draft.locationName.trim(),
      locationId: draft.locationId.trim(),
      pipelineName: draft.pipelineName.trim(),
      calendarName: draft.calendarName.trim(),
    });
    notify.success("Connection details saved", `${possessive(company.name)} leads sync into “${draft.pipelineName.trim()}”.`);
    return true;
  };

  return (
    <FormSheet
      description="Where this company's leads and visits land in GoHighLevel."
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      size="md"
      title="Edit GoHighLevel connection"
    >
      <FormField error={errors.locationName} label="Location name">
        <Input onChange={(event) => update({ locationName: event.target.value })} value={draft.locationName} />
      </FormField>
      <FormField error={errors.locationId} hint="GoHighLevel › Settings › Business profile" label="Location ID">
        <Input
          className="font-mono"
          onChange={(event) => update({ locationId: event.target.value.trim() })}
          spellCheck={false}
          value={draft.locationId}
        />
      </FormField>
      <FormRow>
        <FormField error={errors.pipelineName} label="Pipeline">
          <Input onChange={(event) => update({ pipelineName: event.target.value })} value={draft.pipelineName} />
        </FormField>
        <FormField error={errors.calendarName} label="Calendar">
          <Input onChange={(event) => update({ calendarName: event.target.value })} value={draft.calendarName} />
        </FormField>
      </FormRow>
    </FormSheet>
  );
}

/** First connection of a pending company: location ID and token, checked before saving. */
export function ConnectSheet({ company, open, onOpenChange }: SheetProps): ReactElement {
  const { draft, update, errors, setErrors } = useSheetForm(open, () => ({
    locationId: company.ghl.locationId,
    token: "",
  }));

  const submit = async (): Promise<boolean> => {
    const next: typeof errors = {};
    if (!draft.locationId.trim()) next.locationId = "Paste the sub-account's location ID";
    if (!draft.token.trim()) next.token = "Paste a private integration token";
    if (Object.keys(next).length > 0) {
      setErrors(next);
      return false;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 900));
    const failure = ghlFailure(draft);
    if (failure) {
      setErrors(failure.at === 0 ? { token: failure.error } : { locationId: failure.error });
      return false;
    }
    const now = new Date().toISOString();
    usePlatformStore.getState().updateGhl(company.id, {
      status: "connected",
      locationId: draft.locationId.trim(),
      tokenLast4: draft.token.trim().slice(-4),
      scopes: [...GHL_SCOPES],
      connectedAt: now,
      lastSyncAt: now,
      webhooks: "healthy",
      errors24h: 0,
      avgLatencyMs: 228,
    });
    notify.success("GoHighLevel connected", `${company.name} is syncing contacts, opportunities and appointments.`);
    return true;
  };

  return (
    <FormSheet
      description="The token needs the contacts, opportunities, calendars and conversations scopes."
      footerStart={
        // The same demo shortcut as the new-company wizard; a location ID already on file is kept.
        <Button
          onClick={() => {
            const sample = sampleCredentials();
            update({ token: sample.token, locationId: draft.locationId || sample.locationId });
          }}
          variant="ghost"
        >
          <KeyRoundIcon aria-hidden="true" />
          Use a test sub-account
        </Button>
      }
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      size="md"
      submitLabel="Connect"
      title="Connect GoHighLevel"
    >
      <FormField error={errors.locationId} hint="GoHighLevel › Settings › Business profile" label="Location ID">
        <Input
          className="font-mono"
          onChange={(event) => update({ locationId: event.target.value.trim() })}
          placeholder="Qm7XvR2kLp9TzW4sNc8B"
          spellCheck={false}
          value={draft.locationId}
        />
      </FormField>
      <FormField error={errors.token} hint="Starts with “pit-”. Only the last 4 characters are kept on screen." label="Private integration token">
        <Input
          autoComplete="off"
          className="font-mono"
          onChange={(event) => update({ token: event.target.value.trim() })}
          placeholder="pit-…"
          spellCheck={false}
          type="password"
          value={draft.token}
        />
      </FormField>
    </FormSheet>
  );
}
