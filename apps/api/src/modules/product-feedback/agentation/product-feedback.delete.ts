import type { UserSession } from "@weeklyreport/shared";
import type { Response } from "express";

import { annotationIdFromInboxId } from "../agentation-inbox.repository.js";
import { AgentationInboxActions } from "../agentation-inbox-actions.js";
import type { FeedbackRouteDeps } from "../product-feedback/product-feedback.routes.js";
import { type FeedbackAccess, feedbackAccessFromSession } from "./product-feedback.repository.js";

const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const NOT_FOUND_ERROR = "Feedback endpoint not found.";

interface FeedbackDeletion {
  readonly deps: FeedbackRouteDeps;
  readonly id: string;
}

function sendNotFound(res: Response): void {
  res.status(HTTP_NOT_FOUND).json({
    error: "not_found",
    message: NOT_FOUND_ERROR,
  });
}

/** Deletes from the store that owns the id; null when that store is switched off. */
async function deleteFromOwningStore(
  access: FeedbackAccess,
  { deps, id }: FeedbackDeletion,
): Promise<"agentation" | "legacy" | null> {
  if (!annotationIdFromInboxId(id)) {
    await deps.repository.delete(access, id);
    return "legacy";
  }
  if (deps.agentationEnabled !== true || !deps.prisma) return null;
  await new AgentationInboxActions(deps.prisma).delete(access, id);
  return "agentation";
}

export async function deleteFeedback(
  res: Response,
  session: UserSession,
  deletion: FeedbackDeletion,
): Promise<void> {
  const { deps, id } = deletion;
  if (session.role !== "admin") {
    sendNotFound(res);
    return;
  }
  const source = await deleteFromOwningStore(feedbackAccessFromSession(session), deletion);
  if (!source) {
    sendNotFound(res);
    return;
  }
  deps.logger.info("product feedback deleted", {
    phase: "product-feedback",
    action: "delete",
    source,
    feedbackId: id,
    actorId: session.userId,
    role: session.role,
  });
  res.sendStatus(HTTP_NO_CONTENT);
}
