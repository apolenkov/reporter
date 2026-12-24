import type { AiProviderConnectionRole, AiProviderProfileCapability } from "@weeklyreport/shared";
import type { RefObject } from "react";
import type { JSX } from "react";

import { EmbeddingFields, GenerationFields } from "./ai-provider-configuration-fields.sections";
import { type AiProviderFormState } from "./ai-provider-configuration-fields.types";

export type { AiProviderFormState } from "./ai-provider-configuration-fields.types";
type ConfigurationFieldsProps = Readonly<{
  form: AiProviderFormState;
  busy: boolean;
  profileCapabilities: readonly AiProviderProfileCapability[];
  generationCredentialConfigured: boolean;
  embeddingCredentialConfigured: boolean;
  onGenerationChange: (value: AiProviderFormState["generation"]) => void;
  onEmbeddingsChange: (value: AiProviderFormState["embeddings"]) => void;
  reasoningInvalid: boolean;
  reasoningErrorId: string;
  reasoningRef: RefObject<HTMLInputElement | null>;
}>;

const roleProfiles = (
  capabilities: readonly AiProviderProfileCapability[],
  role: AiProviderConnectionRole,
) => capabilities.filter(({ roles }) => roles.includes(role)).map(({ profile }) => profile);

function GenerationColumn({
  form,
  busy,
  profileCapabilities,
  generationCredentialConfigured,
  onGenerationChange,
  reasoningInvalid,
  reasoningErrorId,
  reasoningRef,
}: ConfigurationFieldsProps) {
  return (
    <div data-testid="ai-provider-generation-column">
      <GenerationFields
        form={form.generation}
        busy={busy}
        profiles={roleProfiles(profileCapabilities, "generation")}
        credentialConfigured={generationCredentialConfigured}
        onChange={onGenerationChange}
        reasoningInvalid={reasoningInvalid}
        reasoningErrorId={reasoningErrorId}
        reasoningRef={reasoningRef}
      />
    </div>
  );
}

function EmbeddingsColumn({
  form,
  busy,
  profileCapabilities,
  embeddingCredentialConfigured,
  onEmbeddingsChange,
}: ConfigurationFieldsProps) {
  const embeddingProfiles = roleProfiles(profileCapabilities, "embeddings");
  const requiresSeparateEmbeddings = !embeddingProfiles.includes(form.generation.profile);
  return (
    <div data-testid="ai-provider-embeddings-column">
      <EmbeddingFields
        form={form.embeddings}
        busy={busy}
        profiles={embeddingProfiles}
        requiresSeparateEmbeddings={requiresSeparateEmbeddings}
        credentialConfigured={embeddingCredentialConfigured}
        onChange={onEmbeddingsChange}
      />
    </div>
  );
}

export function AiProviderConfigurationFields(props: ConfigurationFieldsProps): JSX.Element {
  return (
    <div
      className="grid gap-4 lg:grid-cols-2 lg:items-stretch"
      data-testid="ai-provider-configuration-layout"
    >
      <GenerationColumn {...props} />
      <EmbeddingsColumn {...props} />
    </div>
  );
}
