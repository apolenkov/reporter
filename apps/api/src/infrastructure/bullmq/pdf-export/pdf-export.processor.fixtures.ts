import type { AppLocale } from "@weeklyreport/shared";
import type { Job } from "bullmq";

import type { EnvConfig } from "../../config/env.schema";

// Minimal stub for the constructor plus the keys processJob reads directly
// (PDF_OUTPUT_DIR feeds resolve() on the capture path — a missing value is a
// crash, not a fallback, by design).
export const STUB_ENV = {
  REDIS_HOST: "localhost",
  REDIS_PORT: 6379,
  PDF_BASE_URL: "http://localhost:3000",
  PDF_OUTPUT_DIR: "./storage/pdfs-test",
} as EnvConfig;

export interface PdfExportJobData {
  reportId: string;
  jobId: string;
  requestedBy: string;
  generation: number;
  locale?: AppLocale;
}

// Test seam — `processJob` is `protected`; cast through this interface so
// tests can invoke it directly without `as any`.
export interface ProcessorTestSeam {
  processJob(job: Job<PdfExportJobData>): Promise<void>;
}
