/**
 * The pipeline's verbs, shared by the board, its card menus, the list and the
 * lead sheet: open a lead, move it, mark it lost. Moving to Lost always asks
 * for a reason first; moving to Won plays the card's success pulse. Every move
 * goes through `moveLead`, which records the GoHighLevel sync and its toast.
 */
import {
  createContext,
  memo,
  type ReactElement,
  type ReactNode,
  use,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { paths } from "@/app/paths";
import { useWorkspaceActions } from "@/store";
import { useWorkspaceSelect } from "@/store/hooks";
import type { LeadStageId } from "@/types";
import { flashLead } from "./lib/flash";
import { LostReasonDialog } from "./lost-reason-dialog";

/** Re-renders only when it opens, closes or changes subject — not with every move on the board. */
const QuietLostReasonDialog = memo(LostReasonDialog);

export interface LostRequest {
  leadId: string;
  /** Position inside the Lost column (a drop); the top when omitted. */
  index?: number;
  /** Runs once the dialog is answered: true = moved to Lost, false = kept open. */
  onSettled?: (confirmed: boolean) => void;
}

export interface PipelineCommands {
  openLead: (leadId: string) => void;
  /** Moves a lead (top of the column by default). Lost asks for a reason first; Won celebrates. */
  moveLead: (leadId: string, stage: LeadStageId, index?: number) => void;
  /** Asks for a reason, then moves the lead to Lost. */
  markLost: (request: LostRequest) => void;
}

const PipelineCommandsContext = createContext<PipelineCommands | null>(null);

export function usePipelineCommands(): PipelineCommands {
  const commands = use(PipelineCommandsContext);
  if (!commands) throw new Error("usePipelineCommands must be used inside <PipelineCommandsProvider>");
  return commands;
}

export function PipelineCommandsProvider({ children }: { children: ReactNode }): ReactElement {
  const actions = useWorkspaceActions();
  const navigate = useNavigate();
  // The request outlives `open` so the dialog keeps its text while it animates out.
  const [request, setRequest] = useState<LostRequest | null>(null);
  const [open, setOpen] = useState(false);
  // Only the lead being asked about (and its customer's name): moves on the board re-render nothing here.
  const requestedId = request?.leadId;
  const lead = useWorkspaceSelect((ws) => (requestedId ? ws.leads.find((item) => item.id === requestedId) : undefined));
  const leadCustomerId = lead?.customerId;
  const customerName = useWorkspaceSelect((ws) =>
    leadCustomerId ? ws.customers.find((item) => item.id === leadCustomerId)?.name : undefined,
  );

  const commands = useMemo<PipelineCommands>(
    () => ({
      openLead: (leadId) => navigate(paths.app.lead(leadId)),
      moveLead: (leadId, stage, index) => {
        if (stage === "lost") {
          setRequest({ leadId, index });
          setOpen(true);
          return;
        }
        // Flash first, so the card mounts in Won already pulsing.
        if (stage === "won") flashLead(leadId, "won");
        actions.moveLead(leadId, stage, index);
      },
      markLost: (next) => {
        setRequest(next);
        setOpen(true);
      },
    }),
    [actions, navigate],
  );

  const settle = (reason: string | null): void => {
    if (!request || !open) return;
    if (reason !== null) {
      actions.moveLead(request.leadId, "lost", request.index);
      actions.updateLead(request.leadId, { lostReason: reason }, { silent: true });
    }
    setOpen(false);
    request.onSettled?.(reason !== null);
  };
  // The dialog's callbacks keep their identity (so it can skip renders) and always answer the current request.
  const latestSettle = useRef(settle);
  useLayoutEffect(() => {
    latestSettle.current = settle;
  });
  const onCancel = useCallback(() => latestSettle.current(null), []);
  const onConfirm = useCallback((reason: string) => latestSettle.current(reason), []);

  const subject = lead ? `${customerName ?? "This customer"} · ${lead.title}` : "This lead";

  return (
    <PipelineCommandsContext value={commands}>
      {children}
      <QuietLostReasonDialog onCancel={onCancel} onConfirm={onConfirm} open={open} subject={subject} />
    </PipelineCommandsContext>
  );
}
