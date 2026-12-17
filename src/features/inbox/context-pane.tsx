import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Customer } from "@/types";
import { ContextPanel } from "./context-panel";

const PANE_WIDTH = 320;

export interface ContextPaneProps {
  customer: Customer | undefined;
  open: boolean;
  onNewLead: () => void;
}

/** The customer column beside the thread. Slides open and shut; its content keeps its width meanwhile. */
export function ContextPane({ customer, open, onNewLead }: ContextPaneProps): ReactElement {
  const reduceMotion = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && customer && (
        <motion.aside
          animate={{ width: PANE_WIDTH, opacity: 1 }}
          aria-label="Customer details"
          className="flex shrink-0 overflow-hidden border-s"
          exit={{ width: 0, opacity: 0 }}
          initial={{ width: 0, opacity: 0 }}
          key="context"
          transition={{ duration: reduceMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="flex h-full w-80 shrink-0 flex-col">
            <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b px-4">
              <h2 className="font-semibold text-sm">Customer</h2>
              <Link
                className="rounded-sm text-muted-foreground text-xs outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                to={paths.app.customer(customer.id)}
              >
                Open profile
              </Link>
            </div>
            <ScrollArea className="min-h-0 flex-1" scrollFade>
              <ContextPanel customer={customer} onNewLead={onNewLead} />
            </ScrollArea>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

export interface ContextSheetProps {
  customer: Customer | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNewLead: () => void;
}

/** The same details in a side sheet (bottom drawer on phones) when there is no room for a column. */
export function ContextSheet({ customer, open, onOpenChange, onNewLead }: ContextSheetProps): ReactElement {
  return (
    <ResponsiveSheet
      className="px-0 pb-0"
      footer={
        customer && (
          <Button render={<Link to={paths.app.customer(customer.id)} />} variant="outline">
            Open full profile
          </Button>
        )
      }
      onOpenChange={onOpenChange}
      open={open && Boolean(customer)}
      size="sm"
      title="Customer details"
    >
      {customer && <ContextPanel customer={customer} gutter="sheet" onNewLead={onNewLead} />}
    </ResponsiveSheet>
  );
}
