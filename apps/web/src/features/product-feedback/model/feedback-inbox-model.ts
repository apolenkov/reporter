// The inbox row shape and its mapping from the API's validated payload.
import {
  type FeedbackResponse,
  feedbackResponseSchema,
  type FeedbackStatus,
  type FeedbackType,
} from "@weeklyreport/shared";
import { z } from "zod";

export interface ProductFeedbackStale {
  readonly updatedAt: number;
  readonly retrying: boolean;
}

export const feedbackInboxSchema = z.object({
  feedback: z.array(feedbackResponseSchema),
  total: z.number().int().nonnegative(),
});

export interface FeedbackInboxItem {
  readonly id: string;
  readonly type: FeedbackType;
  readonly status: FeedbackStatus;
  readonly url: string;
  readonly message: string;
  readonly authorName: string;
  readonly authorUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly viewport: string;
  readonly annotations: readonly unknown[];
  readonly screenshotUrl: string | null;
  readonly screenshotRegion: {
    readonly xPct: number;
    readonly yPct: number;
    readonly wPct: number;
    readonly hPct: number;
  } | null;
  readonly diagnostics: FeedbackResponse["diagnostics"];
  readonly agentationSessionId?: string;
  readonly agentationAnnotationId?: string;
  readonly source: FeedbackResponse["source"];
  readonly capabilities: FeedbackResponse["capabilities"];
  readonly thread: FeedbackResponse["thread"];
  readonly agentationContext: FeedbackResponse["agentationContext"];
}

export function fromResponse(parsed: FeedbackResponse): FeedbackInboxItem {
  const { agentationAnnotationId, agentationSessionId, ...record } = parsed;
  return {
    ...record,
    createdAt: new Date(parsed.createdAt),
    updatedAt: new Date(parsed.updatedAt),
    ...(agentationSessionId ? { agentationSessionId } : {}),
    ...(agentationAnnotationId ? { agentationAnnotationId } : {}),
  };
}
