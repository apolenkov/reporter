import type { z } from "zod";

import type { reportPeriodSchema } from "../../period/period.schema.js";
import type { publishedReportSnapshotSchema } from "../../report/report/report.schema.js";

type RestoredPublishedPeriod = z.infer<typeof reportPeriodSchema> & {
  readonly publishedSnapshot: z.infer<typeof publishedReportSnapshotSchema>;
};

// Field of the snapshot, whether it disagrees with the report, and the message.
type SnapshotCheck = readonly [string, boolean, string];

const sameDate = (left: Date | null, right: Date | null): boolean =>
  left?.getTime() === right?.getTime();

function identityChecks(period: RestoredPublishedPeriod): readonly SnapshotCheck[] {
  const { id, publishedSnapshot } = period;
  return [
    [
      "reportId",
      publishedSnapshot.reportId !== id,
      "Published snapshot must belong to the restored report.",
    ],
    [
      "publishedAt",
      !sameDate(publishedSnapshot.publishedAt, period.publishedAt),
      "Published snapshot timestamp must match the restored report.",
    ],
    [
      "publishedById",
      publishedSnapshot.publishedById !== period.publishedById,
      "Published snapshot publisher must match the restored report.",
    ],
  ];
}

function closedEnvelopeChecks(period: RestoredPublishedPeriod): readonly SnapshotCheck[] {
  const { publishedSnapshot } = period;
  return [
    [
      "periodStart",
      !sameDate(publishedSnapshot.periodStart, period.periodStart),
      "Published snapshot start must match the closed report.",
    ],
    [
      "periodEnd",
      !sameDate(publishedSnapshot.periodEnd, period.periodEnd),
      "Published snapshot end must match the closed report.",
    ],
    [
      "deadline",
      !sameDate(publishedSnapshot.deadline, period.deadline),
      "Published snapshot deadline must match the closed report.",
    ],
  ];
}

/** Reports where a published period and its snapshot disagree. */
export function addPublishedSnapshotIssues(
  period: RestoredPublishedPeriod,
  context: z.RefinementCtx,
): void {
  // A reopened report may have a newly edited envelope while retaining its
  // prior immutable publication. Closed publications must match exactly.
  const checks = [
    ...identityChecks(period),
    ...(period.periodStatus === "published" ? closedEnvelopeChecks(period) : []),
  ];
  for (const [path, invalid, message] of checks) {
    if (invalid) context.addIssue({ code: "custom", path: ["publishedSnapshot", path], message });
  }
}
