import { MS_PER_SECOND } from "@weeklyreport/shared";

// Query results are considered fresh for this many seconds before a refetch.
const QUERY_STALE_TIME_SECONDS = 30;
export const QUERY_STALE_TIME_MS = QUERY_STALE_TIME_SECONDS * MS_PER_SECOND;
