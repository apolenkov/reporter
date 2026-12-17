"use client";

import type { AiProviderControlRead } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { embeddingDimensionsLabel } from "../ai-provider-configuration-fields.types";
import { profileLabel } from "./ai-provider-form";

export function AiProviderRevisionDetails({
  revision,
}: Readonly<{ revision: NonNullable<AiProviderControlRead["active"]> }>): JSX.Element {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      <div>
        <dt className="text-xs font-semibold tracking-[0.1em] text-[var(--color-muted-foreground)] uppercase">
          {t("diagnostics.profile")}
        </dt>
        <dd
          data-testid="integration-ai-provider"
          className="mt-1 font-medium text-[var(--color-foreground)]"
        >
          {profileLabel(revision.generation.profile, locale)}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-semibold tracking-[0.1em] text-[var(--color-muted-foreground)] uppercase">
          {t("diagnostics.generationCredential")}
        </dt>
        <dd
          data-testid="integration-ai-credential"
          className="mt-1 font-mono text-[var(--color-foreground)]"
        >
          {revision.generation.credentialMaskedSuffix ?? t("notConfiguredValue")}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-semibold tracking-[0.1em] text-[var(--color-muted-foreground)] uppercase">
          {t("diagnostics.embeddingsConnection")}
        </dt>
        <dd className="mt-1 font-medium text-[var(--color-foreground)]">
          {revision.embeddings.mode === "reuse_generation"
            ? t("diagnostics.sameConnection")
            : profileLabel(revision.embeddings.profile, locale)}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-semibold tracking-[0.1em] text-[var(--color-muted-foreground)] uppercase">
          {t("diagnostics.embeddingsCredential")}
        </dt>
        <dd
          data-testid="integration-ai-rag"
          className="mt-1 font-mono text-[var(--color-foreground)]"
        >
          {revision.embeddings.mode === "reuse_generation"
            ? t("diagnostics.usesGenerationCredential")
            : (revision.embeddings.credentialMaskedSuffix ?? t("notConfiguredValue"))}
          <span className="ml-2 font-sans text-[var(--color-muted-foreground)]">
            · {revision.embeddings.model} /{" "}
            {embeddingDimensionsLabel(revision.embeddings.dimensions, locale)}
          </span>
        </dd>
      </div>
    </dl>
  );
}
