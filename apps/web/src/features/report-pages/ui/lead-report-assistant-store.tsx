"use client";

import { useMutation } from "@tanstack/react-query";
import type { ReportAssistantOutcome } from "@weeklyreport/shared";
import {
  createContext,
  type Dispatch,
  type JSX,
  type ReactNode,
  type RefObject,
  type SetStateAction,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { useSession } from "../../../shared/lib/auth/session-provider";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";

type AssistantExchange = Readonly<{
  question: string;
  submittedQuestion: string;
  resolutionTokens: readonly string[];
  requestState: "idle" | "pending" | "error";
  outcome: ReportAssistantOutcome | null;
}>;

type AssistantStore = Readonly<{
  exchange: AssistantExchange;
  setExchange: Dispatch<SetStateAction<AssistantExchange>>;
  submitQuestion: (question: string, resolutionTokens: readonly string[]) => void;
}>;

const emptyExchange: AssistantExchange = {
  question: "",
  submittedQuestion: "",
  resolutionTokens: [],
  requestState: "idle",
  outcome: null,
};

const LeadReportAssistantStoreContext = createContext<AssistantStore | null>(null);

interface AssistantInput {
  question: string;
  resolutionTokens: string[];
}

interface AssistantCallbacks {
  readonly onSuccess: (outcome: ReportAssistantOutcome) => void;
  readonly onError: () => void;
}

interface AssistantChannel {
  readonly reset: () => void;
  readonly send: (input: AssistantInput, callbacks: AssistantCallbacks) => void;
  readonly latestRequestId: RefObject<number>;
  readonly requestInFlight: RefObject<boolean>;
  readonly setExchange: Dispatch<SetStateAction<AssistantExchange>>;
}

type Settle = (result: Pick<AssistantExchange, "outcome" | "requestState">) => void;

function settlingCallbacks(settle: Settle): AssistantCallbacks {
  return {
    onSuccess: (outcome) => {
      settle({ outcome, requestState: "idle" });
    },
    onError: () => {
      settle({ requestState: "error", outcome: null });
    },
  };
}

// A late answer to a superseded question is dropped.
function sendQuestion(
  channel: AssistantChannel,
  nextQuestion: string,
  nextTokens: readonly string[],
): void {
  const { latestRequestId, requestInFlight, setExchange } = channel;
  const question = nextQuestion.trim();
  if (question.length === 0 || requestInFlight.current) return;
  const requestId = latestRequestId.current + 1;
  latestRequestId.current = requestId;
  requestInFlight.current = true;
  const pending = { submittedQuestion: question, resolutionTokens: nextTokens };
  setExchange((current) => ({ ...current, ...pending, requestState: "pending", outcome: null }));
  channel.reset();
  const settle: Settle = (result) => {
    if (latestRequestId.current !== requestId) return;
    requestInFlight.current = false;
    setExchange((current) => ({ ...current, ...result }));
  };
  channel.send({ question, resolutionTokens: [...nextTokens] }, settlingCallbacks(settle));
}

function useAssistantRequests(
  setExchange: AssistantChannel["setExchange"],
): AssistantStore["submitQuestion"] {
  const trpc = useTRPC();
  const { user } = useSession();
  const previousUserId = useRef<string | null>(null);
  const latestRequestId = useRef(0);
  const requestInFlight = useRef(false);
  const { reset, mutate } = useMutation(trpc.leadForm.assistant.mutationOptions());

  useEffect(() => {
    const userId = user?.id ?? null;
    if (previousUserId.current !== null && previousUserId.current !== userId) {
      latestRequestId.current += 1;
      requestInFlight.current = false;
      setExchange(emptyExchange);
    }
    previousUserId.current = userId;
  }, [user?.id, setExchange]);

  return (question, tokens) => {
    const channel = { reset, send: mutate, latestRequestId, requestInFlight, setExchange };
    sendQuestion(channel, question, tokens);
  };
}

export function LeadReportAssistantStore({
  children,
}: Readonly<{ children: ReactNode }>): JSX.Element {
  const [exchange, setExchange] = useState<AssistantExchange>(emptyExchange);
  const submitQuestion = useAssistantRequests(setExchange);

  return (
    <LeadReportAssistantStoreContext.Provider value={{ exchange, setExchange, submitQuestion }}>
      {children}
    </LeadReportAssistantStoreContext.Provider>
  );
}

export const useLeadReportAssistantStore = (): AssistantStore => {
  const store = useContext(LeadReportAssistantStoreContext);
  if (!store) throw new Error("LeadReportAssistantStore is unavailable.");
  return store;
};
