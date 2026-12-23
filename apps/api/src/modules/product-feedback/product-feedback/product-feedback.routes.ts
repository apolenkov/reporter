import {
  type FeedbackStatus,
  feedbackStatusSchema,
  MAX_FEEDBACK_DISMISS_REASON_LENGTH,
  MAX_FEEDBACK_MESSAGE_LENGTH,
  type UserSession,
} from "@weeklyreport/shared";
import type { Request, Response } from "express";
import { z } from "zod";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import { deleteFeedback } from "../agentation/product-feedback.delete.js";
import { requestedFeedbackLocation } from "../agentation/product-feedback.list-location.js";
import {
  type FeedbackAccess,
  feedbackAccessFromSession,
  type FeedbackPage,
  type FeedbackRecord,
  type ProductFeedbackRepository,
} from "../agentation/product-feedback.repository.js";
import { serializeFeedback } from "../agentation/product-feedback-wire.js";
import {
  AgentationInboxRepository,
  annotationIdFromInboxId,
} from "../agentation-inbox.repository.js";
import { AgentationInboxActions } from "../agentation-inbox-actions.js";

const statusSchema = z.object({ status: feedbackStatusSchema }).strict();
const commentSchema = z
  .object({
    comment: z.string().trim().min(1).max(MAX_FEEDBACK_MESSAGE_LENGTH),
  })
  .strict();
const replySchema = z
  .object({
    content: z.string().trim().min(1).max(MAX_FEEDBACK_MESSAGE_LENGTH),
  })
  .strict();
const dismissSchema = z
  .object({
    reason: z.string().trim().min(1).max(MAX_FEEDBACK_DISMISS_REASON_LENGTH),
  })
  .strict();
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const HTTP_BAD_REQUEST = 400;
const NOT_FOUND_ERROR = "Feedback endpoint not found.";
const DEFAULT_FEEDBACK_LIMIT = 100;
const MAX_FEEDBACK_LIMIT = 100;
const FEEDBACK_PATH = "/feedback";
const LOG_PHASE = "product-feedback";

export interface FeedbackRouteDeps {
  readonly repository: ProductFeedbackRepository;
  readonly frontendOrigin: string;
  readonly logger: AppLogger;
  readonly prisma?: PrismaService;
  readonly agentationEnabled?: boolean;
}

interface FeedbackRouteContext {
  readonly session: UserSession;
  readonly deps: FeedbackRouteDeps;
}

interface FeedbackItemRequest {
  readonly id: string;
  readonly body: unknown;
}

interface FeedbackListFilter {
  readonly limit: number;
  readonly url: string | undefined;
  readonly focusId: string | undefined;
}

interface StatusChange {
  readonly id: string;
  readonly status: FeedbackStatus;
}

interface FeedbackItemRoute {
  readonly method: string;
  readonly suffix: string;
  readonly handle: (
    request: FeedbackItemRequest,
    res: Response,
    context: FeedbackRouteContext,
  ) => Promise<void>;
}

function feedbackId(path: string, suffix = ""): string | null {
  return new RegExp(`^/feedback/([a-zA-Z0-9_-]+)${suffix}$`).exec(path)?.[1] ?? null;
}

function requestedLimit(value: unknown): number {
  const parsed = typeof value === "string" ? Number.parseInt(value, 10) : NaN;
  return Number.isSafeInteger(parsed)
    ? Math.min(MAX_FEEDBACK_LIMIT, Math.max(1, parsed))
    : DEFAULT_FEEDBACK_LIMIT;
}

function agentationInboxRepository(deps: FeedbackRouteDeps): AgentationInboxRepository | null {
  return deps.agentationEnabled === true && deps.prisma
    ? new AgentationInboxRepository(deps.prisma)
    : null;
}
function agentationInboxActions(deps: FeedbackRouteDeps): AgentationInboxActions | null {
  return deps.agentationEnabled === true && deps.prisma
    ? new AgentationInboxActions(deps.prisma)
    : null;
}
function canTriage(session: UserSession): boolean {
  return session.role === "admin" || session.role === "head";
}
async function readMergedInbox(
  access: FeedbackAccess,
  { limit, url, focusId }: FeedbackListFilter,
  deps: FeedbackRouteDeps,
): Promise<FeedbackPage> {
  const query = { limit, ...(url ? { url } : {}) };
  const [legacy, agentation] = await Promise.all([
    deps.repository.list(access, query, focusId),
    agentationInboxRepository(deps)?.list(access, query) ??
      Promise.resolve({ feedbacks: [], total: 0 }),
  ]);
  const feedbacks = [...legacy.feedbacks, ...agentation.feedbacks]
    .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
    .slice(0, limit);
  return { feedbacks, total: legacy.total + agentation.total };
}
async function listFeedback(
  req: Request,
  res: Response,
  { session, deps }: FeedbackRouteContext,
): Promise<void> {
  const access = feedbackAccessFromSession(session);
  const limit = requestedLimit(req.query.limit);
  const requestedUrl = typeof req.query.url === "string" ? req.query.url : undefined;
  const { normalizedUrl, focusId } = requestedFeedbackLocation(requestedUrl, deps.frontendOrigin);
  const page = await readMergedInbox(access, { limit, url: normalizedUrl, focusId }, deps);
  const feedback = page.feedbacks.map((record) => serializeFeedback(record, access));

  res.setHeader("cache-control", "no-store");
  res.status(HTTP_OK).json({
    feedback,
    total: page.total,
  });
}
async function changeRepositoryStatus(
  access: FeedbackAccess,
  { id, status }: StatusChange,
  { session, deps }: FeedbackRouteContext,
): Promise<FeedbackRecord> {
  const changed = await deps.repository.update(access, id, {
    status,
    resolvedAt: status === "resolved" || status === "wont_fix" ? new Date() : null,
  });
  deps.logger.info("product feedback status changed", {
    phase: LOG_PHASE,
    action: "status",
    feedbackId: id,
    actorId: session.userId,
    role: session.role,
    status,
  });
  return changed;
}
async function changeStatus(
  request: FeedbackItemRequest,
  res: Response,
  { session, deps }: FeedbackRouteContext,
): Promise<void> {
  const { id } = request;
  if (!canTriage(session)) {
    res.status(HTTP_NOT_FOUND).json({ error: "not_found", message: NOT_FOUND_ERROR });
    return;
  }
  const { status } = statusSchema.parse(request.body);
  if (status === "wont_fix" && annotationIdFromInboxId(id)) {
    res.status(HTTP_BAD_REQUEST).json({
      error: "dismiss_reason_required",
      message: "Use the dismiss action with a reason.",
    });
    return;
  }
  const access = feedbackAccessFromSession(session);
  const agentation = agentationInboxActions(deps);
  const changed =
    annotationIdFromInboxId(id) && agentation
      ? await agentation.updateStatus(access, id, status)
      : await changeRepositoryStatus(access, { id, status }, { session, deps });
  res.status(HTTP_OK).json(serializeFeedback(changed, access));
}
async function editFeedback(
  request: FeedbackItemRequest,
  res: Response,
  { session, deps }: FeedbackRouteContext,
): Promise<void> {
  const { id } = request;
  const { comment } = commentSchema.parse(request.body);
  const access = feedbackAccessFromSession(session);
  const agentation = agentationInboxActions(deps);
  if (annotationIdFromInboxId(id) && agentation) {
    const changed = await agentation.editOriginal(access, id, comment);
    res.status(HTTP_OK).json(serializeFeedback(changed, access));
    return;
  }
  if (!(await deps.repository.ownsAuthor(access, id))) {
    res.status(HTTP_NOT_FOUND).json({ error: "not_found", message: NOT_FOUND_ERROR });
    return;
  }
  const changed = await deps.repository.update(access, id, {
    message: comment,
  });
  res.status(HTTP_OK).json(serializeFeedback(changed, feedbackAccessFromSession(session)));
}
async function replyFeedback(
  request: FeedbackItemRequest,
  res: Response,
  { session, deps }: FeedbackRouteContext,
): Promise<void> {
  const { id } = request;
  const agentation = agentationInboxActions(deps);
  if (!agentation) {
    res.sendStatus(HTTP_NOT_FOUND);
    return;
  }
  const { content } = replySchema.parse(request.body);
  const changed = await agentation.reply(feedbackAccessFromSession(session), id, content);
  res.status(HTTP_OK).json(serializeFeedback(changed, feedbackAccessFromSession(session)));
}
async function dismissFeedback(
  request: FeedbackItemRequest,
  res: Response,
  { session, deps }: FeedbackRouteContext,
): Promise<void> {
  const { id } = request;
  const agentation = agentationInboxActions(deps);
  if (!agentation || !canTriage(session)) {
    res.sendStatus(HTTP_NOT_FOUND);
    return;
  }
  const { reason } = dismissSchema.parse(request.body);
  const changed = await agentation.dismiss(feedbackAccessFromSession(session), id, reason);
  res.status(HTTP_OK).json(serializeFeedback(changed, feedbackAccessFromSession(session)));
}
async function removeFeedback(
  { id }: FeedbackItemRequest,
  res: Response,
  { session, deps }: FeedbackRouteContext,
): Promise<void> {
  await deleteFeedback(res, session, { deps, id });
}
const ITEM_ROUTES: readonly FeedbackItemRoute[] = [
  { method: "PATCH", suffix: "/status", handle: changeStatus },
  { method: "PUT", suffix: "", handle: editFeedback },
  { method: "POST", suffix: "/replies", handle: replyFeedback },
  { method: "POST", suffix: "/dismiss", handle: dismissFeedback },
  { method: "DELETE", suffix: "", handle: removeFeedback },
];
function matchItemRoute(req: Request): { route: FeedbackItemRoute; id: string } | null {
  for (const route of ITEM_ROUTES) {
    const id = req.method === route.method ? feedbackId(req.path, route.suffix) : null;
    if (id) return { route, id };
  }
  return null;
}
export async function executeFeedbackCollectionRoute(
  req: Request,
  res: Response,
  context: FeedbackRouteContext,
): Promise<boolean> {
  if (req.path !== FEEDBACK_PATH) return false;
  if (req.method !== "GET") return false;
  await listFeedback(req, res, context);
  return true;
}
export async function executeFeedbackItemRoute(
  req: Request,
  res: Response,
  context: FeedbackRouteContext,
): Promise<boolean> {
  const match = matchItemRoute(req);
  if (!match) return false;
  await match.route.handle({ id: match.id, body: req.body }, res, context);
  return true;
}
