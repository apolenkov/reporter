"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type {
  AiFeatureKey,
  AiPromptCatalogRead,
  AiPromptFeatureRead,
  AiProviderControlRead,
} from "@weeklyreport/shared";
import { Tabs, TabsContent } from "@weeklyreport/ui/components/ui/sheet/tabs";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import {
  useStaleReadRegistration,
  useStaleReadsCovered,
} from "../../../../shared/ui/feedback/stale-data/stale-reads-registry";
import { FeaturesPanel } from "../ai-feature-prompts/ai-features-panel";
import { AiProviderCard } from "../ai-provider-card";
import { AiRuntimeFailureNotice } from "../ai-provider-form-actions/ai-runtime-failure-notice";
import {
  AiDiscardDialog,
  type AiSelectionGuard,
  AiTabsList,
  type Readiness,
  ReadinessSummary,
  RetryAlert,
  useAiSelectionGuard,
} from "../ai-provider-form-actions/ai-tab-sections";
import { isAiSettingsTab, useAiSettingsSelection } from "./use-ai-settings-selection";

function providerReadinessLabel(
  provider: AiProviderControlRead | undefined,
  providerUnavailable: boolean,
  t: AppTranslator<"adminOrg">,
): string | null {
  if (providerUnavailable) return t("aiTab.readinessUnavailable");
  if (!provider) return null;
  if (provider.availability !== "available") return t("aiTab.readinessSetup");
  if (provider.runtimeFailure) return t("aiTab.readinessFailing");
  return t("aiTab.readinessReady");
}

function aiReadiness({
  provider,
  catalog,
  providerUnavailable,
  catalogUnavailable,
  t,
}: Readonly<{
  provider: AiProviderControlRead | undefined;
  catalog: AiPromptCatalogRead | undefined;
  providerUnavailable: boolean;
  catalogUnavailable: boolean;
  t: AppTranslator<"adminOrg">;
}>): Readiness {
  const features = catalog?.features;
  const fallback = catalogUnavailable ? t("aiTab.readinessUnavailable") : null;
  const readyFeatures = features?.filter(
    (feature) => feature.control.availability === "available",
  ).length;

  return {
    failed: providerUnavailable || (catalogUnavailable && !catalog),
    provider: providerReadinessLabel(provider, providerUnavailable, t),
    features:
      features && readyFeatures !== undefined
        ? t("aiTab.featuresReadyCount", { ready: readyFeatures, total: features.length })
        : fallback,
  };
}

function AiTabIntro({ readiness }: { readonly readiness: Readiness }) {
  const t = useTranslations("adminOrg");
  return (
    <div>
      <h2 className="text-xl font-semibold text-[var(--color-foreground)]">{t("aiTab.title")}</h2>
      <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{t("aiTab.description")}</p>
      <ReadinessSummary readiness={readiness} />
    </div>
  );
}

type AiTabData = Readonly<{
  activeTab: "provider" | "features";
  selectedKey: AiFeatureKey | null;
  guard: AiSelectionGuard;
  providerQ: UseQueryResult<AiProviderControlRead, unknown>;
  catalogQ: UseQueryResult<AiPromptCatalogRead, unknown>;
  featureQ: UseQueryResult<AiPromptFeatureRead, unknown>;
  refreshFeature: () => Promise<void>;
  refreshProviderDependents: () => Promise<void>;
}>;

function useAiTabData(): AiTabData {
  const trpc = useTRPC();
  const { featureKey, activeTab, setAiState } = useAiSettingsSelection();
  const providerQ = useQuery(trpc.admin.aiProvider.get.queryOptions());
  const catalogQ = useQuery(trpc.admin.aiPrompts.list.queryOptions());
  const selectedKey = featureKey ?? catalogQ.data?.features[0]?.featureKey ?? null;
  const guard = useAiSelectionGuard(activeTab, selectedKey, setAiState);
  const featureQ = useQuery({
    ...trpc.admin.aiPrompts.get.queryOptions({
      featureKey: selectedKey ?? "lead-report-assistant",
    }),
    enabled: selectedKey !== null,
  });
  const refreshFeature = async () => {
    await Promise.all([catalogQ.refetch(), providerQ.refetch(), featureQ.refetch()]);
  };
  const refreshProviderDependents = async () => {
    const refreshes: Promise<unknown>[] = [catalogQ.refetch()];
    if (selectedKey !== null) refreshes.push(featureQ.refetch());
    await Promise.all(refreshes);
  };
  const queries = { providerQ, catalogQ, featureQ };
  const refreshers = { refreshFeature, refreshProviderDependents };
  return { activeTab, selectedKey, guard, ...queries, ...refreshers };
}

function FeaturesTabContent({ data }: { readonly data: AiTabData }) {
  const { guard } = data;
  return (
    <FeaturesPanel
      features={data.catalogQ.data?.features ?? []}
      selectedKey={data.selectedKey}
      featureQ={data.featureQ}
      onSelect={(feature) => {
        guard.requestAiState({ tab: "features", feature: feature });
      }}
      onRefresh={data.refreshFeature}
      onDirtyChange={guard.setActiveDirty}
    />
  );
}

function AiTabPanels({ data }: { readonly data: AiTabData }) {
  const { activeTab, guard } = data;
  return (
    <Tabs
      value={activeTab}
      onValueChange={(tab) => {
        if (isAiSettingsTab(tab)) guard.requestAiState({ tab });
      }}
      className="w-full"
    >
      <AiTabsList activeTab={activeTab} restoreFocusRef={guard.activeTabRef} />

      <TabsContent value="provider" className="pt-6">
        <AiProviderCard
          onRetryCatalog={data.catalogQ.isError ? () => void data.catalogQ.refetch() : undefined}
          onRefreshDependents={data.refreshProviderDependents}
          onDirtyChange={guard.setActiveDirty}
        />
      </TabsContent>

      <TabsContent value="features" className="space-y-5 pt-6">
        <FeaturesTabContent data={data} />
      </TabsContent>
    </Tabs>
  );
}

function DiscardSelection({ guard }: { readonly guard: AiSelectionGuard }) {
  return (
    <AiDiscardDialog
      open={guard.pendingSelection !== null}
      restoreFocusRef={guard.activeTabRef}
      onClose={guard.closeDiscard}
      onConfirm={() => {
        if (guard.pendingSelection !== null) guard.applyAiState(guard.pendingSelection);
      }}
    />
  );
}

function CatalogError({ catalogQ }: Pick<AiTabData, "catalogQ">) {
  const t = useTranslations("adminOrg");
  return (
    <RetryAlert
      message={t("aiTab.catalogLoadError")}
      isFetching={catalogQ.isFetching}
      onRetry={() => {
        void catalogQ.refetch();
      }}
    />
  );
}

// Loaded answers stay after a failed refresh; inside the panel its one notice reports them.
function useShowsCatalogError({ activeTab, providerQ, catalogQ }: AiTabData): boolean {
  const covered = useStaleReadsCovered();
  useStaleReadRegistration("admin.aiProvider", providerQ);
  useStaleReadRegistration("admin.aiPrompts", catalogQ);
  if (activeTab === "provider" && providerQ.isError && !providerQ.data) return false;
  return catalogQ.isError && (!covered || catalogQ.data === undefined);
}

export function AiTab(): JSX.Element {
  const t = useTranslations("adminOrg");
  const data = useAiTabData();
  const { providerQ, catalogQ, guard } = data;
  const showCatalogError = useShowsCatalogError(data);
  const readiness = aiReadiness({
    provider: providerQ.data,
    catalog: catalogQ.data,
    catalogUnavailable: catalogQ.isError,
    providerUnavailable: providerQ.isError && providerQ.data === undefined,
    t,
  });

  return (
    <div className="space-y-6">
      <AiTabIntro readiness={readiness} />

      <AiRuntimeFailureNotice provider={providerQ.data} />

      {showCatalogError && <CatalogError catalogQ={catalogQ} />}

      <AiTabPanels data={data} />

      <DiscardSelection guard={guard} />
      {guard.unloadGuardDialog}
    </div>
  );
}
