"use client";

import type {
  AiProviderConfigurationRead,
  AiProviderControlRead,
  AiProviderDraft,
  AiProviderProfileCapability,
} from "@weeklyreport/shared";
import { aiProviderGenerationDraftSchema } from "@weeklyreport/shared";
import {
  type Dispatch,
  type JSX,
  type RefObject,
  type SetStateAction,
  useId,
  useRef,
  useState,
} from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useReportDirty } from "../../../../shared/hooks/drafts/use-report-dirty";
import {
  AiProviderConfigurationFields,
  type AiProviderFormState,
} from "../ai-provider-configuration-fields/ai-provider-configuration-fields";
import {
  CUSTOM_PROVIDER_PROFILE,
  profileLabel,
} from "../ai-provider-configuration-fields/ai-provider-configuration-fields.types";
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

type FormState = Readonly<{
  form: AiProviderFormState;
  setForm: Dispatch<SetStateAction<AiProviderFormState>>;
  visibleReasoningError: string | null;
  setReasoningError: (error: string | null) => void;
  reasoningErrorId: string;
  reasoningRef: RefObject<HTMLInputElement | null>;
}>;

function useProviderForm(initial: AiProviderFormState): FormState {
  const [form, setForm] = useState<AiProviderFormState>(initial);
  const [reasoningError, setReasoningError] = useState<string | null>(null);
  const reasoningErrorId = useId();
  const reasoningRef = useRef<HTMLInputElement>(null);
  const visibleReasoningError = form.generation.reasoningMode === "custom" ? reasoningError : null;
  return {
    form,
    setForm,
    visibleReasoningError,
    setReasoningError,
    reasoningErrorId,
    reasoningRef,
  };
}

type SubmitProps = Pick<
  AiProviderFormProps,
  "revision" | "revisionId" | "onSave" | "onDirtyChange"
>;

type FieldsProps = Pick<AiProviderFormProps, "revision" | "busy" | "profileCapabilities"> &
  Readonly<{ state: FormState }>;

function ConfigurationSection({ state, revision, busy, profileCapabilities }: FieldsProps) {
  const { setForm, setReasoningError } = state;
  return (
    <AiProviderConfigurationFields
      form={state.form}
      busy={busy}
      profileCapabilities={profileCapabilities}
      generationCredentialConfigured={revision?.generation.credentialConfigured ?? false}
      embeddingCredentialConfigured={
        revision?.embeddings.mode === "separate" ? revision.embeddings.credentialConfigured : false
      }
      onGenerationChange={(generation) => {
        if (!keepsReasoningError(generation)) setReasoningError(null);
        setForm((current) => updateGeneration(current, generation, profileCapabilities));
      }}
      onEmbeddingsChange={(embeddings) => {
        setForm((current) => updateEmbeddings(current, embeddings));
      }}
      reasoningInvalid={state.visibleReasoningError !== null}
      reasoningErrorId={state.reasoningErrorId}
      reasoningRef={state.reasoningRef}
    />
  );
}

const keepsReasoningError = (generation: AiProviderFormState["generation"]): boolean =>
  generation.reasoningMode === "custom" &&
  !aiProviderGenerationDraftSchema.shape.reasoningCustomValue.safeParse(
    generation.reasoningCustomValue,
  ).success;

const lacksCustomReasoning = ({ generation }: AiProviderFormState): boolean =>
  generation.reasoningMode === "custom" && generation.reasoningCustomValue.trim().length === 0;

function ReasoningAlert({ state }: Readonly<{ state: FormState }>) {
  if (!state.visibleReasoningError) return null;
  return (
    <p id={state.reasoningErrorId} className="text-sm text-[var(--color-destructive)]" role="alert">
      {state.visibleReasoningError}
    </p>
  );
}

function useProviderSubmit(initial: AiProviderFormState, props: SubmitProps) {
  const { revision, revisionId, onSave, onDirtyChange } = props;
  const t = useTranslations("adminAi");
  const state = useProviderForm(initial);
  const { form } = state;
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const hasChanges = dirty || revision === null || revision.lifecycle === "failed";
  useReportDirty(dirty, onDirtyChange);
  const submit = () => {
    if (!hasChanges) return;
    if (lacksCustomReasoning(form)) {
      state.setReasoningError(t("fields.customReasoningError"));
      state.reasoningRef.current?.focus();
      return;
    }
    state.setReasoningError(null);
    onSave(toAiProviderDraft(form, revisionId));
  };
  return { state, hasChanges, submit };
}

export function AiProviderForm({
  initial,
  onSave,
  onCancelEdit,
  onDirtyChange,
  ...props
}: AiProviderFormProps): JSX.Element {
  const { state, hasChanges, submit } = useProviderSubmit(initial, {
    ...props,
    onSave,
    onDirtyChange,
  });

  return (
    <form
      className="flex flex-col gap-5"
      aria-busy={props.busy}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ConfigurationSection {...props} state={state} />
      <ReasoningAlert state={state} />
      <AiProviderActions {...props} hasChanges={hasChanges} onCancel={onCancelEdit} />
    </form>
  );
}
