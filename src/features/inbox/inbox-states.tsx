import { ArrowLeftRightIcon, CheckIcon, MessageSquareOffIcon, MessagesSquareIcon, SquarePenIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { GhlChip } from "@/components/shared/ghl";
import { Button } from "@/components/ui/button";
import { useCurrentCompany } from "@/store";

const PROMISES = [
  "Two-way texts and email from your GoHighLevel number",
  "Workflow messages appear right in each thread",
  "Missed calls and voicemails land as messages",
] as const;

/**
 * GoHighLevel was never connected (onboarding companies and every company
 * created in the admin console): there is no inbox to show yet, so explain
 * where conversations come from and how to switch them on.
 */
export function GhlPendingState(): ReactElement {
  const company = useCurrentCompany();
  return (
    <div className="flex size-full items-center justify-center overflow-y-auto p-6" data-testid="inbox-ghl-pending">
      <div className="flex w-full max-w-md flex-col items-center text-center">
        <ThreadSketch />
        <h1 className="mt-8 text-balance font-semibold text-lg tracking-tight">Connect GoHighLevel to open your inbox</h1>
        <p className="mt-2 text-pretty text-muted-foreground text-sm">
          Customer texts, emails and calls reach {company.name} through GoHighLevel conversations. Once the sub-account
          is connected, every thread shows up here.
        </p>
        <ul className="mt-5 flex flex-col gap-2 text-start text-sm">
          {PROMISES.map((line) => (
            <li className="flex items-start gap-2" key={line}>
              <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
              {line}
            </li>
          ))}
        </ul>
        <Button className="mt-7" render={<Link to={paths.app.settingsTab("integrations")} />}>
          <ArrowLeftRightIcon aria-hidden="true" />
          Connect GoHighLevel
        </Button>
      </div>
    </div>
  );
}

/** A quiet sketch of a thread: what the inbox will look like once it is fed. */
function ThreadSketch(): ReactElement {
  return (
    <div
      aria-hidden="true"
      className="relative flex w-64 flex-col gap-2 rounded-2xl border bg-background p-4 shadow-xs/5 dark:bg-input/32"
    >
      <GhlChip className="absolute -top-2.5 end-4 bg-card" />
      <span className="h-7 w-36 rounded-2xl rounded-ss-md bg-foreground/5" />
      <span className="h-7 w-28 self-end rounded-2xl rounded-se-md bg-foreground/12" />
      <span className="h-10 w-44 rounded-2xl rounded-ss-md bg-foreground/5" />
      <span className="flex items-center gap-1 self-start rounded-2xl rounded-es-md bg-muted/72 px-3 py-2.5">
        <span className="size-1.5 rounded-full bg-muted-foreground/60" />
        <span className="size-1.5 rounded-full bg-muted-foreground/40" />
        <span className="size-1.5 rounded-full bg-muted-foreground/25" />
      </span>
    </div>
  );
}

/** Connected, but nobody has written yet: the thread side invites the first message. */
export function NoThreadState({ onCompose }: { onCompose: () => void }): ReactElement {
  return (
    <EmptyState
      action={
        <Button onClick={onCompose} size="sm" variant="outline">
          <SquarePenIcon aria-hidden="true" />
          New conversation
        </Button>
      }
      className="my-auto"
      description="Text or email any customer from your GoHighLevel number. Their replies land right here."
      icon={MessagesSquareIcon}
      title="Start a conversation"
    />
  );
}

export function ThreadNotFound(): ReactElement {
  return (
    <EmptyState
      action={
        <Button render={<Link to={paths.app.inbox} />} size="sm" variant="outline">
          Back to inbox
        </Button>
      }
      className="my-auto"
      description="It may have been merged in GoHighLevel, or the link is out of date."
      icon={MessageSquareOffIcon}
      title="Conversation not found"
    />
  );
}
