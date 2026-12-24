"use client";

import type { AiProviderProfile, AiProviderReasoningMode } from "@weeklyreport/shared";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import type { RefObject } from "react";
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

export { EmbeddingFields } from "./ai-provider-configuration-fields.embeddings";

type GenerationForm = AiProviderFormState["generation"];

type GenerationBinding = Readonly<{
  form: GenerationForm;
  busy: boolean;
  onChange: (value: GenerationForm) => void;
}>;

type ReasoningProps = Readonly<{
  reasoningInvalid: boolean;
  reasoningErrorId: string;
  reasoningRef: RefObject<HTMLInputElement | null>;
}>;

function ModelField({
  modelKey,
  label,
  form,
  busy,
  onChange,
}: GenerationBinding & Readonly<{ modelKey: "plannerModel" | "answerModel"; label: string }>) {
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <Field label={label}>
      <Input
        name={`generation.${modelKey}`}
        aria-label={label}
        value={form[modelKey]}
        onChange={(event) => {
          update(modelKey, event.target.value);
        }}
        disabled={busy}
        placeholder={t("fields.modelPlaceholder")}
      />
    </Field>
  );
}

function GenerationModelFields(props: GenerationBinding) {
  const t = useTranslations("adminAi");
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ModelField {...props} modelKey="plannerModel" label={t("fields.plannerModel")} />
      <ModelField {...props} modelKey="answerModel" label={t("fields.answerModel")} />
    </div>
  );
}

function ReasoningModeField({ form, busy, onChange }: GenerationBinding) {
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <Field label={t("fields.reasoning")} hint={t("fields.reasoningHint")}>
      <Select
        name="generation.reasoningMode"
        aria-label={t("fields.reasoningAria")}
        value={form.reasoningMode}
        onChange={(event) => {
          update("reasoningMode", event.target.value as AiProviderReasoningMode);
        }}
        disabled={busy}
      >
        <option value="provider_default">{t("fields.reasoningDefault")}</option>
        <option value="off">{t("fields.reasoningOff")}</option>
        <option value="custom">{t("fields.reasoningCustom")}</option>
      </Select>
    </Field>
  );
}

function GenerationReasoningFields({ reasoningRef, ...props }: GenerationBinding & ReasoningProps) {
  const { form, busy, onChange, reasoningInvalid } = props;
  const t = useTranslations("adminAi");
  const update = fieldUpdater(form, onChange);
  return (
    <>
      <ReasoningModeField form={form} busy={busy} onChange={onChange} />
      {form.reasoningMode === "custom" && (
        <Field label={t("fields.customReasoning")}>
          <Input
            ref={reasoningRef}
            name="generation.reasoningCustomValue"
            aria-label={t("fields.customReasoning")}
            value={form.reasoningCustomValue}
            onChange={(event) => {
              update("reasoningCustomValue", event.target.value);
            }}
            disabled={busy}
            maxLength={64}
            aria-invalid={reasoningInvalid || undefined}
            aria-describedby={reasoningInvalid ? props.reasoningErrorId : undefined}
          />
        </Field>
      )}
    </>
  );
}

type ConnectionProps = GenerationBinding & Readonly<{ profiles: readonly AiProviderProfile[] }>;

function GenerationConnection({ form, busy, onChange, profiles }: ConnectionProps) {
  const update = fieldUpdater(form, onChange);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <ProfileField
        connectionRole="generation"
        value={form.profile}
        profiles={profiles}
        busy={busy}
        onChange={(profile) => {
          update("profile", profile);
        }}
      />
      {form.profile === CUSTOM_PROVIDER_PROFILE && (
        <EndpointField
          connectionRole="generation"
          baseUrl={form.baseUrl}
          busy={busy}
          onChange={(baseUrl) => {
            update("baseUrl", baseUrl);
          }}
        />
      )}
    </div>
  );
}

type GenerationFieldsProps = ConnectionProps &
  ReasoningProps &
  Readonly<{ credentialConfigured: boolean }>;

export function GenerationFields(props: GenerationFieldsProps): JSX.Element {
  const { form, busy, onChange } = props;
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
      <GenerationConnection {...props} />
      <GenerationModelFields form={form} busy={busy} onChange={onChange} />
      <GenerationReasoningFields {...props} />
      <CredentialField
        name="generation-credential"
        label={t("fields.generationCredential")}
        value={form.credential}
        configured={props.credentialConfigured}
        busy={busy}
        onChange={(credential) => {
          update("credential", credential);
        }}
      />
    </section>
  );
}
