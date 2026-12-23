import type { Prisma } from "@prisma/client";
import type { AgentationAnnotationPatch } from "@weeklyreport/shared";

import {
  type FeedbackAccess,
  WEEKLY_REPORT_FEEDBACK_PRODUCT,
} from "../agentation/product-feedback.repository.js";

interface AuthorScopeWhere {
  authorUserId?: string;
  OR?: ({ authorUserId: string } | { authorReportingGroupId: string })[];
}

function authorScope(access: FeedbackAccess): AuthorScopeWhere {
  if (access.role === "admin") return {};
  if (access.role === "head" && access.reportingGroupId)
    return {
      OR: [{ authorUserId: access.userId }, { authorReportingGroupId: access.reportingGroupId }],
    };
  return { authorUserId: access.userId };
}

export function sessionScope(access: FeedbackAccess): Prisma.AgentationSessionWhereInput {
  return {
    projectId: WEEKLY_REPORT_FEEDBACK_PRODUCT,
    ...authorScope(access),
  };
}

export function annotationScope(access: FeedbackAccess): Prisma.AgentationAnnotationWhereInput {
  return {
    session: { projectId: WEEKLY_REPORT_FEEDBACK_PRODUCT },
    ...authorScope(access),
  };
}

interface AnnotationPatchRequest {
  readonly patch: AgentationAnnotationPatch;
  readonly actor: "human" | "agent";
  readonly source: "patch" | "native-delete";
}

function mayUpdateAnnotationStatus(
  access: FeedbackAccess,
  { patch, actor, source }: AnnotationPatchRequest,
): boolean {
  const { status } = patch;
  if (status === undefined) return true;
  if (source === "native-delete") return status === "dismissed";
  if (actor === "agent" || access.role === "admin" || access.role === "head") return true;
  return false;
}

// Original content stays author-only; lifecycle status is role-gated above.
export function annotationPatchScope(
  access: FeedbackAccess,
  request: AnnotationPatchRequest,
): Prisma.AgentationAnnotationWhereInput {
  const { patch, source } = request;
  const authorOnly =
    source === "native-delete" || Object.keys(patch).some((key) => key !== "status");
  return {
    ...annotationScope(access),
    ...(!mayUpdateAnnotationStatus(access, request) ? { id: { in: [] } } : {}),
    ...(authorOnly ? { authorUserId: access.userId } : {}),
  };
}
