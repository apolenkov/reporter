BEGIN;

-- Opt-in letter to the section lead when a reviewer returns the section.
-- Existing organizations keep the off default and no rows are rewritten.
ALTER TABLE "AppSettings"
  ADD COLUMN "notifyLeadOnReturnedSection" BOOLEAN NOT NULL DEFAULT false;

-- Durable outbox for the returned-section letter. The existing email-reminder
-- queue retries deliveries; the row keeps the dedupe identity and renderer
-- payload so retries never address stale data.
CREATE TABLE "ReturnedSectionEmail" (
    "id" TEXT NOT NULL,
    "reportSectionId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "sectionVersion" INTEGER NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "status" "ReminderExecutionStatus" NOT NULL DEFAULT 'pending',
    "queuePayload" JSONB NOT NULL,
    "sentAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReturnedSectionEmail_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReturnedSectionEmail_lifecycle_check" CHECK (
      ("status" = 'sent' AND "sentAt" IS NOT NULL AND "error" IS NULL)
      OR ("status" = 'failed' AND "sentAt" IS NULL AND "error" IS NOT NULL AND "error" ~ '[^[:space:]]')
      OR ("status" IN ('pending', 'sending') AND "sentAt" IS NULL AND "error" IS NULL)
    )
);

CREATE UNIQUE INDEX "ReturnedSectionEmail_dedupeKey_key" ON "ReturnedSectionEmail"("dedupeKey");
CREATE INDEX "ReturnedSectionEmail_reportSectionId_idx" ON "ReturnedSectionEmail"("reportSectionId");
CREATE INDEX "ReturnedSectionEmail_createdAt_idx" ON "ReturnedSectionEmail"("createdAt" DESC);
CREATE INDEX "ReturnedSectionEmail_status_idx" ON "ReturnedSectionEmail"("status");

ALTER TABLE "ReturnedSectionEmail"
  ADD CONSTRAINT "ReturnedSectionEmail_reportSectionId_fkey"
  FOREIGN KEY ("reportSectionId") REFERENCES "ReportSection"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
