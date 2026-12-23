import type {
  AdminPdfExportIdentity,
  AdminPdfExportRetryOutcome,
} from "../admin-jobs/admin-jobs.port.js";

export interface DomainReferenceSource {
  readonly id: string;
  readonly reminderExecutionId: string | null;
  readonly pdfExportIdentity: AdminPdfExportIdentity | null | undefined;
}

export type RetryPdfExportGeneration = (input: {
  jobId: string;
  expectedGeneration: number;
}) => Promise<AdminPdfExportRetryOutcome>;
