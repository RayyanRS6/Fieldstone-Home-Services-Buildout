import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/shared/empty-state";
import { FieldScreen } from "@/components/shell/field-screen";
import { Button } from "@/components/ui/button";

export interface RecordNotFoundProps {
  /** App bar title, e.g. "Job". */
  title: string;
  icon: LucideIcon;
  heading: string;
  description: string;
  /** Where the way out leads, and what it says. */
  to: string;
  actionLabel: string;
}

/**
 * A technician screen for a link that no longer resolves — a removed record,
 * or one from another company's workspace.
 *
 * @example
 * <RecordNotFound title="Job" icon={HammerIcon} heading="This job isn't available" … to={paths.field.root} actionLabel="Back to today" />
 */
export function RecordNotFound({ title, icon, heading, description, to, actionLabel }: RecordNotFoundProps): ReactElement {
  return (
    <FieldScreen back title={title}>
      <EmptyState
        action={
          <Button className="h-11 px-5 text-base sm:h-11 sm:text-base" render={<Link to={to} />} variant="outline">
            {actionLabel}
          </Button>
        }
        className="mt-10"
        description={description}
        icon={icon}
        title={heading}
      />
    </FieldScreen>
  );
}
