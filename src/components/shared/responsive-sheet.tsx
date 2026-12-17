import { type ReactElement, type ReactNode, useRef } from "react";
import { usePhoneFramePortal } from "@/components/shared/phone-frame";
import {
  Drawer,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

export type ResponsiveSheetSize = "sm" | "md" | "lg" | "xl";

/** Width of the side sheet. On phones the drawer is always full width. */
const SHEET_WIDTH: Record<ResponsiveSheetSize, string> = {
  sm: "max-w-sm",
  md: "max-w-[30rem]",
  lg: "max-w-[40rem]",
  xl: "max-w-[56rem]",
};

const TITLE = "font-semibold text-lg leading-6 tracking-tight";
const DESCRIPTION = "text-pretty text-muted-foreground text-sm leading-5";

/**
 * Where focus goes on open: an explicit `data-autofocus` target, else the
 * first text field. Checkboxes, radios and the hidden inputs Base UI renders
 * behind its selects and switches are skipped — focusing those helps nobody.
 */
const FOCUS_TARGET =
  "[data-autofocus], input:not([type='hidden'], [type='checkbox'], [type='radio'], [aria-hidden='true'], [tabindex='-1'], :disabled), textarea:not([aria-hidden='true'], :disabled), button[role='combobox']:not(:disabled, [aria-disabled='true'])";

export interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** The scrollable body. Stack sections with `flex flex-col gap-6` (pass it as `className`). */
  children: ReactNode;
  /** Pinned action row. Put the primary button last: it sits right on desktop and on top on phones. */
  footer?: ReactNode;
  /** Desktop edge. Default "right". */
  side?: "right" | "left";
  /** Desktop width: sm 24rem · md 30rem (default) · lg 40rem · xl 56rem. */
  size?: ResponsiveSheetSize;
  /** Classes for the scrollable body. */
  className?: string;
}

/**
 * The home of detail views and short forms: a side sheet on desktop, a
 * swipe-to-dismiss bottom drawer on phones. Header and footer stay put while
 * the body scrolls.
 *
 * Focus opens on the first text field (or on the element marked
 * `data-autofocus`); a sheet without fields focuses itself, so a detail view
 * never opens scrolled to some link halfway down.
 *
 * Inside a `PhoneFrame` (the field app and the estimator presented on desktop)
 * it is always the drawer, and it stays inside the phone's screen.
 *
 * @example
 * <ResponsiveSheet
 *   open={leadId !== null}
 *   onOpenChange={(open) => !open && setLeadId(null)}
 *   title={customer.name}
 *   description={lead.title}
 *   className="flex flex-col gap-6"
 *   footer={<><Button variant="outline">Message</Button><Button>Create estimate</Button></>}
 * >
 *   <DetailList>…</DetailList>
 *   <ActivityFeed dense items={items} />
 * </ResponsiveSheet>
 */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  side = "right",
  size = "md",
  className,
}: ResponsiveSheetProps): ReactElement {
  // Inside a PhoneFrame the phone is the viewport: always the drawer, and it opens inside the phone's screen.
  const phoneScreen = usePhoneFramePortal();
  const inPhoneFrame = phoneScreen !== undefined;
  const narrowViewport = useIsMobile();
  const isMobile = narrowViewport || inPhoneFrame;
  const popupRef = useRef<HTMLDivElement>(null);

  const initialFocus = (openType: string): boolean | HTMLElement => {
    // Opened by touch: keep Base UI's default, which focuses the popup and leaves the on-screen keyboard closed.
    if (openType === "touch") return true;
    const popup = popupRef.current;
    return popup?.querySelector<HTMLElement>(FOCUS_TARGET) ?? popup ?? true;
  };

  if (isMobile) {
    return (
      <Drawer onOpenChange={(next) => onOpenChange(next)} open={open} position="bottom">
        <DrawerPopup
          // In a frame the height limit follows the phone's screen (a size container), not the browser window.
          className={inPhoneFrame ? "max-h-[92cqh]" : "max-h-[92dvh]"}
          initialFocus={initialFocus}
          portalProps={{ container: phoneScreen }}
          ref={popupRef}
          showBar
          showCloseButton
        >
          <DrawerHeader className="gap-1 px-5 pt-5 pe-12">
            <DrawerTitle className={TITLE}>{title}</DrawerTitle>
            {description && <DrawerDescription className={DESCRIPTION}>{description}</DrawerDescription>}
          </DrawerHeader>
          <DrawerPanel className={cn("px-5 pb-5", className)}>{children}</DrawerPanel>
          {footer && (
            // In a frame the browser window is desktop-wide, but the footer stacks full-width like on a real phone.
            <DrawerFooter className={cn("px-5", inPhoneFrame && "sm:flex-col-reverse sm:justify-start")}>{footer}</DrawerFooter>
          )}
        </DrawerPopup>
      </Drawer>
    );
  }

  return (
    <Sheet onOpenChange={(next) => onOpenChange(next)} open={open}>
      <SheetPopup
        className={cn("outline-none", SHEET_WIDTH[size])}
        initialFocus={initialFocus}
        ref={popupRef}
        side={side}
        variant="inset"
      >
        <SheetHeader className="gap-1 pt-5 pe-12">
          <SheetTitle className={TITLE}>{title}</SheetTitle>
          {description && <SheetDescription className={DESCRIPTION}>{description}</SheetDescription>}
        </SheetHeader>
        <SheetPanel className={className}>{children}</SheetPanel>
        {footer && <SheetFooter>{footer}</SheetFooter>}
      </SheetPopup>
    </Sheet>
  );
}
