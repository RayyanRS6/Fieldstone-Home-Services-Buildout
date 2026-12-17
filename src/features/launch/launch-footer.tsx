import type { ReactElement } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { BRAND } from "@/config/brand";
import { cn } from "@/lib/utils";
import { LAUNCH_CONTAINER } from "./section-heading";

const IS_APPLE = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Brand line, the sample-data disclaimer and the one shortcut worth knowing. */
export function LaunchFooter(): ReactElement {
  return (
    <footer className="border-t bg-canvas pb-safe">
      <div
        className={cn(
          LAUNCH_CONTAINER,
          "flex flex-col gap-4 py-8 text-muted-foreground text-xs md:flex-row md:items-center md:justify-between",
        )}
      >
        <p className="flex items-center gap-2.5">
          <BrandMark className="size-5" />
          <span>
            <span className="font-medium text-foreground">{BRAND.name}</span> — {BRAND.tagline}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <span>Frontend prototype — all data is sample data</span>
          <span className="hidden items-center gap-1.5 md:flex">
            Press
            <KbdGroup>
              <Kbd>{IS_APPLE ? "⌘" : "Ctrl"}</Kbd>
              <Kbd>K</Kbd>
            </KbdGroup>
            inside the app to search
          </span>
        </div>
      </div>
    </footer>
  );
}
