import type { AiComposedPromptSet } from "../../ai-prompts/index.js";
import type {
  AiProviderCapabilityRuntimeConfig,
  ResolvedProviderProfile,
} from "../../ai-provider/index.js";
import type { GroundedAnswerInput } from "../application/report-assistant/report-assistant.ports.js";
import { ReportAssistantProviderError } from "../application/report-assistant/report-assistant.ports.js";
import type { GroundingBundle } from "../domain/context-builder.js";
import {
  OpenAiCompatibleAnswerAdapter,
  type OpenAiCompatibleAnswerConfig,
} from "./openai-compatible.answer-adapter.js";
import type { OpenAiCompatibleReasoningConfig } from "./openai-compatible.reasoning.js";
import { type OpenAiCompatibleTransport } from "./openai-compatible/openai-compatible.transport.js";

const MAX_FAILURE_CODE_LENGTH = 80;
const SYNTHETIC_GROUNDING: GroundingBundle = {
  aggregates: {
    totalCount: 0,
    byKind: [],
    byPeriod: [],
    byAuthor: [],
    groups: [],
    supportingStatusFacts: [],
  },
  evidence: [],
  truncated: false,
  estimatedTokens: 0,
};

function failureCodeSource(error: unknown): string | null {
  if (error instanceof ReportAssistantProviderError) return error.providerCode ?? null;
  if (error instanceof Error) return error.name;
  return null;
}

export const safeFailureCode = (error: unknown): string => {
  const source = failureCodeSource(error);
  const normalized = (source ?? "capability_failed").replaceAll(/[^a-zA-Z0-9_.-]/gu, "_");
  return (normalized || "capability_failed").slice(0, MAX_FAILURE_CODE_LENGTH);
};

export type AnswerProbe = Readonly<{
  result: Readonly<{
    capability: "structured_answer";
    status: "passed" | "failed";
    failureCode?: string;
  }>;
}>;

const SYNTHETIC_ANSWER_INPUT: GroundedAnswerInput = {
  question: "Synthetic answer capability probe.",
  grounding: SYNTHETIC_GROUNDING,
};

export const probeReasoning = (
  profile: ResolvedProviderProfile["profile"],
  runtime: AiProviderCapabilityRuntimeConfig | undefined,
): OpenAiCompatibleReasoningConfig | undefined =>
  runtime
    ? { profile, mode: runtime.reasoningMode, customValue: runtime.reasoningCustomValue }
    : undefined;

const requireUsableAnswer = async (
  transport: OpenAiCompatibleTransport,
  config: OpenAiCompatibleAnswerConfig,
): Promise<void> => {
  const answerer = new OpenAiCompatibleAnswerAdapter(transport, config);
  const answer = await answerer.answer(SYNTHETIC_ANSWER_INPUT);
  if (answer.usage.totalTokens < 0) throw new Error("usage_invalid");
};

interface AnswerProbeSettings {
  readonly answerMaxTokens: number;
  readonly runtime: AiProviderCapabilityRuntimeConfig | undefined;
  readonly prompts: AiComposedPromptSet;
}

export const runAnswer = async (
  transport: OpenAiCompatibleTransport,
  profile: ResolvedProviderProfile,
  { answerMaxTokens, runtime, prompts }: AnswerProbeSettings,
): Promise<AnswerProbe> => {
  const reasoning = probeReasoning(profile.profile, runtime);
  try {
    await requireUsableAnswer(transport, {
      model: profile.answerModel,
      maxTokens: answerMaxTokens,
      prompts,
      ...(reasoning ? { reasoning } : {}),
    });
    return {
      result: { capability: "structured_answer", status: "passed" },
    };
  } catch (error) {
    if (error instanceof ReportAssistantProviderError) throw error;
    return {
      result: {
        capability: "structured_answer",
        status: "failed",
        failureCode: safeFailureCode(error),
      },
    };
  }
};
