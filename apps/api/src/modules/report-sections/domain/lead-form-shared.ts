import type {
  AuthorReportSectionReadModel,
  DbRole,
  IncompleteRecordDeletion,
  ItemOutcomeResult,
  ItemWorkflowStatus,
  LeadOpenWorkHistoryOutput,
  LeadStatusOverviewPredecessor,
  PromotePlanInput,
  PublishedLineage,
  RecordOmission,
  RecordOmissionSummary,
  ReopenBlockedReason,
  ReportSectionReadModel,
  ResolvePlanInput,
  RestorePlanInput,
  RiskSeverity,
  Role,
  TrafficLightStatus,
} from "@weeklyreport/shared";

export interface StatusOverviewPeriodRead {
  readonly current: {
    readonly reportId: string;
    readonly periodStart: Date;
    readonly periodEnd: Date;
  };
  readonly predecessor: LeadStatusOverviewPredecessor;
}

export interface StatusOverviewViewer {
  readonly authorId: string;
  readonly viewerId: string;
  readonly role: Role;
}

/** The author's side of one fill: the target version they loaded and the drafts to drop. */
export interface FillIntent {
  readonly expectedVersion: number;
  // Omitted deletions delete nothing, so a caller that forgets them cannot erase a draft.
  readonly deletions?: readonly IncompleteRecordDeletion[];
}

export class LeadFormDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LeadFormDomainError";
  }
}

// A broken stored invariant, not a missing record: kept out of the domain
// error table so the client gets the masked internal error (C0520).
export class LeadFormIntegrityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LeadFormIntegrityError";
  }
}

export class LeadFormAccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LeadFormAccessError";
  }
}

// State conflict → BAD_REQUEST (vs LeadFormDomainError → NOT_FOUND).
export class ReopenRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReopenRequestError";
  }
}

// State conflict on an existing resource → BAD_REQUEST.
export class LeadFormConstraintError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LeadFormConstraintError";
  }
}

export interface LeadFormRepository {
  resolvePlan(command: ResolvePlanInput, userId: string): Promise<ItemOutcomeResult>;
  restorePlan(command: RestorePlanInput, userId: string): Promise<ItemOutcomeResult>;
  promotePlan(command: PromotePlanInput, userId: string): Promise<ItemOutcomeResult>;
  getOpenWorkHistoryPage(
    reportId: string,
    authorId: string,
    pagination: {
      readonly cursor?: string | undefined;
      readonly limit: number;
    },
  ): Promise<LeadOpenWorkHistoryOutput | null>;
  getSectionById(sectionId: string): Promise<ReportSectionReadModel | null>;
  // Scoped load for revoke; out-of-group → null (no existence oracle).
  getSectionByIdScoped(
    sectionId: string,
    scope: Record<string, unknown>,
  ): Promise<ReportSectionReadModel | null>;
  // Head cross-read bounds requestedAuthorId to the head's single group.
  getUserReportingGroupId(userId: string): Promise<string | null>;
  getSectionForPeriod(reportId: string, userId: string): Promise<SectionForPeriodRead | null>;
  // The actor's own live section with its unfinished risks and decisions;
  // null unless the actor is its author, active and in an authoring role.
  getOwnDraftSection(
    reportId: string,
    actorId: string,
  ): Promise<AuthorReportSectionReadModel | null>;
  // Atomic group+section snapshot for head cross-read (no race window).
  getSectionForPeriodAsGroupPeer(
    reportId: string,
    authorId: string,
    peerUserId: string,
  ): Promise<SectionForPeriodRead | null>;
  // One read of selected period identity plus its immediate predecessor.
  // The implementation applies the same author/report scope as byPeriod.
  getStatusOverviewPeriods(
    reportId: string,
    viewer: StatusOverviewViewer,
  ): Promise<StatusOverviewPeriodRead | null>;
  // Same rule as canRequestReopen; null when section missing.
  getSectionReopenContext(
    sectionId: string,
  ): Promise<{ authorId: string; facts: ReopenEligibilityFacts } | null>;
  // periodStatus (not status) so reopened periods stay fillable.
  getReportPeriodStatusForSection(sectionId: string): Promise<string | null>;
  // Published stableIds for lock marker; empty for never-published drafts.
  getPublishedLineage(section: AuthorReportSectionReadModel): Promise<PublishedLineage>;
  revokeSectionSubmission(
    sectionId: string,
    revokedBy: string,
    scope: Record<string, unknown>,
  ): Promise<void>;
  fillFromSection(
    targetSectionId: string,
    sourceSectionId: string,
    intent: FillIntent,
  ): Promise<number>;
  createReopenRequest(sectionId: string, userId: string, reason?: string): Promise<void>;
  // Shared non-archived products: both gate and content filter (cannot diverge).
  getSharedNonArchivedProductIds(viewerId: string, authorId: string): Promise<string[]>;
  getSharedNonArchivedProductIdsForReport?(
    reportId: string,
    viewerId: string,
    authorId: string,
  ): Promise<string[]>;
  getCrossAuthors(reportId: string, userId: string, role?: Role): Promise<CrossAuthorStatusRow[]>;
  // Full-content Everyone read; coOwnsShared distinguishes denied vs empty for metrics.
  getCrossAuthorContent(
    reportId: string,
    userId: string,
    role?: Role,
  ): Promise<{ coOwnsShared: boolean; rows: CrossAuthorSectionRow[] }>;
  // Scope on updateMany so heads revoke only their group's submissions.
  revokeAllSubmitted(
    reportId: string,
    revokedBy: string,
    scope: Record<string, unknown>,
  ): Promise<number>;
}

export interface CrossAuthorStatusRow {
  readonly projectId: string;
  readonly projectName: string;
  readonly authorId: string;
  readonly authorInitials: string;
  readonly authorShortName: string;
  readonly stageNames: string[];
  readonly stages: readonly {
    stageName: string;
    status: TrafficLightStatus | null;
  }[];
}

/** One section as a period read loads it, before the caller's lens. */
export interface SectionForPeriodRead {
  section: ReportSectionReadModel;
  readOnly: boolean;
  // archived is the Report flag, not a periodStatus value.
  reopenFacts: ReopenEligibilityFacts;
  // What the complete projection of this section leaves out, as internal
  // buckets. Absent for a snapshot frozen before the counts existed, which
  // reads as "unknown". Never serialized: callers publish scoped totals only.
  recordOmission?: RecordOmission | undefined;
}

export interface CrossAuthorSectionRow {
  readonly authorId: string;
  readonly authorName: string;
  readonly authorRole: DbRole;
  readonly sharedProductIds: string[];
  // Unfinished risks and decisions on the shared products only: totals, no
  // text or identity, and nothing about the author's other work.
  readonly recordOmissions: RecordOmissionSummary;
  readonly stages: readonly {
    projectId: string;
    stageName: string;
    status: TrafficLightStatus | null;
  }[];
  readonly items: readonly {
    id: string;
    projectId: string;
    type: string;
    text: string;
    tag: string;
    workflowStatus: ItemWorkflowStatus;
    carriedOver: boolean;
    priorityRank: number | null;
    stageNames: string[];
  }[];
  readonly risks: readonly {
    id: string;
    projectId: string;
    risk: string;
    impact: string;
    mitigation: string;
    severity: RiskSeverity;
    stageNames: string[];
  }[];
  readonly decisions: readonly {
    id: string;
    productId: string;
    text: string;
    owner: string;
    deadline: Date | null;
    impact: string;
    resolvedAt: Date | null;
    stageNames: string[];
  }[];
}

export interface ReopenEligibilityFacts {
  readonly sectionStatus: string;
  readonly periodStatus: string;
  readonly archived: boolean;
  readonly hasPendingReopen: boolean;
}

// Shared eligibility precedence: submission state, archive flag, period state,
// then an existing pending request.
export function computeReopenEligibility(facts: ReopenEligibilityFacts): {
  canRequestReopen: boolean;
  reason: ReopenBlockedReason | null;
} {
  if (facts.sectionStatus !== "submitted") {
    return { canRequestReopen: false, reason: "not_submitted" };
  }
  if (facts.archived) {
    return { canRequestReopen: false, reason: "period_archived" };
  }
  if (facts.periodStatus !== "open" && facts.periodStatus !== "reopened") {
    return { canRequestReopen: false, reason: "period_closed" };
  }
  if (facts.hasPendingReopen) {
    return { canRequestReopen: false, reason: "pending_request_exists" };
  }
  return { canRequestReopen: true, reason: null };
}

export function reopenBlockedMessage(reason: ReopenBlockedReason): string {
  switch (reason) {
    case "not_submitted":
      return "Only submitted sections can request a reopen.";
    case "period_archived":
      return "This period is archived; its sections can no longer be reopened.";
    case "period_closed":
      return "This period is published; ask Head to reopen the period before editing sections.";
    case "pending_request_exists":
      return "A reopen request for this section is already pending.";
  }
}
