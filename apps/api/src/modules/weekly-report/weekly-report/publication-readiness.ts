import type { Prisma } from "@prisma/client";
import type { PublicationReadiness } from "@weeklyreport/shared";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";

// A publication freezes every group's sections, so the role that publishes is
// told how many of them are approved and how many leads still ask for a return:
// totals only, with no author or group behind them. Approvals are counted among
// the same expected leads as the submitted total, so they never exceed it
// (openspec: period-lifecycle-ui).
export async function countPublicationReadiness(
  db: PrismaService | Prisma.TransactionClient,
  reportId: string,
  expectedLeadIds: ReadonlySet<string>,
): Promise<PublicationReadiness> {
  const sections = await db.reportSection.findMany({
    where: { reportId },
    select: {
      authorId: true,
      status: true,
      version: true,
      sectionReviews: { select: { verdict: true, judgedVersion: true } },
      reopenRequests: { where: { status: "pending" }, select: { id: true } },
    },
  });
  const approved = sections.filter(({ authorId, status, version, sectionReviews }) => {
    const current = sectionReviews.filter((review) => review.judgedVersion === version);
    return (
      status === "submitted" &&
      expectedLeadIds.has(authorId) &&
      current.length > 0 &&
      current.every((review) => review.verdict === "approved")
    );
  });
  return {
    approved: approved.length,
    reopenRequests: sections.reduce((total, section) => total + section.reopenRequests.length, 0),
  };
}
