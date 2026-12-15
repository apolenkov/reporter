import type {
  FeedbackAccess,
  FeedbackRecord,
  FeedbackRecordAnnotation,
} from "./product-feedback.repository.js";

export type SerializedFeedbackAnnotation = Omit<FeedbackRecordAnnotation, "createdAt"> & {
  createdAt: string;
};

export type SerializedFeedback = Omit<
  FeedbackRecord,
  "createdAt" | "updatedAt" | "resolvedAt" | "annotations"
> & {
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly resolvedAt: string | null;
  readonly annotations: readonly SerializedFeedbackAnnotation[];
};

export function serializeFeedback(
  feedback: FeedbackRecord,
  access?: FeedbackAccess,
): SerializedFeedback {
  const capabilities = access
    ? {
        editOriginal: access.userId === feedback.authorUserId,
        triage: access.role === "admin" || access.role === "head",
        reply: feedback.source === "agentation",
        dismiss:
          feedback.source === "agentation" && (access.role === "admin" || access.role === "head"),
        delete: access.role === "admin",
      }
    : feedback.capabilities;
  return {
    ...feedback,
    createdAt: feedback.createdAt.toISOString(),
    updatedAt: feedback.updatedAt.toISOString(),
    resolvedAt: feedback.resolvedAt?.toISOString() ?? null,
    annotations: feedback.annotations.map((annotation) => ({
      ...annotation,
      createdAt: annotation.createdAt.toISOString(),
    })),
    capabilities,
  };
}
