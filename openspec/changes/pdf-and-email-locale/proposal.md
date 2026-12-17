## Why

PDF exports always rendered in Russian because the server only sent the auth cookie to the print route, ignoring the requester's interface language. Scheduled reminder and escalation emails had no server-level locale switch.

## What Changes

- Move the canonical locale cookie name (`LOCALE_COOKIE`), supported locales (`LOCALES`), default (`DEFAULT_LOCALE`), and validator (`appLocaleSchema`) into `@weeklyreport/shared`; `apps/web/src/i18n/config.ts` re-exports from shared.
- Accept an explicit `locale` (`ru` | `en`, default `ru`) on `pdfExport.request`, persist it on `PdfExportJob.locale` (`TEXT NOT NULL DEFAULT 'ru'` with `CHECK ("locale" IN ('ru', 'en'))`), enqueue it in the BullMQ payload, and pass `NEXT_LOCALE` alongside the auth cookie to Gotenberg.
- Preserve `PdfExportJob.locale` from PostgreSQL on `retryExportGeneration` (never from Redis) and default legacy queue jobs without `locale` to `ru`.
- Reset the ready-PDF fallback download link in `usePdfExportJob` when the user switches UI locale.
- Add optional `EMAIL_LOCALE` (`ru` | `en`, defaults to `ru`) to `envSchema`, pass it to both `renderEmail` calls in `EmailReminderProcessor`, and document it in `docs/environment.md` and the Helm chart values schema and examples.

## Impact

- Additive backward-compatible migration `20261217180000_pdf_export_locale` on `PdfExportJob`.
- `packages/shared`, `apps/api` (PDF export, email reminder processor, env config), `apps/web` (`i18n/config`, `use-pdf-export-job`), `docs/environment.md`, and `deploy/helm/weeklyreport`.
