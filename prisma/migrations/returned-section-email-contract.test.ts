import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("./20261223120000_returned_section_email/migration.sql", import.meta.url),
  "utf8",
);

describe("returned-section email migration", () => {
  it("adds the opt-in setting defaulting to false without rewriting settings", () => {
    expect(migration).toContain(
      'ADD COLUMN "notifyLeadOnReturnedSection" BOOLEAN NOT NULL DEFAULT false',
    );
    expect(migration).not.toMatch(/\bUPDATE\s+"AppSettings"/u);
  });

  it("creates the deduplicated returned-section outbox with the reminder lifecycle check", () => {
    expect(migration).toContain('CREATE TABLE "ReturnedSectionEmail"');
    expect(migration).toContain(
      'CREATE UNIQUE INDEX "ReturnedSectionEmail_dedupeKey_key" ON "ReturnedSectionEmail"("dedupeKey")',
    );
    expect(migration).toContain(
      'CREATE INDEX "ReturnedSectionEmail_status_updatedAt_idx" ON "ReturnedSectionEmail"("status", "updatedAt")',
    );
    expect(migration).toContain('"queuePayload" JSONB NOT NULL');
    expect(migration).toContain('CONSTRAINT "ReturnedSectionEmail_lifecycle_check"');
    expect(migration).toMatch(/^BEGIN;[\s\S]*COMMIT;\s*$/u);
  });
});
