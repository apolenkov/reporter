"use client";

import {
  type AiPromptBundleRead,
  type AiPromptContents,
  type AiPromptFeatureRead,
} from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { type JSX, useEffect, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useReportDirty } from "../../../../shared/hooks/drafts/use-report-dirty";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { SettingsAiPromptLifecycle } from "./settings-ai-prompt-lifecycle";
import { PromptEditor, PromptHistory } from "./settings-ai-prompt-sections";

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

function useFeaturePromptState(feature: AiPromptFeatureRead) {
  const source = feature.control.latestRevision ?? feature.control.activeBundle;
  const [selectedId, setSelectedId] = useState<string | null>(source?.id ?? null);
  const [instructions, setInstructions] = useState<AiPromptContents | null>(
    source?.promptContents ?? null,
  );
  const [dirty, setDirty] = useState(false);
  const [pendingSelection, setPendingSelection] = useState<AiPromptBundleRead | null>(null);
  const lastSeeded = useRef<AiPromptBundleRead | null>(source);
  useEffect(() => {
    if (source && !dirty && source !== lastSeeded.current) {
      lastSeeded.current = source;
      const retained = feature.control.history.find((bundle) => bundle.id === selectedId) ?? source;
      setSelectedId(retained.id);
      setInstructions(retained.promptContents);
    }
  }, [dirty, feature.control.history, selectedId, source]);

  const selected =
    feature.control.history.find((bundle) => bundle.id === selectedId) ??
    feature.control.latestRevision ??
    feature.control.activeBundle;
  const active = feature.control.activeBundle;
  const base =
    feature.control.history.find(
      (bundle) =>
        bundle.servingStatus === "current" &&
        ["active", "validated", "superseded"].includes(bundle.lifecycle),
    ) ?? null;
  const selectedInstructions = instructions ?? selected?.promptContents ?? null;
  const hasChanges =
    dirty &&
    selected !== null &&
    selectedInstructions !== null &&
    JSON.stringify(selectedInstructions) !== JSON.stringify(selected.promptContents);
  const selectVersionImmediately = (bundle: AiPromptBundleRead) => {
    setDirty(false);
    setSelectedId(bundle.id);
    setInstructions(bundle.promptContents);
  };
  const selectVersion = (bundle: AiPromptBundleRead) => {
    if (hasChanges) {
      setPendingSelection(bundle);
      return;
    }
    selectVersionImmediately(bundle);
  };
  const updateInstruction = (slot: keyof AiPromptContents, value: string) => {
    if (!selectedInstructions) return;
    setDirty(true);
    setInstructions((current) => ({
      ...(current ?? selectedInstructions),
      [slot]: value,
    }));
  };
  const handleLifecycleSelection = (bundle: AiPromptBundleRead | null) => {
    setSelectedId(bundle?.id ?? null);
    setInstructions(bundle?.promptContents ?? null);
  };
  return {
    updateInstruction,
    handleLifecycleSelection,
    hasChanges,
    setDirty,
    pendingSelection,
    setPendingSelection,
    selected,
    active,
    base,
    selectedInstructions,
    selectVersionImmediately,
    selectVersion,
  };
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
    </div>
  );
}

export function SettingsAiFeatureDetail({
  feature,
  onRefresh,
  onDirtyChange,
}: FeatureDetailProps): JSX.Element {
  const t = useTranslations("adminOrg");
  const {
    hasChanges,
    setDirty,
    pendingSelection,
    setPendingSelection,
    selected,
    active,
    base,
    selectedInstructions,
    selectVersionImmediately,
    selectVersion,
    updateInstruction,
    handleLifecycleSelection,
  } = useFeaturePromptState(feature);
  useReportDirty(hasChanges, onDirtyChange);

  if (!selectedInstructions || !selected) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">{t("prompts.noBaseline")}</p>
    );
  }

  return (
    <div className="space-y-6">
      <FeatureDetailHeader feature={feature} selected={selected} />
      <SettingsAiPromptLifecycle
        featureKey={feature.featureKey}
        selected={selected}
        base={base}
        selectedInstructions={selectedInstructions}
        dirty={hasChanges}
        active={active}
        onSelectionChange={handleLifecycleSelection}
        onDirtyChange={setDirty}
        onRefresh={onRefresh}
      >
        {(busy) => (
          <div className="max-w-4xl">
            <PromptEditor
              feature={feature}
              instructions={selectedInstructions}
              busy={busy}
              onChange={updateInstruction}
            />
          </div>
        )}
      </SettingsAiPromptLifecycle>

      <PromptHistory
        history={feature.control.history}
        active={active}
        selected={selected}
        dirty={hasChanges}
        onSelect={selectVersion}
      />
      <ConfirmationDialog
        open={pendingSelection !== null}
        onClose={() => {
          setPendingSelection(null);
        }}
        onConfirm={() => {
          if (pendingSelection) selectVersionImmediately(pendingSelection);
          setPendingSelection(null);
        }}
        title={t("prompts.discardUnsavedTitle")}
        description={t("prompts.discardUnsavedDescription")}
        confirmLabel={t("prompts.discardUnsavedConfirm")}
        variant="destructive"
      />
    </div>
  );
}
