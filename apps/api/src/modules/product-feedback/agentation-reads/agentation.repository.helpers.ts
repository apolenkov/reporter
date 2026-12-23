import { randomUUID } from "node:crypto";

import { Prisma, type Prisma as PrismaTypes } from "@prisma/client";
import {
  AGENTATION_MAX_ARRAY_LENGTH,
  type AgentationAnnotationCreate,
  type AgentationAnnotationPatch,
  type AgentationAnnotationResponse,
  agentationAnnotationResponseSchema,
  type AgentationStatus,
} from "@weeklyreport/shared";

import type { AgentationRole } from "../agentation/agentation.repository.js";
import {
  type FeedbackAccess,
  FeedbackLimitError,
} from "../agentation/product-feedback.repository.js";
import { annotationScope } from "./agentation-scope.js";

type Db = Prisma.TransactionClient;

// One ordering contract for every persisted annotation/thread projection.
export const THREAD_MESSAGES_INCLUDE = {
  threadMessages: { orderBy: [{ timestamp: "asc" }, { id: "asc" }] },
} satisfies PrismaTypes.AgentationAnnotationInclude;

type AnnotationForSync = PrismaTypes.AgentationAnnotationGetPayload<{
  include: typeof THREAD_MESSAGES_INCLUDE;
}>;

// The id may be either the server id or the id the client generated.
interface AnnotationSyncKey {
  readonly sessionId: string;
  readonly id: string;
}

export async function findDeletionForSync(
  db: Db,
  access: FeedbackAccess,
  { sessionId, id }: AnnotationSyncKey,
): Promise<{ createdAt: Date; annotationId: string | null } | null> {
  return db.agentationEvent.findFirst({
    where: {
      sessionId,
      type: "annotation.updated",
      AND: [
        {
          OR: [{ annotationId: id }, { payload: { path: ["clientId"], equals: id } }],
        },
        { payload: { path: ["authorId"], equals: access.userId } },
        { payload: { path: ["deleted"], equals: true } },
      ],
    },
    select: { annotationId: true, createdAt: true },
    orderBy: { sequence: "desc" },
  });
}

export async function findAnnotationForSync(
  db: Db,
  access: FeedbackAccess,
  { sessionId, id }: AnnotationSyncKey,
): Promise<AnnotationForSync | null> {
  return db.agentationAnnotation.findFirst({
    where: {
      sessionId,
      authorUserId: access.userId,
      OR: [{ id }, { clientId: id }],
    },
    include: THREAD_MESSAGES_INCLUDE,
  });
}

export async function lockAgentationSession(db: Db, sessionId: string): Promise<boolean> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "AgentationSession" WHERE "id" = ${sessionId} FOR NO KEY UPDATE
  `;
  return rows.length > 0;
}

export interface SessionRef {
  readonly id: string;
  readonly url: string;
}

interface DeletedReplay {
  readonly input: AgentationAnnotationCreate;
  readonly tombstone: { readonly annotationId: string | null; readonly createdAt: Date };
}

export function deletedAnnotationResponse(
  access: FeedbackAccess,
  session: SessionRef,
  { input, tombstone }: DeletedReplay,
): AgentationAnnotationResponse {
  const deletedAt = tombstone.createdAt.toISOString();
  return agentationAnnotationResponseSchema.parse({
    ...input,
    id: tombstone.annotationId ?? input.id,
    clientId: input.id,
    sessionId: session.id,
    url: session.url,
    kind: input.kind ?? "feedback",
    status: "dismissed",
    thread: [],
    createdAt: deletedAt,
    updatedAt: deletedAt,
    resolvedAt: deletedAt,
    resolvedBy: "human",
    authorId: access.userId,
  });
}

/**
 * Rejects a thread write once the thread holds AGENTATION_MAX_ARRAY_LENGTH
 * messages minus the `reserved` slots kept for later writes. Callers hold the
 * annotation or session lock, so concurrent writers cannot both pass.
 */
export async function assertThreadHasRoom(
  db: Db,
  annotationId: string,
  reserved: number,
): Promise<void> {
  const messages = await db.agentationThreadMessage.count({
    where: { annotationId },
  });
  if (messages >= AGENTATION_MAX_ARRAY_LENGTH - reserved)
    throw new FeedbackLimitError("Thread message limit reached");
}

const BYTES_PER_KIB = 1024;
// Every SSE subscriber receives an action event whole, so it is bounded.
const MAX_ACTION_EVENT_BYTES = BYTES_PER_KIB * BYTES_PER_KIB;

export function assertActionEventFits(payload: unknown): void {
  if (Buffer.byteLength(JSON.stringify(payload), "utf8") > MAX_ACTION_EVENT_BYTES)
    throw new FeedbackLimitError("Action event size limit reached");
}

interface VisibleAnnotation {
  readonly id: string;
  readonly sessionId: string;
  readonly clientId: string;
  readonly kind: string;
  readonly authorUserId: string;
}

async function findVisibleAnnotation(
  db: Db,
  access: FeedbackAccess,
  id: string,
): Promise<VisibleAnnotation | null> {
  return db.agentationAnnotation.findFirst({
    where: { id, ...annotationScope(access) },
    select: {
      id: true,
      sessionId: true,
      clientId: true,
      kind: true,
      authorUserId: true,
    },
  });
}

async function lockAnnotationRow(db: Db, id: string): Promise<boolean> {
  const locked = await db.$queryRaw<{ id: string }[]>`
    SELECT "id"
    FROM "AgentationAnnotation"
    WHERE "id" = ${id}
    FOR UPDATE
  `;
  return locked.length > 0;
}

export async function lockVisibleAnnotation(
  db: Db,
  access: FeedbackAccess,
  id: string,
): Promise<VisibleAnnotation | null> {
  const current = await findVisibleAnnotation(db, access, id);
  if (!current) return null;

  // Serialize replay/deletion even when no annotation row exists. NO KEY UPDATE
  // remains compatible with FK checks made by concurrent status/edit writers.
  if (!(await lockAgentationSession(db, current.sessionId))) return null;

  // Serialize thread writes with hard deletion so event cleanup observes every
  // committed reply without widening the caller's authorization scope.
  if (!(await lockAnnotationRow(db, id))) return null;
  return findVisibleAnnotation(db, access, id);
}

const json = (value: unknown): PrismaTypes.InputJsonValue | typeof Prisma.JsonNull =>
  value === undefined
    ? Prisma.JsonNull
    : (JSON.parse(JSON.stringify(value)) as PrismaTypes.InputJsonValue);

export const actorId = (access: FeedbackAccess, role: AgentationRole): string | undefined =>
  role === "human" ? access.userId : undefined;

const terminal = (status: AgentationStatus): boolean =>
  status === "resolved" || status === "dismissed";

interface AnnotationState {
  readonly comment: string;
  readonly intent: string | null;
  readonly severity: string | null;
  readonly kind: string;
  readonly status: string;
}

function contentUpdate(
  patch: AgentationAnnotationPatch,
  current: AnnotationState,
): PrismaTypes.AgentationAnnotationUpdateInput {
  const result: PrismaTypes.AgentationAnnotationUpdateInput = {};
  const fields = [
    ["comment", patch.comment, current.comment],
    ["intent", patch.intent, current.intent],
    ["severity", patch.severity, current.severity],
    ["kind", patch.kind, current.kind],
  ] as const;
  for (const [field, value, previous] of fields) {
    if (value !== undefined && value !== previous) result[field] = value;
  }
  return result;
}

function statusUpdate(
  status: AgentationStatus | undefined,
  role: AgentationRole,
  previous: string,
): PrismaTypes.AgentationAnnotationUpdateInput {
  if (status === undefined || status === previous) return {};
  return {
    status,
    resolvedAt: terminal(status) ? new Date() : null,
    resolvedBy: terminal(status) ? role : null,
  };
}

export function updateData(
  patch: AgentationAnnotationPatch,
  role: AgentationRole,
  current: AnnotationState,
): PrismaTypes.AgentationAnnotationUpdateInput {
  return { ...contentUpdate(patch, current), ...statusUpdate(patch.status, role, current.status) };
}

export async function emit(
  db: Db,
  event: {
    type: string;
    sessionId?: string;
    annotationId?: string;
    payload: unknown;
    authorUserId?: string | undefined;
  },
): Promise<void> {
  await db.agentationEvent.create({
    data: {
      id: randomUUID(),
      type: event.type,
      payload: json(event.payload),
      ...(event.sessionId ? { sessionId: event.sessionId } : {}),
      ...(event.annotationId ? { annotationId: event.annotationId } : {}),
      ...(event.authorUserId ? { authorUserId: event.authorUserId } : {}),
    },
  });
}

type CapturedText = "selectedText" | "nearbyText" | "cssClasses" | "nearbyElements";
type CapturedSource = "fullPath" | "accessibility" | "reactComponents" | "sourceFile";
type CapturedState = "computedStyles" | "isMultiSelect" | "isFixed" | "drawingIndex";
type CapturedGeometry = "boundingBox" | "elementBoundingBoxes" | "placement" | "rearrange";
// Required makes the compiler report a captured field that is no longer returned.
type CapturedContext = Required<
  Pick<
    PrismaTypes.AgentationAnnotationUncheckedCreateInput,
    CapturedText | CapturedSource | CapturedState | CapturedGeometry
  >
>;

function capturedContext(input: AgentationAnnotationCreate): CapturedContext {
  return {
    selectedText: input.selectedText ?? null,
    boundingBox: json(input.boundingBox),
    nearbyText: input.nearbyText ?? null,
    cssClasses: input.cssClasses ?? null,
    nearbyElements: input.nearbyElements ?? null,
    computedStyles: input.computedStyles ?? null,
    fullPath: input.fullPath ?? null,
    accessibility: input.accessibility ?? null,
    isMultiSelect: input.isMultiSelect ?? false,
    isFixed: input.isFixed ?? false,
    reactComponents: input.reactComponents ?? null,
    sourceFile: input.sourceFile ?? null,
    drawingIndex: input.drawingIndex ?? null,
    elementBoundingBoxes: json(input.elementBoundingBoxes),
    placement: json(input.placement),
    rearrange: json(input.rearrange),
  };
}

type AuthorStamp = Pick<
  PrismaTypes.AgentationAnnotationUncheckedCreateInput,
  "authorUserId" | "authorReportingGroupId" | "authorRole" | "authorName" | "authorEmail"
>;

function authorStamp(access: FeedbackAccess): AuthorStamp {
  return {
    authorUserId: access.userId,
    authorReportingGroupId: access.reportingGroupId ?? null,
    authorRole: access.role,
    authorName: access.name,
    authorEmail: access.email,
  };
}

interface NewAnnotationSource {
  readonly session: SessionRef;
  readonly input: AgentationAnnotationCreate;
}

export function annotationData(
  id: string,
  access: FeedbackAccess,
  { session, input }: NewAnnotationSource,
): PrismaTypes.AgentationAnnotationUncheckedCreateInput {
  return {
    id,
    clientId: input.id,
    sessionId: session.id,
    x: input.x,
    y: input.y,
    comment: input.comment,
    element: input.element,
    elementPath: input.elementPath,
    timestamp: BigInt(input.timestamp),
    ...capturedContext(input),
    url: session.url,
    kind: input.kind ?? "feedback",
    intent: input.intent ?? null,
    severity: input.severity ?? null,
    ...authorStamp(access),
  };
}
