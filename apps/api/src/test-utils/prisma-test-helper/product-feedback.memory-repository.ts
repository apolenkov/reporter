import { randomUUID } from "node:crypto";

import { normalizeFeedbackPath } from "@weeklyreport/shared";

import {
  type FeedbackAccess,
  type FeedbackCreateInput,
  FeedbackDuplicateError,
  FeedbackNotFoundError,
  type FeedbackPage,
  type FeedbackQuery,
  type FeedbackRecord,
  type FeedbackUpdateInput,
  type ProductFeedbackRepository,
  WEEKLY_REPORT_FEEDBACK_PRODUCT,
} from "../../modules/product-feedback/agentation/product-feedback.repository.js";

interface ScopedFeedback {
  readonly record: FeedbackRecord;
  readonly authorUserId: string;
  readonly authorReportingGroupId: string | undefined;
}

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 50;

function canRead(access: FeedbackAccess, feedback: ScopedFeedback): boolean {
  if (access.role === "admin") return true;
  if (feedback.authorUserId === access.userId) return true;
  return (
    access.role === "head" &&
    access.reportingGroupId !== undefined &&
    feedback.authorReportingGroupId === access.reportingGroupId
  );
}

function matchesStatus(feedback: FeedbackRecord, query: FeedbackQuery): boolean {
  if (query.statuses?.length) return query.statuses.includes(feedback.status);
  return !query.status || feedback.status === query.status;
}

function matchesLocation(feedback: FeedbackRecord, query: FeedbackQuery): boolean {
  if (query.url && feedback.url !== normalizeFeedbackPath(query.url)) return false;
  return !query.urlPattern || feedback.urlPattern === normalizeFeedbackPath(query.urlPattern);
}

function matchesSearch(feedback: FeedbackRecord, query: FeedbackQuery): boolean {
  const search = query.search?.trim().toLocaleLowerCase();
  return search
    ? [feedback.message, feedback.authorName, feedback.authorEmail].some((value) =>
        value.toLocaleLowerCase().includes(search),
      )
    : true;
}

function matchesQuery(feedback: FeedbackRecord, query: FeedbackQuery): boolean {
  if (query.type && feedback.type !== query.type) return false;
  return (
    matchesStatus(feedback, query) &&
    matchesLocation(feedback, query) &&
    matchesSearch(feedback, query)
  );
}

function authorStamp(
  access: FeedbackAccess,
): Pick<FeedbackRecord, "authorName" | "authorEmail" | "authorUserId" | "authorReportingGroupId"> {
  return {
    authorName: access.name,
    authorEmail: access.email,
    authorUserId: access.userId,
    authorReportingGroupId: access.reportingGroupId ?? null,
  };
}

function capturedContext(
  input: FeedbackCreateInput,
): Pick<FeedbackRecord, "screenshotUrl" | "screenshotRegion" | "diagnostics"> {
  return {
    screenshotUrl: input.screenshotDataUrl ?? null,
    screenshotRegion: input.screenshotRegion ?? null,
    diagnostics: input.diagnostics ?? null,
  };
}

function legacySourceDefaults(): Pick<
  FeedbackRecord,
  "source" | "capabilities" | "thread" | "agentationContext"
> {
  return {
    source: "legacy",
    capabilities: {
      editOriginal: false,
      triage: false,
      reply: false,
      dismiss: false,
      delete: false,
    },
    thread: [],
    agentationContext: null,
  };
}

function newFeedbackRecord(access: FeedbackAccess, input: FeedbackCreateInput): FeedbackRecord {
  const id = randomUUID();
  const now = new Date();
  return {
    id,
    projectName: WEEKLY_REPORT_FEEDBACK_PRODUCT,
    type: input.type,
    message: input.message,
    status: "open",
    url: normalizeFeedbackPath(input.url),
    urlPattern: input.urlPattern ? normalizeFeedbackPath(input.urlPattern) : null,
    ...authorStamp(access),
    viewport: input.viewport,
    userAgent: input.userAgent,
    clientId: input.clientId,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
    annotations: input.annotations.map((annotation) => ({
      id: randomUUID(),
      feedbackId: id,
      ...annotation,
      createdAt: now,
    })),
    ...capturedContext(input),
    ...legacySourceDefaults(),
  };
}

export class ProductFeedbackMemoryRepository implements ProductFeedbackRepository {
  private readonly rows = new Map<string, ScopedFeedback>();

  create(access: FeedbackAccess, input: FeedbackCreateInput): Promise<FeedbackRecord> {
    const existing = [...this.rows.values()].find(
      ({ record }) => record.clientId === input.clientId,
    );
    if (existing) {
      if (existing.authorUserId !== access.userId) {
        return Promise.reject(new FeedbackDuplicateError());
      }
      return Promise.resolve(structuredClone(existing.record));
    }
    const record = newFeedbackRecord(access, input);
    this.rows.set(record.id, {
      record: structuredClone(record),
      authorUserId: access.userId,
      authorReportingGroupId: access.reportingGroupId,
    });
    return Promise.resolve(structuredClone(record));
  }

  list(access: FeedbackAccess, query: FeedbackQuery, focusId?: string): Promise<FeedbackPage> {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, query.limit ?? DEFAULT_PAGE_SIZE));
    const matches = [...this.rows.values()]
      .filter((feedback) => canRead(access, feedback))
      .map(({ record }) => record)
      .filter((feedback) => matchesQuery(feedback, query))
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
    const pageRows = matches.slice((page - 1) * limit, page * limit);
    const focused =
      page === 1 && focusId ? matches.find((feedback) => feedback.id === focusId) : undefined;
    const feedbacks =
      focused && !pageRows.some((feedback) => feedback.id === focused.id)
        ? [focused, ...pageRows.slice(0, Math.max(0, limit - 1))]
        : pageRows;
    return Promise.resolve(
      structuredClone({
        feedbacks,
        total: matches.length,
      }),
    );
  }

  update(access: FeedbackAccess, id: string, input: FeedbackUpdateInput): Promise<FeedbackRecord> {
    const existing = this.rows.get(id);
    if (!existing || !canRead(access, existing)) {
      return Promise.reject(new FeedbackNotFoundError());
    }
    const updated: FeedbackRecord = {
      ...existing.record,
      ...(input.status ? { status: input.status } : {}),
      ...(input.message ? { message: input.message } : {}),
      ...(input.screenshotDataUrl ? { screenshotUrl: input.screenshotDataUrl } : {}),
      ...(input.resolvedAt !== undefined ? { resolvedAt: input.resolvedAt } : {}),
      updatedAt: new Date(),
    };
    this.rows.set(id, { ...existing, record: structuredClone(updated) });
    return Promise.resolve(structuredClone(updated));
  }

  delete(access: FeedbackAccess, id: string): Promise<void> {
    const existing = this.rows.get(id);
    if (!existing || access.role !== "admin") {
      return Promise.reject(new FeedbackNotFoundError());
    }
    this.rows.delete(id);
    return Promise.resolve();
  }

  ownsAuthor(access: FeedbackAccess, id: string): Promise<boolean> {
    const feedback = this.rows.get(id);
    return Promise.resolve(feedback?.authorUserId === access.userId);
  }
}
