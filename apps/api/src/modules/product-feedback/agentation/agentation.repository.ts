import { randomUUID } from "node:crypto";

import { Prisma } from "@prisma/client";
import {
  type AgentationAction,
  type AgentationAnnotationCreate,
  type AgentationAnnotationPatch,
  type AgentationAnnotationResponse,
  agentationAnnotationResponseSchema,
  type AgentationSessionCreate,
  type AgentationThread,
  normalizeAgentationPath,
} from "@weeklyreport/shared";

import {
  type AnnotationWithThread,
  mapAnnotation,
  type MappedAgentationAnnotation,
  type MappedAgentationSession,
  mapSession,
} from "../agentation-mappers.js";
import {
  actorId,
  annotationData,
  assertActionEventFits,
  assertThreadHasRoom,
  deletedAnnotationResponse,
  emit,
  findAnnotationForSync,
  findDeletionForSync,
  lockAgentationSession,
  lockVisibleAnnotation,
  type SessionRef,
  THREAD_MESSAGES_INCLUDE,
  updateData,
} from "../agentation-reads/agentation.repository.helpers.js";
import { AgentationReadRepository } from "../agentation-reads/agentation.repository.reads.js";
import { annotationPatchScope, sessionScope } from "../agentation-reads/agentation-scope.js";
import {
  type FeedbackAccess,
  WEEKLY_REPORT_FEEDBACK_PRODUCT,
} from "./product-feedback.repository.js";

export type AgentationRole = "human" | "agent";

const THREAD_WITH_SESSION_INCLUDE = {
  session: true,
  ...THREAD_MESSAGES_INCLUDE,
} as const;

const SESSION_ANNOTATIONS_INCLUDE = { annotations: { include: THREAD_MESSAGES_INCLUDE } } as const;

export type AgentationThreadWriteRow = Prisma.AgentationAnnotationGetPayload<{
  include: typeof THREAD_WITH_SESSION_INCLUDE;
}>;

function newSessionData(
  access: FeedbackAccess,
  { id, url }: SessionRef,
): Prisma.AgentationSessionUncheckedCreateInput {
  return {
    id,
    url,
    projectId: WEEKLY_REPORT_FEEDBACK_PRODUCT,
    metadata: Prisma.JsonNull,
    authorUserId: access.userId,
    authorReportingGroupId: access.reportingGroupId ?? null,
    authorRole: access.role,
    authorName: access.name,
    authorEmail: access.email,
  };
}

interface AnnotationSync {
  readonly session: SessionRef;
  readonly sessionId: string;
  readonly input: AgentationAnnotationCreate;
}

// A repeated submission gets the stored outcome, a deleted annotation included, and writes nothing.
async function findSyncReplay(
  db: Prisma.TransactionClient,
  access: FeedbackAccess,
  { session, sessionId, input }: AnnotationSync,
): Promise<AgentationAnnotationResponse | null> {
  const key = { sessionId, id: input.id };
  const tombstone = await findDeletionForSync(db, access, key);
  if (tombstone) return deletedAnnotationResponse(access, session, { input, tombstone });
  const existing = await findAnnotationForSync(db, access, key);
  return existing ? agentationAnnotationResponseSchema.parse(mapAnnotation(existing)) : null;
}

async function insertAnnotation(
  db: Prisma.TransactionClient,
  access: FeedbackAccess,
  { session, sessionId, input }: AnnotationSync,
): Promise<AgentationAnnotationResponse> {
  const proposedId = randomUUID();
  const row = await db.agentationAnnotation.upsert({
    where: {
      sessionId_authorUserId_clientId: {
        sessionId,
        authorUserId: access.userId,
        clientId: input.id,
      },
    },
    update: {},
    create: annotationData(proposedId, access, { session, input }),
    include: THREAD_MESSAGES_INCLUDE,
  });
  const annotation = agentationAnnotationResponseSchema.parse(mapAnnotation(row));
  if (row.id === proposedId)
    await emit(db, {
      type: "annotation.created",
      sessionId,
      annotationId: row.id,
      payload: annotation,
      authorUserId: access.userId,
    });
  return annotation;
}

interface AnnotationChange {
  readonly patch: AgentationAnnotationPatch;
  readonly role?: AgentationRole;
  readonly source?: "patch" | "native-delete";
}

interface AuthoredInput<Input> {
  readonly input: Input | string;
  readonly role?: AgentationRole;
}

interface ThreadEntry {
  readonly sessionId: string;
  readonly annotationId: string;
  readonly role: AgentationRole;
  readonly content: string;
}

async function appendThreadMessage(
  db: Prisma.TransactionClient,
  access: FeedbackAccess,
  { sessionId, annotationId, role, content }: ThreadEntry,
): Promise<void> {
  const message = await db.agentationThreadMessage.create({
    data: {
      id: randomUUID(),
      annotationId,
      role,
      content,
      timestamp: BigInt(Date.now()),
      authorUserId: actorId(access, role) ?? null,
    },
  });
  await emit(db, {
    type: "thread.message",
    sessionId,
    annotationId,
    payload: {
      id: message.id,
      role,
      content: message.content,
      timestamp: Number(message.timestamp),
      authorUserId: message.authorUserId,
    },
    ...(actorId(access, role) ? { authorUserId: actorId(access, role) } : {}),
  });
}

interface ActionSnapshot {
  readonly sessionId: string;
  readonly annotations: MappedAgentationAnnotation[];
  readonly output: string;
  readonly timestamp: string;
}

function actionSnapshot(
  sessionId: string,
  rows: readonly AnnotationWithThread[],
  input: AgentationAction | string,
): ActionSnapshot {
  const output = typeof input === "string" ? input : input.output;
  return {
    sessionId,
    annotations: rows.map(mapAnnotation),
    output,
    timestamp: new Date().toISOString(),
  };
}

export class AgentationPrismaRepository extends AgentationReadRepository {
  async createSession(
    access: FeedbackAccess,
    input: AgentationSessionCreate,
  ): Promise<MappedAgentationSession> {
    const url = normalizeAgentationPath(input.url);
    return this.prisma.$transaction(async (db) => {
      const proposedId = randomUUID();
      const row = await db.agentationSession.upsert({
        where: { authorUserId_url: { authorUserId: access.userId, url } },
        update: {},
        create: newSessionData(access, { id: proposedId, url }),
        include: SESSION_ANNOTATIONS_INCLUDE,
      });
      const session = mapSession(row);
      if (row.id === proposedId)
        await emit(db, {
          type: "session.created",
          sessionId: row.id,
          payload: session,
          authorUserId: access.userId,
        });
      return session;
    });
  }

  async addAnnotation(
    access: FeedbackAccess,
    sessionId: string,
    input: AgentationAnnotationCreate,
  ): Promise<AgentationAnnotationResponse | null> {
    return this.prisma.$transaction<AgentationAnnotationResponse | null>(async (db) => {
      const session = await db.agentationSession.findFirst({
        where: { id: sessionId, ...sessionScope(access) },
      });
      if (!session) return null;
      if (!(await lockAgentationSession(db, sessionId))) return null;
      const sync = { session, sessionId, input };
      const replay = await findSyncReplay(db, access, sync);
      return replay ?? insertAnnotation(db, access, sync);
    });
  }

  async updateAnnotation(
    access: FeedbackAccess,
    id: string,
    change: AnnotationChange,
  ): Promise<MappedAgentationAnnotation | null> {
    const { patch, role = "human", source = "patch" } = change;
    return this.prisma.$transaction(async (db) => {
      const current = await db.agentationAnnotation.findFirst({
        where: { id, ...annotationPatchScope(access, { patch, actor: role, source }) },
        include: THREAD_MESSAGES_INCLUDE,
      });
      if (!current) return null;
      const data = updateData(patch, role, current);
      if (Object.keys(data).length === 0) return mapAnnotation(current);
      const row = await db.agentationAnnotation.update({
        where: { id },
        data,
        include: THREAD_MESSAGES_INCLUDE,
      });
      const annotation = mapAnnotation(row);
      await emit(db, {
        type: "annotation.updated",
        sessionId: row.sessionId,
        annotationId: id,
        payload: annotation,
        ...(actorId(access, role) ? { authorUserId: actorId(access, role) } : {}),
      });
      return annotation;
    });
  }

  async addThreadMessage(
    access: FeedbackAccess,
    id: string,
    reply: AuthoredInput<AgentationThread>,
  ): Promise<MappedAgentationAnnotation | null> {
    const row = await this.addThreadMessageForInbox(access, id, reply);
    return row ? mapAnnotation(row) : null;
  }

  async addThreadMessageForInbox(
    access: FeedbackAccess,
    id: string,
    { input, role = "human" }: AuthoredInput<AgentationThread>,
  ): Promise<AgentationThreadWriteRow | null> {
    return this.prisma.$transaction(async (db) => {
      const current = await lockVisibleAnnotation(db, access, id);
      if (!current) return null;
      // One slot stays reserved for the dismissal reason.
      await assertThreadHasRoom(db, id, 1);
      const content = typeof input === "string" ? input : input.content;
      const { sessionId } = current;
      await appendThreadMessage(db, access, { sessionId, annotationId: id, role, content });
      return db.agentationAnnotation.findUnique({
        where: { id },
        include: THREAD_WITH_SESSION_INCLUDE,
      });
    });
  }

  async action(
    access: FeedbackAccess,
    sessionId: string,
    { input, role = "human" }: AuthoredInput<AgentationAction>,
  ): Promise<number | null> {
    return this.prisma.$transaction(async (db) => {
      const session = await db.agentationSession.findFirst({
        where: { id: sessionId, ...sessionScope(access) },
        include: SESSION_ANNOTATIONS_INCLUDE,
      });
      if (!session) return null;
      const payload = actionSnapshot(sessionId, session.annotations, input);
      assertActionEventFits(payload);
      await emit(db, {
        type: "action.requested",
        sessionId,
        payload,
        ...(actorId(access, role) ? { authorUserId: actorId(access, role) } : {}),
      });
      return session.annotations.length;
    });
  }
}
