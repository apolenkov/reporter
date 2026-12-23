import type { SearchCandidate } from "../../domain/period-source-selection/report-retrieval.types.js";
import {
  buildSemanticInput,
  type SemanticInput,
} from "../../domain/period-source-selection/semantic-input.js";
import type { EmbeddingPort } from "../report-assistant/report-assistant.ports.js";
import type {
  SemanticEmbeddingMatch,
  SemanticEmbeddingRepository,
  SemanticEmbeddingScope,
} from "../report-assistant-2/semantic-embedding.repository.js";
import type { SemanticIndexEnqueuer } from "../report-assistant-2/semantic-index.enqueuer.js";
import type { SemanticIndexRuntimeContext } from "../report-assistant-2/semantic-index.enqueuer.js";
import { locatorFor } from "./semantic-preparation.documents.js";

export type SemanticRetrievalConfig = Readonly<{
  configurationRevisionId: string;
  scope: SemanticEmbeddingScope;
  similarityThreshold: number;
  readThroughLimit: number;
  enqueuer: SemanticIndexEnqueuer;
}>;

type SemanticRankedCandidate = Readonly<{
  candidate: SearchCandidate;
  similarity: number;
}>;

export type SemanticCacheState = Readonly<{
  hitCount: number;
  missCount: number;
  readThrough: boolean;
}>;

export type SemanticRetrievalOutcome =
  | Readonly<{
      kind: "ranked";
      candidates: readonly SemanticRankedCandidate[];
      cache: SemanticCacheState;
    }>
  | Readonly<{
      kind: "semantic_index_pending";
      missingHashes: readonly string[];
      cache: SemanticCacheState;
    }>
  | Readonly<{
      kind: "no_results";
      cache: SemanticCacheState;
    }>;

type SemanticCandidate = Readonly<{
  candidate: SearchCandidate;
  input: SemanticInput;
}>;

type SemanticGroup = Readonly<{
  input: SemanticInput;
  candidates: readonly SearchCandidate[];
}>;

const cacheState = (hitCount: number, missCount: number, readThrough: boolean) => ({
  hitCount,
  missCount,
  readThrough,
});

const collectSemanticCandidates = (
  candidates: readonly SearchCandidate[],
  inputVersion: string,
): readonly SemanticCandidate[] =>
  candidates.flatMap((candidate) => {
    const input = buildSemanticInput(candidate, inputVersion);
    return input === null ? [] : [{ candidate, input }];
  });

const groupByHash = (candidates: readonly SemanticCandidate[]): readonly SemanticGroup[] => {
  const groups = new Map<string, { input: SemanticInput; candidates: SearchCandidate[] }>();
  for (const { input, candidate } of candidates) {
    const group = groups.get(input.contentHash);
    if (group) {
      group.candidates.push(candidate);
    } else {
      groups.set(input.contentHash, { input, candidates: [candidate] });
    }
  }
  return [...groups.values()];
};

const hashSet = (groups: readonly SemanticGroup[]): readonly string[] =>
  groups.map(({ input }) => input.contentHash);

const enqueueMissing = async (
  groups: readonly SemanticGroup[],
  config: SemanticRetrievalConfig,
): Promise<void> => {
  const context: SemanticIndexRuntimeContext = {
    configurationRevisionId: config.configurationRevisionId,
    scope: config.scope,
  };
  await Promise.all(
    groups.flatMap(({ input, candidates }) =>
      candidates.map((candidate) => config.enqueuer.enqueue(locatorFor(candidate, input), context)),
    ),
  );
};

const completeEmbeddings = (expected: readonly string[], actual: readonly string[]): boolean => {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  return (
    expectedSet.size === actualSet.size &&
    expectedSet.size === actual.length &&
    [...expectedSet].every((hash) => actualSet.has(hash))
  );
};

interface ReadThroughDependencies {
  readonly config: SemanticRetrievalConfig;
  readonly embeddings: EmbeddingPort;
  readonly repository: SemanticEmbeddingRepository;
}

const embedCompleteBatch = async (
  embeddings: EmbeddingPort,
  missing: readonly SemanticGroup[],
  signal?: AbortSignal,
) => {
  const inputs = missing.map(({ input }) => ({
    contentHash: input.contentHash,
    text: input.text,
  }));
  const documents = signal
    ? await embeddings.embedDocuments(inputs, signal)
    : await embeddings.embedDocuments(inputs);
  signal?.throwIfAborted();
  const expectedHashes = missing.map(({ input }) => input.contentHash);
  if (
    !completeEmbeddings(
      expectedHashes,
      documents.map(({ contentHash }) => contentHash),
    )
  ) {
    throw new Error("Embedding provider returned an incomplete document batch");
  }
  return documents;
};

const readThroughMissing = async (
  missing: readonly SemanticGroup[],
  { config, embeddings, repository }: ReadThroughDependencies,
  signal?: AbortSignal,
): Promise<void> => {
  const documents = await embedCompleteBatch(embeddings, missing, signal);
  await Promise.all(
    documents.map(({ contentHash, vector }) =>
      repository.upsert({ ...config.scope, contentHash, vector }),
    ),
  );
};

const rankCandidates = (
  groups: readonly SemanticGroup[],
  matches: readonly SemanticEmbeddingMatch[],
): readonly SemanticRankedCandidate[] => {
  const groupsByHash = new Map(groups.map((group) => [group.input.contentHash, group]));
  return matches.flatMap((match) => {
    const group = groupsByHash.get(match.contentHash);
    return group
      ? group.candidates.map((candidate) => ({
          candidate,
          similarity: match.similarity,
        }))
      : [];
  });
};

export class SemanticRetrievalService {
  constructor(
    private readonly embeddings: EmbeddingPort,
    private readonly repository: SemanticEmbeddingRepository,
    private readonly config: SemanticRetrievalConfig,
  ) {}

  async retrieve(
    query: string,
    candidates: readonly SearchCandidate[],
    signal?: AbortSignal,
  ): Promise<SemanticRetrievalOutcome> {
    signal?.throwIfAborted();
    const groups = groupByHash(
      collectSemanticCandidates(candidates, this.config.scope.inputVersion),
    );
    if (groups.length === 0) {
      return { kind: "no_results", cache: cacheState(0, 0, false) };
    }
    const hashes = hashSet(groups);
    const { missing, cache } = await this.lookUpCache(groups, hashes, signal);
    if (missing.length > this.config.readThroughLimit) {
      return this.deferToIndex(missing, cache);
    }
    if (missing.length > 0) {
      await readThroughMissing(
        missing,
        { config: this.config, embeddings: this.embeddings, repository: this.repository },
        signal,
      );
    }
    const matches = await this.rankByQuery(query, hashes, signal);
    const ranked = rankCandidates(groups, matches);
    return ranked.length > 0
      ? { kind: "ranked", candidates: ranked, cache }
      : { kind: "no_results", cache };
  }

  private async lookUpCache(
    groups: readonly SemanticGroup[],
    hashes: readonly string[],
    signal?: AbortSignal,
  ): Promise<Readonly<{ missing: readonly SemanticGroup[]; cache: SemanticCacheState }>> {
    const cached = await this.repository.findCachedHashes(this.config.scope, hashes);
    signal?.throwIfAborted();
    const cachedSet = new Set(cached);
    const missing = groups.filter(({ input }) => !cachedSet.has(input.contentHash));
    const cache = cacheState(
      cached.length,
      missing.length,
      missing.length > 0 && missing.length <= this.config.readThroughLimit,
    );
    return { missing, cache };
  }

  private async deferToIndex(
    missing: readonly SemanticGroup[],
    cache: SemanticCacheState,
  ): Promise<SemanticRetrievalOutcome> {
    await enqueueMissing(missing, this.config);
    return {
      kind: "semantic_index_pending",
      missingHashes: missing.map(({ input }) => input.contentHash),
      cache,
    };
  }

  private async rankByQuery(
    query: string,
    hashes: readonly string[],
    signal?: AbortSignal,
  ): Promise<readonly SemanticEmbeddingMatch[]> {
    signal?.throwIfAborted();
    const queryVector = signal
      ? await this.embeddings.embedQuery(query, signal)
      : await this.embeddings.embedQuery(query);
    signal?.throwIfAborted();
    const matches = await this.repository.rank({
      ...this.config.scope,
      queryVector,
      allowedContentHashes: hashes,
      similarityThreshold: this.config.similarityThreshold,
      limit: hashes.length,
    });
    signal?.throwIfAborted();
    return matches;
  }
}
