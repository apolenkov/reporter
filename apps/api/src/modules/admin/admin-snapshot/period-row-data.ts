import { Prisma } from "@prisma/client";
import type { AdminReportPeriod } from "@weeklyreport/shared";

import { buildTransition } from "../../period/index.js";
import { resolveLifecycle } from "../reminder-policy-audit/snapshot-lifecycle.js";

interface PeriodRowData
  extends
    ReturnType<typeof buildTransition>,
    Pick<AdminReportPeriod, "periodStart" | "periodEnd" | "deadline" | "weekLabel"> {
  publishedSnapshot: typeof Prisma.DbNull | Prisma.InputJsonValue;
}

// Spreads resolveLifecycle so all three lifecycle machines restore verbatim;
// deriving one field from another corrupts divergent rows (reopened: status
// published + periodState open).
export function buildPeriodRowData(period: AdminReportPeriod): PeriodRowData {
  const lifecycle = buildTransition("restore", {
    lifecycle: resolveLifecycle(period),
  });
  return {
    periodStart: period.periodStart,
    periodEnd: period.periodEnd,
    deadline: period.deadline,
    weekLabel: period.weekLabel,
    // Snapshot restore is intentionally a raw reinstatement of the
    // independently persisted publication document (not a lifecycle
    // transition). The admin schema has already validated its shape.
    publishedSnapshot:
      period.publishedSnapshot === null
        ? Prisma.DbNull
        : (JSON.parse(JSON.stringify(period.publishedSnapshot)) as Prisma.InputJsonValue),
    ...lifecycle,
  };
}
