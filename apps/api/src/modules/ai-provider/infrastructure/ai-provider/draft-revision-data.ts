import type { AiProviderProfile, AiProviderReasoningMode, Prisma } from "@prisma/client";

import type { EncryptedCredential } from "./credential-codec.js";

export type NewAiProviderRevision = Readonly<{
  id: string;
  generation: Readonly<{
    profile: AiProviderProfile;
    baseUrl: string;
    endpointIdentity: string;
    credential: EncryptedCredential;
  }>;
  plannerModel: string;
  answerModel: string;
  reasoningMode: AiProviderReasoningMode;
  reasoningCustomValue: string | null;
  embeddings:
    | Readonly<{
        mode: "reuse_generation";
        model: string;
        dimensions: number | null;
        semanticInputVersion: string;
      }>
    | Readonly<{
        mode: "separate";
        profile: AiProviderProfile;
        baseUrl: string;
        endpointIdentity: string;
        model: string;
        dimensions: number | null;
        semanticInputVersion: string;
        credential: EncryptedCredential;
      }>;
  generationCompatibilityIdentity: string;
  embeddingScopeIdentity: string;
  compositeTestIdentity: string;
}>;

type GenerationColumns = Pick<
  Prisma.AiProviderConfigurationCreateInput,
  | "generationProfile"
  | "generationBaseUrl"
  | "generationEndpointIdentity"
  | "generationCredentialCiphertext"
  | "generationCredentialNonce"
  | "generationCredentialTag"
  | "generationCredentialKeyVersion"
  | "generationCredentialMaskedSuffix"
>;

type SeparateEmbeddingColumns = Pick<
  Prisma.AiProviderConfigurationCreateInput,
  | "embeddingProfile"
  | "embeddingBaseUrl"
  | "embeddingEndpointIdentity"
  | "embeddingCredentialCiphertext"
  | "embeddingCredentialNonce"
  | "embeddingCredentialTag"
  | "embeddingCredentialKeyVersion"
  | "embeddingCredentialMaskedSuffix"
>;

const generationColumns = (generation: NewAiProviderRevision["generation"]): GenerationColumns => ({
  generationProfile: generation.profile,
  generationBaseUrl: generation.baseUrl,
  generationEndpointIdentity: generation.endpointIdentity,
  generationCredentialCiphertext: generation.credential.ciphertext,
  generationCredentialNonce: generation.credential.nonce,
  generationCredentialTag: generation.credential.tag,
  generationCredentialKeyVersion: generation.credential.keyVersion,
  generationCredentialMaskedSuffix: generation.credential.maskedSuffix,
});

// Reused generation embeddings store no endpoint or credential of their own.
const NO_SEPARATE_EMBEDDING: SeparateEmbeddingColumns = {
  embeddingProfile: null,
  embeddingBaseUrl: null,
  embeddingEndpointIdentity: null,
  embeddingCredentialCiphertext: null,
  embeddingCredentialNonce: null,
  embeddingCredentialTag: null,
  embeddingCredentialKeyVersion: null,
  embeddingCredentialMaskedSuffix: null,
};

const separateEmbeddingColumns = (
  embeddings: NewAiProviderRevision["embeddings"],
): SeparateEmbeddingColumns => {
  if (embeddings.mode !== "separate") return NO_SEPARATE_EMBEDDING;
  return {
    embeddingProfile: embeddings.profile,
    embeddingBaseUrl: embeddings.baseUrl,
    embeddingEndpointIdentity: embeddings.endpointIdentity,
    embeddingCredentialCiphertext: embeddings.credential.ciphertext,
    embeddingCredentialNonce: embeddings.credential.nonce,
    embeddingCredentialTag: embeddings.credential.tag,
    embeddingCredentialKeyVersion: embeddings.credential.keyVersion,
    embeddingCredentialMaskedSuffix: embeddings.credential.maskedSuffix,
  };
};

export const draftRevisionData = (
  input: NewAiProviderRevision,
): Prisma.AiProviderConfigurationCreateInput => ({
  id: input.id,
  ...generationColumns(input.generation),
  plannerModel: input.plannerModel,
  answerModel: input.answerModel,
  reasoningMode: input.reasoningMode,
  reasoningCustomValue: input.reasoningCustomValue,
  embeddingMode: input.embeddings.mode,
  ...separateEmbeddingColumns(input.embeddings),
  embeddingModel: input.embeddings.model,
  embeddingDimensions: input.embeddings.dimensions,
  semanticInputVersion: input.embeddings.semanticInputVersion,
  generationCompatibilityIdentity: input.generationCompatibilityIdentity,
  embeddingScopeIdentity: input.embeddingScopeIdentity,
  compositeTestIdentity: input.compositeTestIdentity,
});
