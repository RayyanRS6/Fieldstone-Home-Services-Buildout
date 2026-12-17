import { SendIcon } from "lucide-react";
import type { ReactElement } from "react";
import { ResponsiveSheet } from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { useCurrentCompany } from "@/store";
import { shortName } from "../lib/delivery";
import { type ProposalData, ProposalCanvas, ProposalDocument } from "../proposal/proposal-document";

export interface PreviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  proposal: ProposalData;
  onSend: () => void;
}

/** The proposal exactly as the customer will receive it, before anything is saved. */
export function PreviewSheet({ open, onOpenChange, proposal, onSend }: PreviewSheetProps): ReactElement {
  const company = useCurrentCompany();
  return (
    <ResponsiveSheet
      className="px-3 sm:px-6"
      description={
        proposal.customer
          ? `What ${shortName(proposal.customer)} will see when you send it.`
          : "What your customer will see when you send it."
      }
      footer={
        <>
          <Button onClick={() => onOpenChange(false)} variant="outline">
            Keep editing
          </Button>
          <Button onClick={onSend}>
            <SendIcon aria-hidden="true" />
            Send to customer
          </Button>
        </>
      }
      onOpenChange={onOpenChange}
      open={open}
      size="xl"
      title="Proposal preview"
    >
      <ProposalCanvas className="p-2 sm:p-4 lg:p-5">
        <ProposalDocument company={company} proposal={proposal} />
      </ProposalCanvas>
    </ResponsiveSheet>
  );
}
