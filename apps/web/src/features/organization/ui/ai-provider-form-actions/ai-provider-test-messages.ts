import type { AiProviderConfigurationRead } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import type { AppTranslator } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";

const CAPABILITY_KEYS = {
  authentication: "messages.capabilities.authentication",
  structured_planner: "messages.capabilities.structured_planner",
  planner_tool_call: "messages.capabilities.planner_tool_call",
  structured_answer: "messages.capabilities.structured_answer",
  token_usage: "messages.capabilities.token_usage",
  batch_embeddings: "messages.capabilities.batch_embeddings",
} as const;

const FAILURE_KEYS = new Map([
  ["tool_use_failed", "messages.failures.toolUseFailed"],
  ["rate_limit_exceeded", "messages.failures.rateLimit"],
  ["provider_http_429", "messages.failures.rateLimit"],
  ["provider_authentication_failed", "messages.failures.authFailed"],
  ["OpenAiCompatibleProtocolError", "messages.failures.protocolError"],
  ["ReportAssistantProviderError", "messages.failures.providerError"],
] as const);

type FailureCode = typeof FAILURE_KEYS extends Map<infer Code, unknown> ? Code : never;

const isKnownFailure = (code: string | undefined): code is FailureCode =>
  code !== undefined && (FAILURE_KEYS as ReadonlyMap<string, unknown>).has(code);

const failureDescription = (
  failureCode: string | undefined,
  t: AppTranslator<"adminAi">,
): string => {
  const key = isKnownFailure(failureCode) ? FAILURE_KEYS.get(failureCode) : undefined;
  return t(key ?? "messages.failures.generic");
};

type CapabilityTestResult = NonNullable<AiProviderConfigurationRead["testResult"]>;
type CapabilityLane = CapabilityTestResult["generation"] | CapabilityTestResult["embeddings"];

interface LabelledLane {
  readonly label: string;
  readonly lane: CapabilityLane;
}

const laneMessage = ({ label, lane }: LabelledLane, t: AppTranslator<"adminAi">): string | null => {
  const failed = lane.capabilities.find(({ status }) => status === "failed");
  if (failed) {
    return t("messages.laneCapabilityFailed", {
      lane: label,
      capability: t(CAPABILITY_KEYS[failed.capability]),
      description: failureDescription(failed.failureCode, t),
    });
  }
  return lane.status === "failed" ? t("messages.laneChecksFailed", { lane: label }) : null;
};

const failedLaneMessage = (
  revision: AiProviderConfigurationRead,
  result: CapabilityTestResult,
  t: AppTranslator<"adminAi">,
): string => {
  const generation = { label: t("messages.laneGeneration"), lane: result.generation };
  const lanes =
    revision.embeddings.mode === "reuse_generation"
      ? [generation]
      : [generation, { label: t("messages.laneEmbeddings"), lane: result.embeddings }];
  const messages = lanes
    .map((lane) => laneMessage(lane, t))
    .filter((message): message is string => message !== null);
  return messages[0] ?? t("messages.incompleteResult");
};

export const capabilityTestMessage = (
  revision: AiProviderConfigurationRead,
  t: AppTranslator<"adminAi">,
): string => {
  const result = revision.testResult;
  if (!result) return t("messages.testFailed");
  if (result.status === "passed") {
    return t("messages.testPassed");
  }
  if (result.status === "inconclusive") {
    return revision.embeddings.mode === "reuse_generation"
      ? t("messages.inconclusiveShared")
      : t("messages.inconclusiveSeparate");
  }
  return failedLaneMessage(revision, result, t);
};

type Execution = NonNullable<AiProviderConfigurationRead["latestExecution"]>;

const settledMessage = (execution: Execution, t: AppTranslator<"adminAi">): string | null => {
  if (execution.outcome === "inconclusive") {
    return t("messages.testInconclusiveTemp");
  }
  if (execution.outcome !== "configuration_error") return null;
  return execution.failureCode === "provider_authentication_failed"
    ? t("messages.authFailed")
    : t("messages.configRejected");
};

export const providerTestExecutionMessage = (
  revision: AiProviderConfigurationRead,
  locale: AppLocale = "en",
): string | null => {
  const t = createTranslatorFor(locale, "adminAi");
  const execution = revision.latestExecution;
  if (!execution) return null;
  if (execution.state === "queued") {
    return t("messages.testQueued");
  }
  if (execution.state === "running") {
    return t("messages.testRunning");
  }
  return settledMessage(execution, t) ?? capabilityTestMessage(revision, t);
};
