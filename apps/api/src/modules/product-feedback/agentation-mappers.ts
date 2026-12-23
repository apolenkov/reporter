import type { Prisma as PrismaTypes } from "@prisma/client";

export type AnnotationWithThread = PrismaTypes.AgentationAnnotationGetPayload<{
  include: { threadMessages: { orderBy: { timestamp: "asc" } } };
}>;
type SessionWithAnnotations = PrismaTypes.AgentationSessionGetPayload<{
  include: {
    annotations: {
      include: { threadMessages: { orderBy: { timestamp: "asc" } } };
    };
  };
}>;

interface MappedAgentationThreadMessage {
  id: string;
  role: string;
  content: string;
  timestamp: number;
}

export interface MappedAgentationAnnotation {
  id: string;
  clientId: string;
  sessionId: string;
  x: number;
  y: number;
  comment: string;
  element: string;
  elementPath: string;
  timestamp: number;
  selectedText?: string;
  boundingBox?: PrismaTypes.JsonValue;
  nearbyText?: string;
  cssClasses?: string;
  nearbyElements?: string;
  computedStyles?: string;
  fullPath?: string;
  accessibility?: string;
  isMultiSelect: boolean;
  isFixed: boolean;
  reactComponents?: string;
  sourceFile?: string;
  drawingIndex?: number;
  elementBoundingBoxes?: PrismaTypes.JsonValue;
  placement?: PrismaTypes.JsonValue;
  rearrange?: PrismaTypes.JsonValue;
  url?: string;
  kind: string;
  intent?: string;
  severity?: string;
  status: string;
  thread: MappedAgentationThreadMessage[];
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  authorId: string;
}

export interface MappedAgentationSession {
  id: string;
  url: string;
  status: string;
  projectId: string;
  metadata?: PrismaTypes.JsonValue;
  createdAt: string;
  updatedAt: string;
  annotations?: MappedAgentationAnnotation[];
}

function present<const Key extends string, Value>(
  key: Key,
  value: Value | null,
): Partial<Record<Key, Value>> {
  return value === null ? {} : ({ [key]: value } as Record<Key, Value>);
}

type ElementDetail =
  | "selectedText"
  | "boundingBox"
  | "nearbyText"
  | "cssClasses"
  | "nearbyElements"
  | "computedStyles"
  | "fullPath"
  | "accessibility";

function elementDetails(
  row: AnnotationWithThread,
): Pick<MappedAgentationAnnotation, ElementDetail> {
  return {
    ...present("selectedText", row.selectedText),
    ...present("boundingBox", row.boundingBox),
    ...present("nearbyText", row.nearbyText),
    ...present("cssClasses", row.cssClasses),
    ...present("nearbyElements", row.nearbyElements),
    ...present("computedStyles", row.computedStyles),
    ...present("fullPath", row.fullPath),
    ...present("accessibility", row.accessibility),
  };
}

type SourceDetail =
  | "reactComponents"
  | "sourceFile"
  | "drawingIndex"
  | "elementBoundingBoxes"
  | "placement"
  | "rearrange"
  | "url";

function sourceDetails(row: AnnotationWithThread): Pick<MappedAgentationAnnotation, SourceDetail> {
  return {
    ...present("reactComponents", row.reactComponents),
    ...present("sourceFile", row.sourceFile),
    ...present("drawingIndex", row.drawingIndex),
    ...present("elementBoundingBoxes", row.elementBoundingBoxes),
    ...present("placement", row.placement),
    ...present("rearrange", row.rearrange),
    ...present("url", row.url),
  };
}

function mapThreadMessage(
  message: AnnotationWithThread["threadMessages"][number],
): MappedAgentationThreadMessage {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    timestamp: Number(message.timestamp),
  };
}

export function mapAnnotation(row: AnnotationWithThread): MappedAgentationAnnotation {
  return {
    id: row.id,
    clientId: row.clientId,
    sessionId: row.sessionId,
    x: row.x,
    y: row.y,
    comment: row.comment,
    element: row.element,
    elementPath: row.elementPath,
    timestamp: Number(row.timestamp),
    ...elementDetails(row),
    isMultiSelect: row.isMultiSelect,
    isFixed: row.isFixed,
    ...sourceDetails(row),
    kind: row.kind,
    ...present("intent", row.intent),
    ...present("severity", row.severity),
    status: row.status,
    thread: row.threadMessages.map(mapThreadMessage),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...present("resolvedAt", row.resolvedAt?.toISOString() ?? null),
    ...present("resolvedBy", row.resolvedBy),
    authorId: row.authorUserId,
  };
}

export function mapSession(
  row: SessionWithAnnotations | PrismaTypes.AgentationSessionGetPayload<object>,
): MappedAgentationSession {
  return {
    id: row.id,
    url: row.url,
    status: row.status,
    projectId: row.projectId,
    ...(row.metadata === null ? {} : { metadata: row.metadata }),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...("annotations" in row ? { annotations: row.annotations.map(mapAnnotation) } : {}),
  };
}

export interface MappedAgentationEvent {
  payload: unknown;
  timestamp: string;
  sessionId?: string;
  sequence: bigint;
  type: string;
}

export function mapEvent(row: {
  sequence: bigint;
  type: string;
  sessionId: string | null;
  payload: unknown;
  createdAt: Date;
}): MappedAgentationEvent {
  return {
    sequence: row.sequence,
    type: row.type,
    ...(row.sessionId ? { sessionId: row.sessionId } : {}),
    payload: row.payload,
    timestamp: row.createdAt.toISOString(),
  };
}
