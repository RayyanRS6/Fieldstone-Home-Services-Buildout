import { TriangleAlertIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Switch } from "@/components/ui/switch";
import { notify } from "@/lib/notify";
import { SettingsCard, SwitchRow } from "./settings-card";

/** Platform-wide switches that affect every tenant at once. Maintenance mode is decorative here. */
export function DangerZone(): ReactElement {
  const [maintenance, setMaintenance] = useState(false);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <SettingsCard description="Changes here reach every company at once" testId="settings-danger" title="Danger zone">
        <SwitchRow
          control={
            <Switch
              checked={maintenance}
              id="maintenance-mode"
              onCheckedChange={(checked) => {
                if (checked) {
                  setConfirming(true);
                  return;
                }
                setMaintenance(false);
                notify.success("Maintenance mode is off", "Every workspace is back to normal.");
              }}
            />
          }
          description="Workspaces, technician apps and public estimators show a maintenance notice and stop taking changes."
          id="maintenance-mode"
          title="Maintenance mode"
        />
        {maintenance && (
          <p className="flex items-start gap-2.5 rounded-xl bg-warning/8 px-3 py-2.5 text-sm text-warning-foreground dark:bg-warning/16">
            <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            The platform is in maintenance mode. GoHighLevel webhooks are held and will be replayed when it is turned off.
          </p>
        )}
      </SettingsCard>
      <ConfirmDialog
        confirmLabel="Turn on"
        description="Every company’s workspace, technician app and public estimator show a maintenance notice and stop saving changes until you turn it off. Incoming GoHighLevel webhooks are held and replayed afterwards."
        destructive
        onConfirm={() => {
          setMaintenance(true);
          notify.warning("Maintenance mode is on", "Companies see a maintenance notice until you turn it off.");
        }}
        onOpenChange={setConfirming}
        open={confirming}
        title="Turn on maintenance mode?"
      />
    </>
  );
}
