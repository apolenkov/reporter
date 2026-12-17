BEGIN;

-- Render locale frozen at request time so recovery retries keep the caller's
-- language without consulting Redis. Older app releases omit the column and
-- inherit the Russian default.
ALTER TABLE "PdfExportJob"
  ADD COLUMN IF NOT EXISTS "locale" TEXT NOT NULL DEFAULT 'ru';

ALTER TABLE "PdfExportJob"
  ADD CONSTRAINT "PdfExportJob_locale_check"
  CHECK ("locale" IN ('ru', 'en'));

COMMIT;
