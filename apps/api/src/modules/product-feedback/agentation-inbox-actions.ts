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
import {
  type AgentationInboxRow,
  annotationIdFromInboxId,
  projectAgentation,
} from "./agentation-inbox-projection.js";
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

async function requireVisibleAnnotation(
  tx: PrismaTypes.TransactionClient,
  access: FeedbackAccess,
  id: string,
): Promise<AgentationInboxRow> {
  const current = await tx.agentationAnnotation.findFirst({
    where: { id, ...annotationScope(access) },
    include: ANNOTATION_WITH_THREAD,
  });
  if (!current) throw new FeedbackNotFoundError();
  return current;
}

async function emitAnnotationUpdate(
  tx: PrismaTypes.TransactionClient,
  access: FeedbackAccess,
  changed: AgentationInboxRow,
): Promise<void> {
  await emit(tx, {
    type: ANNOTATION_UPDATED_EVENT,
    sessionId: changed.sessionId,
    annotationId: changed.id,
    authorUserId: access.userId,
    payload: mapAnnotation(changed),
  });
}

interface StatusChange {
  readonly id: string;
  readonly nextStatus: FeedbackStatus;
}

async function changeStatus(
  tx: PrismaTypes.TransactionClient,
  access: FeedbackAccess,
  { id, nextStatus }: StatusChange,
): Promise<FeedbackRecord> {
  const current = await requireVisibleAnnotation(tx, access, id);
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
  await emitAnnotationUpdate(tx, access, changed);
  return projectAgentation(changed, access);
}

interface Dismissal {
  readonly id: string;
  readonly reason: string;
}

// False when a concurrent dismiss got there first.
async function claimDismissal(
  tx: PrismaTypes.TransactionClient,
  access: FeedbackAccess,
  id: string,
): Promise<boolean> {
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
  return claimed.count === 1;
}

async function createDismissalMessage(
  tx: PrismaTypes.TransactionClient,
  access: FeedbackAccess,
  { id, reason }: Dismissal,
): Promise<PrismaTypes.AgentationThreadMessageGetPayload<object>> {
  return tx.agentationThreadMessage.create({
    data: {
      id: randomUUID(),
      annotationId: id,
      role: "human",
      content: `${FEEDBACK_DISMISSAL_PREFIX}${reason}`,
      timestamp: BigInt(Date.now()),
      authorUserId: access.userId,
    },
  });
}

interface SentMessage {
  readonly sessionId: string;
  readonly annotationId: string;
  readonly message: PrismaTypes.AgentationThreadMessageGetPayload<object>;
}

async function emitThreadMessage(
  tx: PrismaTypes.TransactionClient,
  access: FeedbackAccess,
  { sessionId, annotationId, message }: SentMessage,
): Promise<void> {
  await emit(tx, {
    type: "thread.message",
    sessionId,
    annotationId,
    authorUserId: access.userId,
    payload: {
      id: message.id,
      role: "human",
      content: message.content,
      timestamp: Number(message.timestamp),
      authorUserId: access.userId,
    },
  });
}

async function dismissAnnotation(
  tx: PrismaTypes.TransactionClient,
  access: FeedbackAccess,
  { id, reason }: Dismissal,
): Promise<FeedbackRecord> {
  const current = await requireVisibleAnnotation(tx, access, id);
  if (current.status === "dismissed") return projectAgentation(current, access);
  if (!(await claimDismissal(tx, access, id))) {
    return projectAgentation(await requireVisibleAnnotation(tx, access, id), access);
  }
  // The claim above holds the row lock; a thread already at the limit (only
  // reachable through reopen cycles) rolls the claim back instead of growing.
  await assertThreadHasRoom(tx, id, 0);
  const message = await createDismissalMessage(tx, access, { id, reason });
  const changed = await tx.agentationAnnotation.findUniqueOrThrow({
    where: { id },
    include: ANNOTATION_WITH_THREAD,
  });
  const { sessionId } = changed;
  await emitThreadMessage(tx, access, { sessionId, annotationId: id, message });
  await emitAnnotationUpdate(tx, access, changed);
  return projectAgentation(changed, access);
}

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
    return this.prisma.$transaction((tx) => changeStatus(tx, access, { id, nextStatus }));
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
      await emitAnnotationUpdate(tx, access, changed);
      return projectAgentation(changed, access);
    });
  }

  async reply(access: FeedbackAccess, inboxId: string, content: string): Promise<FeedbackRecord> {
    const id = annotationIdFromInboxId(inboxId);
    if (!id) throw new FeedbackNotFoundError();
    const row = await new AgentationPrismaRepository(this.prisma).addThreadMessageForInbox(
      access,
      id,
      {
        input: content,
      },
    );
    if (!row) throw new FeedbackNotFoundError();
    return projectAgentation(row, access);
  }

  async dismiss(access: FeedbackAccess, inboxId: string, reason: string): Promise<FeedbackRecord> {
    const id = annotationIdFromInboxId(inboxId);
    if (!id) throw new FeedbackNotFoundError();
    return this.prisma.$transaction((tx) => dismissAnnotation(tx, access, { id, reason }));
  }
}
