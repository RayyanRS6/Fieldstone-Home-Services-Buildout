/**
 * The technician app's screen kit. Every /field page is built from these parts,
 * so screens share one app bar, one rhythm and one set of touch targets — and
 * they look the same on a phone and inside the desktop phone frame.
 *
 *   <FieldScreen title="Visit" back footer={<FieldActionBar>…</FieldActionBar>}>
 *     <FieldSection title="Customer">
 *       <FieldList>
 *         <FieldRow title="Dana Whitfield" subtitle="412 Oak Ridge Dr" to={…} />
 *       </FieldList>
 *     </FieldSection>
 *   </FieldScreen>
 *
 * Inside the phone frame, viewport units and `sm:` / `md:` see the desktop
 * window, so nothing here sizes with them; overlays must portal into the frame
 * — use the `Field*Popup` wrappers below instead of the coss popups.
 */
import { ChevronLeftIcon, ChevronRightIcon, WifiOffIcon } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type ReactElement,
  type ReactNode,
  type UIEvent,
  useContext,
  useState,
} from "react";
import { Link, useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { usePhoneFramePortal } from "@/components/shared/phone-frame";
import { ToneBadge } from "@/components/shared/status-badge";
import { DialogPopup } from "@/components/ui/dialog";
import { DrawerPopup } from "@/components/ui/drawer";
import { MenuPopup } from "@/components/ui/menu";
import { PopoverPopup } from "@/components/ui/popover";
import { SelectPopup } from "@/components/ui/select";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { cn } from "@/lib/utils";
import { useFieldMember, useWorkspaceActions, type WorkspaceActions } from "@/store";

/* ── shell context ─────────────────────────────────────────────────────── */

interface FieldChrome {
  /** The bottom tab bar sits under the screen (tab roots). Detail screens hide it. */
  tabBar: boolean;
}

const FieldChromeContext = createContext<FieldChrome>({ tabBar: false });

/** Set by the field layout: tells screens whether the tab bar is below them (it owns the safe area then). */
export function FieldChromeProvider({ tabBar, children }: FieldChrome & { children: ReactNode }): ReactElement {
  return <FieldChromeContext value={{ tabBar }}>{children}</FieldChromeContext>;
}

/**
 * Workspace actions attributed to the technician signed in to the field app,
 * so the office feed, the GoHighLevel sync log and automations name them.
 *
 * @example
 * const actions = useFieldActions();
 * actions.completeVisit(appointment.id, outcome);
 */
// oxlint-disable-next-line react/only-export-components -- the field kit's hooks live with its components
export function useFieldActions(): WorkspaceActions {
  const member = useFieldMember();
  return useWorkspaceActions(member.id);
}

/* ── overlays ──────────────────────────────────────────────────────────── */

/**
 * Where field overlays portal: the phone frame's screen on desktop,
 * `document.body` on a phone. The `Field*Popup` wrappers already use it —
 * reach for it only for a popup that has no wrapper.
 *
 * @example
 * <SomePopup portalProps={{ container: useFieldPortal() }} />
 */
// oxlint-disable-next-line react/only-export-components -- the field kit's hooks live with its components
export function useFieldPortal(): HTMLElement | null | undefined {
  return usePhoneFramePortal();
}

/**
 * `SelectPopup` that stays inside the phone frame.
 *
 * @example
 * <Select value={status} onValueChange={setStatus} items={STATUS_ITEMS}>
 *   <SelectTrigger><SelectValue /></SelectTrigger>
 *   <FieldSelectPopup>{STATUS_ITEMS.map((i) => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</FieldSelectPopup>
 * </Select>
 */
export function FieldSelectPopup({ portalProps, ...props }: ComponentProps<typeof SelectPopup>): ReactElement {
  const container = usePhoneFramePortal();
  return <SelectPopup portalProps={{ ...portalProps, container: portalProps?.container ?? container }} {...props} />;
}

/**
 * `MenuPopup` that stays inside the phone frame.
 *
 * @example
 * <Menu>
 *   <MenuTrigger render={<FieldIconButton label="More" icon={<EllipsisIcon />} />} />
 *   <FieldMenuPopup align="end"><MenuItem onClick={call}>Call customer</MenuItem></FieldMenuPopup>
 * </Menu>
 */
export function FieldMenuPopup({ portalProps, className, ...props }: ComponentProps<typeof MenuPopup>): ReactElement {
  const container = usePhoneFramePortal();
  return (
    <MenuPopup
      // Thumb-sized 44px rows: the field app is a phone app, in the desktop frame too.
      className={cn("[&_[role^=menuitem]]:min-h-11", className)}
      portalProps={{ ...portalProps, container: portalProps?.container ?? container }}
      {...props}
    />
  );
}

/**
 * `PopoverPopup` that stays inside the phone frame.
 *
 * @example
 * <Popover>
 *   <PopoverTrigger render={<Button variant="outline" />}>Details</PopoverTrigger>
 *   <FieldPopoverPopup>…</FieldPopoverPopup>
 * </Popover>
 */
export function FieldPopoverPopup({ portalProps, ...props }: ComponentProps<typeof PopoverPopup>): ReactElement {
  const container = usePhoneFramePortal();
  return <PopoverPopup portalProps={{ ...portalProps, container: portalProps?.container ?? container }} {...props} />;
}

/**
 * `TooltipPopup` that stays inside the phone frame.
 *
 * @example
 * <Tooltip>
 *   <TooltipTrigger render={<Button aria-label="Call" size="icon" variant="ghost" />}><PhoneIcon /></TooltipTrigger>
 *   <FieldTooltipPopup>Call</FieldTooltipPopup>
 * </Tooltip>
 */
export function FieldTooltipPopup({ portalProps, ...props }: ComponentProps<typeof TooltipPopup>): ReactElement {
  const container = usePhoneFramePortal();
  return <TooltipPopup portalProps={{ ...portalProps, container: portalProps?.container ?? container }} {...props} />;
}

/**
 * `DialogPopup` that stays inside the phone frame. (`ConfirmDialog` and
 * `ResponsiveSheet` already do — prefer them.)
 *
 * @example
 * <Dialog open={open} onOpenChange={setOpen}>
 *   <FieldDialogPopup><DialogHeader><DialogTitle>Add a photo</DialogTitle></DialogHeader>…</FieldDialogPopup>
 * </Dialog>
 */
export function FieldDialogPopup({ portalProps, ...props }: ComponentProps<typeof DialogPopup>): ReactElement {
  const container = usePhoneFramePortal();
  return <DialogPopup portalProps={{ ...portalProps, container: portalProps?.container ?? container }} {...props} />;
}

/**
 * `DrawerPopup` that stays inside the phone frame.
 *
 * @example
 * <Drawer open={open} onOpenChange={setOpen}>
 *   <FieldDrawerPopup><DrawerHeader><DrawerTitle>Notes</DrawerTitle></DrawerHeader>…</FieldDrawerPopup>
 * </Drawer>
 */
export function FieldDrawerPopup({ portalProps, ...props }: ComponentProps<typeof DrawerPopup>): ReactElement {
  const container = usePhoneFramePortal();
  return <DrawerPopup portalProps={{ ...portalProps, container: portalProps?.container ?? container }} {...props} />;
}

/* ── app bar ───────────────────────────────────────────────────────────── */

/**
 * The app's column: a phone's full width, and a readable 36rem when a phone is
 * held sideways (the bars keep their full-width backgrounds).
 */
// oxlint-disable-next-line react/only-export-components -- the field layout's tab bar shares the column
export const FIELD_COLUMN = "mx-auto w-full max-w-xl";

const ICON_BUTTON =
  "relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground outline-none transition-[background-color,scale] duration-150 ease-(--ease-out-quint) hover:bg-accent active:scale-92 active:bg-accent data-popup-open:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5.5";

export interface FieldIconButtonProps extends Omit<ComponentProps<"button">, "children"> {
  /** Accessible name and tooltip, e.g. "Call customer". */
  label: string;
  icon: ReactNode;
  /** Link target; otherwise it is a button (other props go to the button). */
  to?: string;
}

/**
 * A 44 px round icon button for app bars and cards, with its tooltip kept
 * inside the phone frame. It forwards button props, so it also works as a
 * `MenuTrigger` / `PopoverTrigger` `render` element.
 *
 * @example
 * <FieldScreen title="Visit" action={<FieldIconButton label="Call customer" icon={<PhoneIcon />} onClick={call} />} />
 * <MenuTrigger render={<FieldIconButton label="More" icon={<EllipsisIcon />} />} />
 */
export function FieldIconButton({ label, icon, to, className, ...props }: FieldIconButtonProps): ReactElement {
  const classes = cn(ICON_BUTTON, className);
  // The icon is the element's own child, so a trigger that renders this (and passes `children`) cannot drop it.
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          to ? (
            <Link aria-label={label} className={classes} to={to}>
              {icon}
            </Link>
          ) : (
            <button aria-label={label} className={classes} type="button" {...props}>
              {icon}
            </button>
          )
        }
      />
      <FieldTooltipPopup>{label}</FieldTooltipPopup>
    </Tooltip>
  );
}

/** react-router keeps the history index in `history.state.idx`; 0 means this screen was opened directly. */
function canGoBack(): boolean {
  const state: unknown = window.history.state;
  return typeof state === "object" && state !== null && "idx" in state && typeof state.idx === "number" && state.idx > 0;
}

function BackButton({ back }: { back: string | true }): ReactElement {
  const navigate = useNavigate();
  if (typeof back === "string") return <FieldIconButton icon={<ChevronLeftIcon />} label="Back" to={back} />;
  return (
    <FieldIconButton
      icon={<ChevronLeftIcon />}
      label="Back"
      onClick={() => {
        void (canGoBack() ? navigate(-1) : navigate(paths.field.root));
      }}
    />
  );
}

function AppBar({
  title,
  subtitle,
  back,
  action,
}: Pick<FieldScreenProps, "title" | "subtitle" | "back" | "action">): ReactElement {
  const hasBack = back !== undefined && back !== false;
  return (
    <div
      className={cn(
        FIELD_COLUMN,
        "flex min-h-14 items-center gap-1",
        hasBack ? "ps-1.5" : "ps-4",
        action ? "pe-1.5" : "pe-4",
      )}
    >
      {hasBack && <BackButton back={back} />}
      <div className={cn("min-w-0 flex-1", hasBack && "ps-0.5")}>
        {title && (
          <h1
            className={cn(
              "truncate font-semibold tracking-tight",
              hasBack ? "text-[17px] leading-6" : "text-[1.375rem] leading-7",
            )}
          >
            {title}
          </h1>
        )}
        {subtitle && <p className="truncate text-muted-foreground text-xs leading-4">{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-0.5">{action}</div>}
    </div>
  );
}

function OfflineChip(): ReactElement {
  return (
    <div className="flex justify-center px-4 pb-2" role="status">
      <ToneBadge className="h-auto gap-1.5 rounded-full px-2.5 py-1 text-xs sm:h-auto sm:text-xs" tone="warning">
        <WifiOffIcon aria-hidden="true" />
        Offline — changes will sync when you're back
      </ToneBadge>
    </div>
  );
}

/* ── screen ────────────────────────────────────────────────────────────── */

export interface FieldScreenProps {
  title?: ReactNode;
  /** One quiet line under the title, e.g. "Today · 4 stops". */
  subtitle?: ReactNode;
  /** Back chevron: a path to link to, or `true` for history back (falls back to Today). */
  back?: string | boolean;
  /** Right side of the app bar — one or two `FieldIconButton`s. */
  action?: ReactNode;
  /** Replaces the default app bar for hero-style screens (it scrolls with the content). */
  header?: ReactNode;
  children: ReactNode;
  /** Pinned action bar above the tab bar / home indicator — wrap buttons in `FieldActionBar`. */
  footer?: ReactNode;
  className?: string;
  /** Horizontal padding for the content (default true). Turn off for edge-to-edge media. */
  padded?: boolean;
}

/**
 * A full-height technician screen: a compact sticky app bar, its own scroll
 * area and an optional pinned footer for the primary action.
 *
 * @example
 * <FieldScreen
 *   title="Furnace tune-up"
 *   subtitle="9:00 – 10:30 AM · Dana Whitfield"
 *   back={paths.field.root}
 *   footer={
 *     <FieldActionBar>
 *       <Button variant="outline">Add note</Button>
 *       <Button onClick={complete}>Complete visit</Button>
 *     </FieldActionBar>
 *   }
 * >
 *   <FieldSection title="Checklist">…</FieldSection>
 * </FieldScreen>
 */
export function FieldScreen({
  title,
  subtitle,
  back,
  action,
  header,
  children,
  footer,
  className,
  padded = true,
}: FieldScreenProps): ReactElement {
  const { tabBar } = useContext(FieldChromeContext);
  const online = useOnlineStatus();
  const [scrolled, setScrolled] = useState(false);
  const hasBar = header === undefined && (title !== undefined || back !== undefined || action !== undefined);

  const onScroll = (event: UIEvent<HTMLDivElement>): void => setScrolled(event.currentTarget.scrollTop > 2);

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-background" data-slot="field-screen">
      <div
        className="no-scrollbar min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
        data-scroll-root
        onScroll={onScroll}
      >
        {header === undefined ? (
          <div
            className={cn(
              "sticky top-0 z-20 border-transparent border-b bg-background/85 pt-safe backdrop-blur-xl transition-colors duration-200",
              scrolled && "border-border",
            )}
          >
            {hasBar && <AppBar action={action} back={back} subtitle={subtitle} title={title} />}
            {!online && <OfflineChip />}
          </div>
        ) : (
          <div className={cn(FIELD_COLUMN, "pt-safe")}>
            {!online && <OfflineChip />}
            {header}
          </div>
        )}
        <div className={cn(FIELD_COLUMN, "flex flex-col gap-6 pt-2 pb-8", padded && "px-4", className)}>{children}</div>
      </div>
      {footer && (
        <div
          className={cn(
            "shrink-0 border-t bg-background/90 px-4 pt-3 backdrop-blur-xl",
            tabBar ? "pb-3" : "pb-[max(--spacing(3),env(safe-area-inset-bottom))]",
          )}
          data-slot="field-screen-footer"
        >
          {/* max-w-xl less the bar's own padding keeps the buttons on the content's edges. */}
          <div className="mx-auto w-full max-w-[34rem]">{footer}</div>
        </div>
      )}
    </div>
  );
}

/* ── sections, cards, lists ────────────────────────────────────────────── */

export interface FieldSectionProps {
  title?: ReactNode;
  /** Right of the heading — usually a small link ("See all"). */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * A titled block of a screen.
 *
 * @example
 * <FieldSection title="Up next" action={<Link to={paths.field.schedule}>Schedule</Link>}>
 *   <FieldCard to={paths.field.appointment(next.id)}>…</FieldCard>
 * </FieldSection>
 */
export function FieldSection({ title, action, children, className }: FieldSectionProps): ReactElement {
  return (
    <section className={cn("flex min-w-0 flex-col gap-2.5", className)}>
      {(title || action) && (
        <div className="flex min-h-6 items-center justify-between gap-3 px-1">
          {title && <h2 className="font-semibold text-[15px] tracking-tight">{title}</h2>}
          {action && <div className="shrink-0 text-muted-foreground text-sm">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Hover (pointer devices only), focus and press feedback shared by cards and rows. */
const PRESSABLE =
  "cursor-pointer outline-none transition-[scale,background-color] duration-150 ease-(--ease-out-quint) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring active:bg-accent/60";

export interface FieldCardProps {
  children: ReactNode;
  className?: string;
  /** Makes the whole card a link. */
  to?: string;
  /** Makes the whole card a button. */
  onClick?: () => void;
}

/**
 * The standard surface of the technician app — tappable when given `to` or `onClick`.
 *
 * @example
 * <FieldCard to={paths.field.appointment(stop.id)}>
 *   <p className="font-medium">{stop.title}</p>
 *   <p className="text-muted-foreground text-sm">{timeRange(stop.start, stop.end)}</p>
 * </FieldCard>
 */
export function FieldCard({ children, className, to, onClick }: FieldCardProps): ReactElement {
  const base = "block min-w-0 rounded-2xl border bg-card p-4 text-card-foreground shadow-xs/5";
  const pressable = cn(base, PRESSABLE, "active:scale-[0.985]");
  if (to) {
    return (
      <Link className={cn(pressable, className)} onClick={onClick} to={to}>
        {children}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button className={cn(pressable, "w-full text-left", className)} onClick={onClick} type="button">
        {children}
      </button>
    );
  }
  return <div className={cn(base, className)}>{children}</div>;
}

/**
 * An inset grouped list — wrap `FieldRow`s in it.
 *
 * @example
 * <FieldList>
 *   <FieldRow leading={<PhoneIcon />} title="Call" subtitle={customer.phone} onClick={call} />
 *   <FieldRow leading={<MapPinIcon />} title="Directions" subtitle={shortAddress(address)} to={…} />
 * </FieldList>
 */
export function FieldList({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return (
    <ul className={cn("min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5", className)}>
      {children}
    </ul>
  );
}

export interface FieldRowProps {
  /** Icon or avatar at the start. */
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Quiet value before the trailing slot — a time, an amount, a count. */
  meta?: ReactNode;
  /** A badge, switch or button at the end. */
  trailing?: ReactNode;
  /** Navigates — shows a chevron. */
  to?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * One row of a `FieldList`: at least 56 px tall, hairline separators, a
 * chevron when it navigates.
 *
 * @example
 * <FieldRow
 *   leading={<PersonAvatar {...customer} size="md" />}
 *   title={customer.name}
 *   subtitle={shortAddress(customer.address)}
 *   meta={time(stop.start)}
 *   to={paths.field.appointment(stop.id)}
 * />
 */
export function FieldRow({
  leading,
  title,
  subtitle,
  meta,
  trailing,
  to,
  onClick,
  className,
}: FieldRowProps): ReactElement {
  const content = (
    <>
      {leading && (
        <span className="flex shrink-0 items-center text-muted-foreground [&_svg:not([class*='size-'])]:size-5">
          {leading}
        </span>
      )}
      <span className="flex min-h-14 min-w-0 flex-1 items-center gap-3 border-t py-2.5 pe-4 group-first/row:border-t-0">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-base text-foreground leading-6">{title}</span>
          {subtitle && <span className="truncate text-muted-foreground text-sm leading-5">{subtitle}</span>}
        </span>
        {meta && <span className="nums shrink-0 text-muted-foreground text-sm">{meta}</span>}
        {trailing && <span className="flex shrink-0 items-center">{trailing}</span>}
        {to && <ChevronRightIcon aria-hidden="true" className="-me-1 size-4.5 shrink-0 text-muted-foreground/64" />}
      </span>
    </>
  );
  const row = "flex w-full min-w-0 items-stretch gap-3 ps-4 text-left";
  // The list clips its corners, so the focus ring is drawn inside the row.
  const pressable = cn(row, PRESSABLE, "focus-visible:ring-inset");

  return (
    <li className={cn("group/row", className)}>
      {to ? (
        <Link className={pressable} onClick={onClick} to={to}>
          {content}
        </Link>
      ) : onClick ? (
        <button className={pressable} onClick={onClick} type="button">
          {content}
        </button>
      ) : (
        <div className={row}>{content}</div>
      )}
    </li>
  );
}

/* ── footer actions, stats ─────────────────────────────────────────────── */

/**
 * One or two large buttons side by side, for `FieldScreen`'s `footer`.
 * Buttons are 48 px tall whatever their `size`.
 *
 * @example
 * <FieldActionBar>
 *   <Button variant="outline" onClick={addNote}>Add note</Button>
 *   <Button onClick={start}>Start visit</Button>
 * </FieldActionBar>
 */
export function FieldActionBar({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return (
    <div
      className={cn(
        "flex items-center gap-3 *:min-w-0 *:flex-1 *:data-[slot=button]:h-12 *:data-[slot=button]:text-base",
        className,
      )}
    >
      {children}
    </div>
  );
}

