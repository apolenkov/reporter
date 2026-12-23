"use client";

import { useQuery } from "@tanstack/react-query";
import type { AiProviderConfigurationRead } from "@weeklyreport/shared";
import { useEffect, useState } from "react";

import type { AppLocale } from "../../../i18n/config";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import {
  AI_PROVIDER_TEST_QUEUED_MESSAGE,
  type AiProviderMutations,
  providerTestExecutionMessage,
  useAiProviderMutations,
} from "./ai-provider-form-actions/ai-provider-mutations";
import { useSavedRevisionPin } from "./ai-provider-form-actions/ai-provider-revision-selection";

type ActivationOperation = "activate" | "restore";

const POLL_INTERVAL_MS = 1500;

export interface AiProviderView {
  readonly lifecycle: AiProviderConfigurationRead["lifecycle"] | "none";
  readonly activeReadOnly: boolean;
}

export const getAiProviderView = (
  revision: AiProviderConfigurationRead | null,
  editing: boolean,
): AiProviderView => ({
  lifecycle: revision ? revision.lifecycle : ("none" as const),
  activeReadOnly: revision ? revision.lifecycle === "active" && !editing : false,
});

export const mutationsAreBusy = (mutations: AiProviderMutations): boolean =>
  [
    mutations.save,
    mutations.test,
    mutations.discard,
    mutations.activate,
    mutations.disable,
    mutations.restore,
  ].some((mutation) => mutation.isPending);

const preparationIsPending = (revision: AiProviderConfigurationRead): boolean =>
  revision.lifecycle === "preparing" && revision.progress.finishedAt === null;

const needsPolling = (revision: AiProviderConfigurationRead): boolean =>
  preparationIsPending(revision) ||
  revision.latestExecution?.state === "queued" ||
  revision.latestExecution?.state === "running";

export interface RevisionEditing {
  readonly editing: boolean;
  readonly startEditing: () => void;
  readonly stopEditing: () => void;
  readonly disableRequested: boolean;
  readonly setDisableRequested: (requested: boolean) => void;
}

export function useRevisionEditing(revision: AiProviderConfigurationRead | null): RevisionEditing {
  const revisionId = revision?.id ?? null;
  const [editingActiveRevisionId, setEditingActiveRevisionId] = useState<string | null>(null);
  const [disableRequested, setDisableRequested] = useState(false);
  useEffect(() => {
    if (revision?.lifecycle !== "active" && editingActiveRevisionId !== null) {
      queueMicrotask(() => {
        setEditingActiveRevisionId(null);
      });
    }
  }, [editingActiveRevisionId, revision?.lifecycle]);
  const editing = revision?.lifecycle === "active" && editingActiveRevisionId === revisionId;
  return {
    editing,
    startEditing: () => {
      setEditingActiveRevisionId(revisionId);
    },
    stopEditing: () => {
      setEditingActiveRevisionId(null);
    },
    disableRequested,
    setDisableRequested,
  };
}

export interface ObservedMessage {
  readonly message: string | null;
  readonly queuedMessage: string;
  readonly locale: AppLocale;
}

export function observeMessage(
  revision: AiProviderConfigurationRead | null,
  { message, queuedMessage, locale }: ObservedMessage,
): string | null {
  const executionMessage = revision ? providerTestExecutionMessage(revision, locale) : null;
  return message === queuedMessage || message === AI_PROVIDER_TEST_QUEUED_MESSAGE
    ? (executionMessage ?? message)
    : (message ?? executionMessage);
}

// Polls while an activation, a preparation or a provider test is under way.
function useAiProviderQuery() {
  const [activationPending, setActivationPending] = useState({
    activate: false,
    restore: false,
  });
  const onActivationPendingChange = (operation: ActivationOperation, pending: boolean) => {
    setActivationPending((current) =>
      current[operation] === pending ? current : { ...current, [operation]: pending },
    );
  };
  const trpc = useTRPC();
  const aiQ = useQuery({
    ...trpc.admin.aiProvider.get.queryOptions(),
    refetchInterval: (query) =>
      activationPending.activate ||
      activationPending.restore ||
      query.state.data?.revisions.some(needsPolling)
        ? POLL_INTERVAL_MS
        : false,
  });
  return { trpc, aiQ, onActivationPendingChange };
}

export interface AiProviderCardState {
  readonly aiQ: ReturnType<typeof useAiProviderQuery>["aiQ"];
  readonly savedRevision: AiProviderConfigurationRead | null;
  readonly message: string | null;
  readonly operationFailed: boolean;
  readonly mutations: AiProviderMutations;
}

export function useAiProviderCardState(
  onRefreshDependents: (() => Promise<unknown>) | (() => void) | undefined,
): AiProviderCardState {
  const { trpc, aiQ, onActivationPendingChange } = useAiProviderQuery();
  // The pin records when the revision was saved so a post-save refetch that
  // still lacks it (external discard / history window) can retire it instead
  // of displaying a phantom revision forever.
  const { savedRevision, setSavedRevision } = useSavedRevisionPin(aiQ.data, aiQ.dataUpdatedAt);
  const [message, setMessage] = useState<string | null>(null);
  const [operationFailed, setOperationFailed] = useState(false);
  const mutations = useAiProviderMutations({
    trpc,
    onActivationPendingChange,
    refresh: () => {
      void aiQ.refetch();
      void onRefreshDependents?.();
    },
    setSavedRevision,
    setMessage,
    setOperationFailed,
  });
  return { aiQ, savedRevision, message, operationFailed, mutations };
}
