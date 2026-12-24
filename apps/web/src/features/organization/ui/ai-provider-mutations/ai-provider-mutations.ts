"use client";

import { useMutation } from "@tanstack/react-query";
import type { AiProviderConfigurationRead } from "@weeklyreport/shared";
import type { Dispatch, SetStateAction } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import type { TRPCMutationResult, TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import type { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { capabilityTestMessage, providerTestExecutionMessage } from "./ai-provider-test-messages";

export { providerTestExecutionMessage } from "./ai-provider-test-messages";

export const AI_PROVIDER_TEST_QUEUED_MESSAGE = "Provider test queued.";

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

interface Report {
  readonly t: AppTranslator<"adminAi">;
  readonly start: () => void;
  readonly succeed: (message: string | null) => void;
  readonly fail: (error: Parameters<typeof mutationErrorMessage>[0]) => void;
}

// What every operation shows: cleared on start, then its result or its error.
function useOperationReport({ setMessage, setOperationFailed }: AiProviderMutationsInput): Report {
  const t = useTranslations("adminAi");
  const succeed = (message: string | null) => {
    setMessage(message);
    setOperationFailed(false);
  };
  const start = () => {
    succeed(null);
  };
  const fail = (error: Parameters<typeof mutationErrorMessage>[0]) => {
    setMessage(mutationErrorMessage(error, t("operationFailed")));
    setOperationFailed(true);
  };
  return { t, start, succeed, fail };
}

type ReportedInput = AiProviderMutationsInput & Readonly<{ report: Report }>;

function useSaveMutation({ trpc, refresh, setSavedRevision, report }: ReportedInput) {
  return useMutation(
    trpc.admin.aiProvider.save.mutationOptions({
      onMutate: report.start,
      onSuccess: (revision) => {
        setSavedRevision(revision);
        report.succeed(report.t("messages.draftSaved"));
        toast.success(report.t("messages.draftSavedToast"));
        refresh();
      },
      onError: report.fail,
    }),
  );
}

function useTestMutation({ trpc, refresh, setSavedRevision, report }: ReportedInput) {
  const locale = useAppLocale();
  return useMutation(
    trpc.admin.aiProvider.test.mutationOptions({
      onMutate: report.start,
      onSuccess: (revision) => {
        setSavedRevision(revision);
        report.succeed(
          providerTestExecutionMessage(revision, locale) ??
            capabilityTestMessage(revision, report.t),
        );
        toast.success(report.t("messages.testQueuedToast"));
        refresh();
      },
      onError: report.fail,
    }),
  );
}

function useDiscardMutation({ trpc, refresh, setSavedRevision, report }: ReportedInput) {
  return useMutation(
    trpc.admin.aiProvider.discard.mutationOptions({
      onMutate: report.start,
      onSuccess: () => {
        setSavedRevision(null);
        report.succeed(report.t("messages.discarded"));
        refresh();
      },
      onError: report.fail,
    }),
  );
}

const useAiProviderDraftMutations = (input: AiProviderMutationsInput): AiProviderDraftMutations => {
  const reported = { ...input, report: useOperationReport(input) };
  const save = useSaveMutation(reported);
  const test = useTestMutation(reported);
  const discard = useDiscardMutation(reported);
  return { save, test, discard };
};

// Activation and restore run for long: the card polls while either is pending.
function trackedHandlers(operation: "activate" | "restore", input: ReportedInput) {
  const { refresh, onActivationPendingChange, report } = input;
  const settle = () => {
    onActivationPendingChange(operation, false);
  };
  return {
    settle,
    onMutate: () => {
      onActivationPendingChange(operation, true);
      report.start();
      refresh();
    },
    onError: (error: Parameters<Report["fail"]>[0]) => {
      settle();
      report.fail(error);
      refresh();
    },
  };
}

function useActivateMutation(input: ReportedInput) {
  const { trpc, refresh, setSavedRevision, report } = input;
  const { settle, onMutate, onError } = trackedHandlers("activate", input);
  return useMutation(
    trpc.admin.aiProvider.activate.mutationOptions({
      onMutate,
      onSuccess: () => {
        settle();
        setSavedRevision(null);
        report.succeed(report.t("messages.activated"));
        refresh();
      },
      onError,
    }),
  );
}

function useDisableMutation({ trpc, refresh, report }: ReportedInput) {
  return useMutation(
    trpc.admin.aiProvider.disable.mutationOptions({
      onMutate: report.start,
      onSuccess: () => {
        report.succeed(report.t("messages.disabled"));
        refresh();
      },
      onError: report.fail,
    }),
  );
}

function useRestoreMutation(input: ReportedInput) {
  const { trpc, refresh, report } = input;
  const { settle, onMutate, onError } = trackedHandlers("restore", input);
  return useMutation(
    trpc.admin.aiProvider.restore.mutationOptions({
      onMutate,
      onSuccess: () => {
        settle();
        report.succeed(report.t("messages.restoring"));
        refresh();
      },
      onError,
    }),
  );
}

const useAiProviderLifecycleMutations = (
  input: AiProviderMutationsInput,
): AiProviderLifecycleMutations => {
  const reported = { ...input, report: useOperationReport(input) };
  const activate = useActivateMutation(reported);
  const disable = useDisableMutation(reported);
  const restore = useRestoreMutation(reported);
  return { activate, disable, restore };
};

export const useAiProviderMutations = (input: AiProviderMutationsInput): AiProviderMutations => ({
  ...useAiProviderDraftMutations(input),
  ...useAiProviderLifecycleMutations(input),
});
