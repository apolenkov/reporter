import type { AiProviderDraft } from "@weeklyreport/shared";

import {
  buildCompositeTestIdentity,
  buildEmbeddingScopeIdentity,
  buildGenerationCompatibilityIdentity,
} from "../domain/provider-identities.js";
import type { resolveProviderProfile } from "../domain/provider-profile.js";
import type {
  NewAiProviderRevision,
  StoredAiProviderRevision,
} from "../infrastructure/ai-provider/ai-provider.repository.js";
import type { AesGcmCredentialCodec } from "../infrastructure/ai-provider/credential-codec.js";
import { AI_PROVIDER_TEST_SUITE_VERSION } from "../infrastructure/ai-provider-test.queue.js";
import {
  AiProviderConfigurationError,
  type AiProviderServiceDependencies,
  credentialFrom,
  toPrismaProfile,
} from "./ai-provider/ai-provider.service-support.js";

const GENERATION_ROLE = "generation" as const;
const EMBEDDINGS_ROLE = "embeddings" as const;
const EMBEDDING_CREDENTIAL_REQUIRED_MESSAGE =
  "An embedding credential is required when its connection changes";

type CredentialRole = typeof GENERATION_ROLE | typeof EMBEDDINGS_ROLE;
type EncryptedCredential = ReturnType<AesGcmCredentialCodec["encrypt"]>;

interface CredentialSlot {
  readonly role: CredentialRole;
  readonly revisionId: string;
}

interface CredentialOrigin {
  readonly credential: string | undefined;
  readonly active: StoredAiProviderRevision | null;
  readonly profileMatches: boolean;
}

const retainCredential = (
  codec: AesGcmCredentialCodec,
  revision: StoredAiProviderRevision,
  { role, revisionId }: CredentialSlot,
) =>
  codec.encrypt(
    codec.decrypt(credentialFrom(revision, role), {
      revisionId: revision.id,
      role,
    }),
    { revisionId, role },
  );

const retainedOrNewCredential = (
  dependencies: AiProviderServiceDependencies,
  { credential, active, profileMatches }: CredentialOrigin,
  { role, revisionId }: CredentialSlot,
): EncryptedCredential | undefined => {
  if (credential) {
    return dependencies.codec.encrypt(credential, { revisionId, role });
  }
  if (active && profileMatches) {
    return retainCredential(dependencies.codec, active, { role, revisionId });
  }
  return undefined;
};

const requireCredential = <Credential>(
  credential: Credential | null | undefined,
  message: string,
): Credential => {
  if (!credential) throw new AiProviderConfigurationError(message);
  return credential;
};

export const credentialSourceFor = async (
  dependencies: AiProviderServiceDependencies,
  baseRevisionId: string | undefined,
  active: StoredAiProviderRevision | null,
): Promise<StoredAiProviderRevision | null> => {
  if (!baseRevisionId) return active;
  const source = await dependencies.repository.getRevision(baseRevisionId);
  if (!source) {
    throw new AiProviderConfigurationError(
      "The provider revision selected for credential retention no longer exists",
    );
  }
  return source;
};

type ResolvedProfile = ReturnType<typeof resolveProviderProfile>;
type DraftCredentials = Readonly<{
  generation: EncryptedCredential;
  embedding: EncryptedCredential | null;
}>;
type DraftIdentities = Readonly<{
  generationCompatibilityIdentity: string;
  embeddingScopeIdentity: string;
  compositeTestIdentity: string;
}>;
type CompositeEmbeddings = Parameters<typeof buildCompositeTestIdentity>[0]["embeddings"];

interface DraftCredentialRequest {
  readonly dependencies: AiProviderServiceDependencies;
  readonly draft: AiProviderDraft;
  readonly profile: ResolvedProfile;
  readonly credentialSource: StoredAiProviderRevision | null;
  readonly revisionId: string;
}

interface DraftIdentityRequest {
  readonly dependencies: AiProviderServiceDependencies;
  readonly profile: ResolvedProfile;
  readonly credentials: DraftCredentials;
  readonly revisionId: string;
}

interface NewRevisionRequest {
  readonly profile: ResolvedProfile;
  readonly credentials: DraftCredentials;
  readonly identities: DraftIdentities;
  readonly revisionId: string;
}

const resolveGenerationCredential = ({
  dependencies,
  draft,
  profile,
  credentialSource,
  revisionId,
}: DraftCredentialRequest): EncryptedCredential => {
  const retained = retainedOrNewCredential(
    dependencies,
    {
      credential: draft.generation.credential,
      active: credentialSource,
      profileMatches:
        credentialSource?.generationProfile === toPrismaProfile(profile.generation.profile) &&
        credentialSource.generationEndpointIdentity === profile.generation.endpointIdentity,
    },
    { role: GENERATION_ROLE, revisionId },
  );
  return requireCredential(
    retained,
    "A generation credential is required when its connection changes",
  );
};

const resolveEmbeddingCredential = ({
  dependencies,
  draft,
  profile,
  credentialSource,
  revisionId,
}: DraftCredentialRequest): EncryptedCredential | null => {
  if (profile.embeddings.mode !== "separate") return null;
  const { connection } = profile.embeddings;
  const retained = retainedOrNewCredential(
    dependencies,
    {
      credential: draft.embeddings.mode === "separate" ? draft.embeddings.credential : undefined,
      active: credentialSource,
      profileMatches:
        credentialSource?.embeddingMode === "separate" &&
        credentialSource.embeddingProfile === toPrismaProfile(connection.profile) &&
        credentialSource.embeddingEndpointIdentity === connection.endpointIdentity,
    },
    { role: EMBEDDINGS_ROLE, revisionId },
  );
  return requireCredential(retained, EMBEDDING_CREDENTIAL_REQUIRED_MESSAGE);
};

export const resolveDraftCredentials = (request: DraftCredentialRequest): DraftCredentials => ({
  generation: resolveGenerationCredential(request),
  embedding: resolveEmbeddingCredential(request),
});

const draftGenerationIdentity = ({
  dependencies,
  profile,
  credentials,
  revisionId,
}: DraftIdentityRequest): string => {
  const credentialValue = dependencies.codec.decrypt(credentials.generation, {
    revisionId,
    role: GENERATION_ROLE,
  });
  return buildGenerationCompatibilityIdentity({
    profile: profile.generation.profile,
    endpointIdentity: profile.generation.endpointIdentity,
    credentialFingerprint: dependencies.codec.fingerprint(credentialValue),
    plannerModel: profile.generation.plannerModel,
    answerModel: profile.generation.answerModel,
    reasoningMode: profile.generation.reasoningMode,
    reasoningCustomValue: profile.generation.reasoningCustomValue,
    testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION,
  });
};

const draftCompositeEmbeddings = ({
  dependencies,
  profile,
  credentials,
  revisionId,
}: DraftIdentityRequest): CompositeEmbeddings => {
  if (profile.embeddings.mode === "reuse_generation") {
    return { mode: profile.embeddings.mode, model: profile.embeddings.effective.model };
  }
  return {
    mode: profile.embeddings.mode,
    profile: profile.embeddings.connection.profile,
    endpointIdentity: profile.embeddings.effective.endpointIdentity,
    model: profile.embeddings.effective.model,
    credentialFingerprint: dependencies.codec.fingerprint(
      dependencies.codec.decrypt(
        requireCredential(credentials.embedding, EMBEDDING_CREDENTIAL_REQUIRED_MESSAGE),
        { revisionId, role: EMBEDDINGS_ROLE },
      ),
    ),
  };
};

export const buildDraftIdentities = (request: DraftIdentityRequest): DraftIdentities => {
  const { effective } = request.profile.embeddings;
  const generationCompatibilityIdentity = draftGenerationIdentity(request);
  const embeddingScopeIdentity = buildEmbeddingScopeIdentity({
    endpointIdentity: effective.endpointIdentity,
    model: effective.model,
    semanticInputVersion: effective.semanticInputVersion,
    dimensions: effective.dimensions,
  });
  const compositeTestIdentity = buildCompositeTestIdentity({
    generationCompatibilityIdentity,
    embeddings: draftCompositeEmbeddings(request),
    testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION,
  });
  return {
    generationCompatibilityIdentity,
    embeddingScopeIdentity,
    compositeTestIdentity,
  };
};

const newRevisionEmbeddings = (
  embeddings: ResolvedProfile["embeddings"],
  credential: EncryptedCredential | null,
): NewAiProviderRevision["embeddings"] => {
  const { model, semanticInputVersion } = embeddings.effective;
  if (embeddings.mode === "reuse_generation") {
    return { mode: "reuse_generation", model, dimensions: null, semanticInputVersion };
  }
  return {
    mode: "separate",
    profile: toPrismaProfile(embeddings.connection.profile),
    baseUrl: embeddings.connection.baseUrl,
    endpointIdentity: embeddings.connection.endpointIdentity,
    model,
    dimensions: null,
    semanticInputVersion,
    credential: requireCredential(credential, EMBEDDING_CREDENTIAL_REQUIRED_MESSAGE),
  };
};

export const buildNewRevision = ({
  profile,
  credentials,
  identities,
  revisionId,
}: NewRevisionRequest): NewAiProviderRevision => {
  const { generationCompatibilityIdentity, embeddingScopeIdentity, compositeTestIdentity } =
    identities;
  return {
    id: revisionId,
    generation: {
      profile: toPrismaProfile(profile.generation.profile),
      baseUrl: profile.generation.baseUrl,
      endpointIdentity: profile.generation.endpointIdentity,
      credential: credentials.generation,
    },
    plannerModel: profile.generation.plannerModel,
    answerModel: profile.generation.answerModel,
    reasoningMode: profile.generation.reasoningMode,
    reasoningCustomValue: profile.generation.reasoningCustomValue,
    embeddings: newRevisionEmbeddings(profile.embeddings, credentials.embedding),
    generationCompatibilityIdentity,
    embeddingScopeIdentity,
    compositeTestIdentity,
  } satisfies NewAiProviderRevision;
};
