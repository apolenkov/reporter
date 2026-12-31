import { readRetainedDraftCopy, writeRetainedDraftCopy } from "./retained-draft-copy";
import { getScalarSearchParam } from "./scalar-search-param";

const FEEDBACK_KEYS = [
  "feedback",
  "feedbackUrl",
  "agentationSession",
  "agentationAnnotation",
] as const;

export function feedbackSearchParams(query: Pick<URLSearchParams, "getAll">): URLSearchParams {
  const kept = new URLSearchParams();
  for (const key of FEEDBACK_KEYS) {
    const value = getScalarSearchParam(query, key);
    if (value) kept.set(key, value);
  }
  return kept;
}

export function leadSlideParams(query: Pick<URLSearchParams, "getAll">): URLSearchParams {
  const next = feedbackSearchParams(query);
  const slide = getScalarSearchParam(query, "slide");
  if (slide) next.set("slide", slide);
  return next;
}

/** Address of the open week for the entry route; the server and the browser build the same one. */
export function canonicalLeadReportPath(
  activeReportId: string,
  query: Pick<URLSearchParams, "getAll">,
  mode?: "overview" | "edit" | "slides",
): string {
  const next = leadSlideParams(query);
  writeRetainedDraftCopy(next, readRetainedDraftCopy(query));
  const authorId = getScalarSearchParam(query, "authorId");
  if (authorId) next.set("authorId", authorId);
  if (mode) next.set("mode", mode);
  const suffix = next.size > 0 ? `?${next.toString()}` : "";
  return `/reporter/report/${activeReportId}${suffix}`;
}
