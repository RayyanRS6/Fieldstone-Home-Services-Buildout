import { addDays, format, max, parseISO } from "date-fns";
import {
  ArrowLeftIcon,
  CalculatorIcon,
  EllipsisIcon,
  HourglassIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  StoreIcon,
} from "lucide-react";
import { type ReactElement, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { CompanyStatusBadge } from "@/components/shared/status-badge";
import { useNow } from "@/components/shell/sync-clock";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";
import { PLAN_BY_ID } from "@/data/plans";
import { useIsMobile } from "@/hooks/use-media-query";
import { money, shortDate } from "@/lib/format";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";
import { usePlatformStore } from "@/store";
import type { Company } from "@/types";
import { trialDaysLeft, trialEndsLabel } from "../metrics";
import { HealthBar, PlanChip } from "../parts";
import { SuspendDialog, useOpenWorkspace } from "../status-actions";

const TRIAL_EXTENSION_DAYS = 14;

function Meta({ children, className }: { children: React.ReactNode; className?: string }): ReactElement {
  return <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>{children}</span>;
}

/** Name, status, plan and money at a glance, with the jump into the workspace as the one primary action. */
export function CompanyHeader({ company }: { company: Company }): ReactElement {
  const openWorkspace = useOpenWorkspace();
  const isMobile = useIsMobile();
  const now = useNow(60_000);
  const [confirming, setConfirming] = useState(false);
  const suspended = company.status === "suspended";
  const daysLeft = company.status === "trial" ? trialDaysLeft(company, new Date(now)) : undefined;

  const extendTrial = (): void => {
    const from = max([new Date(), company.trialEndsAt ? parseISO(company.trialEndsAt) : new Date()]);
    const until = addDays(from, TRIAL_EXTENSION_DAYS);
    usePlatformStore.getState().updateCompany(company.id, { trialEndsAt: until.toISOString() });
    notify.success(`Trial extended to ${shortDate(until)}`, `${company.name} keeps the ${PLAN_BY_ID[company.plan].name} trial two more weeks.`);
  };

  return (
    <header className="flex min-w-0 flex-col gap-4">
      <Link
        className="group relative -ms-0.5 inline-flex w-fit items-center gap-1 rounded-sm text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background pointer-coarse:after:absolute pointer-coarse:after:-inset-x-2 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2"
        to={paths.admin.companies}
      >
        <ArrowLeftIcon
          aria-hidden="true"
          className="size-4 transition-transform duration-200 ease-(--ease-out-quint) group-hover:-translate-x-0.5"
        />
        Companies
      </Link>
      <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-4">
          <CompanyAvatar className="max-sm:size-11 max-sm:rounded-xl max-sm:text-base" company={company} size="xl" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
              <h1 className="min-w-0 font-semibold text-xl tracking-tight sm:text-2xl">{company.name}</h1>
              <span className="flex items-center gap-1.5">
                <CompanyStatusBadge status={company.status} />
                <PlanChip plan={company.plan} />
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-sm">
              <Meta>
                {company.city}, {company.state}
              </Meta>
              <Meta>Customer since {format(parseISO(company.createdAt), "MMMM yyyy")}</Meta>
              <Meta className="nums gap-0 text-foreground">
                {money(company.mrr)}
                <span className="text-muted-foreground">/mo</span>
              </Meta>
              <Meta>
                Health <HealthBar health={company.health} />
              </Meta>
              {daysLeft !== undefined && (
                <Meta className="text-info-foreground">
                  <HourglassIcon aria-hidden="true" className="size-3.5" />
                  Trial · {trialEndsLabel(daysLeft).toLowerCase()}
                </Meta>
              )}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isMobile ? (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="View estimator"
                    render={<Link to={paths.estimate(company.slug)} />}
                    size="icon"
                    variant="outline"
                  />
                }
              >
                <CalculatorIcon />
              </TooltipTrigger>
              <TooltipPopup>View estimator</TooltipPopup>
            </Tooltip>
          ) : (
            <Button render={<Link to={paths.estimate(company.slug)} />} variant="outline">
              <CalculatorIcon aria-hidden="true" />
              View estimator
            </Button>
          )}
          <Button className="max-md:flex-1" onClick={() => openWorkspace(company.id)}>
            <StoreIcon aria-hidden="true" />
            Open workspace
          </Button>
          <Menu>
            <Tooltip>
              <TooltipTrigger
                render={<MenuTrigger render={<Button aria-label="More actions" size="icon" variant="outline" />} />}
              >
                <EllipsisIcon />
              </TooltipTrigger>
              <TooltipPopup>More actions</TooltipPopup>
            </Tooltip>
            <MenuPopup align="end" className={cn("w-60", MENU_POPUP)}>
              {company.status === "trial" && (
                <>
                  <MenuItem onClick={extendTrial}>
                    <HourglassIcon />
                    Extend trial by {TRIAL_EXTENSION_DAYS} days
                  </MenuItem>
                  <MenuSeparator />
                </>
              )}
              <MenuItem onClick={() => setConfirming(true)} variant={suspended ? "default" : "destructive"}>
                {suspended ? <PlayCircleIcon /> : <PauseCircleIcon />}
                {suspended ? "Reactivate company" : "Suspend company"}
              </MenuItem>
            </MenuPopup>
          </Menu>
        </div>
      </div>
      {/* Mounted only while asked, so the copy can't flip to the opposite action as it closes. */}
      {confirming && <SuspendDialog company={company} onOpenChange={setConfirming} open />}
    </header>
  );
}
