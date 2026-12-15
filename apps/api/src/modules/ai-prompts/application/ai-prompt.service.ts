import { AiPromptBundleLifecycle } from "@prisma/client";
import type {
  AiPromptCatalogRead,
  AiPromptDraftInput,
  AiPromptFeatureRead,
  AiPromptOperationResult,
  AiPromptRestoreInput,
} from "@weeklyreport/shared";
import {
  aiPromptCatalogReadSchema,
  aiPromptContentsSchema,
  aiPromptFeatureReadSchema,
} from "@weeklyreport/shared";

import {
  AiProviderConfigurationRepository,
  type StoredAiProviderRevision,
} from "../../ai-provider/index.js";
import type {
  AiPromptRepository,
  StoredAiPromptBundleRevision,
} from "../infrastructure/ai-prompt.repository.js";
import {
  type AiComposedPromptSet,
  type AiFeaturePromptCatalog,
  aiFeaturePromptCatalog,
  type AiFeaturePromptCatalogEntry,
  AiPromptCompositionLimitError,
  composePromptSet,
} from "./ai-feature-prompt-catalog.js";
import { AiPromptLifecycleService } from "./ai-prompt.lifecycle-service.js";
import {
  type AiPromptAuditSink,
  AiPromptConfigurationError,
  type AiPromptMetricsSink,
  AiPromptNotFoundError,
  bundleRead,
  composedFromRevision,
  featureFromCatalog,
  lockedCoreFrom,
  NOOP_AI_PROMPT_AUDIT,
  NOOP_AI_PROMPT_METRICS,
  promptAvailability,
} from "./ai-prompt.service-support.js";

type PromptSlot = "planner" | "planner-repair" | "grounded-answer" | "citation-repair";

// Only the aggregate-size overflow is a user-correctable draft problem; every
// other composer failure (schema, tampered core snapshot) stays an internal
// invariant error.
const composeDraftPrompts = (
  entry: AiFeaturePromptCatalogEntry,
  promptContents: Parameters<typeof composePromptSet>[1],
  lockedCoreSnapshot: Parameters<typeof composePromptSet>[2],
): AiComposedPromptSet => {
  try {
    return composePromptSet(entry, promptContents, lockedCoreSnapshot);
  } catch (error) {
    if (error instanceof AiPromptCompositionLimitError) {
      throw new AiPromptConfigurationError(
        "The combined prompt instructions exceed the total size limit; shorten the editable guidance",
      );
    }
    throw error;
  }
};

export class AiPromptService {
  private readonly lifecycle: AiPromptLifecycleService;

  constructor(
    private readonly repository: AiPromptRepository,
    private readonly providerRepository: AiProviderConfigurationRepository,
    private readonly catalog: AiFeaturePromptCatalog = aiFeaturePromptCatalog,
    telemetry: Readonly<{
      audit?: AiPromptAuditSink;
      metrics?: AiPromptMetricsSink;
    }> = {},
  ) {
    const { audit = NOOP_AI_PROMPT_AUDIT, metrics = NOOP_AI_PROMPT_METRICS } = telemetry;
    this.lifecycle = new AiPromptLifecycleService(repository, catalog, audit, metrics);
    this.audit = audit;
    this.metrics = metrics;
  }

  private readonly audit: AiPromptAuditSink;
  private readonly metrics: AiPromptMetricsSink;

  async list(): Promise<AiPromptCatalogRead> {
    const provider = await this.activeProvider();
    const features = await Promise.all(
      this.catalog.list().map((entry) => this.readEntry(entry, provider)),
    );
    return aiPromptCatalogReadSchema.parse({ features });
  }

  async read(featureKey: string): Promise<AiPromptFeatureRead> {
    const entry = featureFromCatalog(this.catalog, featureKey);
    return aiPromptFeatureReadSchema.parse(
      await this.readEntry(entry, await this.activeProvider()),
    );
  }

  async draft(
    input: AiPromptDraftInput,
    actorId: string,
  ): Promise<{
    id: string;
    featureKey: "lead-report-assistant";
    revision: number;
    baseRevisionId: string | null;
    coreContractVersion: string;
    composerVersion: string;
    servingContractVersion: string | null;
    servingStatus: "incompatible" | "current";
    lockedCoreSnapshot: Record<PromptSlot, string>;
    promptContents: Record<PromptSlot, string>;
    slots: {
      slot: PromptSlot;
      lockedCore: string;
      promptContents: string;
      effectivePrompt: string;
    }[];
    effectiveContentHash: string;
    lifecycle: "active" | "draft" | "validated" | "failed" | "superseded";
    createdAt: Date;
    updatedAt: Date;
    activatedAt: Date | null;
    supersededAt: Date | null;
  }> {
    const entry = featureFromCatalog(this.catalog, input.featureKey);
    const base = await this.requireRevision(input.featureKey, input.baseRevisionId);
    if (
      base.lifecycle === AiPromptBundleLifecycle.draft ||
      base.lifecycle === AiPromptBundleLifecycle.failed
    ) {
      throw new AiPromptConfigurationError("A draft must be based on a retained prompt revision");
    }
    if (base.servingContractVersion !== entry.servingContractVersion) {
      throw new AiPromptConfigurationError(
        "A draft must be based on the current serving prompt contract",
      );
    }
    composedFromRevision(entry, base);
    const promptContents = aiPromptContentsSchema.parse(input.promptContents);
    const lockedCoreSnapshot = lockedCoreFrom(base.lockedCoreSnapshot);
    const composed = composeDraftPrompts(entry, promptContents, lockedCoreSnapshot);
    const created = await this.repository.createDraft({
      featureKey: input.featureKey,
      baseRevisionId: base.id,
      coreContractVersion: composed.coreContractVersion,
      composerVersion: composed.composerVersion,
      servingContractVersion: entry.servingContractVersion,
      lockedCoreSnapshot: lockedCoreSnapshot,
      promptContents,
      effectiveContentHash: composed.contentHash,
      createdBy: actorId,
    });
    this.audit.record({
      event: "ai_prompt.draft_created",
      actorId,
      featureKey: input.featureKey,
      revisionId: created.id,
      baseRevisionId: base.id,
      contentHash: created.effectiveContentHash,
      contractVersion: created.coreContractVersion,
    });
    this.metrics.record({
      feature: "lead-report-assistant",
      operation: "draft",
      outcome: "passed",
    });
    return bundleRead(entry, created);
  }

  activate(
    input: Parameters<AiPromptLifecycleService["activate"]>[0],
    actorId: string,
  ): Promise<AiPromptOperationResult> {
    return this.lifecycle.activate(input, actorId);
  }

  restore(input: AiPromptRestoreInput, actorId: string): Promise<AiPromptOperationResult> {
    return this.lifecycle.restore(input, actorId);
  }

  discard(
    input: Parameters<AiPromptLifecycleService["discard"]>[0],
    actorId: string,
  ): Promise<{ featureKey: "lead-report-assistant"; revisionId: string; discarded: true }> {
    return this.lifecycle.discard(input, actorId);
  }

  private async readEntry(
    entry: AiFeaturePromptCatalogEntry,
    provider: StoredAiProviderRevision | null,
  ): Promise<AiPromptFeatureRead> {
    const control = await this.repository.getControl(entry.featureKey);
    const activeBundle = control?.activeRevision ? bundleRead(entry, control.activeRevision) : null;
    const latestRevision = control?.latestRevision
      ? bundleRead(entry, control.latestRevision)
      : null;
    const history = (control?.history ?? []).map((revision) => bundleRead(entry, revision));
    return {
      featureKey: entry.featureKey,
      displayName: entry.displayName,
      description: entry.description,
      slots: entry.slots.map((slot) => ({
        slot,
        displayName: slot.replaceAll("-", " "),
        required: true,
      })),
      control: {
        featureKey: entry.featureKey,
        activeRevisionId: control?.activeRevisionId ?? null,
        activeBundle,
        latestRevision,
        history,
        availability: promptAvailability(entry, control, provider),
      },
    };
  }

  private async activeProvider(): Promise<StoredAiProviderRevision | null> {
    const control = await this.providerRepository.getControl();
    return control?.enabled && control.activeConfiguration?.lifecycle === "active"
      ? control.activeConfiguration
      : null;
  }

  private async requireRevision(
    featureKey: string,
    revisionId: string,
  ): Promise<StoredAiPromptBundleRevision> {
    const revision = await this.repository.getRevision(featureKey, revisionId);
    if (!revision) throw new AiPromptNotFoundError();
    return revision;
  }
}
