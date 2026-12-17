/**
 * "On this page" — a slim strip of the tab's sections that sticks under the
 * top bar on wide screens (the Settings nav already holds the left column, so
 * the strip runs across the top instead of taking a third column).
 */
import { MotionConfig, motion } from "motion/react";
import type { ReactElement } from "react";
import { ToneBadge } from "@/components/shared/status-badge";
import { cn } from "@/lib/utils";
import { SECTIONS, type SectionId } from "./constants";

export interface SectionBadge {
  value: number;
  tone: "warning" | "error" | "neutral";
}

export interface SectionNavProps {
  active: string;
  onJump: (id: SectionId) => void;
  /** Counts worth seeing from anywhere on the page: open conflicts, failed events. */
  badges: Partial<Record<SectionId, SectionBadge>>;
  className?: string;
}

const EASE_OUT_QUINT = [0.22, 1, 0.36, 1] as const;

export function SectionNav({ active, onJump, badges, className }: SectionNavProps): ReactElement {
  return (
    <nav
      aria-label="On this page"
      className={cn(
        "sticky top-(--ghl-sticky-top) z-10 -mx-2 bg-background/92 px-2 backdrop-blur-md supports-[backdrop-filter]:bg-background/80",
        className,
      )}
      data-testid="ghl-section-nav"
    >
      <MotionConfig reducedMotion="user">
        <ul className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b">
          {SECTIONS.map((section) => {
            const current = active === section.id;
            const badge = badges[section.id];
            return (
              <li className="relative shrink-0" key={section.id}>
                <a
                  aria-current={current ? "location" : undefined}
                  className={cn(
                    "flex h-10 items-center gap-1.5 rounded-md px-2.5 text-[13px] outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    current ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                  href={`#${section.id}`}
                  onClick={(event) => {
                    event.preventDefault();
                    onJump(section.id);
                  }}
                >
                  {section.label}
                  {badge && badge.value > 0 && (
                    <ToneBadge size="sm" tone={badge.tone}>
                      <span className="nums">{badge.value}</span>
                    </ToneBadge>
                  )}
                </a>
                {current && (
                  <motion.span
                    aria-hidden="true"
                    className="absolute inset-x-2.5 -bottom-px h-0.5 rounded-full bg-brand"
                    layoutId="ghl-section-indicator"
                    transition={{ duration: 0.22, ease: EASE_OUT_QUINT }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </MotionConfig>
    </nav>
  );
}
