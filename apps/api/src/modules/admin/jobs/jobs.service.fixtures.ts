import type { AdminPdfExportRetryOutcome } from "../admin-jobs/admin-jobs.port.js";

export type RetryPdfExportGeneration = (input: {
  jobId: string;
  expectedGeneration: number;
}) => Promise<AdminPdfExportRetryOutcome>;
