"use client";

import {
  type AiPromptBundleRead,
  type AiPromptContents,
  type AiPromptFeatureRead,
} from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useReportDirty } from "../../../../shared/hooks/drafts/use-report-dirty";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { SettingsAiPromptLifecycle } from "./settings-ai-prompt-lifecycle";
import { PromptEditor, PromptHistory } from "./settings-ai-prompt-sections";
import { type FeaturePromptState, useFeaturePromptState } from "./use-feature-prompt-state";

type FeatureDetailProps = Readonly<{
  feature: AiPromptFeatureRead;
  onRefresh: () => Promise<unknown>;
  onDirtyChange?: ((dirty: boolean) => void) | undefined;
}>;

function lifecycleLabel(
  lifecycle: AiPromptBundleRead["lifecycle"],
  t: AppTranslator<"adminOrg">,
): string {
  switch (lifecycle) {
    case "draft":
      return t("prompts.lifecycle.draft");
    case "validated":
      return t("prompts.lifecycle.validated");
    case "active":
      return t("prompts.lifecycle.active");
    case "superseded":
      return t("prompts.lifecycle.superseded");
    case "failed":
      return t("prompts.lifecycle.failed");
  }
}

function RevisionStatus({ selected }: Readonly<{ selected: AiPromptBundleRead }>) {
  const t = useTranslations("adminOrg");
  return (
    <div className="flex flex-col items-end gap-1">
      <Badge tone="plain" className="border border-[var(--color-border)] px-3 py-1">
        {t("prompts.revisionBadge", {
          lifecycle: lifecycleLabel(selected.lifecycle, t),
          revision: selected.revision,
        })}
      </Badge>
      <span
        className="text-xs font-semibold text-[var(--color-muted-foreground)]"
        data-testid="ai-prompt-serving-status"
      >
        {selected.servingStatus === "current"
          ? t("prompts.servingCurrent")
          : t("prompts.servingIncompatible")}
      </span>
    </div>
  );
}

function FeatureDetailHeader({
  feature,
  selected,
}: Readonly<{
  feature: AiPromptFeatureRead;
  selected: AiPromptBundleRead;
}>) {
  const t = useTranslations("adminOrg");
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h3 className="text-lg font-semibold text-[var(--color-foreground)]">
          {feature.displayName}
        </h3>
        <p className="mt-1 max-w-2xl text-sm text-[var(--color-muted-foreground)]">
          {t("prompts.descriptionSuffix", { description: feature.description })}
        </p>
      </div>
      <RevisionStatus selected={selected} />
    </div>
  );
}

type LoadedFeature = Readonly<{
  feature: AiPromptFeatureRead;
  state: FeaturePromptState;
  selected: AiPromptBundleRead;
  instructions: AiPromptContents;
  onRefresh: () => Promise<unknown>;
}>;

function FeatureLifecycle({ feature, state, selected, instructions, onRefresh }: LoadedFeature) {
  return (
    <SettingsAiPromptLifecycle
      featureKey={feature.featureKey}
      selected={selected}
      base={state.base}
      selectedInstructions={instructions}
      dirty={state.hasChanges}
      active={state.active}
      onSelectionChange={state.handleLifecycleSelection}
      onDirtyChange={state.setDirty}
      onRefresh={onRefresh}
    >
      {(busy) => (
        <div className="max-w-4xl">
          <PromptEditor
            feature={feature}
            instructions={instructions}
            busy={busy}
            onChange={state.updateInstruction}
          />
        </div>
      )}
    </SettingsAiPromptLifecycle>
  );
}

function FeatureHistory({
  feature,
  state,
  selected,
}: Pick<LoadedFeature, "feature" | "state" | "selected">) {
  return (
    <PromptHistory
      history={feature.control.history}
      active={state.active}
      selected={selected}
      dirty={state.hasChanges}
      onSelect={state.selectVersion}
    />
  );
}

function DiscardPromptEdits({ state }: { readonly state: FeaturePromptState }) {
  const t = useTranslations("adminOrg");
  const { pendingSelection, setPendingSelection } = state;
  return (
    <ConfirmationDialog
      open={pendingSelection !== null}
      onClose={() => {
        setPendingSelection(null);
      }}
      onConfirm={() => {
        if (pendingSelection) state.selectVersionImmediately(pendingSelection);
        setPendingSelection(null);
      }}
      title={t("prompts.discardUnsavedTitle")}
      description={t("prompts.discardUnsavedDescription")}
      confirmLabel={t("prompts.discardUnsavedConfirm")}
      variant="destructive"
    />
  );
}

export function SettingsAiFeatureDetail({
  feature,
  onRefresh,
  onDirtyChange,
}: FeatureDetailProps): JSX.Element {
  const t = useTranslations("adminOrg");
  const state = useFeaturePromptState(feature);
  const { selected, selectedInstructions } = state;
  useReportDirty(state.hasChanges, onDirtyChange);

  if (!selectedInstructions || !selected) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">{t("prompts.noBaseline")}</p>
    );
  }

  const loaded = { feature, state, onRefresh };
  return (
    <div className="space-y-6">
      <FeatureDetailHeader feature={feature} selected={selected} />
      <FeatureLifecycle {...loaded} selected={selected} instructions={selectedInstructions} />
      <FeatureHistory feature={feature} state={state} selected={selected} />
      <DiscardPromptEdits state={state} />
    </div>
  );
}
