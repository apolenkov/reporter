"use client";

import type { AiFeatureKey, AiPromptCatalogRead, AiPromptFeatureRead } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { RetryAlert } from "../ai-provider-form-actions/ai-tab-sections";
import { SettingsAiFeatureDetail } from "./settings-ai-feature-detail";

const sameFeatureKey = (left: unknown, right: unknown): boolean => left === right;

type FeatureQuery = Readonly<{
  data: AiPromptFeatureRead | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}>;

type FeaturesPanelProps = Readonly<{
  features: AiPromptCatalogRead["features"];
  selectedKey: AiFeatureKey | null;
  featureQ: FeatureQuery;
  onSelect: (featureKey: AiFeatureKey) => void;
  onRefresh: () => Promise<unknown>;
  onDirtyChange: ((dirty: boolean) => void) | undefined;
}>;

function FeatureChoices({
  features,
  selectedKey,
  onSelect,
}: Pick<FeaturesPanelProps, "features" | "selectedKey" | "onSelect">) {
  const t = useTranslations("adminOrg");
  return (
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
  );
}

export function FeaturesPanel(props: FeaturesPanelProps): JSX.Element {
  const { selectedKey, featureQ } = props;
  const t = useTranslations("adminOrg");
  return (
    <>
      <FeatureChoices {...props} />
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
            onRefresh={props.onRefresh}
            onDirtyChange={props.onDirtyChange}
          />
        )}
    </>
  );
}
