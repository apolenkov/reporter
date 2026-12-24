"use client";

import type { AiFeatureKey } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { TabsList, TabsTrigger } from "@weeklyreport/ui/components/ui/sheet/tabs";
import { type JSX, type ReactNode, type RefObject, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { useInlineEditUnloadGuard } from "../../../report-sections/client";

export type AiTabValue = "provider" | "features";

export interface AiSelectionValues {
  readonly tab?: AiTabValue;
  readonly feature?: AiFeatureKey;
}

export interface AiSelectionGuard {
  readonly activeTabRef: RefObject<HTMLButtonElement | null>;
  readonly pendingSelection: AiSelectionValues | null;
  readonly requestAiState: (values: AiSelectionValues) => void;
  readonly applyAiState: (values: AiSelectionValues) => void;
  readonly closeDiscard: () => void;
  readonly setActiveDirty: (dirty: boolean) => void;
  /** Asks before a link or a closed page drops the changed input. */
  readonly unloadGuardDialog: ReactNode;
}

export function useAiSelectionGuard(
  activeTab: AiTabValue,
  featureKey: AiFeatureKey | null,
  setAiState: (values: AiSelectionValues) => void,
): AiSelectionGuard {
  const [activeDirty, setActiveDirty] = useState(false);
  const unloadGuardDialog = useInlineEditUnloadGuard(activeDirty);
  const [pendingSelection, setPendingSelection] = useState<AiSelectionValues | null>(null);
  const activeTabRef = useRef<HTMLButtonElement>(null);
  const applyAiState = (values: AiSelectionValues) => {
    setPendingSelection(null);
    setActiveDirty(false);
    setAiState(values);
  };
  const requestAiState = (values: AiSelectionValues) => {
    if (!changesSelection(values, { tab: activeTab, feature: featureKey })) return;
    if (activeDirty) setPendingSelection(values);
    else applyAiState(values);
  };
  const closeDiscard = () => {
    setPendingSelection(null);
  };
  const actions = { requestAiState, applyAiState, closeDiscard, setActiveDirty };
  return { activeTabRef, pendingSelection, ...actions, unloadGuardDialog };
}

function changesSelection(
  { tab, feature }: AiSelectionValues,
  current: { readonly tab: AiTabValue; readonly feature: AiFeatureKey | null },
): boolean {
  if (tab !== undefined && tab !== current.tab) return true;
  return feature !== undefined && feature !== current.feature;
}

export function AiDiscardDialog({
  open,
  restoreFocusRef,
  onClose,
  onConfirm,
}: Readonly<{
  open: boolean;
  restoreFocusRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onConfirm: () => void;
}>): JSX.Element {
  const tLead = useTranslations("leadRecords");
  return (
    <ConfirmationDialog
      open={open}
      restoreFocusRef={restoreFocusRef}
      onClose={onClose}
      onConfirm={onConfirm}
      title={tLead("shared.dialogs.discardTitle")}
      description={tLead("shared.dialogs.discardDescription")}
      confirmLabel={tLead("shared.dialogs.discardConfirm")}
      cancelLabel={tLead("shared.dialogs.keepEditing")}
      variant="destructive"
    />
  );
}

export function ReadinessSummary({
  readiness,
}: Readonly<{ readiness: Readonly<{ provider: string; features: string }> }>): JSX.Element {
  const t = useTranslations("adminOrg");
  return (
    <p
      role="status"
      aria-label={t("aiTab.readinessAria")}
      className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm"
    >
      <span>
        <span className="text-[var(--color-muted-foreground)]">{t("aiTab.providerLabel")} </span>
        <strong className="font-semibold text-[var(--color-foreground)]">
          {readiness.provider}
        </strong>
      </span>
      <span>
        <span className="text-[var(--color-muted-foreground)]">{t("aiTab.featuresLabel")} </span>
        <strong className="font-semibold text-[var(--color-foreground)]">
          {readiness.features}
        </strong>
      </span>
    </p>
  );
}

export function RetryAlert({
  message,
  isFetching,
  onRetry,
}: Readonly<{ message: string; isFetching: boolean; onRetry: () => void }>): JSX.Element {
  const t = useTranslations("adminOrg");
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center gap-3" role="alert">
      <p className="text-sm text-[var(--color-destructive)]">{message}</p>
      <Button type="button" variant="outline" onClick={onRetry} busy={isFetching}>
        {isFetching ? t("aiTab.retrying") : common("actions.retry")}
      </Button>
    </div>
  );
}

export function AiTabsList({
  activeTab = "provider",
  restoreFocusRef,
}: Readonly<{
  activeTab?: "provider" | "features" | undefined;
  restoreFocusRef?: RefObject<HTMLButtonElement | null> | undefined;
}>): JSX.Element {
  const t = useTranslations("adminOrg");
  return (
    <div className="min-w-0 max-w-full overflow-x-auto">
      <TabsList
        variant="line"
        className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] justify-start border-b border-[var(--color-border)] group-data-[orientation=horizontal]/tabs:h-auto sm:inline-flex sm:w-fit sm:min-w-max"
      >
        <TabsTrigger value="provider" ref={activeTab === "provider" ? restoreFocusRef : undefined}>
          {t("aiTab.tabProvider")}
        </TabsTrigger>
        <TabsTrigger value="features" ref={activeTab === "features" ? restoreFocusRef : undefined}>
          {t("aiTab.tabFeatures")}
        </TabsTrigger>
      </TabsList>
    </div>
  );
}
