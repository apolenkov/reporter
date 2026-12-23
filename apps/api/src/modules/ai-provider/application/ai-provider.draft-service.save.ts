import { randomUUID } from "node:crypto";

import {
  type AiProviderConfigurationRead,
  type AiProviderDraft,
  aiProviderDraftSchema,
} from "@weeklyreport/shared";

import { resolveProviderProfile } from "../domain/provider-profile.js";
import type { NewAiProviderRevision } from "../infrastructure/ai-provider/ai-provider.repository.js";
import {
  buildDraftIdentities,
  buildNewRevision,
  credentialSourceFor,
  resolveDraftCredentials,
} from "./ai-provider.draft-service.save-support.js";
import {
  type AiProviderServiceDependencies,
  safeRevision,
} from "./ai-provider/ai-provider.service-support.js";

const prepareNewRevision = async (
  dependencies: AiProviderServiceDependencies,
  draft: AiProviderDraft,
): Promise<NewAiProviderRevision> => {
  const profile = resolveProviderProfile(
    draft,
    dependencies.env.AI_PROVIDER_ALLOWED_ORIGINS,
    dependencies.env.REPORT_ASSISTANT_INPUT_VERSION,
  );
  const revisionId = randomUUID();
  const control = await dependencies.repository.getControl();
  const active = control?.activeConfiguration ?? null;
  const credentialSource = await credentialSourceFor(dependencies, draft.baseRevisionId, active);
  const credentials = resolveDraftCredentials({
    dependencies,
    draft,
    profile,
    credentialSource,
    revisionId,
  });
  const identities = buildDraftIdentities({
    dependencies,
    profile,
    credentials,
    revisionId,
  });
  return buildNewRevision({ profile, credentials, identities, revisionId });
};

export const saveAiProviderDraft = async (
  dependencies: AiProviderServiceDependencies,
  input: AiProviderDraft,
  actorId: string,
): Promise<AiProviderConfigurationRead> => {
  const draft = aiProviderDraftSchema.parse(input);
  const newRevision = await prepareNewRevision(dependencies, draft);
  const revision = await dependencies.repository.createDraft(newRevision);
  dependencies.audit.record({
    event: "ai_provider.draft_saved",
    actorId,
    revisionId: revision.id,
    generationProfile: draft.generation.profile,
    embeddingMode: draft.embeddings.mode,
  });
  return safeRevision(revision, dependencies.codec);
};
