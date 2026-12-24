"use client";

import type { ClarificationOption, ReportAssistantOutcome } from "@weeklyreport/shared";
import type { SyntheticEvent } from "react";

import { useLeadReportAssistantStore } from "../lead-report-assistant-store";

export interface LeadReportAssistantController {
  readonly question: string;
  readonly outcome: ReportAssistantOutcome | null;
  readonly isBusy: boolean;
  readonly isError: boolean;
  readonly showResult: boolean;
  readonly setQuestion: (question: string) => void;
  readonly handleSubmit: (event: SyntheticEvent<HTMLFormElement>) => void;
  readonly handleClarification: (option: ClarificationOption) => void;
  readonly handleRetry: () => void;
}

interface AskedExchange {
  readonly question: string;
  readonly submittedQuestion: string;
  readonly resolutionTokens: readonly string[];
}

function createAskHandlers(
  { question, submittedQuestion, resolutionTokens }: AskedExchange,
  submitQuestion: (question: string, resolutionTokens: readonly string[]) => void,
): Pick<LeadReportAssistantController, "handleSubmit" | "handleClarification" | "handleRetry"> {
  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitQuestion(question, []);
  };

  const handleClarification = (option: ClarificationOption) => {
    submitQuestion(submittedQuestion || question, [...resolutionTokens, option.token]);
  };

  const handleRetry = () => {
    submitQuestion(submittedQuestion || question, resolutionTokens);
  };

  return { handleSubmit, handleClarification, handleRetry };
}

export function useLeadReportAssistantController(): LeadReportAssistantController {
  const { exchange, setExchange, submitQuestion } = useLeadReportAssistantStore();
  const { question, requestState, outcome } = exchange;
  const updateExchange = (changes: Partial<typeof exchange>) => {
    setExchange((currentExchange) => ({ ...currentExchange, ...changes }));
  };
  const setQuestion = (nextQuestion: string) => {
    updateExchange({ question: nextQuestion });
  };

  return {
    question,
    outcome,
    isBusy: requestState === "pending",
    isError: requestState === "error",
    showResult: requestState !== "pending" && (outcome !== null || requestState === "error"),
    setQuestion,
    ...createAskHandlers(exchange, submitQuestion),
  };
}
