import { ArrowRightIcon, MessagesSquareIcon } from "lucide-react";
import { type ReactElement, useId } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { TimeSelect } from "@/components/shared/date-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useCurrentCompany, useCurrentUser } from "@/store";
import { SavedIndicator } from "../shared/saved-indicator";
import { useSavedFlash } from "../shared/use-saved-flash";
import { TabBody, TabHeader } from "../shared/tab-header";
import { ALERT_EVENTS, type AlertChannel, CHANNELS, useCompanyPrefs, useNotificationPrefs } from "./notification-prefs";

const GRID = "sm:grid sm:grid-cols-[minmax(0,1fr)_repeat(3,4.5rem)] sm:items-center sm:gap-x-2";

function AlertsCard({ companyId }: { companyId: string }): ReactElement {
  const user = useCurrentUser();
  const prefs = useCompanyPrefs(companyId);
  const setAlert = useNotificationPrefs((state) => state.setAlert);
  const { saved, markSaved } = useSavedFlash();

  const toggle = (event: (typeof ALERT_EVENTS)[number]["id"], channel: AlertChannel, enabled: boolean): void => {
    setAlert(companyId, event, channel, enabled);
    markSaved();
  };

  return (
    <SectionCard
      action={<SavedIndicator corner saved={saved} />}
      description={
        <>
          Sent to you, {user.name}: in the bell, to <span className="whitespace-nowrap">{user.email}</span> and by text
          to <span className="whitespace-nowrap">{user.phone}</span>.
        </>
      }
      flush
      title="Alerts"
    >
      <div aria-hidden="true" className={cn(GRID, "hidden border-b px-4 py-2.5 text-muted-foreground text-xs sm:px-5")}>
        <span>Event</span>
        {CHANNELS.map((channel) => (
          <span className="text-center" key={channel.id}>
            {channel.label}
          </span>
        ))}
      </div>
      <ul className="divide-y">
        {ALERT_EVENTS.map((event) => (
          <li className={cn(GRID, "flex flex-col gap-3 px-4 py-3.5 sm:px-5 sm:py-3")} data-testid="alert-row" key={event.id}>
            <div className="min-w-0">
              <div className="font-medium text-sm leading-5">{event.label}</div>
              <div className="text-pretty text-muted-foreground text-xs">{event.hint}</div>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 sm:contents">
              {CHANNELS.map((channel) => (
                <label className="flex items-center gap-2 sm:justify-center" key={channel.id}>
                  <Switch
                    aria-label={`${event.label}: ${channel.label}`}
                    checked={prefs.alerts[event.id][channel.id]}
                    onCheckedChange={(enabled) => toggle(event.id, channel.id, enabled)}
                  />
                  <span className="text-muted-foreground text-xs sm:hidden">{channel.label}</span>
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function DigestCard({ companyId }: { companyId: string }): ReactElement {
  const user = useCurrentUser();
  const { digest } = useCompanyPrefs(companyId);
  const setDigest = useNotificationPrefs((state) => state.setDigest);
  const { saved, markSaved } = useSavedFlash();
  const switchId = useId();

  return (
    <SectionCard action={<SavedIndicator corner saved={saved} />} title="Daily digest">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex min-w-0 items-start gap-3" htmlFor={switchId}>
          <Switch
            checked={digest.enabled}
            className="mt-0.5"
            id={switchId}
            onCheckedChange={(enabled) => {
              setDigest(companyId, { enabled });
              markSaved();
            }}
          />
          <span className="min-w-0">
            <span className="block font-medium text-sm">Email me a morning summary</span>
            <span className="block text-pretty text-muted-foreground text-xs">
              Yesterday’s leads, visits, jobs and revenue, and what is on today’s schedule — sent to {user.email}.
            </span>
          </span>
        </label>
        <div className={cn("flex shrink-0 items-center gap-2 transition-opacity", !digest.enabled && "pointer-events-none opacity-56")}>
          <span className="text-muted-foreground text-sm">at</span>
          <TimeSelect
            aria-label="Digest time"
            className="w-32"
            from={5}
            onChange={(time) => {
              setDigest(companyId, { time });
              markSaved();
            }}
            to={10}
            value={digest.time}
          />
        </div>
      </div>
    </SectionCard>
  );
}

export default function NotificationsTab(): ReactElement {
  const company = useCurrentCompany();
  return (
    <TabBody>
      <TabHeader
        description="Choose how you hear about what happens in the business. These alerts are for you; messages to customers are handled in GoHighLevel."
        title="Notifications"
      />
      <AlertsCard companyId={company.id} />
      <DigestCard companyId={company.id} />
      <div className="flex min-w-0 flex-col gap-3 rounded-2xl border border-dashed p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <MessagesSquareIcon aria-hidden="true" className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="font-medium text-sm">Customer messages run in GoHighLevel</div>
          <p className="text-pretty text-muted-foreground text-xs">
            Appointment reminders, on-my-way texts, estimate follow-ups and review requests are sent by your GoHighLevel
            workflows, so customers hear from one number.
          </p>
        </div>
        <Button className="shrink-0 self-start sm:self-center" render={<Link to={paths.app.automations} />} size="sm" variant="outline">
          Manage automations
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </div>
    </TabBody>
  );
}
