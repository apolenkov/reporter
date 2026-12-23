"use client";

import { useMutation } from "@tanstack/react-query";
import type { AiProviderConfigurationRead } from "@weeklyreport/shared";
import type { Dispatch, SetStateAction } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import type { TRPCMutationResult, TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";

export const AI_PROVIDER_TEST_QUEUED_MESSAGE = "Provider test queued.";

const CAPABILITY_KEYS = {
  authentication: "messages.capabilities.authentication",
  structured_planner: "messages.capabilities.structured_planner",
  planner_tool_call: "messages.capabilities.planner_tool_call",
  structured_answer: "messages.capabilities.structured_answer",
  token_usage: "messages.capabilities.token_usage",
  batch_embeddings: "messages.capabilities.batch_embeddings",
} as const;

const failureDescription = (
  failureCode: string | undefined,
  t: AppTranslator<"adminAi">,
): string => {
  if (failureCode === "tool_use_failed") {
    return t("messages.failures.toolUseFailed");
  }
  if (failureCode === "rate_limit_exceeded" || failureCode === "provider_http_429") {
    return t("messages.failures.rateLimit");
  }
  if (failureCode === "provider_authentication_failed") {
    return t("messages.failures.authFailed");
  }
  if (failureCode === "OpenAiCompatibleProtocolError") {
    return t("messages.failures.protocolError");
  }
  if (failureCode === "ReportAssistantProviderError") {
    return t("messages.failures.providerError");
  }
  return t("messages.failures.generic");
};

type CapabilityTestResult = NonNullable<AiProviderConfigurationRead["testResult"]>;
type CapabilityLane = CapabilityTestResult["generation"] | CapabilityTestResult["embeddings"];

const capabilityTestMessage = (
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
  const laneMessage = (laneLabel: string, lane: CapabilityLane): string | null => {
    const failed = lane.capabilities.find(({ status }) => status === "failed");
    if (failed) {
      return t("messages.laneCapabilityFailed", {
        lane: laneLabel,
        capability: t(CAPABILITY_KEYS[failed.capability]),
        description: failureDescription(failed.failureCode, t),
      });
    }
    if (lane.status === "failed") {
      return t("messages.laneChecksFailed", { lane: laneLabel });
    }
    return null;
  };
  const messages = [
    laneMessage(t("messages.laneGeneration"), result.generation),
    ...(revision.embeddings.mode === "reuse_generation"
      ? []
      : [laneMessage(t("messages.laneEmbeddings"), result.embeddings)]),
  ].filter((message): message is string => message !== null);
  return messages[0] ?? t("messages.incompleteResult");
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
  if (execution.outcome === "inconclusive") {
    return t("messages.testInconclusiveTemp");
  }
  if (execution.outcome === "configuration_error") {
    return execution.failureCode === "provider_authentication_failed"
      ? t("messages.authFailed")
      : t("messages.configRejected");
  }
  return capabilityTestMessage(revision, t);
};

type AiProviderMutationsInput = Readonly<{
  trpc: ReturnType<typeof useTRPC>;
  refresh: () => void;
  onActivationPendingChange: (operation: "activate" | "restore", pending: boolean) => void;
  setSavedRevision: Dispatch<SetStateAction<AiProviderConfigurationRead | null>>;
  setMessage: Dispatch<SetStateAction<string | null>>;
  setOperationFailed: Dispatch<SetStateAction<boolean>>;
}>;

interface AiProviderDraftMutations {
  readonly save: TRPCMutationResult<TRPCProxy["admin"]["aiProvider"]["save"]>;
  readonly test: TRPCMutationResult<TRPCProxy["admin"]["aiProvider"]["test"]>;
  readonly discard: TRPCMutationResult<TRPCProxy["admin"]["aiProvider"]["discard"]>;
}

interface AiProviderLifecycleMutations {
  readonly activate: TRPCMutationResult<TRPCProxy["admin"]["aiProvider"]["activate"]>;
  readonly disable: TRPCMutationResult<TRPCProxy["admin"]["aiProvider"]["disable"]>;
  readonly restore: TRPCMutationResult<TRPCProxy["admin"]["aiProvider"]["restore"]>;
}

export interface AiProviderMutations
  extends AiProviderDraftMutations, AiProviderLifecycleMutations {}

const useAiProviderDraftMutations = ({
  trpc,
  refresh,
  setSavedRevision,
  setMessage,
  setOperationFailed,
}: AiProviderMutationsInput): AiProviderDraftMutations => {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  const save = useMutation(
    trpc.admin.aiProvider.save.mutationOptions({
      onMutate: () => {
        setMessage(null);
        setOperationFailed(false);
      },
      onSuccess: (revision) => {
        setSavedRevision(revision);
        setMessage(t("messages.draftSaved"));
        setOperationFailed(false);
        toast.success(t("messages.draftSavedToast"));
        refresh();
      },
      onError: (error) => {
        setMessage(mutationErrorMessage(error, t("operationFailed")));
        setOperationFailed(true);
      },
    }),
  );
  const test = useMutation(
    trpc.admin.aiProvider.test.mutationOptions({
      onMutate: () => {
        setMessage(null);
        setOperationFailed(false);
      },
      onSuccess: (revision) => {
        setSavedRevision(revision);
        setMessage(
          providerTestExecutionMessage(revision, locale) ?? capabilityTestMessage(revision, t),
        );
        setOperationFailed(false);
        toast.success(t("messages.testQueuedToast"));
        refresh();
      },
      onError: (error) => {
        setMessage(mutationErrorMessage(error, t("operationFailed")));
        setOperationFailed(true);
      },
    }),
  );
  const discard = useMutation(
    trpc.admin.aiProvider.discard.mutationOptions({
      onMutate: () => {
        setMessage(null);
        setOperationFailed(false);
      },
      onSuccess: () => {
        setSavedRevision(null);
        setMessage(t("messages.discarded"));
        setOperationFailed(false);
        refresh();
      },
      onError: (error) => {
        setMessage(mutationErrorMessage(error, t("operationFailed")));
        setOperationFailed(true);
      },
    }),
  );

  return { save, test, discard };
};

const useAiProviderLifecycleMutations = ({
  trpc,
  refresh,
  onActivationPendingChange,
  setSavedRevision,
  setMessage,
  setOperationFailed,
}: AiProviderMutationsInput): AiProviderLifecycleMutations => {
  const t = useTranslations("adminAi");
  const activate = useMutation(
    trpc.admin.aiProvider.activate.mutationOptions({
      onMutate: () => {
        onActivationPendingChange("activate", true);
        setMessage(null);
        setOperationFailed(false);
        refresh();
      },
      onSuccess: () => {
        onActivationPendingChange("activate", false);
        setSavedRevision(null);
        setMessage(t("messages.activated"));
        setOperationFailed(false);
        refresh();
      },
      onError: (error) => {
        onActivationPendingChange("activate", false);
        setMessage(mutationErrorMessage(error, t("operationFailed")));
        setOperationFailed(true);
        refresh();
      },
    }),
  );
  const disable = useMutation(
    trpc.admin.aiProvider.disable.mutationOptions({
      onMutate: () => {
        setMessage(null);
        setOperationFailed(false);
      },
      onSuccess: () => {
        setMessage(t("messages.disabled"));
        setOperationFailed(false);
        refresh();
      },
      onError: (error) => {
        setMessage(mutationErrorMessage(error, t("operationFailed")));
        setOperationFailed(true);
      },
    }),
  );
  const restore = useMutation(
    trpc.admin.aiProvider.restore.mutationOptions({
      onMutate: () => {
        onActivationPendingChange("restore", true);
        setMessage(null);
        setOperationFailed(false);
        refresh();
      },
      onSuccess: () => {
        onActivationPendingChange("restore", false);
        setMessage(t("messages.restoring"));
        setOperationFailed(false);
        refresh();
      },
      onError: (error) => {
        onActivationPendingChange("restore", false);
        setMessage(mutationErrorMessage(error, t("operationFailed")));
        setOperationFailed(true);
        refresh();
      },
    }),
  );
  return { activate, disable, restore };
};

export const useAiProviderMutations = (input: AiProviderMutationsInput): AiProviderMutations => ({
  ...useAiProviderDraftMutations(input),
  ...useAiProviderLifecycleMutations(input),
});
