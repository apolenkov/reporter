"use client";

import type {
  AiProviderConfigurationRead,
  AiProviderControlRead,
  AiProviderDraft,
} from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { ConfirmationDialog } from "../../../shared/ui/dialogs/confirmation-dialog";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import { useStaleReadsCovered } from "../../../shared/ui/feedback/stale-data/stale-reads-registry";
import { AiProviderCardFeedback } from "./ai-provider-card-feedback";
import {
  type AiProviderCardState,
  type AiProviderView,
  getAiProviderView,
  mutationsAreBusy,
  observeMessage,
  type RevisionEditing,
  useAiProviderCardState,
  useRevisionEditing,
} from "./ai-provider-card-state";
import { AiProviderDiagnostics, AiProviderLoadError } from "./ai-provider-diagnostics";
import { AiProviderForm, toAiProviderForm } from "./ai-provider-form-actions/ai-provider-form";
import { selectObservedRevision } from "./ai-provider-form-actions/ai-provider-revision-selection";
import { AiProviderSkeleton } from "./ai-provider-form-actions/ai-provider-skeleton";
import { AiProviderStateSummary } from "./ai-provider-form-actions/ai-provider-state-summary";
import type { AiProviderMutations } from "./ai-provider-mutations/ai-provider-mutations";

type AiProviderCardContentProps = Readonly<{
  data: AiProviderControlRead;
  savedRevision: AiProviderConfigurationRead | null;
  message: string | null;
  operationFailed?: boolean;
  mutations: AiProviderMutations;
  onSave: (draft: AiProviderDraft) => void;
  onDirtyChange?: ((dirty: boolean) => void) | undefined;
}>;

function cancelEditing(
  stopEditing: () => void,
  onDirtyChange?: (dirty: boolean) => void,
): () => void {
  return () => {
    onDirtyChange?.(false);
    stopEditing();
  };
}

type EditorSectionProps = Pick<
  AiProviderCardContentProps,
  "data" | "mutations" | "onSave" | "onDirtyChange"
> & {
  readonly revision: AiProviderConfigurationRead | null;
  readonly busy: boolean;
  readonly onCancelEdit: (() => void) | undefined;
};

function EditorSection({ data, mutations, revision, ...props }: EditorSectionProps) {
  const revisionId = revision?.id ?? null;
  return (
    <AiProviderForm
      key={revisionId ?? "new"}
      initial={toAiProviderForm(revision)}
      revision={revision}
      revisionId={revisionId}
      availability={data.availability}
      profileCapabilities={data.profileCapabilities}
      busy={props.busy}
      savePending={mutations.save.isPending}
      testPending={mutations.test.isPending}
      activatePending={mutations.activate.isPending}
      disablePending={mutations.disable.isPending}
      onSave={props.onSave}
      onTest={(id) => {
        mutations.test.mutate({ revisionId: id });
      }}
      onActivate={(id) => {
        mutations.activate.mutate({ revisionId: id });
      }}
      onDisable={() => {
        mutations.disable.mutate();
      }}
      onCancelEdit={props.onCancelEdit}
      onDirtyChange={props.onDirtyChange}
    />
  );
}

function DisableConfirmation({
  open,
  onClose,
  onConfirm,
}: Readonly<{ open: boolean; onClose: () => void; onConfirm: () => void }>) {
  const t = useTranslations("adminAi");
  return (
    <ConfirmationDialog
      open={open}
      onClose={onClose}
      onConfirm={onConfirm}
      title={t("disableTitle")}
      description={t("disableDescription")}
      confirmLabel={t("disableConfirm")}
    />
  );
}

interface CardState extends RevisionEditing, AiProviderView {
  readonly revision: AiProviderConfigurationRead | null;
  readonly observedMessage: string | null;
}

function useCardContent({
  data,
  savedRevision,
  message,
}: Pick<AiProviderCardContentProps, "data" | "savedRevision" | "message">): CardState {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  const revision = selectObservedRevision(data, savedRevision);
  const observedMessage = observeMessage(revision, {
    message,
    queuedMessage: t("messages.testQueued"),
    locale,
  });
  const editingState = useRevisionEditing(revision);
  const view = getAiProviderView(revision, editingState.editing);
  return { revision, observedMessage, ...editingState, ...view };
}

function CardDiagnostics({
  revision,
  data,
  mutations,
}: Pick<AiProviderCardContentProps, "data" | "mutations"> & {
  readonly revision: AiProviderConfigurationRead | null;
}) {
  if (!revision) return null;
  return (
    <AiProviderDiagnostics
      revision={revision}
      data={data}
      mutations={mutations}
      allBusy={mutationsAreBusy(mutations)}
    />
  );
}

function StateSummary({
  state,
  data,
  busy,
}: Readonly<{ state: CardState; data: AiProviderControlRead; busy: boolean }>) {
  return (
    <AiProviderStateSummary
      lifecycle={state.lifecycle}
      availability={data.availability}
      revision={state.revision}
      onEdit={() => {
        state.startEditing();
      }}
      onDisable={() => {
        state.setDisableRequested(true);
      }}
      disablePending={busy}
      showActiveActions={state.activeReadOnly}
    />
  );
}

function DisableRequest({
  state,
  mutations,
}: Readonly<{ state: CardState; mutations: AiProviderMutations }>) {
  const close = () => {
    state.setDisableRequested(false);
  };
  return (
    <DisableConfirmation
      open={state.disableRequested}
      onClose={close}
      onConfirm={() => {
        mutations.disable.mutate();
        close();
      }}
    />
  );
}

export function AiProviderCardContent(props: AiProviderCardContentProps): JSX.Element {
  const { data, mutations, onDirtyChange, operationFailed = false } = props;
  const state = useCardContent(props);
  const { revision, activeReadOnly } = state;
  const allBusy = mutationsAreBusy(mutations);
  const cancel = state.editing ? cancelEditing(state.stopEditing, onDirtyChange) : undefined;

  return (
    <div data-testid="integration-row-ai">
      <StateSummary state={state} data={data} busy={allBusy} />
      {!activeReadOnly && (
        <EditorSection {...props} revision={revision} busy={allBusy} onCancelEdit={cancel} />
      )}
      <DisableRequest state={state} mutations={mutations} />
      <AiProviderCardFeedback
        revision={revision}
        message={state.observedMessage}
        operationFailed={operationFailed}
      />
      <CardDiagnostics revision={revision} data={data} mutations={mutations} />
    </div>
  );
}

type AiProviderCardProps = Readonly<{
  onRetryCatalog?: (() => void) | undefined;
  onRefreshDependents?: (() => Promise<unknown>) | (() => void);
  onDirtyChange?: ((dirty: boolean) => void) | undefined;
}>;

function StaleProvider({ aiQ }: Readonly<{ aiQ: AiProviderCardState["aiQ"] }>) {
  const covered = useStaleReadsCovered();
  if (covered || !aiQ.isError) return null;
  return (
    <StaleDataNotice
      updatedAt={aiQ.dataUpdatedAt}
      retrying={aiQ.isFetching}
      onRetry={() => void aiQ.refetch()}
    />
  );
}

function LoadedCard({
  card,
  data,
  onDirtyChange,
}: Readonly<{
  card: AiProviderCardState;
  data: AiProviderControlRead;
  onDirtyChange: ((dirty: boolean) => void) | undefined;
}>) {
  const { mutations } = card;
  return (
    <>
      <StaleProvider aiQ={card.aiQ} />
      <AiProviderCardContent
        data={data}
        savedRevision={card.savedRevision}
        message={card.message}
        operationFailed={card.operationFailed}
        mutations={mutations}
        onSave={(draft) => {
          mutations.save.mutate(draft);
        }}
        onDirtyChange={onDirtyChange}
      />
    </>
  );
}

export function AiProviderCard({
  onRetryCatalog,
  onRefreshDependents,
  onDirtyChange,
}: AiProviderCardProps = {}): JSX.Element {
  const card = useAiProviderCardState(onRefreshDependents);
  const { aiQ } = card;

  if (!aiQ.data) {
    if (!aiQ.isError) return <AiProviderSkeleton />;
    return (
      <AiProviderSkeleton
        error={
          <AiProviderLoadError
            isFetching={aiQ.isFetching}
            onRetry={() => {
              void aiQ.refetch();
              onRetryCatalog?.();
            }}
          />
        }
      />
    );
  }
  return <LoadedCard card={card} data={aiQ.data} onDirtyChange={onDirtyChange} />;
}
