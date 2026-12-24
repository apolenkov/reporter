"use client";

import type { AiProviderProfile } from "@weeklyreport/shared";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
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
  fieldUpdater,
} from "./ai-provider-configuration-fields.types";

type EmbeddingsForm = AiProviderFormState["embeddings"];

type EmbeddingProps = Readonly<{
  form: EmbeddingsForm;
  busy: boolean;
  profiles: readonly AiProviderProfile[];
  credentialConfigured: boolean;
  onChange: (value: EmbeddingsForm) => void;
}>;

type EndpointProps = Omit<EmbeddingProps, "credentialConfigured">;

function SeparateEndpoint({ form, busy, profiles, onChange }: EndpointProps) {
  const update = fieldUpdater(form, onChange);
  const changeBaseUrl = (baseUrl: string) => {
    update("baseUrl", baseUrl);
  };
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ProfileField
        connectionRole="embeddings"
        value={form.profile}
        profiles={profiles}
        busy={busy}
        onChange={(profile) => {
          update("profile", profile);
        }}
      />
      {form.profile === CUSTOM_PROVIDER_PROFILE && (
        <EndpointField
          connectionRole="embeddings"
          baseUrl={form.baseUrl}
          busy={busy}
          onChange={changeBaseUrl}
        />
      )}
    </div>
  );
}

function SeparateEmbeddingConnection(props: EmbeddingProps) {
  const { form, busy, onChange } = props;
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-hover)] p-3">
      <SeparateEndpoint {...props} />
      <CredentialField
        name="embeddings-credential"
        label={t("fields.embeddingsCredential")}
        value={form.credential}
        configured={props.credentialConfigured}
        busy={busy}
        onChange={(credential) => {
          update("credential", credential);
        }}
      />
    </div>
  );
}

type SeparateRequirement = Readonly<{ requiresSeparateEmbeddings: boolean }>;

function EmbeddingModeField({
  form,
  busy,
  onChange,
  requiresSeparateEmbeddings,
}: Pick<EmbeddingProps, "form" | "busy" | "onChange"> & SeparateRequirement) {
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <Field
      label={t("fields.embeddingConnection")}
      {...(requiresSeparateEmbeddings ? { hint: t("fields.separateRequiredHint") } : {})}
    >
      <Select
        aria-label={t("fields.embeddingModeAria")}
        value={form.mode}
        onChange={(event) => {
          update("mode", event.target.value as EmbeddingsForm["mode"]);
        }}
        disabled={busy || requiresSeparateEmbeddings}
      >
        {!requiresSeparateEmbeddings && (
          <option value="reuse_generation">{t("fields.reuseGeneration")}</option>
        )}
        <option value="separate">{t("fields.separateConnection")}</option>
      </Select>
    </Field>
  );
}

function EmbeddingModelField({
  form,
  busy,
  onChange,
}: Pick<EmbeddingProps, "form" | "busy" | "onChange">) {
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <Field label={t("fields.embeddingModel")}>
      <Input
        name="embeddings.model"
        aria-label={t("fields.embeddingModel")}
        value={form.model}
        onChange={(event) => {
          update("model", event.target.value);
        }}
        disabled={busy}
        placeholder={t("fields.embeddingModelPlaceholder")}
      />
    </Field>
  );
}

export function EmbeddingFields(props: EmbeddingProps & SeparateRequirement): JSX.Element {
  const t = useTranslations("adminAi");
  return (
    <section
      className="flex h-full flex-col gap-4 rounded-[var(--radius)] bg-[var(--color-surface-hover)]/60 p-4 sm:p-5"
      data-testid="ai-provider-embeddings-section"
    >
      <SectionHeading
        title={t("fields.embeddingsTitle")}
        description={t("fields.embeddingsDescription")}
      />
      <EmbeddingModeField {...props} />
      <EmbeddingModelField {...props} />
      {props.form.mode === "separate" && <SeparateEmbeddingConnection {...props} />}
    </section>
  );
}
