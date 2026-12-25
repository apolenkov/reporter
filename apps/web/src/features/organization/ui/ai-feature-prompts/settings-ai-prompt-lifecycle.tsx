import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AiFeatureKey, AiPromptBundleRead, AiPromptContents } from "@weeklyreport/shared";
import { type ComponentProps, type JSX, type ReactNode, useCallback } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { PromptActions } from "./settings-ai-prompt-actions";

type PromptLifecycleProps = Readonly<{
  featureKey: AiFeatureKey;
  selected: AiPromptBundleRead;
  base: AiPromptBundleRead | null;
  selectedInstructions: AiPromptContents;
  dirty: boolean;
  active: AiPromptBundleRead | null;
  onSelectionChange: (bundle: AiPromptBundleRead | null) => void;
  onDirtyChange: (dirty: boolean) => void;
  onRefresh: () => Promise<unknown>;
  children: (busy: boolean) => ReactNode;
}>;

const isCurrentServing = (bundle: AiPromptBundleRead): boolean =>
  bundle.servingStatus === "current";

const isDisposable = (bundle: AiPromptBundleRead): boolean =>
  bundle.lifecycle === "draft" || bundle.lifecycle === "failed";

const canDraftRevision = (
  base: AiPromptBundleRead | null,
  selected: AiPromptBundleRead,
  busy: boolean,
): boolean => Boolean(base) && isCurrentServing(selected) && !busy;

const canActivateRevision = (
  selected: AiPromptBundleRead,
  busy: boolean,
  dirty: boolean,
): boolean =>
  ["draft", "failed", "validated"].includes(selected.lifecycle) &&
  isCurrentServing(selected) &&
  !busy &&
  !dirty;

const canRestoreRevision = (selected: AiPromptBundleRead, busy: boolean, dirty: boolean): boolean =>
  selected.lifecycle === "superseded" && isCurrentServing(selected) && !busy && !dirty;

const canDiscardRevision = (selected: AiPromptBundleRead): boolean =>
  isDisposable(selected) && isCurrentServing(selected);

type LifecycleSteps = Readonly<{
  onSelectionChange: (bundle: AiPromptBundleRead | null) => void;
  onDirtyChange: (dirty: boolean) => void;
  refreshQueries: () => Promise<void>;
}>;

function useRefreshPrompts(onRefresh: () => Promise<unknown>) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await onRefresh();
    void queryClient.invalidateQueries(trpc.admin.aiPrompts.list.pathFilter());
  }, [onRefresh, queryClient, trpc]);
}

function useDraftMutation({ onSelectionChange, onDirtyChange, refreshQueries }: LifecycleSteps) {
  const t = useTranslations("adminOrg");
  const trpc = useTRPC();
  return useMutation(
    trpc.admin.aiPrompts.draft.mutationOptions({
      onSuccess: (bundle) => {
        onSelectionChange(bundle);
        onDirtyChange(false);
        void refreshQueries();
        toast.success(t("prompts.toastDraftSaved"));
      },
      onError: () => toast.error(t("prompts.toastDraftFailed")),
    }),
  );
}

// The confirmed actions share one aftermath: the edit is settled and the list reloads.
function settleEdit({ onDirtyChange, refreshQueries }: LifecycleSteps) {
  return (message: string) => {
    onDirtyChange(false);
    void refreshQueries();
    toast.success(message);
  };
}

function useConfirmedMutations(active: AiPromptBundleRead | null, steps: LifecycleSteps) {
  const t = useTranslations("adminOrg");
  const trpc = useTRPC();
  const settle = settleEdit(steps);
  const activate = useMutation(
    trpc.admin.aiPrompts.activate.mutationOptions({
      onSuccess: () => {
        settle(t("prompts.toastActivated"));
      },
    }),
  );
  const restore = useMutation(
    trpc.admin.aiPrompts.restore.mutationOptions({
      onSuccess: () => {
        settle(t("prompts.toastRestored"));
      },
    }),
  );
  const discard = useMutation(
    trpc.admin.aiPrompts.discard.mutationOptions({
      onSuccess: () => {
        steps.onSelectionChange(active);
        settle(t("prompts.toastDiscarded"));
      },
    }),
  );
  return { activate, restore, discard };
}

type PromptMutationState = Pick<
  ComponentProps<typeof PromptActions>,
  | "draftPending"
  | "activatePending"
  | "restorePending"
  | "discardPending"
  | "failures"
  | "onDraft"
  | "onConfirmationOpen"
  | "onConfirmed"
>;

// The confirmation window stays open and names the reason, so no toast repeats it.
function promptFailures(
  confirmed: ReturnType<typeof useConfirmedMutations>,
  t: AppTranslator<"adminOrg">,
): PromptMutationState["failures"] {
  return {
    activate: mutationFailure(confirmed.activate.error, t("prompts.toastActivateFailed")),
    restore: mutationFailure(confirmed.restore.error, t("prompts.toastRestoreFailed")),
    discard: mutationFailure(confirmed.discard.error, t("prompts.toastDiscardFailed")),
  };
}

function usePromptLifecycleMutations(lifecycle: PromptLifecycleProps): PromptMutationState {
  const { featureKey, selected, base, selectedInstructions, active } = lifecycle;
  const t = useTranslations("adminOrg");
  const refreshQueries = useRefreshPrompts(lifecycle.onRefresh);
  const { onSelectionChange, onDirtyChange } = lifecycle;
  const steps = { onSelectionChange, onDirtyChange, refreshQueries };
  const draft = useDraftMutation(steps);
  const confirmed = useConfirmedMutations(active, steps);
  const { activate, restore, discard } = confirmed;
  return {
    draftPending: draft.isPending,
    activatePending: activate.isPending,
    restorePending: restore.isPending,
    discardPending: discard.isPending,
    failures: promptFailures(confirmed, t),
    onDraft: () => {
      if (!base) return;
      draft.mutate({ featureKey, baseRevisionId: base.id, promptContents: selectedInstructions });
    },
    onConfirmationOpen: (confirmation) => {
      confirmed[confirmation].reset();
    },
    onConfirmed: (confirmation, close) => {
      confirmed[confirmation].mutate({ featureKey, revisionId: selected.id }, { onSuccess: close });
    },
  };
}

type LifecycleActionsProps = Readonly<{
  lifecycle: PromptLifecycleProps;
  mutations: PromptMutationState;
  busy: boolean;
}>;

function LifecycleActions({ lifecycle, mutations, busy }: LifecycleActionsProps) {
  const { selected, base, dirty } = lifecycle;
  return (
    <PromptActions
      busy={busy}
      canDraft={canDraftRevision(base, selected, busy)}
      canActivate={canActivateRevision(selected, busy, dirty)}
      canRestore={canRestoreRevision(selected, busy, dirty)}
      canDiscard={canDiscardRevision(selected)}
      draftPending={mutations.draftPending}
      activatePending={mutations.activatePending}
      restorePending={mutations.restorePending}
      discardPending={mutations.discardPending}
      dirty={dirty}
      onDraft={mutations.onDraft}
      failures={mutations.failures}
      onConfirmationOpen={mutations.onConfirmationOpen}
      onConfirmed={mutations.onConfirmed}
    />
  );
}

export function SettingsAiPromptLifecycle(props: PromptLifecycleProps): JSX.Element {
  const mutations = usePromptLifecycleMutations(props);
  const busy =
    mutations.draftPending ||
    mutations.activatePending ||
    mutations.restorePending ||
    mutations.discardPending;

  return (
    <>
      {props.children(busy)}
      <LifecycleActions lifecycle={props} mutations={mutations} busy={busy} />
    </>
  );
}
