import type { Prisma } from "@prisma/client";
import {
  computePortfolioOverviewFromReadSections,
  publishedSnapshotFailure,
} from "@weeklyreport/report-persistence";
import {
  type PublishedReportSnapshot,
  publishedReportSnapshotSchema,
  type UserSession,
} from "@weeklyreport/shared";

import { computeAllowedGroupIds } from "../../../../lib/dev-auth-fence/group-scope.js";

export type PublishedSnapshotScopeMode = "group" | "lead-own";

type PublishedSnapshotScopeSession = Pick<
  UserSession,
  "role" | "reportingGroupId" | "viewerGroupAccess"
> &
  Partial<Pick<UserSession, "userId">>;

type ResolvedPublishedScope =
  | { readonly kind: "all" }
  | { readonly kind: "none" }
  | { readonly kind: "author"; readonly authorId: string }
  | { readonly kind: "groups"; readonly groupIds: readonly string[] };

function ownAuthorScope(userId: string | undefined): ResolvedPublishedScope {
  return userId === undefined ? { kind: "none" } : { kind: "author", authorId: userId };
}

function resolvePublishedScope(
  session: PublishedSnapshotScopeSession,
  mode: PublishedSnapshotScopeMode,
): ResolvedPublishedScope {
  if (session.role === "admin") return { kind: "all" };
  if (mode === "lead-own" && session.role === "lead") return ownAuthorScope(session.userId);
  const groupIds = computeAllowedGroupIds(session);
  return groupIds.length === 0 ? { kind: "none" } : { kind: "groups", groupIds };
}

function filterSnapshotSections(
  snapshot: PublishedReportSnapshot,
  allowedSectionIds: ReadonlySet<string> | undefined,
): PublishedReportSnapshot {
  if (!allowedSectionIds) return snapshot;

  const sections = snapshot.sections.filter((section) =>
    allowedSectionIds.has(section.reportSectionId),
  );

  return publishedReportSnapshotSchema.parse({
    ...snapshot,
    portfolioOverview: computePortfolioOverviewFromReadSections(sections),
    sections,
  });
}

function sectionIdsWhere(
  snapshot: PublishedReportSnapshot,
  isAllowed: (section: PublishedReportSnapshot["sections"][number]) => boolean,
): ReadonlySet<string> {
  return new Set(snapshot.sections.filter(isAllowed).map((section) => section.reportSectionId));
}

/**
 * Indexed DB admission filter derived from the same role policy as the pure
 * snapshot filter. Projection rows are frozen and written atomically with the
 * snapshot; no mutable ReportSection/User relation participates.
 */
export function publishedReportScopeWhere(
  session: PublishedSnapshotScopeSession,
  mode: PublishedSnapshotScopeMode = "group",
): Prisma.ReportWhereInput {
  const scope = resolvePublishedScope(session, mode);
  switch (scope.kind) {
    case "all":
      return {};
    case "none":
      return {
        publishedSectionScopes: { some: { reportId: { in: [] } } },
      };
    case "author":
      return {
        publishedSectionScopes: { some: { authorId: scope.authorId } },
      };
    case "groups":
      return {
        publishedSectionScopes: {
          some: { groupId: { in: [...scope.groupIds] } },
        },
      };
  }
}

/**
 * Scopes immutable publication content without consulting mutable section or
 * user rows. `lead-own` preserves the compiled-history contract; ordinary
 * weekly/archive/PDF reads retain their existing group visibility.
 */
export function filterPublishedSnapshotForSession(
  snapshot: PublishedReportSnapshot,
  session: PublishedSnapshotScopeSession,
  mode: PublishedSnapshotScopeMode = "group",
): PublishedReportSnapshot {
  const scope = resolvePublishedScope(session, mode);
  if (scope.kind === "all") return snapshot;
  if (scope.kind === "none") {
    return filterSnapshotSections(snapshot, new Set());
  }
  if (scope.kind === "author") {
    return filterSnapshotSections(
      snapshot,
      sectionIdsWhere(snapshot, (section) => section.authorId === scope.authorId),
    );
  }

  const allowedGroupIds = new Set(scope.groupIds);
  return filterSnapshotSections(
    snapshot,
    sectionIdsWhere(snapshot, (section) => allowedGroupIds.has(section.groupId)),
  );
}

function scopeMismatch(reportId: string) {
  return publishedSnapshotFailure(reportId, "indexed section scope does not match the snapshot.");
}

/**
 * Applies the same immutable scope used after DB admission and rejects an
 * admitted non-admin row whose snapshot has no matching sections. A missing
 * DB row remains the caller's ordinary unauthorized result.
 */
export function requireScopedPublishedSnapshot(
  snapshot: PublishedReportSnapshot,
  session: PublishedSnapshotScopeSession,
  mode: PublishedSnapshotScopeMode = "group",
): PublishedReportSnapshot {
  const scoped = filterPublishedSnapshotForSession(snapshot, session, mode);
  if (session.role !== "admin" && scoped.sections.length === 0) {
    throw scopeMismatch(snapshot.reportId);
  }
  return scoped;
}

interface AdmittedSection {
  mode: PublishedSnapshotScopeMode;
  sectionId: string;
}

/**
 * Same contract as `requireScopedPublishedSnapshot`, and additionally rejects a
 * non-admin snapshot that lacks the section the DB row admitted.
 */
export function requireScopedSnapshotWithSection(
  snapshot: PublishedReportSnapshot,
  session: PublishedSnapshotScopeSession,
  { mode, sectionId }: AdmittedSection,
): PublishedReportSnapshot {
  const scoped = requireScopedPublishedSnapshot(snapshot, session, mode);
  if (
    session.role !== "admin" &&
    !scoped.sections.some((section) => section.reportSectionId === sectionId)
  ) {
    throw scopeMismatch(snapshot.reportId);
  }
  return scoped;
}
