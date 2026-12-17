import { RotateCcwIcon, SmartphoneIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SectionCard } from "@/components/shared/section-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-media-query";
import { plural } from "@/lib/format";
import { PermissionMatrix } from "./permission-matrix";
import { RolePermissionList } from "./role-permission-list";
import { useRolePermissions } from "./use-role-permissions";

export function PermissionsTab(): ReactElement {
  const permissions = useRolePermissions();
  const isMobile = useIsMobile();
  const [confirming, setConfirming] = useState(false);
  const changed = permissions.changes.length;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <Alert>
        <SmartphoneIcon aria-hidden="true" />
        <AlertTitle>Technicians use the field app with these permissions</AlertTitle>
        <AlertDescription>
          Their phone shows their own visits and jobs; anything ticked for the Technician role — like viewing leads —
          appears there too.
        </AlertDescription>
      </Alert>

      <SectionCard
        action={
          changed > 0 && (
            <Button className="-me-2" onClick={() => setConfirming(true)} size="sm" variant="ghost">
              <RotateCcwIcon aria-hidden="true" />
              Restore defaults
            </Button>
          )
        }
        description="Tick what each role can see and do. Editing an area includes viewing it."
        flush
        footer={
          changed > 0
            ? `${plural(changed, "change")} from the standard setup · saved as you go`
            : "Standard setup · changes save as you go and apply on everyone’s next screen"
        }
        title="Access by role"
      >
        {isMobile ? (
          <RolePermissionList permissions={permissions} />
        ) : (
          <PermissionMatrix permissions={permissions} />
        )}
      </SectionCard>

      <ConfirmDialog
        confirmLabel="Restore defaults"
        description={`Puts back the standard access for admins, dispatchers, sales and technicians, undoing ${plural(changed, "change")}. The owner keeps full access.`}
        onConfirm={permissions.restoreDefaults}
        onOpenChange={setConfirming}
        open={confirming}
        title="Restore the standard permissions?"
      />
    </div>
  );
}
