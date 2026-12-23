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

// Week 52 of 2026: the period frozen into the render metadata tests.
export const RENDER_PERIOD = {
  periodStart: new Date("2026-12-21T00:00:00.000Z"),
  periodEnd: new Date("2026-12-27T23:59:59.000Z"),
} as const;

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
