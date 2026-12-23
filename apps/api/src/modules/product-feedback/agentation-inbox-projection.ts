import type { Prisma } from "@prisma/client";
import { type FeedbackStatus, normalizeFeedbackPath } from "@weeklyreport/shared";

import {
  type FeedbackAccess,
  type FeedbackRecord,
  type FeedbackRecordAnnotation,
} from "./agentation/product-feedback.repository.js";
import type { AnnotationWithThread } from "./agentation-mappers.js";

const AGENTATION_INBOX_ID_PREFIX = "agentation_";
const PERCENT_SCALE = 100;
const UNKNOWN_VIEWPORT_SIDE = 1;
// Widget-only captures: Agentation never records them.
const NO_CAPTURES = {
  screenshotUrl: null,
  screenshotDataUrl: null,
  screenshotRegion: null,
  diagnostics: null,
};

export type AgentationInboxRow = AnnotationWithThread & {
  session: Prisma.AgentationSessionGetPayload<object>;
};

export function agentationInboxId(id: string): string {
  return `${AGENTATION_INBOX_ID_PREFIX}${id}`;
}

export function annotationIdFromInboxId(id: string): string | null {
  return id.startsWith(AGENTATION_INBOX_ID_PREFIX)
    ? id.slice(AGENTATION_INBOX_ID_PREFIX.length)
    : null;
}

function status(value: string): FeedbackStatus {
  if (value === "acknowledged") return "in_progress";
  if (value === "resolved") return "resolved";
  if (value === "dismissed") return "wont_fix";
  return "open";
}

function type(row: AgentationInboxRow): FeedbackRecord["type"] {
  if (row.intent === "question") return "question";
  if (row.intent === "fix" || row.intent === "change" || row.kind !== "feedback") return "change";
  return "other";
}

function viewportSide(value: unknown): number {
  return typeof value === "number" && value > 0 ? value : UNKNOWN_VIEWPORT_SIDE;
}

function viewport(row: AgentationInboxRow): { width: number; height: number } {
  const box = row.boundingBox;
  const value: Record<string, unknown> =
    box && typeof box === "object" && !Array.isArray(box) ? box : {};
  return {
    width: viewportSide(value.viewportWidth),
    height: viewportSide(value.viewportHeight),
  };
}

function annotation(
  row: AgentationInboxRow,
  width: number,
  height: number,
): FeedbackRecordAnnotation {
  return {
    id: agentationInboxId(row.id),
    feedbackId: agentationInboxId(row.id),
    cssSelector: row.elementPath,
    xpath: row.elementPath,
    textSnippet: row.selectedText ?? row.nearbyText ?? "",
    elementTag: "element",
    textPrefix: "",
    textSuffix: "",
    fingerprint: row.elementPath,
    neighborText: row.nearbyText ?? "",
    anchorKey: row.id,
    xPct: Math.max(0, Math.min(1, row.x / PERCENT_SCALE)),
    yPct: Math.max(0, Math.min(1, row.y / height)),
    wPct: 0,
    hPct: 0,
    scrollX: 0,
    scrollY: 0,
    viewportW: width,
    viewportH: height,
    devicePixelRatio: 1,
    createdAt: row.createdAt,
  };
}

function capabilities(
  row: AgentationInboxRow,
  access: FeedbackAccess | undefined,
): FeedbackRecord["capabilities"] {
  return {
    editOriginal: access?.userId === row.authorUserId,
    triage: access?.role === "admin" || access?.role === "head",
    reply: access !== undefined,
    dismiss: access?.role === "admin" || access?.role === "head",
    delete: access?.role === "admin",
  };
}

function thread(row: AgentationInboxRow): FeedbackRecord["thread"] {
  return row.threadMessages.map((message) => ({
    id: message.id,
    role: message.role as "human" | "agent",
    content: message.content,
    timestamp: new Date(Number(message.timestamp)).toISOString(),
    authorUserId: message.authorUserId,
  }));
}

function agentationOrigin(
  row: AgentationInboxRow,
): Pick<
  FeedbackRecord,
  "agentationSessionId" | "agentationAnnotationId" | "source" | "agentationContext"
> {
  return {
    agentationSessionId: row.sessionId,
    agentationAnnotationId: row.id,
    source: "agentation",
    agentationContext: {
      element: row.element,
      elementPath: row.elementPath,
      selectedText: row.selectedText ?? null,
      nearbyText: row.nearbyText ?? null,
      sourceFile: row.sourceFile ?? null,
      reactComponents: row.reactComponents ?? null,
      accessibility: row.accessibility ?? null,
    },
  };
}

export function projectAgentation(
  row: AgentationInboxRow,
  access?: FeedbackAccess,
): FeedbackRecord {
  const dimensions = viewport(row);
  return {
    id: agentationInboxId(row.id),
    projectName: "weekly-report",
    type: type(row),
    message: row.comment,
    status: status(row.status),
    url: normalizeFeedbackPath(row.url ?? row.session.url),
    urlPattern: null,
    viewport: `${dimensions.width}x${dimensions.height}`,
    userAgent: "Agentation",
    clientId: `agentation:${row.id}`,
    annotations: [annotation(row, dimensions.width, dimensions.height)],
    authorUserId: row.authorUserId,
    authorReportingGroupId: row.authorReportingGroupId,
    authorName: row.authorName,
    authorEmail: row.authorEmail,
    resolvedAt: row.resolvedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...NO_CAPTURES,
    ...agentationOrigin(row),
    capabilities: capabilities(row, access),
    thread: thread(row),
  };
}
