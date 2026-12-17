import { PauseCircleIcon, PlugZapIcon, UnplugIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConnectWizard } from "@/features/settings/integrations/connect-wizard";
import { dateTime, plural, shortDate } from "@/lib/format";
import type { Connection } from "./use-automations";

/**
 * Workflows live in GoHighLevel, so without a connection nothing runs. Says so
 * plainly — before the first connection, or since the connection dropped. A
 * first connection runs the wizard right here; a reconnect goes to the
 * integration settings, where the changes queued meanwhile wait to be sent.
 * A suspended workspace is paused, not broken: a neutral note with no action
 * (the shell's banner above already links to the admin's Reactivate).
 */
export function ConnectionBanner({ connection, enabled }: { connection: Connection; enabled: number }): ReactElement {
  const [wizardOpen, setWizardOpen] = useState(false);
  const lost = connection.status === "disconnected";

  return (
    <>
      {connection.paused ? (
        <Alert data-testid="automations-connection-banner" variant="default">
          <PauseCircleIcon aria-hidden="true" />
          <AlertTitle className="text-pretty">Workflows are paused while the workspace is suspended</AlertTitle>
          <AlertDescription className="text-pretty">
            {connection.lostAt
              ? `Nothing has gone out to customers since ${dateTime(connection.lostAt)}: no confirmations, reminders or review requests. The team keeps working; changes queue until it’s reactivated.`
              : "Nothing goes out to customers while the workspace is suspended. The team keeps working; changes queue until it’s reactivated."}
          </AlertDescription>
        </Alert>
      ) : !connection.live && (
        <Alert data-testid="automations-connection-banner" variant={lost ? "error" : "info"}>
          {lost ? <UnplugIcon aria-hidden="true" /> : <PlugZapIcon aria-hidden="true" />}
          <AlertTitle className="text-pretty">
            {lost
              ? `Workflows stopped when GoHighLevel disconnected${connection.lostAt ? ` on ${shortDate(connection.lostAt)}` : ""}`
              : "Workflows won’t run until GoHighLevel is connected"}
          </AlertTitle>
          <AlertDescription className="text-pretty">
            {lost
              ? `Nothing has gone out since ${connection.lostAt ? dateTime(connection.lostAt) : "the connection dropped"}: no confirmations, reminders or review requests. Reconnect and the next lead, booking or job triggers them again.`
              : enabled > 0
                ? `${plural(enabled, "workflow is", "workflows are")} switched on and ready. Connect your GoHighLevel location and they start with the next lead, booking or job.`
                : "Switch on the workflows you want, then connect your GoHighLevel location so they can run."}
          </AlertDescription>
          <AlertAction>
            {lost ? (
              <Button render={<Link to={paths.app.settingsIntegrations("connection")} />} size="sm">
                Reconnect GoHighLevel
              </Button>
            ) : (
              <Button data-testid="automations-connect" onClick={() => setWizardOpen(true)} size="sm">
                Connect GoHighLevel
              </Button>
            )}
          </AlertAction>
        </Alert>
      )}
      {/* Outside the banner: it stays mounted (and animates out) after the connection goes live and the banner goes. */}
      <ConnectWizard onOpenChange={setWizardOpen} open={wizardOpen} />
    </>
  );
}
