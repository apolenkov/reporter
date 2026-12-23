import { CANONICAL_STATUS_PRECEDENCE, type CanonicalStatus } from "@weeklyreport/shared";

interface StatusNamed {
  readonly status: CanonicalStatus;
  readonly name: string;
}

// One display order for every product list: Blocked, At risk, On track,
// No updates; equal statuses fall back to the name in the API's "ru" collation.
export function compareBySeverityThenName(left: StatusNamed, right: StatusNamed): number {
  return (
    CANONICAL_STATUS_PRECEDENCE[right.status] - CANONICAL_STATUS_PRECEDENCE[left.status] ||
    left.name.localeCompare(right.name, "ru")
  );
}

// Report surfaces put products without a status before calm on-track products.
const REPORT_STATUS_ORDER: Readonly<Record<CanonicalStatus, number>> = {
  blocked: 4,
  "at-risk": 3,
  empty: 2,
  "on-track": 1,
};

export function compareByReportSeverityThenName(left: StatusNamed, right: StatusNamed): number {
  return (
    REPORT_STATUS_ORDER[right.status] - REPORT_STATUS_ORDER[left.status] ||
    left.name.localeCompare(right.name, "ru")
  );
}
