import { DownloadIcon, FileSpreadsheetIcon, FileTextIcon } from "lucide-react";
import type { ReactElement } from "react";
import { MENU_POPUP } from "@/components/shell/menu-motion";
import { Button } from "@/components/ui/button";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { notify } from "@/lib/notify";
import { cn } from "@/lib/utils";

/** Exports the open report (decorative in the prototype: it confirms, nothing downloads). */
export function ExportMenu({ report, period }: { report: string; period: string }): ReactElement {
  const exportAs = (format: "CSV" | "PDF"): void => {
    notify.success("Report exported", `${report} report · ${period} · ${format}`);
  };

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button data-testid="reports-export" variant="outline">
            <DownloadIcon aria-hidden="true" />
            Export
          </Button>
        }
      />
      <MenuPopup align="end" className={cn("w-56", MENU_POPUP)}>
        <MenuGroup>
          <MenuGroupLabel>
            {report} · {period}
          </MenuGroupLabel>
          <MenuItem onClick={() => exportAs("CSV")}>
            <FileSpreadsheetIcon aria-hidden="true" />
            Export as CSV
          </MenuItem>
          <MenuItem onClick={() => exportAs("PDF")}>
            <FileTextIcon aria-hidden="true" />
            Export as PDF
          </MenuItem>
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}
