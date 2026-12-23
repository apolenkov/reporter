"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AI_PROMPT_FEATURE_KEYS,
  type AiFeatureKey,
  type AiPromptCatalogRead,
  type AiPromptFeatureRead,
  type AiProviderControlRead,
} from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Tabs, TabsContent } from "@weeklyreport/ui/components/ui/sheet/tabs";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type JSX, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import {
  copyScalarSearchParams,
  getScalarSearchParam,
} from "../../../../shared/lib/navigation/scalar-search-param";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { AiProviderCard } from "../ai-provider-card";
import { AiRuntimeFailureNotice } from "../ai-provider-form-actions/ai-runtime-failure-notice";
import {
  AiDiscardDialog,
  AiTabsList,
  ReadinessSummary,
  RetryAlert,
  useAiSelectionGuard,
} from "../ai-provider-form-actions/ai-tab-sections";
import { SettingsAiFeatureDetail } from "./settings-ai-feature-detail";

const sameFeatureKey = (left: unknown, right: unknown): boolean => left === right;

type AiSettingsTab = "provider" | "features";

type AiSettingsSelection = Readonly<{
  source: string;
  tab: AiSettingsTab;
  feature: AiFeatureKey | null;
}>;

const featureKeyFromSearch = (value: string | null): AiFeatureKey | null =>
  AI_PROMPT_FEATURE_KEYS.find((featureKey) => featureKey === value) ?? null;

const tabFromSearch = (value: string | null): AiSettingsTab =>
  value === "features" ? "features" : "provider";

const selectionFromSearch = (source: string): AiSettingsSelection => {
  const params = new URLSearchParams(source);
  return {
    source,
    tab: tabFromSearch(getScalarSearchParam(params, "aiTab")),
    feature: featureKeyFromSearch(getScalarSearchParam(params, "aiFeature")),
  };
};

const isAiSettingsTab = (value: string): value is AiSettingsTab =>
  value === "provider" || value === "features";

function providerReadinessLabel(
  provider: AiProviderControlRead | undefined,
  providerUnavailable: boolean,
  t: AppTranslator<"adminOrg">,
): string {
  if (providerUnavailable) return t("aiTab.readinessUnavailable");
  if (provider?.availability !== "available") return t("aiTab.readinessSetup");
  if (provider.runtimeFailure) return t("aiTab.readinessFailing");
  return t("aiTab.readinessReady");
}

function aiReadiness({
  provider,
  catalog,
  providerUnavailable,
  t,
}: Readonly<{
  provider: AiProviderControlRead | undefined;
  catalog: AiPromptCatalogRead | undefined;
  providerUnavailable: boolean;
  t: AppTranslator<"adminOrg">;
}>): Readonly<{ provider: string; features: string }> {
  const features = catalog?.features ?? [];
  const readyFeatures = features.filter(
    (feature) => feature.control.availability === "available",
  ).length;

  return {
    provider: providerReadinessLabel(provider, providerUnavailable, t),
    features: t("aiTab.featuresReadyCount", { ready: readyFeatures, total: features.length }),
  };
}

function useAiSettingsSelection() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchState = searchParams.toString();
  const [optimisticSelection, setOptimisticSelection] = useState<AiSettingsSelection>(() =>
    selectionFromSearch(searchState),
  );
  const urlSelection = selectionFromSearch(searchState);
  if (optimisticSelection.source !== searchState) {
    setOptimisticSelection(urlSelection);
  }
  const selection = optimisticSelection.source === searchState ? optimisticSelection : urlSelection;
  const { feature: featureKey, tab: activeTab } = selection;

  const setAiState = (values: { tab?: AiSettingsTab; feature?: AiFeatureKey }) => {
    setOptimisticSelection({
      source: searchState,
      tab: values.tab ?? activeTab,
      feature: values.feature ?? featureKey,
    });
    const params = copyScalarSearchParams(searchParams, ["aiTab", "aiFeature"]);
    if (values.tab) params.set("aiTab", values.tab);
    if (values.feature) params.set("aiFeature", values.feature);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };
  return { featureKey, activeTab, setAiState };
}

type FeatureQuery = Readonly<{
  data: AiPromptFeatureRead | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}>;

function FeaturesPanel({
  features,
  selectedKey,
  featureQ,
  onSelect,
  onRefresh,
  onDirtyChange,
}: Readonly<{
  features: AiPromptCatalogRead["features"];
  selectedKey: AiFeatureKey | null;
  featureQ: FeatureQuery;
  onSelect: (featureKey: AiFeatureKey) => void;
  onRefresh: () => Promise<unknown>;
  onDirtyChange: ((dirty: boolean) => void) | undefined;
}>) {
  const t = useTranslations("adminOrg");
  return (
    <>
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label={t("aiTab.registeredFeaturesAria")}
      >
        {features.map((feature) => (
          <Button
            key={feature.featureKey}
            variant="bare"
            type="button"
            aria-pressed={selectedKey === feature.featureKey}
            className={`min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border px-3 py-2 text-sm font-semibold transition-colors hover:bg-[var(--color-surface-hover)] ${selectedKey === feature.featureKey ? "border-[var(--color-brand-accent)] bg-[var(--color-surface-hover)] text-[var(--color-foreground)]" : "border-[var(--color-border)] text-[var(--color-muted-foreground)]"}`}
            onClick={() => {
              onSelect(feature.featureKey);
            }}
          >
            {feature.displayName}
          </Button>
        ))}
      </div>
      {featureQ.isPending && selectedKey !== null && (
        <p className="text-sm text-[var(--color-muted-foreground)]">{t("aiTab.loadingFeature")}</p>
      )}
      {featureQ.isError && (
        <RetryAlert
          message={t("aiTab.featureLoadError")}
          isFetching={featureQ.isFetching}
          onRetry={() => void featureQ.refetch()}
        />
      )}
      {featureQ.data &&
        selectedKey !== null &&
        sameFeatureKey(featureQ.data.featureKey, selectedKey) && (
          <SettingsAiFeatureDetail
            key={featureQ.data.featureKey}
            feature={featureQ.data}
            onRefresh={onRefresh}
            onDirtyChange={onDirtyChange}
          />
        )}
    </>
  );
}

function AiTabIntro({
  readiness,
}: {
  readonly readiness: Readonly<{ provider: string; features: string }>;
}) {
  const t = useTranslations("adminOrg");
  return (
    <div>
      <h2 className="text-xl font-semibold text-[var(--color-foreground)]">{t("aiTab.title")}</h2>
      <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{t("aiTab.description")}</p>
      <ReadinessSummary readiness={readiness} />
    </div>
  );
}

export function AiTab(): JSX.Element {
  const t = useTranslations("adminOrg");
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
  const readiness = aiReadiness({
    provider: providerQ.data,
    catalog: catalogQ.data,
    providerUnavailable: providerQ.isError,
    t,
  });

  const refreshFeature = async () => {
    await Promise.all([catalogQ.refetch(), providerQ.refetch(), featureQ.refetch()]);
  };
  const refreshProviderDependents = async () => {
    const refreshes: Promise<unknown>[] = [catalogQ.refetch()];
    if (selectedKey !== null) refreshes.push(featureQ.refetch());
    await Promise.all(refreshes);
  };

  return (
    <div className="space-y-6">
      <AiTabIntro readiness={readiness} />

      <AiRuntimeFailureNotice provider={providerQ.data} />

      {catalogQ.isError && (
        <RetryAlert
          message={t("aiTab.catalogLoadError")}
          isFetching={catalogQ.isFetching}
          onRetry={() => {
            void catalogQ.refetch();
          }}
        />
      )}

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
            onRefreshDependents={refreshProviderDependents}
            onDirtyChange={guard.setActiveDirty}
          />
        </TabsContent>

        <TabsContent value="features" className="space-y-5 pt-6">
          <FeaturesPanel
            features={catalogQ.data?.features ?? []}
            selectedKey={selectedKey}
            featureQ={featureQ}
            onSelect={(feature) => {
              guard.requestAiState({ tab: "features", feature: feature });
            }}
            onRefresh={refreshFeature}
            onDirtyChange={guard.setActiveDirty}
          />
        </TabsContent>
      </Tabs>

      <AiDiscardDialog
        open={guard.pendingSelection !== null}
        restoreFocusRef={guard.activeTabRef}
        onClose={guard.closeDiscard}
        onConfirm={() => {
          if (guard.pendingSelection !== null) guard.applyAiState(guard.pendingSelection);
        }}
      />
      {guard.unloadGuardDialog}
    </div>
  );
}
