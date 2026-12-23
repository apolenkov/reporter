"use client";

import { AI_PROMPT_FEATURE_KEYS, type AiFeatureKey } from "@weeklyreport/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import {
  copyScalarSearchParams,
  getScalarSearchParam,
} from "../../../../shared/lib/navigation/scalar-search-param";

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

export const isAiSettingsTab = (value: string): value is AiSettingsTab =>
  value === "provider" || value === "features";

interface AiSettingsState {
  readonly featureKey: AiFeatureKey | null;
  readonly activeTab: AiSettingsTab;
  readonly setAiState: (values: { tab?: AiSettingsTab; feature?: AiFeatureKey }) => void;
}

export function useAiSettingsSelection(): AiSettingsState {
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
