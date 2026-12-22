# pdf-export-locale Specification

## Purpose

Specify the requester's locale for PDF exports across job persistence, queue payload, retries and UI fallback.

## Requirements

### Requirement: PDF exports render in the requester's chosen locale

`pdfExport.request` MUST accept an optional `locale` field restricted to `ru` or `en` (defaulting to `ru`) and reject any other value. The durable `PdfExportJob` row MUST persist `locale` (`NOT NULL DEFAULT 'ru'` with a database check constraint matching the shared `LOCALES` list), forward it in the BullMQ job payload, and send the shared `LOCALE_COOKIE` alongside the render auth cookie to the print route. Legacy queue payloads without `locale` MUST default to `ru`, while an explicit unsupported queue payload locale MUST fail unrecoverably. Manual retries (`retryExportGeneration`) MUST read `locale` from the durable `PdfExportJob` row rather than Redis. Switching the UI locale MUST clear any ready-PDF fallback link from a previous export.

#### Scenario: Requester exports a PDF in English

- **WHEN** a caller requests a PDF export with `locale: "en"`
- **THEN** the durable `PdfExportJob` persists `locale: "en"` and the queue job carries `locale: "en"`
- **AND** the renderer receives both the session auth cookie and `NEXT_LOCALE=en`

#### Scenario: Legacy queue job without locale renders in Russian

- **WHEN** the PDF worker processes a queue job payload without a `locale` field
- **THEN** the renderer receives `NEXT_LOCALE=ru`

#### Scenario: Manual recovery retry preserves the persisted locale

- **GIVEN** a failed or `recovery_required` `PdfExportJob` persisted with `locale: "en"`
- **WHEN** `retryExportGeneration` advances the row to generation `g + 1`
- **THEN** the fresh generation queue job carries `locale: "en"` read from PostgreSQL

#### Scenario: Switching UI locale clears a ready fallback download link

- **GIVEN** the export control displays a fallback download link for a completed PDF
- **WHEN** the user switches the interface locale
- **THEN** the fallback download link is cleared
