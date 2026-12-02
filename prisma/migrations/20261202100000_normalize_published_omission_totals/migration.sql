BEGIN;

-- Older frozen scopes can carry only one known omission total. Readers treat
-- either mixed pair as unknown, so normalize those rows before enforcing the
-- paired representation. Known counts and fully unknown totals stay intact.
LOCK TABLE "PublishedSectionScope" IN SHARE ROW EXCLUSIVE MODE;

UPDATE "PublishedSectionScope"
SET "omittedRisks" = NULL,
    "omittedDecisions" = NULL
WHERE ("omittedRisks" IS NULL) <> ("omittedDecisions" IS NULL);

ALTER TABLE "PublishedSectionScope"
  DROP CONSTRAINT "PublishedSectionScope_omission_totals_check",
  ADD CONSTRAINT "PublishedSectionScope_omission_totals_check"
  CHECK (
    ("omittedRisks" IS NULL AND "omittedDecisions" IS NULL)
    OR (
      "omittedRisks" IS NOT NULL
      AND "omittedDecisions" IS NOT NULL
      AND "omittedRisks" >= 0
      AND "omittedDecisions" >= 0
    )
  );

COMMIT;
