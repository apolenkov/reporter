import { createHash } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { ENV_CONFIG } from "../../../../infrastructure/config/config.module.js";
import type { EnvConfig } from "../../../../infrastructure/config/env.schema.js";
import type {
  AiProviderPreparationCoordinator,
  StoredAiProviderRevision,
} from "../../../ai-provider/index.js";
import { ReportSearchPrismaRepository } from "../../infrastructure/report-search/report-search.prisma-repository.js";
import { SemanticEmbeddingPrismaRepository } from "../../infrastructure/semantic-embedding/semantic-embedding.prisma-repository.js";
import { AiRuntimeResolver, type AiRuntimeResolverPort } from "../ai-runtime.resolver.js";
import type { EmbeddingPort } from "../report-assistant/report-assistant.ports.js";
import {
  chunks,
  completeBatch,
  mapWithConcurrency,
  type PreparationDocument,
  reconcile,
  sameScope,
  semanticDocuments,
} from "../semantic-preparation/semantic-preparation.documents.js";
import type { ReportSearchRepository } from "./report-search.repository.js";
import type {
  SemanticEmbeddingRepository,
  SemanticEmbeddingScope,
} from "./semantic-embedding.repository.js";
import {
  SEMANTIC_INDEX_ENQUEUER,
  type SemanticIndexEnqueuer,
  type SemanticIndexRuntimeContext,
} from "./semantic-index.enqueuer.js";

type PreparationResult = Readonly<{
  completed: number;
  total: number;
  failed: number;
  elapsedMs: number;
  sourceFingerprint: string;
  sourceGeneration: bigint;
}>;

const sourceFingerprint = (documents: readonly PreparationDocument[]): string =>
  createHash("sha256")
    .update(
      documents
        .map(({ input }) => input.contentHash)
        .sort((left, right) => left.localeCompare(right))
        .join("\n"),
    )
    .digest("hex");

type ProgressSink = (
  progress: Readonly<{
    completed: number;
    total: number;
    failed: number;
    elapsedMs: number;
  }>,
) => Promise<void>;

type PreparationContext = Readonly<{
  embeddings: EmbeddingPort;
  scope: SemanticEmbeddingScope;
  startedAt: number;
  onProgress: ProgressSink;
}>;

type AttemptState = Readonly<{
  attempt: number;
  sourceGeneration: bigint;
}>;

type BatchCount = Readonly<{ completed: number; failed: number }>;

@Injectable()
export class SemanticPreparationCoordinator implements AiProviderPreparationCoordinator {
  private readonly batchSize: number;
  private readonly batchConcurrency = 2;

  constructor(
    @Inject(ReportSearchPrismaRepository)
    private readonly reports: ReportSearchRepository,
    @Inject(AiRuntimeResolver)
    private readonly embeddings: AiRuntimeResolverPort,
    @Inject(SemanticEmbeddingPrismaRepository)
    private readonly semanticRepository: SemanticEmbeddingRepository,
    @Inject(SEMANTIC_INDEX_ENQUEUER)
    private readonly enqueuer: SemanticIndexEnqueuer,
    @Inject(ENV_CONFIG)
    env: Pick<EnvConfig, "REPORT_ASSISTANT_EMBEDDING_BATCH_SIZE">,
  ) {
    this.batchSize = env.REPORT_ASSISTANT_EMBEDDING_BATCH_SIZE;
  }

  async prepare(
    revision: StoredAiProviderRevision,
    // prepare() is always called with the previous revision; onProgress sits in the third slot.
    _previous: StoredAiProviderRevision | null,
    onProgress: ProgressSink = () => Promise.resolve(),
  ): Promise<PreparationResult> {
    const startedAt = Date.now();
    const sourceGeneration = await this.reports.getSourceGeneration();
    const runtime = await this.embeddings.resolveExact(revision.id);
    if (!sameScope(runtime.scope, this.scopeOf(revision))) {
      throw new Error("Preparation runtime scope does not match the revision");
    }
    return this.prepareAttempt(
      revision,
      {
        embeddings: runtime.embeddings,
        scope: runtime.scope,
        startedAt,
        onProgress,
      },
      { attempt: 0, sourceGeneration },
    );
  }

  async currentSourceFingerprint(revision: StoredAiProviderRevision): Promise<string> {
    return sourceFingerprint(await this.collect(revision.semanticInputVersion));
  }

  private async prepareAttempt(
    revision: StoredAiProviderRevision,
    context: PreparationContext,
    { attempt, sourceGeneration }: AttemptState,
  ): Promise<PreparationResult> {
    const documents = await this.collect(revision.semanticInputVersion);
    const result = await this.embedMissing(documents, revision.id, context);
    const current = await this.collect(revision.semanticInputVersion);
    const currentSourceGeneration = await this.reports.getSourceGeneration();
    if (
      result.failed === 0 &&
      reconcile(documents, current) &&
      currentSourceGeneration === sourceGeneration
    ) {
      return {
        ...result,
        sourceFingerprint: sourceFingerprint(current),
        sourceGeneration,
      };
    }
    if (attempt >= 2) {
      return this.describeUnsettled(current, context, currentSourceGeneration);
    }
    return this.prepareAttempt(revision, context, {
      attempt: attempt + 1,
      sourceGeneration: currentSourceGeneration,
    });
  }

  private async describeUnsettled(
    current: readonly PreparationDocument[],
    { scope, startedAt }: PreparationContext,
    sourceGeneration: bigint,
  ): Promise<PreparationResult> {
    const currentCached = new Set(
      await this.semanticRepository.findCachedHashes(
        scope,
        current.map(({ input }) => input.contentHash),
      ),
    );
    const completed = current.filter(({ input }) => currentCached.has(input.contentHash)).length;
    return {
      completed,
      total: current.length,
      failed: Math.max(1, current.length - completed),
      elapsedMs: Math.max(0, Date.now() - startedAt),
      sourceFingerprint: sourceFingerprint(current),
      sourceGeneration,
    };
  }

  private async collect(inputVersion: string): Promise<readonly PreparationDocument[]> {
    // Preparation must cover the complete available published corpus. The
    // repository keeps the result bounded and fails closed when that safety
    // cap is exceeded.
    const sources = await this.reports.listSources({ publishedMode: "all" });
    const occurrences = await this.reports.loadOccurrences(sources);
    return semanticDocuments(occurrences, inputVersion);
  }

  private async embedMissing(
    documents: readonly PreparationDocument[],
    revisionId: string,
    context: PreparationContext,
  ): Promise<PreparationResult> {
    const { scope, startedAt, onProgress } = context;
    const hashes = documents.map(({ input }) => input.contentHash);
    const cached = new Set(await this.semanticRepository.findCachedHashes(scope, hashes));
    const missing = documents.filter(({ input }) => !cached.has(input.contentHash));
    await this.reportCachedProgress(documents, cached.size, context);
    const results = await this.embedInBatches(missing, revisionId, context);
    const progress = {
      completed: cached.size + results.reduce((sum, result) => sum + result.completed, 0),
      total: documents.length,
      failed: results.reduce((sum, result) => sum + result.failed, 0),
      elapsedMs: Math.max(0, Date.now() - startedAt),
    };
    await onProgress(progress);
    return {
      ...progress,
      sourceFingerprint: sourceFingerprint(documents),
      sourceGeneration: await this.reports.getSourceGeneration(),
    };
  }

  private async reportCachedProgress(
    documents: readonly PreparationDocument[],
    completed: number,
    { startedAt, onProgress }: PreparationContext,
  ): Promise<void> {
    const initial = {
      completed,
      total: documents.length,
      failed: 0,
      elapsedMs: Math.max(0, Date.now() - startedAt),
      sourceFingerprint: sourceFingerprint(documents),
      sourceGeneration: await this.reports.getSourceGeneration(),
    };
    await onProgress(initial);
  }

  private embedInBatches(
    missing: readonly PreparationDocument[],
    revisionId: string,
    { scope, embeddings }: PreparationContext,
  ) {
    return mapWithConcurrency(chunks(missing, this.batchSize), this.batchConcurrency, (batch) =>
      this.embedBatch(batch, scope, embeddings).catch(() =>
        this.requeueBatch(batch, { configurationRevisionId: revisionId, scope }),
      ),
    );
  }

  // A batch that failed to embed is queued document by document for a later run.
  private requeueBatch(
    batch: readonly PreparationDocument[],
    target: SemanticIndexRuntimeContext,
  ): Promise<BatchCount> {
    return Promise.allSettled(
      batch.map(({ locator }) => this.enqueuer.enqueue(locator, target)),
    ).then(() => ({ completed: 0, failed: batch.length }));
  }

  private async embedBatch(
    batch: readonly PreparationDocument[],
    scope: SemanticEmbeddingScope,
    embeddings: EmbeddingPort,
  ): Promise<BatchCount> {
    const documents = await embeddings.embedDocuments(
      batch.map(({ input }) => ({
        contentHash: input.contentHash,
        text: input.text,
      })),
    );
    if (!completeBatch(batch, documents)) {
      throw new Error("Embedding preparation returned an incomplete batch");
    }
    await Promise.all(
      documents.map(({ contentHash, vector }) =>
        this.semanticRepository.upsert({ ...scope, contentHash, vector }),
      ),
    );
    return { completed: batch.length, failed: 0 };
  }

  private scopeOf(revision: StoredAiProviderRevision): SemanticEmbeddingScope {
    if (revision.embeddingDimensions === null) {
      throw new Error("AI provider embedding dimensions have not been measured");
    }
    return {
      embeddingScopeIdentity: revision.embeddingScopeIdentity,
      provider:
        revision.embeddingMode === "reuse_generation"
          ? revision.generationEndpointIdentity
          : requiredEmbeddingEndpoint(revision.embeddingEndpointIdentity),
      model: revision.embeddingModel,
      inputVersion: revision.semanticInputVersion,
      dimensions: revision.embeddingDimensions,
    };
  }
}

const requiredEmbeddingEndpoint = (value: string | null): string => {
  if (value === null) {
    throw new Error("Separate embedding endpoint is not configured");
  }
  return value;
};
