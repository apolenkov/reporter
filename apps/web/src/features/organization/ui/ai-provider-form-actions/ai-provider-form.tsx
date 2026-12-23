"use client";

import type {
  AiProviderConfigurationRead,
  AiProviderControlRead,
  AiProviderDraft,
  AiProviderProfileCapability,
} from "@weeklyreport/shared";
import { aiProviderGenerationDraftSchema } from "@weeklyreport/shared";
import { type JSX, useId, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useReportDirty } from "../../../../shared/hooks/drafts/use-report-dirty";
import {
  AiProviderConfigurationFields,
  type AiProviderFormState,
} from "../ai-provider-configuration-fields";
import { CUSTOM_PROVIDER_PROFILE, profileLabel } from "../ai-provider-configuration-fields.types";
import { AiProviderActions } from "./ai-provider-form-actions";

export { profileLabel };

type RevisionRead = AiProviderConfigurationRead;

const INITIAL_AI_PROVIDER_FORM: AiProviderFormState = {
  generation: {
    profile: "mistral",
    baseUrl: "",
    plannerModel: "mistral-large-latest",
    answerModel: "mistral-large-latest",
    reasoningMode: "provider_default",
    reasoningCustomValue: "",
    credential: "",
  },
  embeddings: {
    mode: "reuse_generation",
    profile: "mistral",
    baseUrl: "",
    model: "mistral-embed",
    credential: "",
  },
};

function formEmbeddingsFor(active: RevisionRead | null): AiProviderFormState["embeddings"] {
  if (!active) return INITIAL_AI_PROVIDER_FORM.embeddings;
  if (active.embeddings.mode === "reuse_generation") {
    return {
      mode: "reuse_generation",
      profile: active.generation.profile,
      baseUrl: "",
      model: active.embeddings.model,
      credential: "",
    };
  }
  return {
    mode: "separate",
    profile: active.embeddings.profile,
    baseUrl: active.embeddings.baseUrl,
    model: active.embeddings.model,
    credential: "",
  };
}

export const toAiProviderForm = (active: RevisionRead | null): AiProviderFormState => ({
  generation: active
    ? {
        profile: active.generation.profile,
        baseUrl: active.generation.baseUrl,
        plannerModel: active.generation.plannerModel,
        answerModel: active.generation.answerModel,
        reasoningMode: active.generation.reasoningMode,
        reasoningCustomValue: active.generation.reasoningCustomValue ?? "",
        credential: "",
      }
    : INITIAL_AI_PROVIDER_FORM.generation,
  embeddings: formEmbeddingsFor(active),
});

const toGenerationDraft = (
  form: AiProviderFormState["generation"],
): AiProviderDraft["generation"] => {
  const generation = {
    profile: form.profile,
    plannerModel: form.plannerModel,
    answerModel: form.answerModel,
    reasoningMode: form.reasoningMode,
  } as AiProviderDraft["generation"];
  if (form.profile === CUSTOM_PROVIDER_PROFILE && form.baseUrl.trim()) {
    generation.baseUrl = form.baseUrl;
  }
  if (form.reasoningMode === "custom") {
    generation.reasoningCustomValue = form.reasoningCustomValue.trim();
  }
  if (form.credential) generation.credential = form.credential;
  return generation;
};

const toEmbeddingsDraft = (
  form: AiProviderFormState["embeddings"],
): AiProviderDraft["embeddings"] => {
  if (form.mode === "reuse_generation") {
    return { mode: "reuse_generation", model: form.model };
  }
  const embeddings: Extract<AiProviderDraft["embeddings"], { mode: "separate" }> = {
    mode: "separate" as const,
    profile: form.profile,
    model: form.model,
  };
  if (form.profile === CUSTOM_PROVIDER_PROFILE && form.baseUrl.trim()) {
    embeddings.baseUrl = form.baseUrl;
  }
  if (form.credential) embeddings.credential = form.credential;
  return embeddings;
};

const toAiProviderDraft = (
  form: AiProviderFormState,
  baseRevisionId: string | null,
): AiProviderDraft => ({
  ...(baseRevisionId ? { baseRevisionId } : {}),
  generation: toGenerationDraft(form.generation),
  embeddings: toEmbeddingsDraft(form.embeddings),
});

const updateGeneration = (
  current: AiProviderFormState,
  value: AiProviderFormState["generation"],
  profileCapabilities: readonly AiProviderProfileCapability[],
): AiProviderFormState => ({
  ...current,
  generation: {
    ...value,
    baseUrl: value.profile === current.generation.profile ? value.baseUrl : "",
  },
  embeddings:
    current.embeddings.mode === "reuse_generation" &&
    !profileCapabilities.some(
      ({ profile, roles }) => profile === value.profile && roles.includes("embeddings"),
    )
      ? { ...current.embeddings, mode: "separate" }
      : current.embeddings,
});

const updateEmbeddings = (
  current: AiProviderFormState,
  value: AiProviderFormState["embeddings"],
): AiProviderFormState => ({
  ...current,
  embeddings: {
    ...value,
    baseUrl: value.profile === current.embeddings.profile ? value.baseUrl : "",
  },
});

type AiProviderFormProps = Readonly<{
  initial: AiProviderFormState;
  revision: RevisionRead | null;
  revisionId: string | null;
  availability: AiProviderControlRead["availability"];
  profileCapabilities: AiProviderControlRead["profileCapabilities"];
  busy: boolean;
  savePending: boolean;
  testPending: boolean;
  activatePending: boolean;
  disablePending: boolean;
  onSave: (draft: AiProviderDraft) => void;
  onTest: (revisionId: string) => void;
  onActivate: (revisionId: string) => void;
  onDisable: () => void;
  onCancelEdit: (() => void) | undefined;
  onDirtyChange?: ((dirty: boolean) => void) | undefined;
}>;

export function AiProviderForm({
  initial,
  onSave,
  onCancelEdit,
  onDirtyChange,
  ...props
}: AiProviderFormProps): JSX.Element {
  const t = useTranslations("adminAi");
  const [form, setForm] = useState<AiProviderFormState>(initial);
  const [reasoningError, setReasoningError] = useState<string | null>(null);
  const reasoningErrorId = useId();
  const reasoningRef = useRef<HTMLInputElement>(null);
  const visibleReasoningError = form.generation.reasoningMode === "custom" ? reasoningError : null;
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const hasChanges = dirty || props.revision === null || props.revision.lifecycle === "failed";
  useReportDirty(dirty, onDirtyChange);

  return (
    <form
      className="flex flex-col gap-5"
      aria-busy={props.busy}
      onSubmit={(event) => {
        event.preventDefault();
        if (!hasChanges) return;
        if (
          form.generation.reasoningMode === "custom" &&
          form.generation.reasoningCustomValue.trim().length === 0
        ) {
          setReasoningError(t("fields.customReasoningError"));
          reasoningRef.current?.focus();
          return;
        }
        setReasoningError(null);
        onSave(toAiProviderDraft(form, props.revisionId));
      }}
    >
      <AiProviderConfigurationFields
        form={form}
        busy={props.busy}
        profileCapabilities={props.profileCapabilities}
        generationCredentialConfigured={props.revision?.generation.credentialConfigured ?? false}
        embeddingCredentialConfigured={
          props.revision?.embeddings.mode === "separate"
            ? props.revision.embeddings.credentialConfigured
            : false
        }
        onGenerationChange={(generation) => {
          if (
            generation.reasoningMode !== "custom" ||
            aiProviderGenerationDraftSchema.shape.reasoningCustomValue.safeParse(
              generation.reasoningCustomValue,
            ).success
          )
            setReasoningError(null);
          setForm((current) => updateGeneration(current, generation, props.profileCapabilities));
        }}
        onEmbeddingsChange={(embeddings) => {
          setForm((current) => updateEmbeddings(current, embeddings));
        }}
        reasoningInvalid={visibleReasoningError !== null}
        reasoningErrorId={reasoningErrorId}
        reasoningRef={reasoningRef}
      />
      {visibleReasoningError && (
        <p id={reasoningErrorId} className="text-sm text-[var(--color-destructive)]" role="alert">
          {visibleReasoningError}
        </p>
      )}
      <AiProviderActions {...props} hasChanges={hasChanges} onCancel={onCancelEdit} />
    </form>
  );
}
