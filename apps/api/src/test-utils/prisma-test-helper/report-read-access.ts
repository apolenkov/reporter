import type { PublishedReportSnapshot, UserSession } from "@weeklyreport/shared";

import type { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { groupScopeFilter } from "../../lib/dev-auth-fence/group-scope.js";
import {
  filterPublishedSnapshotForSession,
  requirePublishedSnapshot,
} from "../../modules/report-sections/index.js";

export function canReadPublishedSnapshot(
  snapshot: PublishedReportSnapshot,
  session: Parameters<typeof filterPublishedSnapshotForSession>[1],
  mode: Parameters<typeof filterPublishedSnapshotForSession>[2] = "group",
): boolean {
  return (
    session.role === "admin" ||
    filterPublishedSnapshotForSession(snapshot, session, mode).sections.length > 0
  );
}

async function hasLiveSectionInGroupScope(
  session: UserSession,
  reportId: string,
  prisma: PrismaService,
): Promise<boolean> {
  const visibleLiveReport = await prisma.report.findFirst({
    where: {
      id: reportId,
      sections: { some: groupScopeFilter(session, "reportSection") },
    },
    select: { id: true },
  });
  return visibleLiveReport !== null;
}

// Per-request group-scope re-check — not a stored grant (e.g. export job
// requestedBy), so revoked ViewerGroupAccess cannot keep reading bytes.
export async function canReadReport(
  session: UserSession,
  reportId: string,
  prisma: PrismaService,
): Promise<boolean> {
  const report = await prisma.report.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      status: true,
      periodStatus: true,
      publishedSnapshot: true,
    },
  });
  if (report === null) return false;

  if (report.status === "published" && report.periodStatus === "published") {
    const snapshot = requirePublishedSnapshot(report.publishedSnapshot, report.id);
    return canReadPublishedSnapshot(snapshot, session);
  }

  if (session.role === "admin") return true;

  return hasLiveSectionInGroupScope(session, reportId, prisma);
}
