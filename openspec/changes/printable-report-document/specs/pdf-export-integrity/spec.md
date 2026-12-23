## ADDED Requirements

### Requirement: PDF artifact downloads name the report by week and dates

The authenticated `/pdfs/{jobId}.pdf` download handler MUST send an
`attachment` `Content-Disposition` whose filename identifies the report's ISO
week and period dates in the export job's persisted locale. In Russian the name
MUST read like `Отчёт, неделя 52, 21–27 дек 2026.pdf`; in English it MUST read
like `Report, week 52, Dec 21–27 2026.pdf`. The header MUST carry a safe ASCII
`filename` fallback and a UTF-8 `filename*` parameter per RFC 6266, and MUST NOT
allow a filename to inject a header line break or an unescaped quote.

#### Scenario: A Russian export downloads with a Russian filename

- **GIVEN** a completed export job with locale `ru` whose report covers
  21–27 December 2026
- **WHEN** the requester downloads `/pdfs/{jobId}.pdf`
- **THEN** the `Content-Disposition` header carries an ASCII `filename` fallback
  and a `filename*` that decodes to
  `Отчёт, неделя 52, 21–27 дек 2026.pdf`

#### Scenario: An English export downloads with an English filename

- **GIVEN** a completed export job with locale `en` whose report covers
  21–27 December 2026
- **WHEN** the requester downloads `/pdfs/{jobId}.pdf`
- **THEN** the `Content-Disposition` header carries a `filename*` that decodes
  to `Report, week 52, Dec 21–27 2026.pdf`

#### Scenario: Quotes and line breaks cannot break the header

- **WHEN** a filename containing Cyrillic, double quotes, or a line break is
  encoded for `Content-Disposition`
- **THEN** the header contains no raw line break, escapes or removes unsafe
  fallback characters, and its `filename*` stays one valid parameter value
