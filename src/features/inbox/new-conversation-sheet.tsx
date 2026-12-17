import { type ReactElement, useState } from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { FormField } from "@/components/shared/form-field";
import { FormSheet } from "@/components/shared/form-sheet";
import { CustomerPicker } from "@/components/shared/pickers";
import { useWorkspaceActions } from "@/store";

export interface NewConversationSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Start a thread with any customer — or jump to the one that already exists. */
export function NewConversationSheet({ open, onOpenChange }: NewConversationSheetProps): ReactElement {
  const actions = useWorkspaceActions();
  const navigate = useNavigate();
  const [customerId, setCustomerId] = useState<string>();

  return (
    <FormSheet
      description="Texts go out from your GoHighLevel number. If you've talked before, you'll land in the same thread."
      onOpenChange={(next) => {
        if (!next) setCustomerId(undefined);
        onOpenChange(next);
      }}
      onSubmit={() => {
        if (!customerId) return false;
        const conversation = actions.openConversation(customerId);
        setCustomerId(undefined);
        navigate(paths.app.conversation(conversation.id));
      }}
      open={open}
      size="sm"
      submitDisabled={!customerId}
      submitLabel="Open conversation"
      title="New conversation"
    >
      <FormField label="Customer" required>
        <CustomerPicker onChange={setCustomerId} placeholder="Search by name or phone" value={customerId} />
      </FormField>
    </FormSheet>
  );
}
