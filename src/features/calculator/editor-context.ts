import { createContext, useContext } from "react";
import type { ModuleCatalog } from "@/store";
import type { CalcQuestion, CalcService, ModuleId } from "@/types";
import type { FlowLayout } from "./lib/flow";

/** Everything a question card needs to edit its service, and the flow view's open/closed state. */
export interface ServiceEditorContextValue {
  moduleId: ModuleId;
  /** The industry as this company has it (its in-scope categories). */
  catalog: ModuleCatalog | undefined;
  service: CalcService;
  layout: FlowLayout;
  editService: (recipe: (service: CalcService) => CalcService) => void;
  editQuestion: (questionId: string, recipe: (question: CalcQuestion) => CalcQuestion) => void;
  isOpen: (questionId: string) => boolean;
  setOpen: (questionId: string, open: boolean) => void;
  /** Open a question, scroll it into view and flash it ("Go to"). */
  reveal: (questionId: string) => void;
  /** The question flashed by the last `reveal`. */
  highlightId: string | undefined;
}

export const ServiceEditorContext = createContext<ServiceEditorContextValue | null>(null);

export function useServiceEditor(): ServiceEditorContextValue {
  const value = useContext(ServiceEditorContext);
  if (!value) throw new Error("useServiceEditor must be used inside <ServiceEditorContext>");
  return value;
}
