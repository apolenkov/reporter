import { AiProviderLifecycle, type Prisma } from "@prisma/client";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import {
  type AiProviderActivationReadiness,
  matchingPreparationEvidence,
  passingCompositeEvidence,
  type PreparationEvidence,
} from "./ai-provider/activation-evidence.js";
import { AI_PROVIDER_TEST_SUITE_VERSION } from "./ai-provider-test.queue.js";

export type { AiProviderActivationReadiness };

interface AiProviderActivation {
  readonly now: Date;
  readonly readiness: AiProviderActivationReadiness;
}

type ActivationCandidate = Readonly<{
  id: string;
  lifecycle: AiProviderLifecycle;
  testResult: unknown;
  compositeTestIdentity: string;
  embeddingScopeIdentity: string;
}> &
  Readonly<Record<keyof PreparationEvidence, unknown>>;

interface ActivationEvidenceRequest {
  readonly activeConfigurationId: string | null;
  readonly candidate: ActivationCandidate;
  readonly readiness: AiProviderActivationReadiness;
}

interface Replacement {
  readonly candidateId: string;
  readonly now: Date;
}

const preparationEvidenceSelect = {
  preparationCompleted: true,
  preparationTotal: true,
  preparationFailed: true,
  preparationStartedAt: true,
  preparationFinishedAt: true,
  preparationElapsedMs: true,
  preparationSourceFingerprint: true,
  preparationSourceGeneration: true,
} as const;

export const activateAiProviderRevision = async (
  prisma: PrismaService,
  id: string,
  activation: AiProviderActivation,
): Promise<boolean> => {
  try {
    return await prisma.$transaction((transaction) =>
      activateInTransaction(transaction, id, activation),
    );
  } catch (error) {
    if (error instanceof ActivationRaceError) return false;
    throw error;
  }
};

const activateInTransaction = async (
  transaction: Prisma.TransactionClient,
  id: string,
  { now, readiness }: AiProviderActivation,
): Promise<boolean> => {
  const control = await transaction.aiProviderControl.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
    select: { activeConfigurationId: true },
  });
  const candidate = await findActivationCandidate(transaction, id);
  if (!candidate) return false;
  if (candidate.lifecycle === AiProviderLifecycle.draft) return false;
  const preparationEvidence = await provenPreparationEvidence(transaction, {
    activeConfigurationId: control.activeConfigurationId,
    candidate,
    readiness,
  });
  if (!preparationEvidence) return false;
  const replacement = { candidateId: id, now };
  await supersedePrevious(transaction, control.activeConfigurationId, replacement);
  await promoteCandidate(transaction, {
    id,
    now,
    previousActiveId: control.activeConfigurationId,
    preparationEvidence,
  });
  return true;
};

const findActivationCandidate = (
  transaction: Prisma.TransactionClient,
  id: string,
): Promise<ActivationCandidate | null> =>
  transaction.aiProviderConfiguration.findUnique({
    where: { id },
    select: {
      id: true,
      lifecycle: true,
      testResult: true,
      compositeTestIdentity: true,
      embeddingScopeIdentity: true,
      ...preparationEvidenceSelect,
    },
  });

// Returns the evidence to activate with, or null when any activation proof is missing.
const provenPreparationEvidence = async (
  transaction: Prisma.TransactionClient,
  request: ActivationEvidenceRequest,
): Promise<PreparationEvidence | null> => {
  const { candidate, readiness } = request;
  if (readiness.mode === "prepared" && !(await lockedSourceMatches(transaction, readiness))) {
    return null;
  }
  const preparationEvidence = await resolvePreparationEvidence(transaction, request);
  if (!preparationEvidence) return null;
  if (!passingCompositeEvidence(candidate.testResult)) return null;
  const hasExecution = await hasCurrentProviderExecution(
    transaction,
    candidate.id,
    candidate.compositeTestIdentity,
  );
  return hasExecution ? preparationEvidence : null;
};

const lockedSourceMatches = async (
  transaction: Prisma.TransactionClient,
  readiness: AiProviderActivationReadiness,
): Promise<boolean> => {
  const currentSource = await transaction.$queryRaw<
    readonly { generation: bigint }[]
  >`SELECT "generation" FROM "SemanticSourceState" WHERE "id" = 'singleton' FOR UPDATE`;
  return matchesCurrentSourceGeneration(currentSource, readiness);
};

class ActivationRaceError extends Error {}

const promoteCandidate = async (
  transaction: Prisma.TransactionClient,
  {
    id,
    now,
    previousActiveId,
    preparationEvidence,
  }: Readonly<{
    id: string;
    now: Date;
    previousActiveId: string | null;
    preparationEvidence: PreparationEvidence;
  }>,
): Promise<void> => {
  await markCandidateActive(transaction, id, { ...preparationEvidence, activatedAt: now });
  const pointer = await transaction.aiProviderControl.updateMany({
    where: {
      id: "singleton",
      activeConfigurationId: previousActiveId,
    },
    data: { activeConfigurationId: id, enabled: true },
  });
  if (pointer.count !== 1) throw new ActivationRaceError();
};

const markCandidateActive = async (
  transaction: Prisma.TransactionClient,
  id: string,
  activation: PreparationEvidence & Readonly<{ activatedAt: Date }>,
): Promise<void> => {
  const activatedCandidate = await transaction.aiProviderConfiguration.updateMany({
    where: {
      id,
      lifecycle: {
        in: [
          AiProviderLifecycle.validated,
          AiProviderLifecycle.preparing,
          AiProviderLifecycle.active,
          AiProviderLifecycle.superseded,
        ],
      },
    },
    data: { ...activation, lifecycle: AiProviderLifecycle.active },
  });
  if (activatedCandidate.count !== 1) throw new ActivationRaceError();
};

const resolvePreparationEvidence = async (
  transaction: Prisma.TransactionClient,
  { activeConfigurationId, candidate, readiness }: ActivationEvidenceRequest,
): Promise<PreparationEvidence | null> => {
  if (readiness.mode === "prepared") {
    return matchingPreparationEvidence(candidate, readiness);
  }
  if (activeConfigurationId !== readiness.activeRevisionId) return null;
  const active = await transaction.aiProviderConfiguration.findUnique({
    where: { id: readiness.activeRevisionId },
    select: {
      lifecycle: true,
      embeddingScopeIdentity: true,
      ...preparationEvidenceSelect,
    },
  });
  if (
    active?.lifecycle !== AiProviderLifecycle.active ||
    active.embeddingScopeIdentity !== candidate.embeddingScopeIdentity
  ) {
    return null;
  }
  return matchingPreparationEvidence(active, readiness);
};

const supersedePrevious = async (
  transaction: Prisma.TransactionClient,
  previousId: string | null,
  { candidateId, now }: Replacement,
): Promise<void> => {
  if (!previousId || previousId === candidateId) return;
  const superseded = await transaction.aiProviderConfiguration.updateMany({
    where: { id: previousId, lifecycle: AiProviderLifecycle.active },
    data: { lifecycle: AiProviderLifecycle.superseded, supersededAt: now },
  });
  if (superseded.count !== 1) throw new ActivationRaceError();
};

const matchesCurrentSourceGeneration = (
  current: readonly { generation: bigint }[],
  readiness: AiProviderActivationReadiness,
): boolean => current.length === 1 && current[0]?.generation === readiness.sourceGeneration;

const hasCurrentProviderExecution = async (
  transaction: Prisma.TransactionClient,
  revisionId: string,
  compositeTestIdentity: string,
): Promise<boolean> => {
  const revisionIdentity = `${compositeTestIdentity}:revision:${revisionId}`;
  const execution = await transaction.aiProviderTestExecution.findFirst({
    select: { id: true },
    where: {
      providerRevisionId: revisionId,
      state: "completed",
      outcome: "passed",
      testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION,
      OR: [
        { identity: compositeTestIdentity },
        { identity: { startsWith: `${compositeTestIdentity}:retry:` } },
        { identity: revisionIdentity },
        { identity: { startsWith: `${revisionIdentity}:retry:` } },
      ],
    },
  });
  return execution !== null;
};
