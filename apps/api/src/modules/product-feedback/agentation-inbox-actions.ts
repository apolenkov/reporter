import { randomUUID } from "node:crypto";

import type { Prisma as PrismaTypes } from "@prisma/client";
import { FEEDBACK_DISMISSAL_PREFIX, type FeedbackStatus } from "@weeklyreport/shared";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { AgentationPrismaRepository } from "./agentation/agentation.repository.js";
import {
  type FeedbackAccess,
  FeedbackInvalidStatusError,
  FeedbackNotFoundError,
  type FeedbackRecord,
} from "./agentation/product-feedback.repository.js";
import { annotationIdFromInboxId, projectAgentation } from "./agentation-inbox-projection.js";
import { mapAnnotation } from "./agentation-mappers.js";
import {
  assertThreadHasRoom,
  emit,
  lockVisibleAnnotation,
  THREAD_MESSAGES_INCLUDE,
} from "./agentation-reads/agentation.repository.helpers.js";
import { annotationScope } from "./agentation-reads/agentation-scope.js";

function databaseStatusFor(nextStatus: FeedbackStatus): "acknowledged" | "resolved" | "pending" {
  if (nextStatus === "in_progress") return "acknowledged";
  if (nextStatus === "resolved") return "resolved";
  return "pending";
}

const ANNOTATION_UPDATED_EVENT = "annotation.updated";
const ANNOTATION_WITH_THREAD = {
  session: true,
  threadMessages: THREAD_MESSAGES_INCLUDE.threadMessages,
} as const satisfies PrismaTypes.AgentationAnnotationInclude;

export class AgentationInboxActions {
  constructor(private readonly prisma: PrismaService) {}

  async delete(access: FeedbackAccess, inboxId: string): Promise<void> {
    const id = annotationIdFromInboxId(inboxId);
    if (!id) throw new FeedbackNotFoundError();
    await this.prisma.$transaction(async (tx) => {
      const current = await lockVisibleAnnotation(tx, access, id);
      if (!current) throw new FeedbackNotFoundError();

      // The row lock closes concurrent thread writes; children follow the
      // parent cascade and prior event payloads must not retain evidence.
      await tx.agentationAnnotation.delete({ where: { id } });
      await tx.agentationEvent.deleteMany({ where: { annotationId: id } });
      await emit(tx, {
        type: ANNOTATION_UPDATED_EVENT,
        sessionId: current.sessionId,
        annotationId: id,
        payload: {
          id,
          clientId: current.clientId,
          authorId: current.authorUserId,
          kind: current.kind,
          status: "dismissed",
          deleted: true,
        },
        authorUserId: access.userId,
      });
    });
  }

  async updateStatus(
    access: FeedbackAccess,
    inboxId: string,
    nextStatus: FeedbackStatus,
  ): Promise<FeedbackRecord> {
    const id = annotationIdFromInboxId(inboxId);
    if (!id) throw new FeedbackNotFoundError();
    if (nextStatus === "wont_fix") {
      throw new FeedbackInvalidStatusError("Agentation dismissal requires a reason.");
    }
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.agentationAnnotation.findFirst({
        where: { id, ...annotationScope(access) },
        include: ANNOTATION_WITH_THREAD,
      });
      if (!current) throw new FeedbackNotFoundError();
      const databaseStatus = databaseStatusFor(nextStatus);
      if (current.status === databaseStatus) return projectAgentation(current, access);
      const terminal = nextStatus === "resolved";
      const changed = await tx.agentationAnnotation.update({
        where: { id },
        data: {
          status: databaseStatus,
          resolvedAt: terminal ? new Date() : null,
          resolvedBy: terminal ? "human" : null,
        },
        include: ANNOTATION_WITH_THREAD,
      });
      await tx.agentationEvent.create({
        data: {
          id: randomUUID(),
          type: ANNOTATION_UPDATED_EVENT,
          sessionId: changed.sessionId,
          annotationId: changed.id,
          authorUserId: access.userId,
          payload: mapAnnotation(changed),
        },
      });
      return projectAgentation(changed, access);
    });
  }

  async editOriginal(
    access: FeedbackAccess,
    inboxId: string,
    comment: string,
  ): Promise<FeedbackRecord> {
    const id = annotationIdFromInboxId(inboxId);
    if (!id) throw new FeedbackNotFoundError();
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.agentationAnnotation.findFirst({
        where: { id, authorUserId: access.userId, ...annotationScope(access) },
        include: ANNOTATION_WITH_THREAD,
      });
      if (!current) throw new FeedbackNotFoundError();
      const changed = await tx.agentationAnnotation.update({
        where: { id },
        data: { comment },
        include: ANNOTATION_WITH_THREAD,
      });
      await tx.agentationEvent.create({
        data: {
          id: randomUUID(),
          type: ANNOTATION_UPDATED_EVENT,
          sessionId: changed.sessionId,
          annotationId: id,
          authorUserId: access.userId,
          payload: mapAnnotation(changed),
        },
      });
      return projectAgentation(changed, access);
    });
  }

  async reply(access: FeedbackAccess, inboxId: string, content: string): Promise<FeedbackRecord> {
    const id = annotationIdFromInboxId(inboxId);
    if (!id) throw new FeedbackNotFoundError();
    const row = await new AgentationPrismaRepository(this.prisma).addThreadMessageForInbox(
      access,
      id,
      content,
    );
    if (!row) throw new FeedbackNotFoundError();
    return projectAgentation(row, access);
  }

  async dismiss(access: FeedbackAccess, inboxId: string, reason: string): Promise<FeedbackRecord> {
    const id = annotationIdFromInboxId(inboxId);
    if (!id) throw new FeedbackNotFoundError();
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.agentationAnnotation.findFirst({
        where: { id, ...annotationScope(access) },
        include: ANNOTATION_WITH_THREAD,
      });
      if (!current) throw new FeedbackNotFoundError();
      if (current.status === "dismissed") return projectAgentation(current, access);
      const claimed = await tx.agentationAnnotation.updateMany({
        where: {
          id,
          ...annotationScope(access),
          status: { not: "dismissed" },
        },
        data: {
          status: "dismissed",
          resolvedAt: new Date(),
          resolvedBy: "human",
        },
      });
      if (claimed.count !== 1) {
        const dismissed = await tx.agentationAnnotation.findFirst({
          where: { id, ...annotationScope(access) },
          include: ANNOTATION_WITH_THREAD,
        });
        if (!dismissed) throw new FeedbackNotFoundError();
        return projectAgentation(dismissed, access);
      }
      // The claim above holds the row lock; a thread already at the limit (only
      // reachable through reopen cycles) rolls the claim back instead of growing.
      await assertThreadHasRoom(tx, id, 0);
      const message = await tx.agentationThreadMessage.create({
        data: {
          id: randomUUID(),
          annotationId: id,
          role: "human",
          content: `${FEEDBACK_DISMISSAL_PREFIX}${reason}`,
          timestamp: BigInt(Date.now()),
          authorUserId: access.userId,
        },
      });
      const changed = await tx.agentationAnnotation.findUniqueOrThrow({
        where: { id },
        include: ANNOTATION_WITH_THREAD,
      });
      await emit(tx, {
        type: "thread.message",
        sessionId: changed.sessionId,
        annotationId: id,
        authorUserId: access.userId,
        payload: {
          id: message.id,
          role: "human",
          content: message.content,
          timestamp: Number(message.timestamp),
          authorUserId: access.userId,
        },
      });
      await emit(tx, {
        type: ANNOTATION_UPDATED_EVENT,
        sessionId: changed.sessionId,
        annotationId: id,
        authorUserId: access.userId,
        payload: mapAnnotation(changed),
      });
      return projectAgentation(changed, access);
    });
  }
}
