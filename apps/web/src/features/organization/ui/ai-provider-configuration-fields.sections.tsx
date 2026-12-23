"use client";

import type { AiProviderProfile, AiProviderReasoningMode } from "@weeklyreport/shared";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import type { RefObject } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import {
  CredentialField,
  EndpointField,
  Field,
  ProfileField,
  SectionHeading,
} from "./ai-provider-configuration-fields.controls";
import {
  type AiProviderFormState,
  CUSTOM_PROVIDER_PROFILE,
} from "./ai-provider-configuration-fields.types";

function fieldUpdater<T extends object>(form: T, onChange: (value: T) => void) {
  return <K extends keyof T>(key: K, value: T[K]) => onChange({ ...form, [key]: value });
}

function GenerationModelFields({
  form,
  busy,
  onChange,
}: Readonly<{
  form: AiProviderFormState["generation"];
  busy: boolean;
  onChange: (value: AiProviderFormState["generation"]) => void;
}>) {
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("fields.plannerModel")}>
        <Input
          name="generation.plannerModel"
          aria-label={t("fields.plannerModel")}
          value={form.plannerModel}
          onChange={(event) => update("plannerModel", event.target.value)}
          disabled={busy}
          placeholder={t("fields.modelPlaceholder")}
        />
      </Field>
      <Field label={t("fields.answerModel")}>
        <Input
          name="generation.answerModel"
          aria-label={t("fields.answerModel")}
          value={form.answerModel}
          onChange={(event) => update("answerModel", event.target.value)}
          disabled={busy}
          placeholder={t("fields.modelPlaceholder")}
        />
      </Field>
    </div>
  );
}

function GenerationReasoningFields({
  form,
  busy,
  onChange,
  reasoningInvalid,
  reasoningErrorId,
  reasoningRef,
}: Readonly<{
  form: AiProviderFormState["generation"];
  busy: boolean;
  onChange: (value: AiProviderFormState["generation"]) => void;
  reasoningInvalid: boolean;
  reasoningErrorId: string;
  reasoningRef: RefObject<HTMLInputElement | null>;
}>) {
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <>
      <Field label={t("fields.reasoning")} hint={t("fields.reasoningHint")}>
        <Select
          name="generation.reasoningMode"
          aria-label={t("fields.reasoningAria")}
          value={form.reasoningMode}
          onChange={(event) =>
            update("reasoningMode", event.target.value as AiProviderReasoningMode)
          }
          disabled={busy}
        >
          <option value="provider_default">{t("fields.reasoningDefault")}</option>
          <option value="off">{t("fields.reasoningOff")}</option>
          <option value="custom">{t("fields.reasoningCustom")}</option>
        </Select>
      </Field>
      {form.reasoningMode === "custom" && (
        <Field label={t("fields.customReasoning")}>
          <Input
            ref={reasoningRef}
            name="generation.reasoningCustomValue"
            aria-label={t("fields.customReasoning")}
            value={form.reasoningCustomValue}
            onChange={(event) => update("reasoningCustomValue", event.target.value)}
            disabled={busy}
            maxLength={64}
            aria-invalid={reasoningInvalid || undefined}
            aria-describedby={reasoningInvalid ? reasoningErrorId : undefined}
          />
        </Field>
      )}
    </>
  );
}

export function GenerationFields({
  form,
  busy,
  profiles,
  credentialConfigured,
  onChange,
  reasoningInvalid,
  reasoningErrorId,
  reasoningRef,
}: Readonly<{
  form: AiProviderFormState["generation"];
  busy: boolean;
  profiles: readonly AiProviderProfile[];
  credentialConfigured: boolean;
  onChange: (value: AiProviderFormState["generation"]) => void;
  reasoningInvalid: boolean;
  reasoningErrorId: string;
  reasoningRef: RefObject<HTMLInputElement | null>;
}>): JSX.Element {
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <section
      className="flex h-full flex-col gap-4 rounded-[var(--radius)] bg-[var(--color-surface-hover)]/60 p-4 sm:p-5"
      data-testid="ai-provider-generation-section"
    >
      <SectionHeading
        title={t("fields.generationTitle")}
        description={t("fields.generationDescription")}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <ProfileField
          connectionRole="generation"
          value={form.profile}
          profiles={profiles}
          busy={busy}
          onChange={(profile) => update("profile", profile)}
        />
        {form.profile === CUSTOM_PROVIDER_PROFILE && (
          <EndpointField
            connectionRole="generation"
            baseUrl={form.baseUrl}
            busy={busy}
            onChange={(baseUrl) => update("baseUrl", baseUrl)}
          />
        )}
      </div>
      <GenerationModelFields form={form} busy={busy} onChange={onChange} />
      <GenerationReasoningFields
        form={form}
        busy={busy}
        onChange={onChange}
        reasoningInvalid={reasoningInvalid}
        reasoningErrorId={reasoningErrorId}
        reasoningRef={reasoningRef}
      />
      <CredentialField
        name="generation-credential"
        label={t("fields.generationCredential")}
        value={form.credential}
        configured={credentialConfigured}
        busy={busy}
        onChange={(credential) => update("credential", credential)}
      />
    </section>
  );
}

function SeparateEmbeddingConnection({
  form,
  busy,
  profiles,
  credentialConfigured,
  onChange,
}: Readonly<{
  form: AiProviderFormState["embeddings"];
  busy: boolean;
  profiles: readonly AiProviderProfile[];
  credentialConfigured: boolean;
  onChange: (value: AiProviderFormState["embeddings"]) => void;
}>) {
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-hover)] p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <ProfileField
          connectionRole="embeddings"
          value={form.profile}
          profiles={profiles}
          busy={busy}
          onChange={(profile) => update("profile", profile)}
        />
        {form.profile === CUSTOM_PROVIDER_PROFILE && (
          <EndpointField
            connectionRole="embeddings"
            baseUrl={form.baseUrl}
            busy={busy}
            onChange={(baseUrl) => update("baseUrl", baseUrl)}
          />
        )}
      </div>
      <CredentialField
        name="embeddings-credential"
        label={t("fields.embeddingsCredential")}
        value={form.credential}
        configured={credentialConfigured}
        busy={busy}
        onChange={(credential) => update("credential", credential)}
      />
    </div>
  );
}

export function EmbeddingFields({
  form,
  busy,
  profiles,
  requiresSeparateEmbeddings,
  credentialConfigured,
  onChange,
}: Readonly<{
  form: AiProviderFormState["embeddings"];
  busy: boolean;
  profiles: readonly AiProviderProfile[];
  requiresSeparateEmbeddings: boolean;
  credentialConfigured: boolean;
  onChange: (value: AiProviderFormState["embeddings"]) => void;
}>): JSX.Element {
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <section
      className="flex h-full flex-col gap-4 rounded-[var(--radius)] bg-[var(--color-surface-hover)]/60 p-4 sm:p-5"
      data-testid="ai-provider-embeddings-section"
    >
      <SectionHeading
        title={t("fields.embeddingsTitle")}
        description={t("fields.embeddingsDescription")}
      />
      <Field
        label={t("fields.embeddingConnection")}
        {...(requiresSeparateEmbeddings
          ? {
              hint: t("fields.separateRequiredHint"),
            }
          : {})}
      >
        <Select
          aria-label={t("fields.embeddingModeAria")}
          value={form.mode}
          onChange={(event) =>
            update("mode", event.target.value as AiProviderFormState["embeddings"]["mode"])
          }
          disabled={busy || requiresSeparateEmbeddings}
        >
          {!requiresSeparateEmbeddings && (
            <option value="reuse_generation">{t("fields.reuseGeneration")}</option>
          )}
          <option value="separate">{t("fields.separateConnection")}</option>
        </Select>
      </Field>
      <Field label={t("fields.embeddingModel")}>
        <Input
          name="embeddings.model"
          aria-label={t("fields.embeddingModel")}
          value={form.model}
          onChange={(event) => update("model", event.target.value)}
          disabled={busy}
          placeholder={t("fields.embeddingModelPlaceholder")}
        />
      </Field>
      {form.mode === "separate" && (
        <SeparateEmbeddingConnection
          form={form}
          busy={busy}
          profiles={profiles}
          credentialConfigured={credentialConfigured}
          onChange={onChange}
        />
      )}
    </section>
  );
}
