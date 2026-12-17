import { ChevronDownIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ToneBadge } from "@/components/shared/status-badge";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { JOB_STATUS } from "@/data/labels";
import { cn } from "@/lib/utils";
import type { JobStatus } from "@/types";
import { BOARD_STATUSES } from "../lib/job-math";

export interface StatusMenuProps {
  status: JobStatus;
  /** Every pick but the current one; completing and cancelling are confirmed by the page. */
  onSelect: (status: JobStatus) => void;
}

/** The job's status badge, which opens the list of statuses it can move to. */
export function StatusMenu({ status, onSelect }: StatusMenuProps): ReactElement {
  const meta = JOB_STATUS[status];
  return (
    <Menu>
      <MenuTrigger
        aria-label={`Status: ${meta.label}. Change status`}
        className="group relative inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-inset-y-3"
        data-testid="job-status-menu"
      >
        <ToneBadge
          className="cursor-pointer gap-1 pe-1.5 transition-[filter] duration-150 group-hover:brightness-95 group-data-popup-open:brightness-95 dark:group-hover:brightness-110"
          dot
          size="lg"
          tone={meta.tone}
        >
          {meta.label}
          <ChevronDownIcon
            aria-hidden="true"
            className="size-3.5 opacity-72 transition-transform duration-200 ease-(--ease-out-quint) group-data-popup-open:rotate-180"
          />
        </ToneBadge>
      </MenuTrigger>
      <MenuPopup align="start" className={cn("min-w-48", MENU_POPUP)}>
        <MenuGroup>
          <MenuGroupLabel>Move job to</MenuGroupLabel>
          <MenuRadioGroup
            onValueChange={(value: JobStatus) => {
              if (value !== status) onSelect(value);
            }}
            value={status}
          >
            {BOARD_STATUSES.map((value) => (
              <MenuRadioItem key={value} value={value}>
                {JOB_STATUS[value].label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        {status !== "cancelled" && (
          <>
            <MenuSeparator />
            <MenuItem onClick={() => onSelect("cancelled")} variant="destructive">
              Cancel job
            </MenuItem>
          </>
        )}
      </MenuPopup>
    </Menu>
  );
}
