import { AiPromptBundleLifecycle, type Prisma } from "@prisma/client";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import {
  type AiPromptActivationOptions,
  type AiPromptTransition,
  revisionWhere,
} from "./ai-prompt.repository.types.js";

interface RevisionKey {
  featureKey: string;
  revisionId: string;
}

export const transition = async (
  prisma: PrismaService,
  { featureKey, revisionId }: RevisionKey,
  input: AiPromptTransition,
): Promise<boolean> => {
  const { from, to, timestamps = {} } = input;
  const result = await prisma.aiPromptBundleRevision.updateMany({
    where: {
      ...revisionWhere(featureKey, revisionId),
      lifecycle: { in: [...from] },
    },
    data: { lifecycle: to, ...timestamps },
  });
  return result.count === 1;
};

export const discardDisposable = async (
  prisma: PrismaService,
  featureKey: string,
  revisionId: string,
): Promise<boolean> => {
  const result = await prisma.aiPromptBundleRevision.deleteMany({
    where: {
      ...revisionWhere(featureKey, revisionId),
      lifecycle: {
        in: [AiPromptBundleLifecycle.draft, AiPromptBundleLifecycle.failed],
      },
    },
  });
  return result.count === 1;
};

const promoteCandidate = async (
  transaction: Prisma.TransactionClient,
  { featureKey, revisionId }: RevisionKey,
  { allowedLifecycle, now, contract }: AiPromptActivationOptions,
): Promise<void> => {
  const candidate = await transaction.aiPromptBundleRevision.updateMany({
    where: {
      ...revisionWhere(featureKey, revisionId),
      lifecycle: { in: [...allowedLifecycle] },
      servingContractVersion: contract.servingContractVersion,
    },
    data: { lifecycle: AiPromptBundleLifecycle.active, activatedAt: now },
  });
  if (candidate.count !== 1) throw new ActivationRaceError();
};

const supersedeRevision = async (
  transaction: Prisma.TransactionClient,
  { featureKey, revisionId }: RevisionKey,
  now: Date,
): Promise<void> => {
  const superseded = await transaction.aiPromptBundleRevision.updateMany({
    where: {
      id: revisionId,
      featureKey,
      lifecycle: AiPromptBundleLifecycle.active,
    },
    data: {
      lifecycle: AiPromptBundleLifecycle.superseded,
      supersededAt: now,
    },
  });
  if (superseded.count !== 1) throw new ActivationRaceError();
};

const moveActivePointer = async (
  transaction: Prisma.TransactionClient,
  { featureKey, revisionId }: RevisionKey,
  expectedActiveId: string | null,
): Promise<void> => {
  const pointer = await transaction.aiFeaturePromptControl.updateMany({
    where: { featureKey, activeRevisionId: expectedActiveId },
    data: { activeRevisionId: revisionId },
  });
  if (pointer.count !== 1) throw new ActivationRaceError();
};

const activateInTransaction = async (
  transaction: Prisma.TransactionClient,
  target: RevisionKey,
  options: AiPromptActivationOptions,
): Promise<boolean> => {
  const { featureKey, revisionId } = target;
  const control = await transaction.aiFeaturePromptControl.findUnique({
    where: { featureKey },
    select: { activeRevisionId: true },
  });
  if (!control) return false;
  await promoteCandidate(transaction, target, options);
  const previousId = control.activeRevisionId;
  if (previousId && previousId !== revisionId) {
    await supersedeRevision(transaction, { featureKey, revisionId: previousId }, options.now);
  }
  await moveActivePointer(transaction, target, previousId);
  return true;
};

export const activate = async (
  prisma: PrismaService,
  target: RevisionKey,
  options: AiPromptActivationOptions,
): Promise<boolean> => {
  try {
    return await prisma.$transaction((transaction) =>
      activateInTransaction(transaction, target, options),
    );
  } catch (error) {
    if (error instanceof ActivationRaceError) return false;
    throw error;
  }
};

class ActivationRaceError extends Error {}
