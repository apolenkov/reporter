import { AiProviderLifecycle } from "@prisma/client";
import type { AiProviderControlRead } from "@weeklyreport/shared";

import type { ResolvedEmbeddingProfile } from "../domain/provider-profile.js";
import type { StoredAiProviderRevision } from "../infrastructure/ai-provider/ai-provider.repository.js";
import { failActivation, type RequestedActivation } from "./ai-provider.activation-guards.js";
import type { AiProviderReadService } from "./ai-provider.read-service.js";
import {
  AiProviderConflictError,
  type AiProviderPreparationCoordinator,
  type AiProviderServiceDependencies,
  now,
  resolveProfileFromRevision,
} from "./ai-provider/ai-provider.service-support.js";

type PreparationResult = Readonly<{
  completed: number;
  total: number;
  failed: number;
  elapsedMs: number;
  sourceFingerprint?: string;
  sourceGeneration?: bigint;
}>;

const PREPARATION_OWNER_CONFLICT = "AI provider preparation lost its owner";

/**
 * Closed audit categories for a failed preparation. An exception's name,
 * message and stack are never recorded: they are caller-controlled strings.
 */
type PreparationFailureCause = "preparation_exception" | "preparation_incomplete";

interface PreparationScope {
  readonly previous: StoredAiProviderRevision | null;
  readonly revision: StoredAiProviderRevision;
}

interface PreparationAttempt {
  readonly requested: RequestedActivation;
  readonly profile: ResolvedEmbeddingProfile;
  readonly preparing: StoredAiProviderRevision;
}

interface ProgressUpdate {
  readonly progress: PreparationResult;
  readonly startedAt: Date;
}

interface CompletedPreparation {
  readonly result: PreparationResult;
  readonly startedAt: Date | null;
}

interface FailedPreparation {
  readonly result: PreparationResult;
  readonly startedAt: Date;
  readonly cause: PreparationFailureCause;
}

const preparationAlreadyCompleted = (revision: StoredAiProviderRevision): boolean =>
  revision.lifecycle === AiProviderLifecycle.preparing &&
  revision.preparationFinishedAt !== null &&
  revision.preparationTotal > 0 &&
  revision.preparationCompleted === revision.preparationTotal &&
  revision.preparationFailed === 0 &&
  typeof revision.preparationSourceFingerprint === "string" &&
  revision.preparationSourceFingerprint.length > 0 &&
  typeof revision.preparationSourceGeneration === "bigint";

const interruptedPreparation = (
  preparing: StoredAiProviderRevision,
  observed: PreparationResult | null,
): PreparationResult => ({
  completed: observed?.completed ?? preparing.preparationCompleted,
  total: Math.max(1, observed?.total ?? preparing.preparationTotal),
  failed: observed?.failed ?? Math.max(1, preparing.preparationFailed),
  elapsedMs: Math.max(0, Date.now() - (preparing.preparationStartedAt ?? now()).getTime()),
});

export class AiProviderActivationPreparation {
  constructor(
    private readonly dependencies: AiProviderServiceDependencies,
    private readonly reader: AiProviderReadService,
  ) {}

  async isFresh(revision: StoredAiProviderRevision): Promise<boolean> {
    if (!preparationAlreadyCompleted(revision)) return false;
    const preparation = this.dependencies.preparation;
    if (!preparation?.currentSourceFingerprint) return true;
    const current = await preparation.currentSourceFingerprint(revision);
    return current === revision.preparationSourceFingerprint;
  }

  rethrowConflict(
    error: unknown,
    profile: ResolvedEmbeddingProfile["profile"],
    requested: RequestedActivation,
  ): never {
    if (error instanceof AiProviderConflictError) {
      return failActivation(this.dependencies, error.message, {
        profile,
        requested,
        errorClass: AiProviderConflictError,
      });
    }
    throw error;
  }

  /** Prepares the new embedding scope; resolves to null once it is ready. */
  async run(
    coordinator: AiProviderPreparationCoordinator,
    requested: RequestedActivation,
    { previous, revision }: PreparationScope,
  ): Promise<AiProviderControlRead | null> {
    const profile = resolveProfileFromRevision(revision);
    const preparing = await this.start(revision, profile);
    const attempt = { requested, profile, preparing };
    const latest: { progress: PreparationResult | null } = { progress: null };
    try {
      const result = await coordinator.prepare(preparing, previous, (progress) => {
        latest.progress = progress;
        const startedAt = preparing.preparationStartedAt ?? now();
        return this.update(requested.revisionId, profile, { progress, startedAt });
      });
      return await this.settle(attempt, result);
    } catch (error) {
      if (error instanceof AiProviderConflictError) throw error;
      const interrupted = interruptedPreparation(preparing, latest.progress);
      return this.failAttempt(attempt, interrupted, "preparation_exception");
    }
  }

  private async settle(
    attempt: PreparationAttempt,
    result: PreparationResult,
  ): Promise<AiProviderControlRead | null> {
    const { requested, profile, preparing } = attempt;
    if (result.failed > 0 || result.completed < result.total) {
      return this.failAttempt(attempt, result, "preparation_incomplete");
    }
    await this.complete(requested.revisionId, profile, {
      result,
      startedAt: preparing.preparationStartedAt,
    });
    return null;
  }

  private failAttempt(
    { requested, profile, preparing }: PreparationAttempt,
    result: PreparationResult,
    cause: PreparationFailureCause,
  ): Promise<AiProviderControlRead> {
    const startedAt = preparing.preparationStartedAt ?? now();
    return this.fail(requested, profile, { result, startedAt, cause });
  }

  async start(
    revision: StoredAiProviderRevision,
    profile: ResolvedEmbeddingProfile,
  ): Promise<StoredAiProviderRevision> {
    // Existing timestamps also identify preparation ownership. Advance it even
    // when retries share a millisecond or a frozen clock.
    const startedAt = new Date(
      Math.max(now().getTime(), (revision.preparationStartedAt?.getTime() ?? -1) + 1),
    );
    const preparing = await this.dependencies.repository.updateProgress(revision.id, {
      completed: 0,
      total: 0,
      failed: 0,
      elapsedMs: 0,
      startedAt,
      finishedAt: null,
      lifecycle: AiProviderLifecycle.preparing,
      expectedRevision: {
        updatedAt: revision.updatedAt,
        lifecycle: revision.lifecycle,
        preparationStartedAt: revision.preparationStartedAt,
        preparationFinishedAt: revision.preparationFinishedAt,
      },
    });
    if (!preparing)
      throw new AiProviderConflictError("AI provider preparation lost a lifecycle race");
    this.record(profile.profile, preparing);
    return preparing;
  }

  async update(
    revisionId: string,
    profile: ResolvedEmbeddingProfile,
    { progress, startedAt }: ProgressUpdate,
  ): Promise<void> {
    const updated = await this.dependencies.repository.updateProgress(revisionId, {
      ...progress,
      startedAt,
      finishedAt: null,
      lifecycle: AiProviderLifecycle.preparing,
    });
    if (!updated) throw new AiProviderConflictError(PREPARATION_OWNER_CONFLICT);
    this.record(profile.profile, updated);
  }

  async complete(
    revisionId: string,
    profile: ResolvedEmbeddingProfile,
    { result, startedAt }: CompletedPreparation,
  ): Promise<void> {
    const completed = await this.dependencies.repository.updateProgress(revisionId, {
      ...result,
      elapsedMs: Math.max(0, result.elapsedMs),
      startedAt,
      finishedAt: new Date(Math.max(now().getTime(), startedAt?.getTime() ?? 0)),
    });
    if (!completed) throw new AiProviderConflictError(PREPARATION_OWNER_CONFLICT);
    this.record(profile.profile, completed);
  }

  async fail(
    { revisionId, actorId }: RequestedActivation,
    profile: ResolvedEmbeddingProfile,
    { result, startedAt, cause }: FailedPreparation,
  ): Promise<AiProviderControlRead> {
    const failed = await this.dependencies.repository.updateProgress(revisionId, {
      ...result,
      elapsedMs: Math.max(0, result.elapsedMs),
      startedAt,
      finishedAt: new Date(Math.max(now().getTime(), startedAt.getTime())),
      lifecycle: AiProviderLifecycle.failed,
    });
    if (!failed) throw new AiProviderConflictError(PREPARATION_OWNER_CONFLICT);
    this.record(profile.profile, failed);
    this.dependencies.audit.record({
      event: "ai_provider.activation_failed",
      actorId,
      revisionId,
      profile: profile.profile,
      cause,
    });
    this.dependencies.metrics.recordActivation({
      profile: profile.profile,
      result: "failed",
    });
    return this.reader.read();
  }

  private record(
    profile: ResolvedEmbeddingProfile["profile"],
    revision: StoredAiProviderRevision,
  ): void {
    this.dependencies.metrics.recordPreparation({
      profile,
      completed: revision.preparationCompleted,
      total: revision.preparationTotal,
      failed: revision.preparationFailed,
      elapsedMs: revision.preparationElapsedMs,
    });
  }
}
