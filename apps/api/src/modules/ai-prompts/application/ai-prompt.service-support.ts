import type {
  AiPromptBundleRead,
  AiPromptContents,
  AiPromptFeatureRead,
} from "@weeklyreport/shared";
import {
  AI_PROMPT_EDITABLE_TAIL_SEPARATOR,
  AI_PROMPT_SLOT_KEYS,
  aiPromptBundleReadSchema,
  aiPromptContentsSchema,
  aiPromptSlotSchema,
} from "@weeklyreport/shared";

import type { StoredAiProviderRevision } from "../../ai-provider/index.js";
import type {
  StoredAiFeaturePromptControl,
  StoredAiPromptBundleRevision,
} from "../infrastructure/ai-prompt.repository.js";
import {
  type AiComposedPromptSet,
  type AiFeaturePromptCatalog,
  type AiFeaturePromptCatalogEntry,
  composePromptSet,
} from "./ai-feature-prompt-catalog.js";

export type AiPromptAuditSink = Readonly<{
  record(event: Readonly<Record<string, string | number | null>>): void;
}>;

export type AiPromptMetricsSink = Readonly<{
  record(
    input: Readonly<{
      feature: "lead-report-assistant";
      operation: "draft" | "activation" | "restore" | "discard";
      outcome: "passed" | "failed";
    }>,
  ): void;
}>;

export const NOOP_AI_PROMPT_AUDIT: AiPromptAuditSink = {
  record: () => undefined,
};

export const NOOP_AI_PROMPT_METRICS: AiPromptMetricsSink = {
  record: () => undefined,
};

export class AiPromptNotFoundError extends Error {
  constructor() {
    super("AI prompt revision was not found");
    this.name = "AiPromptNotFoundError";
  }
}

export class AiPromptConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiPromptConfigurationError";
  }
}

export class AiPromptConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiPromptConflictError";
  }
}

export const featureFromCatalog = (
  catalog: AiFeaturePromptCatalog,
  featureKey: string,
): AiFeaturePromptCatalogEntry => catalog.require(featureKey);

const asObject = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AiPromptConfigurationError("Stored AI prompt snapshot is invalid");
  }
  return value as Record<string, unknown>;
};

export const lockedCoreFrom = (
  value: unknown,
): Readonly<Record<(typeof AI_PROMPT_SLOT_KEYS)[number], string>> => {
  const object = asObject(value);
  const entries = AI_PROMPT_SLOT_KEYS.map((slot) => {
    const parsedSlot = aiPromptSlotSchema.parse(slot);
    const text = object[parsedSlot];
    if (typeof text !== "string" || text.trim().length === 0) {
      throw new AiPromptConfigurationError("Stored AI prompt core is incomplete");
    }
    return [parsedSlot, text] as const;
  });
  return Object.fromEntries(entries) as Readonly<
    Record<(typeof AI_PROMPT_SLOT_KEYS)[number], string>
  >;
};

const editableFrom = (value: unknown): AiPromptContents => {
  const parsed = aiPromptContentsSchema.safeParse(value);
  if (!parsed.success) {
    throw new AiPromptConfigurationError("Stored AI prompt instructions are invalid");
  }
  return parsed.data;
};

export const bundleRead = (
  entry: AiFeaturePromptCatalogEntry,
  revision: StoredAiPromptBundleRevision,
): AiPromptBundleRead => {
  const promptContents = editableFrom(revision.promptContents);
  const lockedCoreSnapshot = lockedCoreFrom(revision.lockedCoreSnapshot);
  const composed =
    revision.servingContractVersion === entry.servingContractVersion
      ? composePromptSet(entry, promptContents, lockedCoreSnapshot)
      : null;
  const metadataMatches =
    composed !== null &&
    composed.contentHash === revision.effectiveContentHash &&
    composed.coreContractVersion === revision.coreContractVersion &&
    composed.composerVersion === revision.composerVersion;
  const servingStatus = metadataMatches ? "current" : "incompatible";
  const slots =
    composed?.slots ??
    entry.slots.map((slot) => {
      const lockedCore = lockedCoreSnapshot[slot];
      const contents = promptContents[slot];
      const effectivePrompt = lockedCore + AI_PROMPT_EDITABLE_TAIL_SEPARATOR + contents;
      return { slot, lockedCore, promptContents: contents, effectivePrompt };
    });
  return aiPromptBundleReadSchema.parse({
    id: revision.id,
    featureKey: revision.featureKey,
    revision: revision.revision,
    baseRevisionId: revision.baseRevisionId,
    coreContractVersion: revision.coreContractVersion,
    composerVersion: revision.composerVersion,
    servingContractVersion: revision.servingContractVersion,
    servingStatus,
    lockedCoreSnapshot,
    promptContents,
    slots,
    effectiveContentHash: revision.effectiveContentHash,
    lifecycle: revision.lifecycle,
    createdAt: revision.createdAt,
    updatedAt: revision.updatedAt,
    activatedAt: revision.activatedAt,
    supersededAt: revision.supersededAt,
  });
};

export const composedFromRevision = (
  entry: AiFeaturePromptCatalogEntry,
  revision: StoredAiPromptBundleRevision,
): AiComposedPromptSet => {
  if (revision.servingContractVersion !== entry.servingContractVersion) {
    throw new AiPromptConfigurationError("Stored AI prompt belongs to a retired serving contract");
  }
  const composed = composePromptSet(
    entry,
    editableFrom(revision.promptContents),
    lockedCoreFrom(revision.lockedCoreSnapshot),
  );
  if (
    composed.contentHash !== revision.effectiveContentHash ||
    composed.coreContractVersion !== revision.coreContractVersion ||
    composed.composerVersion !== revision.composerVersion
  ) {
    throw new AiPromptConfigurationError("Stored AI prompt hash or contract is invalid");
  }
  return composed;
};

export const promptAvailability = (
  entry: AiFeaturePromptCatalogEntry,
  control: StoredAiFeaturePromptControl | null,
  provider: StoredAiProviderRevision | null,
): AiPromptFeatureRead["control"]["availability"] => {
  if (!control?.activeRevision || !provider) return "not_configured";
  if (provider.lifecycle !== "active") return "provider_incompatible";
  if (control.activeRevision.servingContractVersion !== entry.servingContractVersion) {
    return "not_configured";
  }
  try {
    composedFromRevision(entry, control.activeRevision);
  } catch {
    return "not_configured";
  }
  return "available";
};
