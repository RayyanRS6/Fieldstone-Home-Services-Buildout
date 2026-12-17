import { ShareIcon, XIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/config/brand";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { cn } from "@/lib/utils";

const DISMISSED_KEY = "fieldstone.install-banner-dismissed";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberDismissed(): void {
  try {
    localStorage.setItem(DISMISSED_KEY, "1");
  } catch {
    /* storage unavailable: it comes back next visit */
  }
}

/**
 * "Install Fieldstone" — a compact, dismissible card for phones running the
 * technician app in the browser. Uses the browser's install prompt where there
 * is one (Chrome, Edge, Samsung Internet); on iPhone it explains Share → Add to
 * Home Screen. Renders nothing once installed, dismissed, or when the browser
 * offers no way to install.
 *
 * @example
 * {isPhone && <InstallBanner className="mx-3 mb-2" />}
 */
export function InstallBanner({ className }: { className?: string }): ReactElement | null {
  const { canInstall, install, isStandalone, isIos } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(readDismissed);

  if (isStandalone || dismissed || !(canInstall || isIos)) return null;

  const dismiss = (): void => {
    rememberDismissed();
    setDismissed(true);
  };

  return (
    <section
      aria-label={`Install ${BRAND.name}`}
      className={cn("flex animate-enter items-center gap-3 rounded-2xl border bg-card p-3 shadow-lg/5", className)}
    >
      <BrandMark className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-sm">Install {BRAND.name}</p>
        {canInstall ? (
          <p className="text-muted-foreground text-xs">Open your day in one tap, even with a weak signal.</p>
        ) : (
          <p className="text-muted-foreground text-xs">
            Tap <ShareIcon aria-label="Share" className="inline size-3.5 align-[-2px]" role="img" /> then{" "}
            <span className="font-medium text-foreground">Add to Home Screen</span>.
          </p>
        )}
      </div>
      {canInstall && (
        <Button
          onClick={async () => {
            if ((await install()) === "accepted") dismiss();
          }}
          size="sm"
        >
          Install
        </Button>
      )}
      <button
        aria-label="Dismiss"
        className="-my-1 -me-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:bg-accent"
        onClick={dismiss}
        type="button"
      >
        <XIcon className="size-4" />
      </button>
    </section>
  );
}
