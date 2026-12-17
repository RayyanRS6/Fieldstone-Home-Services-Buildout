import { MailIcon, PhoneCallIcon, PhoneIcon } from "lucide-react";
import type { ReactElement } from "react";
import { paths } from "@/app/paths";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { useSwitchCompany } from "@/store";
import type { Company } from "@/types";
import { PrototypeNote, PrototypeNoteLink } from "./prototype-note";

const telHref = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** Why there is nothing to run: no calculator published yet, or an account the platform has suspended. */
export type UnavailableReason = "setup" | "paused";

const COPY: Record<UnavailableReason, { title: string; description: string; noPhone: string }> = {
  setup: {
    title: "Online estimates aren't available yet",
    description:
      "We're still setting up our online price calculator. Call us and we'll price your project over the phone — it only takes a few minutes.",
    noPhone: "We're still setting up our online price calculator. Email us about your project and we'll get back to you with a price.",
  },
  paused: {
    title: "Online estimates aren't available right now",
    description: "Call us and we'll price your project over the phone — it only takes a few minutes.",
    noPhone: "Email us about your project and we'll get back to you with a price.",
  },
};

/**
 * No calculator to run. The customer can still reach the company in one tap;
 * on the public page a prototype note says why, and where to change it.
 */
export function EstimatorUnavailable({
  company,
  embedded = false,
  reason = "setup",
}: {
  company: Company;
  embedded?: boolean;
  reason?: UnavailableReason;
}): ReactElement {
  const switchCompany = useSwitchCompany();
  const copy = COPY[reason];
  // A company set up in the console may have no phone yet: then email is the way in.
  const callable = company.phone.trim().length > 0;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center">
      <EmptyState
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            {callable && (
              <Button render={<a href={telHref(company.phone)} />}>
                <PhoneIcon aria-hidden="true" />
                <span className="nums">Call {company.phone}</span>
              </Button>
            )}
            <Button render={<a href={`mailto:${company.email}`} />} variant={callable ? "outline" : "default"}>
              <MailIcon aria-hidden="true" />
              Email us
            </Button>
          </div>
        }
        compact={embedded}
        description={
          embedded ? "Add a service to this calculator to preview it here." : callable ? copy.description : copy.noPhone
        }
        icon={PhoneCallIcon}
        title={copy.title}
      />
      {!embedded && (
        <PrototypeNote>
          {reason === "paused" ? (
            <>
              {company.name} is suspended, so its estimator takes no requests until the account is reinstated.{" "}
              <PrototypeNoteLink to={paths.admin.company(company.id)}>Manage it in the platform admin</PrototypeNoteLink>
            </>
          ) : (
            <>
              {company.name} has no published price calculator yet.{" "}
              <PrototypeNoteLink onClick={() => switchCompany(company.id)} to={paths.app.calculator}>
                Review and publish one
              </PrototypeNoteLink>
            </>
          )}
        </PrototypeNote>
      )}
    </div>
  );
}
