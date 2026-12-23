import type { Prisma } from "@prisma/client";
import {
  mapPrismaToReportSection,
  PublishedSnapshotIntegrityError,
  reportSectionFullInclude,
  requirePublishedSnapshot,
} from "@weeklyreport/report-persistence";
import {
  type LeadStatusOverviewPredecessor,
  leadStatusOverviewPredecessorSchema,
  type PublishedReportSectionReadModel,
  type PublishedReportSnapshot,
  reportSectionReadModelSchema,
  type Role,
  type SharedPublishedReportSectionReadModel,
  sharedPublishedReportSectionReadModelSchema,
} from "@weeklyreport/shared";

import { filterSectionToSharedProducts } from "../../domain/lead-form-cross-author-scope.js";
import type { StatusOverviewViewer } from "../../domain/lead-form-shared.js";
import {
  frozenSharedProjectIds,
  getSharedNonArchivedProductIds,
} from "../item-outcome/lead-form-cross-author.query.js";

export interface StatusOverviewPredecessorRow {
  readonly id: string;
  readonly periodStart: Date;
  readonly periodEnd: Date;
  readonly publishedSnapshot: Prisma.JsonValue | null;
  readonly publishedSectionScopes: readonly {
    readonly authorId: string;
    readonly reportSectionId: string;
    readonly groupId: string;
  }[];
}

interface PredecessorScope extends StatusOverviewViewer {
  readonly viewerGroupId: string | null;
}

const unavailable = (
  report: Pick<StatusOverviewPredecessorRow, "id" | "periodStart" | "periodEnd">,
  reason: "section_unavailable" | "invalid_published_snapshot",
): LeadStatusOverviewPredecessor => ({
  availability: "unavailable",
  reason,
  reportId: report.id,
  periodStart: report.periodStart,
  periodEnd: report.periodEnd,
});

function isPublishedInViewerGroup(
  report: StatusOverviewPredecessorRow,
  { authorId, viewerGroupId }: PredecessorScope,
): boolean {
  return (
    viewerGroupId !== null &&
    report.publishedSectionScopes.some(
      (scope) => scope.authorId === authorId && scope.groupId === viewerGroupId,
    )
  );
}

function isPublishedScopeAdmitted(
  report: StatusOverviewPredecessorRow,
  viewerScope: PredecessorScope,
): boolean {
  const { authorId, viewerId, role } = viewerScope;
  if (role === "admin") return true;
  if (role === "head") return isPublishedInViewerGroup(report, viewerScope);
  if (role !== "lead") return false;

  const admittedAuthors = new Set(report.publishedSectionScopes.map((scope) => scope.authorId));
  return authorId === viewerId
    ? admittedAuthors.has(authorId)
    : admittedAuthors.has(authorId) && admittedAuthors.has(viewerId);
}

type PublishedSectionResolution =
  | {
      readonly section: PublishedReportSectionReadModel | SharedPublishedReportSectionReadModel;
    }
  | {
      readonly reason: "section_unavailable" | "invalid_published_snapshot";
    };

function scopePublishedSectionForViewer(
  snapshot: PublishedReportSnapshot,
  target: PublishedReportSectionReadModel,
  { authorId, viewerId, role }: StatusOverviewViewer,
): PublishedSectionResolution {
  if (role !== "lead" || authorId === viewerId) return { section: target };

  const viewer = snapshot.sections.find((candidate) => candidate.authorId === viewerId);
  if (!viewer) return { reason: "invalid_published_snapshot" };

  const sharedProjectIds = frozenSharedProjectIds(viewer, target);
  return sharedProjectIds.size === 0
    ? { reason: "section_unavailable" }
    : {
        section: sharedPublishedReportSectionReadModelSchema.parse(
          filterSectionToSharedProducts(target, sharedProjectIds),
        ),
      };
}

function readSnapshotPredecessor(
  report: StatusOverviewPredecessorRow,
  viewer: StatusOverviewViewer,
): LeadStatusOverviewPredecessor {
  const snapshot = requirePublishedSnapshot(report.publishedSnapshot, report.id);
  const target = snapshot.sections.find((section) => section.authorId === viewer.authorId);
  if (!target) return unavailable(report, "invalid_published_snapshot");

  const resolution = scopePublishedSectionForViewer(snapshot, target, viewer);
  if ("reason" in resolution) return unavailable(report, resolution.reason);

  return {
    availability: "available",
    source: "published",
    reportId: report.id,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    section: resolution.section,
  };
}

function publishedPredecessor(
  report: StatusOverviewPredecessorRow,
  scope: PredecessorScope,
): LeadStatusOverviewPredecessor {
  if (!isPublishedScopeAdmitted(report, scope)) {
    return unavailable(report, "section_unavailable");
  }

  try {
    return readSnapshotPredecessor(report, scope);
  } catch (error) {
    if (error instanceof PublishedSnapshotIntegrityError) {
      return unavailable(report, "invalid_published_snapshot");
    }
    throw error;
  }
}

function liveAuthorScope(
  role: Role,
  viewerGroupId: string | null,
): Prisma.ReportSectionWhereInput | null {
  if (role === "viewer") return null;
  if (role !== "head") return {};
  return viewerGroupId === null ? null : { author: { reportingGroupId: viewerGroupId } };
}

type LiveSharedScope =
  | { readonly admitted: false }
  | {
      readonly admitted: true;
      readonly projectIds: ReadonlySet<string> | null;
    };

async function resolveLiveSharedScope(
  tx: Prisma.TransactionClient,
  reportId: string,
  { authorId, viewerId, role }: StatusOverviewViewer,
): Promise<LiveSharedScope> {
  if (role !== "lead" || authorId === viewerId) {
    return { admitted: true, projectIds: null };
  }
  const own = await tx.reportSection.findUnique({
    where: { reportId_authorId: { reportId, authorId: viewerId } },
    select: { id: true },
  });
  if (!own) return { admitted: false };

  const ids = await getSharedNonArchivedProductIds(tx, viewerId, authorId);
  return ids.length === 0 ? { admitted: false } : { admitted: true, projectIds: new Set(ids) };
}

interface SectionKey {
  readonly reportId: string;
  readonly authorId: string;
}

function findSubmittedSection(
  tx: Prisma.TransactionClient,
  { reportId, authorId }: SectionKey,
  authorScope: Prisma.ReportSectionWhereInput,
) {
  return tx.reportSection.findFirst({
    where: {
      reportId,
      authorId,
      status: "submitted",
      ...authorScope,
    },
    include: reportSectionFullInclude,
  });
}

async function submittedPredecessor(
  tx: Prisma.TransactionClient,
  report: StatusOverviewPredecessorRow,
  scope: PredecessorScope,
): Promise<LeadStatusOverviewPredecessor> {
  const { authorId } = scope;
  const authorScope = liveAuthorScope(scope.role, scope.viewerGroupId);
  if (authorScope === null) return unavailable(report, "section_unavailable");
  const sharedScope = await resolveLiveSharedScope(tx, report.id, scope);
  if (!sharedScope.admitted) return unavailable(report, "section_unavailable");

  const row = await findSubmittedSection(tx, { reportId: report.id, authorId }, authorScope);
  if (!row) return unavailable(report, "section_unavailable");

  const mapped = mapPrismaToReportSection(row);
  const section =
    sharedScope.projectIds === null
      ? reportSectionReadModelSchema.parse(mapped)
      : filterSectionToSharedProducts(mapped, sharedScope.projectIds);

  return leadStatusOverviewPredecessorSchema.parse({
    availability: "available",
    source: "submitted",
    reportId: report.id,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    section,
  });
}

/** Resolves one predecessor without exposing unscoped section content. */
export async function resolveStatusOverviewPredecessor(
  tx: Prisma.TransactionClient,
  report: StatusOverviewPredecessorRow,
  viewer: StatusOverviewViewer,
): Promise<LeadStatusOverviewPredecessor> {
  const { viewerId, role } = viewer;
  const viewerGroupId =
    role === "head"
      ? ((
          await tx.user.findUnique({
            where: { id: viewerId },
            select: { reportingGroupId: true },
          })
        )?.reportingGroupId ?? null)
      : null;

  const scope = { ...viewer, viewerGroupId };
  return report.publishedSnapshot !== null
    ? publishedPredecessor(report, scope)
    : submittedPredecessor(tx, report, scope);
}
