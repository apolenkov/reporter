import { z } from "zod";

import {
  AI_PROVIDER_PROFILE_CAPABILITIES,
  aiProviderAvailabilitySchema,
  aiProviderLifecycleSchema,
  aiProviderProfileCapabilitySchema,
  aiProviderProfileSchema,
  aiProviderReasoningModeSchema,
  embeddingDimensionsSchema,
  endpointSchema,
  maskedCredentialSchema,
  MAX_REVISIONS,
  modelIdentifierSchema,
  reasoningCustomValueSchema,
} from "./ai-provider-configuration.base.js";
import { aiProviderCapabilityTestResultSchema } from "./ai-provider-configuration-results.js";
import { aiProviderTestExecutionReadSchema } from "./ai-provider-test-execution.js";

function validateProgressCounts(
  value: {
    readonly completed: number;
    readonly total: number;
    readonly failed: number;
  },
  ctx: z.RefinementCtx,
  prefix: readonly string[],
): void {
  if (value.completed > value.total) {
    ctx.addIssue({
      code: "custom",
      path: [...prefix, "completed"],
      message: "Completed progress cannot exceed total progress",
    });
  }
  if (value.failed > value.total) {
    ctx.addIssue({
      code: "custom",
      path: [...prefix, "failed"],
      message: "Failed progress cannot exceed total progress",
    });
  }
}

const aiProviderGenerationReadSchema = z
  .object({
    profile: aiProviderProfileSchema,
    baseUrl: endpointSchema,
    plannerModel: modelIdentifierSchema,
    answerModel: modelIdentifierSchema,
    reasoningMode: aiProviderReasoningModeSchema,
    reasoningCustomValue: reasoningCustomValueSchema.nullable(),
    credentialConfigured: z.boolean(),
    credentialMaskedSuffix: maskedCredentialSchema,
  })
  .strict();

const aiProviderEmbeddingsReadSchema = z.discriminatedUnion("mode", [
  z
    .object({
      mode: z.literal("reuse_generation"),
      model: modelIdentifierSchema,
      dimensions: embeddingDimensionsSchema,
    })
    .strict(),
  z
    .object({
      mode: z.literal("separate"),
      profile: aiProviderProfileSchema,
      baseUrl: endpointSchema,
      model: modelIdentifierSchema,
      dimensions: embeddingDimensionsSchema,
      credentialConfigured: z.boolean(),
      credentialMaskedSuffix: maskedCredentialSchema,
    })
    .strict(),
]);

/** Public shared schema or contract constant for ai provider configuration read schema. */
export const aiProviderConfigurationReadSchema = z
  .object({
    id: z.uuid(),
    lifecycle: aiProviderLifecycleSchema,
    generation: aiProviderGenerationReadSchema,
    embeddings: aiProviderEmbeddingsReadSchema,
    generationCompatibilityIdentity: z.string().trim().min(1),
    semanticInputVersion: z.string().trim().min(1),
    testResult: aiProviderCapabilityTestResultSchema.nullable(),
    latestExecution: aiProviderTestExecutionReadSchema.nullable().optional(),
    progress: z
      .object({
        completed: z.number().int().nonnegative(),
        total: z.number().int().nonnegative(),
        failed: z.number().int().nonnegative(),
        elapsedMs: z.number().int().nonnegative(),
        finishedAt: z.coerce.date().nullable(),
      })
      .strict(),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
    activatedAt: z.coerce.date().nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    validateProgressCounts(value.progress, ctx, ["progress"]);
  });

/** Public shared schema or contract constant for ai provider preparation progress schema. */
export const aiProviderPreparationProgressSchema = z
  .object({
    revisionId: z.uuid(),
    completed: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    elapsedMs: z.number().int().nonnegative(),
    startedAt: z.coerce.date().nullable(),
    finishedAt: z.coerce.date().nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    validateProgressCounts(value, ctx, []);
  });

/** Public shared schema or contract constant for ai provider availability read schema. */
export const aiProviderAvailabilityReadSchema = z
  .object({ availability: aiProviderAvailabilitySchema })
  .strict();

/** Public shared schema or contract constant for ai provider revision input schema. */
export const aiProviderRevisionInputSchema = z.object({ revisionId: z.uuid() }).strict();

/** Public shared schema or contract constant for ai provider discard result schema. */
export const aiProviderDiscardResultSchema = z.object({ discarded: z.literal(true) }).strict();

/** Latest request-path failure of the active provider, retained briefly. */
export const aiProviderRuntimeFailureSchema = z
  .object({
    outcome: z.enum(["provider_unavailable", "provider_response_incomplete"]),
    occurredAt: z.iso.datetime(),
  })
  .strict();

/** Public shared schema or contract constant for ai provider control read schema. */
export const aiProviderControlReadSchema = z
  .object({
    enabled: z.boolean(),
    availability: aiProviderAvailabilitySchema,
    runtimeFailure: aiProviderRuntimeFailureSchema.nullable(),
    activeRevisionId: z.uuid().nullable(),
    profileCapabilities: z
      .array(aiProviderProfileCapabilitySchema)
      .length(AI_PROVIDER_PROFILE_CAPABILITIES.length),
    active: aiProviderConfigurationReadSchema.nullable(),
    revisions: z.array(aiProviderConfigurationReadSchema).max(MAX_REVISIONS),
  })
  .strict();
