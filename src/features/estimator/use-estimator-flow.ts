/**
 * The estimator's whole state in one reducer: where the customer is
 * (start → questions → summary → contact → done), which service they picked,
 * their answers, and the in-progress answer of the question on screen.
 * Everything else — the branch, the running price, progress — is derived
 * from the calculators passed in, so a calculator edited live in the builder
 * re-prices the preview on the spot.
 */
import { useCallback, useMemo, useReducer, useState } from "react";
import {
  cheapestCompletion,
  countSteps,
  evaluateCalculator,
  isAnswered,
  pruneAnswers,
  summarizeAnswers,
} from "@/lib/calculator";
import type { CalcAnswers, CalcQuestion, CalcResult, CalcService, CalculatorConfig, ModuleId } from "@/types";
import {
  type CalcAnswer,
  initialDraft,
  runnableCalculators,
  sameAnswer,
  type ShownEstimate,
  shownEstimate,
} from "./estimator-lib";

export type FlowStep = "start" | "questions" | "summary" | "contact" | "done";

/** What the success screen shows once the estimate is sent. */
export interface Receipt {
  /** The estimate number ("EST-1052"); absent in the builder preview, where nothing is sent. */
  reference?: string;
  firstName?: string;
  serviceName: string;
  low: number;
  high: number;
}

interface FlowState {
  step: FlowStep;
  /** The industry picked on the start screen (companies with several). */
  moduleId?: ModuleId;
  serviceId?: string;
  answers: CalcAnswers;
  /** The question on screen. */
  questionId?: string;
  /** In-progress answer of the multi-choice or number question on screen; the live price includes it. */
  draft?: { questionId: string; value: CalcAnswer };
  /** 1 forward, −1 back — which way screens slide. */
  direction: 1 | -1;
  /** Bumped on every move the customer makes; screens move focus to their heading when it changes. */
  nav: number;
  /** Editing an answer from the summary: return there once the branch is complete again. */
  returnToSummary: boolean;
  receipt?: Receipt;
}

type FlowAction =
  | { type: "reset"; state: FlowState }
  | { type: "chooseModule"; moduleId?: ModuleId }
  | { type: "chooseService"; moduleId: ModuleId; service: CalcService }
  | { type: "commit"; service: CalcService; questionId: string; value: CalcAnswer }
  | { type: "draft"; questionId: string; value: CalcAnswer }
  | { type: "advance"; service: CalcService; from: string }
  | { type: "goTo"; service: CalcService; questionId: string; direction: 1 | -1; returnToSummary?: boolean }
  | { type: "step"; step: "start" | "summary" | "contact"; direction: 1 | -1 }
  | { type: "submitted"; receipt: Receipt }
  | { type: "restart" };

function openQuestion(state: FlowState, question: CalcQuestion, direction: 1 | -1): FlowState {
  const value = initialDraft(question, state.answers);
  return {
    ...state,
    step: "questions",
    questionId: question.id,
    draft: value === undefined ? undefined : { questionId: question.id, value },
    direction,
    nav: state.nav + 1,
  };
}

function toSummary(state: FlowState): FlowState {
  return { ...state, step: "summary", draft: undefined, direction: 1, nav: state.nav + 1, returnToSummary: false };
}

function reducer(state: FlowState, action: FlowAction): FlowState {
  switch (action.type) {
    case "reset":
      return action.state;
    case "chooseModule":
      return {
        ...state,
        step: "start",
        moduleId: action.moduleId,
        direction: action.moduleId ? 1 : -1,
        nav: state.nav + 1,
      };
    case "chooseService": {
      const { service } = action;
      // The same service again keeps the answers (minus any the service no longer asks); a different one starts fresh.
      const answers = service.id === state.serviceId ? pruneAnswers(service, state.answers) : {};
      const first = service.questions.find((question) => question.id === service.firstQuestionId);
      const next: FlowState = {
        ...state,
        moduleId: action.moduleId,
        serviceId: service.id,
        answers,
        returnToSummary: false,
        receipt: undefined,
      };
      if (first) return openQuestion(next, first, 1);
      // A service without questions is its base price: straight to the summary.
      return toSummary(next);
    }
    case "commit": {
      const answers = pruneAnswers(action.service, { ...state.answers, [action.questionId]: action.value });
      // The question answered is the one on screen, even when the screen fell back to it from a stale id.
      return { ...state, answers, questionId: action.questionId, draft: undefined };
    }
    case "draft":
      return { ...state, questionId: action.questionId, draft: { questionId: action.questionId, value: action.value } };
    case "advance": {
      // A late timer from a screen that is already on its way out moves nothing.
      if (state.step !== "questions" || state.questionId !== action.from) return state;
      const result = evaluateCalculator(action.service, state.answers, 0);
      if (state.returnToSummary) {
        if (result.complete) return toSummary(state);
        // Their change opened a new branch: ask what it needs, then back to the summary.
        return result.current ? openQuestion(state, result.current, 1) : state;
      }
      const index = result.path.findIndex((question) => question.id === action.from);
      const next = index >= 0 ? result.path[index + 1] : result.current;
      if (next) return openQuestion(state, next, 1);
      return result.complete ? toSummary(state) : state;
    }
    case "goTo": {
      const question = action.service.questions.find((q) => q.id === action.questionId);
      if (!question) return state;
      return openQuestion(
        { ...state, returnToSummary: action.returnToSummary ?? state.returnToSummary },
        question,
        action.direction,
      );
    }
    case "step":
      return { ...state, step: action.step, draft: undefined, direction: action.direction, nav: state.nav + 1 };
    case "submitted":
      return { ...state, step: "done", receipt: action.receipt, direction: 1, nav: state.nav + 1 };
    case "restart":
      return {
        step: "start",
        answers: {},
        direction: -1,
        nav: state.nav + 1,
        returnToSummary: false,
      };
  }
}

interface FlowInit {
  configs: CalculatorConfig[];
  initialModuleId?: ModuleId;
  initialServiceId?: string;
}

/** Where the flow opens: on a service when the deep link names one that exists, else on the start screen. */
function initialState({ configs, initialModuleId, initialServiceId }: FlowInit): FlowState {
  const blank: FlowState = { step: "start", answers: {}, direction: 1, nav: 0, returnToSummary: false };
  const serviceConfig = initialServiceId
    ? configs.find((config) => config.services.some((service) => service.id === initialServiceId))
    : undefined;
  const service = serviceConfig?.services.find((s) => s.id === initialServiceId);
  if (serviceConfig && service) {
    const opened = reducer(blank, { type: "chooseService", moduleId: serviceConfig.moduleId, service });
    // Opening on a deep link is not a move the customer made: no focus jump.
    return { ...opened, nav: 0 };
  }
  const moduleConfig = configs.find((config) => config.moduleId === initialModuleId);
  return { ...blank, moduleId: moduleConfig?.moduleId };
}

export interface EstimatorFlowModel {
  /** Calculators with at least one service, one per industry. */
  configs: CalculatorConfig[];
  step: FlowStep;
  direction: 1 | -1;
  nav: number;
  /** The industry whose services the start screen lists (always set when there is only one). */
  startConfig?: CalculatorConfig;
  config?: CalculatorConfig;
  service?: CalcService;
  answers: CalcAnswers;
  /** The question on screen (questions step). */
  question?: CalcQuestion;
  /** Its in-progress answer (multi-choice and number questions). */
  draft?: CalcAnswer;
  /** The answers as committed. */
  result?: CalcResult;
  /** The running price, including the answer being edited — its lines are what the estimate panel lists. */
  live?: CalcResult;
  /**
   * `live`'s range as the estimate panel and the price bar show it: never below the service's "From" price, nor below
   * the cheapest finished estimate the answers so far can still reach.
   */
  shown?: ShownEstimate;
  /** "Question 3 of 7" */
  position: { index: number; total: number };
  /** Answered questions on the branch, for the answer trail and the summary. */
  answered: { question: CalcQuestion; answer: string }[];
  receipt?: Receipt;

  chooseModule: (moduleId: ModuleId | undefined) => void;
  chooseService: (config: CalculatorConfig, service: CalcService) => void;
  /** Answer a question and stay on it (single choice: the short beat before moving on). */
  commit: (question: CalcQuestion, value: CalcAnswer) => void;
  setDraft: (question: CalcQuestion, value: CalcAnswer) => void;
  /** Move past a question to the next one on the branch, or to the summary. */
  advance: (question: CalcQuestion) => void;
  /** Answer and move on in one go (Continue). */
  answer: (question: CalcQuestion, value: CalcAnswer) => void;
  goTo: (questionId: string, options?: { fromSummary?: boolean }) => void;
  /** One screen back: the previous question, the services, the summary (from contact). */
  back: () => void;
  toContact: () => void;
  submitted: (receipt: Receipt) => void;
  restart: () => void;
}

export function useEstimatorFlow({
  calculators,
  initialModuleId,
  initialServiceId,
}: {
  calculators: CalculatorConfig[];
  initialModuleId?: ModuleId;
  initialServiceId?: string;
}): EstimatorFlowModel {
  const configs = useMemo(() => runnableCalculators(calculators), [calculators]);
  const [state, dispatch] = useReducer(reducer, { configs, initialModuleId, initialServiceId }, initialState);

  // A new starting point from the host (the builder previewing another service) restarts the flow there.
  const initKey = `${initialModuleId ?? ""}|${initialServiceId ?? ""}`;
  const [seenInitKey, setSeenInitKey] = useState(initKey);
  if (seenInitKey !== initKey) {
    setSeenInitKey(initKey);
    dispatch({ type: "reset", state: initialState({ configs, initialModuleId, initialServiceId }) });
  }

  // Resolve the state against the calculators as they are now — the builder can change them under a running flow.
  const config = configs.find((c) => c.services.some((s) => s.id === state.serviceId));
  const service = config?.services.find((s) => s.id === state.serviceId);
  const startConfig = configs.length === 1 ? configs[0] : configs.find((c) => c.moduleId === state.moduleId);
  const rangePct = config?.rangePct ?? 0;

  const result = useMemo(
    () => (service ? evaluateCalculator(service, state.answers, rangePct) : undefined),
    [service, state.answers, rangePct],
  );

  let step = state.step;
  if (step !== "start" && step !== "done" && (!service || !result)) step = "start";
  if ((step === "summary" || step === "contact") && result && !result.complete) step = "questions";

  const question =
    step === "questions" && result
      ? (result.path.find((q) => q.id === state.questionId) ?? result.current ?? result.path.at(-1))
      : undefined;
  const draft =
    question && state.draft?.questionId === question.id
      ? state.draft.value
      : question
        ? initialDraft(question, state.answers)
        : undefined;

  // The answers the running price is worked out from: the committed ones, plus the answer being edited on screen.
  const liveAnswers = useMemo(
    () =>
      service && question && draft !== undefined
        ? pruneAnswers(service, { ...state.answers, [question.id]: draft })
        : state.answers,
    [service, question, draft, state.answers],
  );
  const live = useMemo(() => {
    if (!service || !result) return undefined;
    return liveAnswers === state.answers ? result : evaluateCalculator(service, liveAnswers, rangePct);
  }, [service, result, liveAnswers, state.answers, rangePct]);

  // The cheapest finished estimate the answers so far can still reach, worked out with the same engine as the service
  // list's "From" prices — so the range never starts below the price the list promised, nor below the cheapest job
  // on the path the customer picked (a tub-to-shower conversion never shows a refresh's price).
  const cheapestTotal = useMemo(
    () => (service ? cheapestCompletion(service, liveAnswers) : 0),
    [service, liveAnswers],
  );
  const shown = useMemo(
    () => (live ? shownEstimate(live, cheapestTotal, rangePct) : undefined),
    [live, cheapestTotal, rangePct],
  );

  const answered = useMemo(
    () => (service ? summarizeAnswers(service, state.answers) : []),
    [service, state.answers],
  );

  const position = useMemo(() => {
    if (!service || !result) return { index: 0, total: 0 };
    const { total } = countSteps(service, state.answers);
    const index = question ? result.path.findIndex((q) => q.id === question.id) : result.path.length - 1;
    return { index: Math.max(0, index), total: Math.max(total, index + 1, 1) };
  }, [service, result, question, state.answers]);

  const chooseModule = useCallback((moduleId: ModuleId | undefined) => dispatch({ type: "chooseModule", moduleId }), []);
  const chooseService = useCallback(
    (c: CalculatorConfig, s: CalcService) => dispatch({ type: "chooseService", moduleId: c.moduleId, service: s }),
    [],
  );
  const commit = useCallback(
    (q: CalcQuestion, value: CalcAnswer) => {
      if (service) dispatch({ type: "commit", service, questionId: q.id, value });
    },
    [service],
  );
  const setDraft = useCallback(
    (q: CalcQuestion, value: CalcAnswer) => dispatch({ type: "draft", questionId: q.id, value }),
    [],
  );
  const advance = useCallback(
    (q: CalcQuestion) => {
      if (service) dispatch({ type: "advance", service, from: q.id });
    },
    [service],
  );
  const answer = useCallback(
    (q: CalcQuestion, value: CalcAnswer) => {
      if (!service) return;
      dispatch({ type: "commit", service, questionId: q.id, value });
      dispatch({ type: "advance", service, from: q.id });
    },
    [service],
  );
  /**
   * Leaving a question without Continue (Back, an answer chip) keeps what the customer changed on it — ticked
   * add-ons, a moved slider — so nothing they picked disappears from the price. Multi-choice and number
   * answers never change the branch, so the path stays as it is.
   */
  const keepDraft = useCallback(() => {
    if (!service || !question || draft === undefined) return;
    if (!isAnswered(question, draft) || sameAnswer(draft, initialDraft(question, state.answers))) return;
    dispatch({ type: "commit", service, questionId: question.id, value: draft });
  }, [service, question, draft, state.answers]);

  const goTo = useCallback(
    (questionId: string, options: { fromSummary?: boolean } = {}) => {
      if (!service || !result) return;
      const target = result.path.findIndex((q) => q.id === questionId);
      const here = question ? result.path.findIndex((q) => q.id === question.id) : result.path.length;
      keepDraft();
      dispatch({
        type: "goTo",
        service,
        questionId,
        direction: options.fromSummary || target < here ? -1 : 1,
        returnToSummary: options.fromSummary ? true : undefined,
      });
    },
    [service, result, question, keepDraft],
  );

  const back = useCallback(() => {
    if (step === "contact") {
      dispatch({ type: "step", step: "summary", direction: -1 });
      return;
    }
    if (step === "summary" && service && result) {
      const last = result.path.at(-1);
      if (last) dispatch({ type: "goTo", service, questionId: last.id, direction: -1, returnToSummary: false });
      return;
    }
    if (step === "questions" && service && result && question) {
      const index = result.path.findIndex((q) => q.id === question.id);
      const previous = index > 0 ? result.path[index - 1] : undefined;
      keepDraft();
      if (previous) {
        dispatch({ type: "goTo", service, questionId: previous.id, direction: -1 });
        return;
      }
      dispatch({ type: "step", step: "start", direction: -1 });
    }
  }, [step, service, result, question, keepDraft]);

  const toContact = useCallback(() => dispatch({ type: "step", step: "contact", direction: 1 }), []);
  const submitted = useCallback((receipt: Receipt) => dispatch({ type: "submitted", receipt }), []);
  const restart = useCallback(() => dispatch({ type: "restart" }), []);

  return {
    configs,
    step,
    direction: state.direction,
    nav: state.nav,
    startConfig,
    config,
    service,
    answers: state.answers,
    question,
    draft,
    result,
    live,
    shown,
    position,
    answered,
    receipt: state.receipt,
    chooseModule,
    chooseService,
    commit,
    setDraft,
    advance,
    answer,
    goTo,
    back,
    toContact,
    submitted,
    restart,
  };
}
