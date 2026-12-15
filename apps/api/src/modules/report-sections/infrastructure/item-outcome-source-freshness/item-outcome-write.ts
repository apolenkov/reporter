import { Prisma } from "@prisma/client";
import {
  type ReportSectionReadModel,
  type ResolvePlanInput,
  type RestorePlanInput,
  UNDO_REVIEW_COMMENTS_MESSAGE,
} from "@weeklyreport/shared";

import type {
  resolveItemTransition,
  restoreItemTransition,
} from "../../domain/item-outcome-transition.js";
import { LeadFormConstraintError } from "../../domain/lead-form-shared.js";
import type { outcomeCandidate } from "../item-outcome/item-outcome.transaction.js";

type WriteArgs = Readonly<{
  sectionId: string;
  requestHash: string;
  actor: Readonly<{ id: string; name: string }>;
  stableId: string;
  transition: ReturnType<typeof resolveItemTransition>;
  previousCarriedOver: boolean;
  candidate: ReturnType<typeof outcomeCandidate>;
}>;

function createOutcomeEvent(
  tx: Prisma.TransactionClient,
  command: ResolvePlanInput,
  { sectionId, requestHash, actor, stableId, transition }: WriteArgs,
) {
  return tx.itemOutcomeEvent.create({
    data: {
      id: command.commandId,
      reportSectionId: sectionId,
      stableId,
      requestHash,
      outcome: command.outcome,
      reason: command.reason ?? null,
      actorId: actor.id,
      actorName: actor.name,
      sourceReportId: command.source.kind === "prior" ? command.source.reportId : null,
      beforeState: transition.beforeState,
      afterState: transition.afterState,
    },
  });
}

export async function writeResolvedOutcome(
  tx: Prisma.TransactionClient,
  command: ResolvePlanInput,
  args: WriteArgs,
): Promise<void> {
  const { sectionId, stableId, transition, candidate } = args;
  const event = await createOutcomeEvent(tx, command, args);
  const resolution =
    command.outcome === "wont_do"
      ? {
          kind: "wont_do",
          eventId: event.id,
          reason: command.reason,
          actorId: event.actorId,
          actorName: event.actorName,
          occurredAt: event.occurredAt.toISOString(),
          previousState: transition.beforeState,
          ...(command.source.kind === "current"
            ? { previousCarriedOver: args.previousCarriedOver }
            : {}),
        }
      : Prisma.DbNull;
  const data = {
    projectId: candidate.projectId,
    activityId: candidate.activityId,
    stageNames: [...candidate.stageNames],
    type: candidate.type,
    workflowStatus: candidate.workflowStatus,
    text: candidate.text,
    tag: candidate.tag,
    priorityRank: candidate.priorityRank,
    carriedOver: candidate.carriedOver,
    pausedReason: candidate.pausedReason,
    nextStepText: candidate.nextStepText,
    resolution,
  };
  if (command.source.kind === "current") {
    await tx.item.update({
      where: {
        reportSectionId_stableId: { reportSectionId: sectionId, stableId },
      },
      data,
    });
  } else {
    await tx.item.create({
      data: { ...data, reportSectionId: sectionId, stableId },
    });
  }
}

// A prior-source event created the occurrence. Only Undo of that exact event
// removes it. The separate Restore action always reopens the cancelled plan.
export async function writeRestoredOutcome(
  tx: Prisma.TransactionClient,
  command: RestorePlanInput,
  source: ReportSectionReadModel["items"][number],
  transition: ReturnType<typeof restoreItemTransition>,
): Promise<void> {
  if (command.undoEventId !== undefined) {
    if (command.undoEventId !== transition.reversesEventId) {
      throw new LeadFormConstraintError("This plan changed after the answer.");
    }
    const event = await tx.itemOutcomeEvent.findUniqueOrThrow({
      where: { id: command.undoEventId },
      select: { sourceReportId: true },
    });
    if (event.sourceReportId !== null) {
      const removed = await tx.item.deleteMany({
        where: { id: command.recordId, recordComments: { none: {} } },
      });
      if (removed.count === 0) {
        throw new LeadFormConstraintError(UNDO_REVIEW_COMMENTS_MESSAGE);
      }
      return;
    }
  }
  await tx.item.update({
    where: { id: command.recordId },
    data: {
      ...transition.afterState,
      text: transition.afterState.text ?? source.text,
      resolution: Prisma.DbNull,
      ...(command.undoEventId && source.resolution?.previousCarriedOver !== undefined
        ? { carriedOver: source.resolution.previousCarriedOver }
        : {}),
    },
  });
}
