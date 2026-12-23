import { AiProviderLifecycle, type Prisma } from "@prisma/client";
import type { AiProviderCapabilityTestResult, AiProviderTestOutcome } from "@weeklyreport/shared";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import {
  type AiProviderRevisionRecord,
  aiProviderRevisionSelect,
} from "./ai-provider/ai-provider.repository.select.js";
import {
  draftRevisionData,
  type NewAiProviderRevision,
} from "./ai-provider/draft-revision-data.js";

export type { NewAiProviderRevision };

export type AiProviderPreparationUpdate = Readonly<{
  completed: number;
  total: number;
  failed: number;
  elapsedMs: number;
  startedAt: Date | null;
  finishedAt: Date | null;
  sourceFingerprint?: string | null;
  sourceGeneration?: bigint | null;
  lifecycle?: AiProviderLifecycle;
  expectedRevision?: Readonly<{
    updatedAt: Date;
    lifecycle: AiProviderLifecycle;
    preparationStartedAt: Date | null;
    preparationFinishedAt: Date | null;
  }>;
}>;

export type SetTestResultInput = Readonly<{
  id: string;
  result: Prisma.InputJsonValue;
  status: AiProviderCapabilityTestResult["status"];
  embeddingDimensions: number | null;
  testedAt: Date;
  currentLifecycle: AiProviderLifecycle;
  generationCompatibilityIdentity?: string;
  embeddingScopeIdentity?: string;
  compositeTestIdentity?: string;
}>;

export type SetClaimedTestResultInput = SetTestResultInput &
  Readonly<{
    executionId: string;
    executionAttempt: number;
    outcome: AiProviderTestOutcome;
    failureCode: string | null;
    checks: Prisma.InputJsonValue;
  }>;

export const createDraftRecord = (
  prisma: PrismaService,
  input: NewAiProviderRevision,
): Promise<AiProviderRevisionRecord> =>
  prisma.$transaction(async (transaction) => {
    const created = await transaction.aiProviderConfiguration.create({
      data: draftRevisionData(input),
      select: aiProviderRevisionSelect,
    });
    await transaction.aiProviderControl.upsert({
      where: { id: "singleton" },
      update: {},
      create: { id: "singleton" },
    });
    return created;
  });

const testedLifecycle = (input: SetTestResultInput): AiProviderLifecycle => {
  const current = input.currentLifecycle;
  if (
    current === AiProviderLifecycle.active ||
    current === AiProviderLifecycle.superseded ||
    current === AiProviderLifecycle.preparing
  ) {
    return current;
  }
  if (input.status === "passed") return AiProviderLifecycle.validated;
  if (input.status === "failed") return AiProviderLifecycle.failed;
  return AiProviderLifecycle.draft;
};

const testEvidenceData = (input: SetTestResultInput): Readonly<Record<string, unknown>> => ({
  embeddingDimensions: input.embeddingDimensions,
  ...(input.generationCompatibilityIdentity
    ? { generationCompatibilityIdentity: input.generationCompatibilityIdentity }
    : {}),
  ...(input.embeddingScopeIdentity ? { embeddingScopeIdentity: input.embeddingScopeIdentity } : {}),
  ...(input.compositeTestIdentity ? { compositeTestIdentity: input.compositeTestIdentity } : {}),
});

export const setTestResultRecord = (
  prisma: PrismaService,
  input: SetTestResultInput,
): Promise<AiProviderRevisionRecord> =>
  prisma.$transaction((transaction) => persistTestResult(transaction, input));

const persistTestResult = async (
  transaction: Prisma.TransactionClient,
  original: SetTestResultInput,
) => {
  // Activation and completion serialize on the same row; a provider call's
  // lifecycle snapshot cannot resurrect a superseded revision.
  const rows = await transaction.$queryRaw<
    readonly { lifecycle: AiProviderLifecycle }[]
  >`SELECT "lifecycle" FROM "AiProviderConfiguration" WHERE "id" = ${original.id} FOR UPDATE`;
  const current = rows[0];
  if (!current) throw new Error("AI provider configuration was not found");
  const input = { ...original, currentLifecycle: current.lifecycle };
  const providerEvidencePassed = input.embeddingDimensions !== null;
  const preserveScopeEvidence =
    (input.currentLifecycle === AiProviderLifecycle.active ||
      input.currentLifecycle === AiProviderLifecycle.superseded ||
      input.currentLifecycle === AiProviderLifecycle.preparing) &&
    !providerEvidencePassed;
  return transaction.aiProviderConfiguration.update({
    where: { id: input.id },
    data: {
      lifecycle: testedLifecycle(input),
      testResult: input.result,
      testedAt: input.testedAt,
      ...(preserveScopeEvidence ? {} : testEvidenceData(input)),
    },
    select: aiProviderRevisionSelect,
  });
};

export const setClaimedTestResultRecord = (
  prisma: PrismaService,
  input: SetClaimedTestResultInput,
): Promise<AiProviderRevisionRecord | null> => {
  const compositeTestIdentity = input.compositeTestIdentity;
  if (!compositeTestIdentity) return Promise.resolve(null);
  return prisma.$transaction((transaction) =>
    persistClaimedTestResult(transaction, input, compositeTestIdentity),
  );
};

const runningExecutionWhere = (
  input: SetClaimedTestResultInput,
): Prisma.AiProviderTestExecutionWhereInput => ({
  id: input.executionId,
  providerRevisionId: input.id,
  state: "running",
  executionAttempt: input.executionAttempt,
});

const persistClaimedTestResult = async (
  transaction: Prisma.TransactionClient,
  input: SetClaimedTestResultInput,
  compositeTestIdentity: string,
): Promise<AiProviderRevisionRecord | null> => {
  const execution = await transaction.aiProviderTestExecution.findFirst({
    where: runningExecutionWhere(input),
    select: { identity: true },
  });
  if (!execution) return null;

  const retrySuffix = /:retry:\d+$/u.exec(execution.identity)?.[0] ?? "";
  const claimed = await transaction.aiProviderTestExecution.updateMany({
    where: runningExecutionWhere(input),
    data: {
      identity: `${compositeTestIdentity}:revision:${input.id}${retrySuffix}`,
      state: "completed",
      outcome: input.outcome,
      failureCode: input.failureCode,
      checks: input.checks,
      completedAt: new Date(),
    },
  });
  if (claimed.count !== 1) return null;

  return persistTestResult(transaction, input);
};

export const updateProgressRecord = (
  prisma: PrismaService,
  id: string,
  progress: AiProviderPreparationUpdate,
): Promise<AiProviderRevisionRecord | null> =>
  prisma.$transaction(async (transaction) => {
    const updated = await transaction.aiProviderConfiguration.updateMany({
      where: { id, ...progressOwnerGuard(progress) },
      data: preparationProgressData(progress),
    });
    if (updated.count !== 1) return null;
    return transaction.aiProviderConfiguration.findUniqueOrThrow({
      where: { id },
      select: aiProviderRevisionSelect,
    });
  });

// Only the current preparation owner may write, and never over an active revision.
const progressOwnerGuard = (
  progress: AiProviderPreparationUpdate,
): Prisma.AiProviderConfigurationWhereInput =>
  progress.expectedRevision
    ? {
        ...progress.expectedRevision,
        lifecycle: {
          equals: progress.expectedRevision.lifecycle,
          not: AiProviderLifecycle.active,
        },
      }
    : {
        lifecycle: AiProviderLifecycle.preparing,
        preparationStartedAt: progress.startedAt,
        preparationFinishedAt: null,
      };

const preparationProgressData = (
  progress: AiProviderPreparationUpdate,
): Prisma.AiProviderConfigurationUpdateManyMutationInput => ({
  preparationCompleted: progress.completed,
  preparationTotal: progress.total,
  preparationFailed: progress.failed,
  preparationElapsedMs: progress.elapsedMs,
  preparationStartedAt: progress.startedAt,
  preparationFinishedAt: progress.finishedAt,
  preparationSourceFingerprint: progress.sourceFingerprint ?? null,
  preparationSourceGeneration: progress.sourceGeneration ?? null,
  ...(progress.lifecycle ? { lifecycle: progress.lifecycle } : {}),
});
