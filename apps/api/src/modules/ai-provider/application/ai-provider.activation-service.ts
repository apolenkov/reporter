import { AiProviderLifecycle } from "@prisma/client";
import type { AiProviderControlRead } from "@weeklyreport/shared";

import { embeddingScopeChanged } from "../domain/provider-profile.js";
import type {
  AiProviderActivationReadiness,
  StoredAiProviderRevision,
} from "../infrastructure/ai-provider/ai-provider.repository.js";
import {
  assertRevisionReady,
  failActivation,
  type RequestedActivation,
  requireOutboundApproval,
  requirePreparationEvidence,
  requirePreparedRevision,
  verifyCurrentSourceFingerprint,
} from "./ai-provider.activation-guards.js";
import { AiProviderActivationPreparation } from "./ai-provider.activation-preparation.js";
import type { AiProviderReadService } from "./ai-provider.read-service.js";
import {
  AiProviderConfigurationError,
  AiProviderConflictError,
  type AiProviderServiceDependencies,
  now,
  requireRevision,
  resolveProfileFromRevision,
  toSharedProfile,
} from "./ai-provider/ai-provider.service-support.js";

const RETAINED_LIFECYCLES: readonly AiProviderLifecycle[] = [
  AiProviderLifecycle.validated,
  AiProviderLifecycle.active,
  AiProviderLifecycle.superseded,
];

type ActivationOperation = "activate" | "restore";
type GenerationProfileName = ReturnType<typeof toSharedProfile>;
type ReadyRevision = Awaited<ReturnType<typeof requirePreparedRevision>>;

interface ActivationCandidate {
  readonly revision: StoredAiProviderRevision;
  readonly previous: StoredAiProviderRevision | null;
  readonly generationProfile: GenerationProfileName;
  readonly changed: boolean;
}

interface ActivationCommit {
  readonly requested: RequestedActivation;
  readonly operation: ActivationOperation;
  readonly generationProfile: GenerationProfileName;
  readonly changed: boolean;
  readonly readyRevision: ReadyRevision;
}

const activationReadiness = (
  changed: boolean,
  revision: ReadyRevision,
): AiProviderActivationReadiness => {
  const evidence = {
    sourceFingerprint: revision.preparationSourceFingerprint,
    sourceGeneration: revision.preparationSourceGeneration,
  };
  return changed
    ? { mode: "prepared", ...evidence }
    : { mode: "reuse_active_scope", activeRevisionId: revision.id, ...evidence };
};

export class AiProviderActivationService {
  private readonly preparationState: AiProviderActivationPreparation;

  constructor(
    private readonly dependencies: AiProviderServiceDependencies,
    private readonly reader: AiProviderReadService,
  ) {
    this.preparationState = new AiProviderActivationPreparation(dependencies, reader);
  }

  async activate(revisionId: string, actorId: string): Promise<AiProviderControlRead> {
    return this.activateWithLifecycles(
      { actorId, revisionId },
      [AiProviderLifecycle.validated, AiProviderLifecycle.preparing, AiProviderLifecycle.failed],
      "activate",
    );
  }

  private async activateWithLifecycles(
    requested: RequestedActivation,
    allowedLifecycles: readonly AiProviderLifecycle[],
    operation: ActivationOperation,
  ): Promise<AiProviderControlRead> {
    const candidate = await this.inspectCandidate(requested, allowedLifecycles);
    const { changed, generationProfile } = candidate;
    this.recordActivationRequested(requested, generationProfile);
    const preparationFailure = await this.prepareEmbeddingScope(candidate, requested);
    if (preparationFailure) return preparationFailure;
    const readyRevision = await this.requireReadyRevision(candidate, requested);
    return this.commitActivation({
      requested,
      operation,
      generationProfile,
      changed,
      readyRevision,
    });
  }

  private async inspectCandidate(
    { actorId, revisionId }: RequestedActivation,
    allowedLifecycles: readonly AiProviderLifecycle[],
  ): Promise<ActivationCandidate> {
    const revision = await requireRevision(this.dependencies, revisionId);
    assertRevisionReady(revision, allowedLifecycles);
    requireOutboundApproval(this.dependencies, actorId, revision);
    const control = await this.dependencies.repository.getControl();
    const previous = control?.activeConfiguration ?? null;
    const embeddingScope = resolveProfileFromRevision(revision);
    const generationProfile = toSharedProfile(revision.generationProfile);
    const changed = previous
      ? embeddingScopeChanged(embeddingScope, resolveProfileFromRevision(previous))
      : true;
    return { revision, previous, generationProfile, changed };
  }

  private recordActivationRequested(
    { actorId, revisionId }: RequestedActivation,
    profile: GenerationProfileName,
  ): void {
    this.dependencies.audit.record({
      event: "ai_provider.activation_requested",
      actorId,
      revisionId,
      profile,
    });
    this.dependencies.metrics.recordActivation({
      profile,
      result: "requested",
    });
  }

  private async prepareEmbeddingScope(
    candidate: ActivationCandidate,
    requested: RequestedActivation,
  ): Promise<AiProviderControlRead | null> {
    const { changed, generationProfile, revision } = candidate;
    const coordinator = this.dependencies.preparation;
    if (changed && !coordinator)
      return failActivation(this.dependencies, "Embedding preparation is not configured", {
        profile: generationProfile,
        requested,
      });
    const stale = changed && !(await this.preparationState.isFresh(revision));
    if (!stale || !coordinator) return null;
    return this.preparationState
      .run(coordinator, requested, candidate)
      .catch((error: unknown) =>
        this.preparationState.rethrowConflict(error, generationProfile, requested),
      );
  }

  private requireReusedEvidence(
    { generationProfile, previous }: ActivationCandidate,
    requested: RequestedActivation,
  ): ReadyRevision {
    const attempt = { profile: generationProfile, requested };
    return requirePreparationEvidence(
      this.dependencies,
      previous ??
        failActivation(
          this.dependencies,
          "Current embedding-scope readiness evidence is unavailable",
          attempt,
        ),
      attempt,
    );
  }

  private async requireReadyRevision(
    candidate: ActivationCandidate,
    requested: RequestedActivation,
  ): Promise<ReadyRevision> {
    const { changed, generationProfile } = candidate;
    if (!changed) return this.requireReusedEvidence(candidate, requested);
    const attempt = { profile: generationProfile, requested };
    const readyRevision = await requirePreparedRevision(
      this.dependencies,
      requested.revisionId,
      attempt,
    );
    await verifyCurrentSourceFingerprint(this.dependencies, readyRevision, attempt);
    return readyRevision;
  }

  private async commitActivation(commit: ActivationCommit): Promise<AiProviderControlRead> {
    const { requested, generationProfile, changed, readyRevision } = commit;
    const activated = await this.dependencies.repository.activateRevision(
      requested.revisionId,
      now(),
      activationReadiness(changed, readyRevision),
    );
    if (!activated)
      return failActivation(this.dependencies, "AI provider activation lost a lifecycle race", {
        profile: generationProfile,
        requested,
        errorClass: AiProviderConflictError,
      });
    this.recordActivationSucceeded(commit);
    return this.reader.read();
  }

  private recordActivationSucceeded({
    requested: { actorId, revisionId },
    operation,
    generationProfile,
  }: ActivationCommit): void {
    this.dependencies.audit.record({
      event: "ai_provider.activation_succeeded",
      actorId,
      revisionId,
      profile: generationProfile,
    });
    this.dependencies.metrics.recordActivation({
      profile: generationProfile,
      result: "succeeded",
    });
    if (operation === "restore") {
      this.dependencies.audit.record({
        event: "ai_provider.restored",
        actorId,
        revisionId,
        profile: generationProfile,
      });
    }
  }

  async disable(actorId: string): Promise<AiProviderControlRead> {
    await this.dependencies.repository.disable();
    this.dependencies.audit.record({
      event: "ai_provider.disabled",
      actorId,
      revisionId: null,
    });
    return this.reader.read();
  }

  async restore(revisionId: string, actorId: string): Promise<AiProviderControlRead> {
    const revision = await requireRevision(this.dependencies, revisionId);
    if (!RETAINED_LIFECYCLES.includes(revision.lifecycle)) {
      throw new AiProviderConfigurationError("Only a tested retained revision can be restored");
    }
    return this.activateWithLifecycles({ actorId, revisionId }, RETAINED_LIFECYCLES, "restore");
  }
}
