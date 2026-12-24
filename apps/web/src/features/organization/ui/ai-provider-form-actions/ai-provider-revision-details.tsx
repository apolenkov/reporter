"use client";

import type { AiProviderControlRead } from "@weeklyreport/shared";
import type { JSX, ReactNode } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { embeddingDimensionsLabel } from "../ai-provider-configuration-fields/ai-provider-configuration-fields.types";
import { profileLabel } from "./ai-provider-form";

type DisplayedRevision = NonNullable<AiProviderControlRead["active"]>;

type DetailProps = Readonly<{
  label: string;
  testId?: string;
  valueClassName: string;
  children: ReactNode;
}>;

const TEXT_VALUE_CLASS = "mt-1 font-medium text-[var(--color-foreground)]";
const CODE_VALUE_CLASS = "mt-1 font-mono text-[var(--color-foreground)]";

function Detail({ label, testId, valueClassName, children }: DetailProps) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-[0.1em] text-[var(--color-muted-foreground)] uppercase">
        {label}
      </dt>
      <dd data-testid={testId} className={valueClassName}>
        {children}
      </dd>
    </div>
  );
}

function EmbeddingsCredential({ embeddings }: Readonly<Pick<DisplayedRevision, "embeddings">>) {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  return (
    <>
      {embeddings.mode === "reuse_generation"
        ? t("diagnostics.usesGenerationCredential")
        : (embeddings.credentialMaskedSuffix ?? t("notConfiguredValue"))}
      <span className="ml-2 font-sans text-[var(--color-muted-foreground)]">
        · {embeddings.model} / {embeddingDimensionsLabel(embeddings.dimensions, locale)}
      </span>
    </>
  );
}

function GenerationDetails({ generation }: Readonly<Pick<DisplayedRevision, "generation">>) {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  return (
    <>
      <Detail
        label={t("diagnostics.profile")}
        testId="integration-ai-provider"
        valueClassName={TEXT_VALUE_CLASS}
      >
        {profileLabel(generation.profile, locale)}
      </Detail>
      <Detail
        label={t("diagnostics.generationCredential")}
        testId="integration-ai-credential"
        valueClassName={CODE_VALUE_CLASS}
      >
        {generation.credentialMaskedSuffix ?? t("notConfiguredValue")}
      </Detail>
    </>
  );
}

function EmbeddingsDetails({ embeddings }: Readonly<Pick<DisplayedRevision, "embeddings">>) {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  return (
    <>
      <Detail label={t("diagnostics.embeddingsConnection")} valueClassName={TEXT_VALUE_CLASS}>
        {embeddings.mode === "reuse_generation"
          ? t("diagnostics.sameConnection")
          : profileLabel(embeddings.profile, locale)}
      </Detail>
      <Detail
        label={t("diagnostics.embeddingsCredential")}
        testId="integration-ai-rag"
        valueClassName={CODE_VALUE_CLASS}
      >
        <EmbeddingsCredential embeddings={embeddings} />
      </Detail>
    </>
  );
}

export function AiProviderRevisionDetails({
  revision,
}: Readonly<{ revision: DisplayedRevision }>): JSX.Element {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      <GenerationDetails generation={revision.generation} />
      <EmbeddingsDetails embeddings={revision.embeddings} />
    </dl>
  );
}
