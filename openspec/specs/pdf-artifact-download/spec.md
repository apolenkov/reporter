# pdf-artifact-download Specification

## Purpose

Authorize and serve completed PDF artifact downloads from the frozen job: ownership by the persisted requester without mutable re-checks, the completed generation’s file behind the stable URL, a private no-store cache policy, and a filename naming the report by week and dates.

## Requirements

### Requirement: PDF artifact download is authorized by frozen job ownership

The authenticated PDF download handler MUST authorize a completed artifact by
the immutable `PdfExportJob.requestedBy` user identity persisted at enqueue
time. It MUST NOT re-run mutable report-read, group-membership, section, or
admin visibility checks when serving the bytes. The export request itself still
checks report scope before creating the job; download authorization is a
separate owner-only boundary for the already-created artifact.

#### Scenario: Later group reassignment does not transfer an artifact

- **GIVEN** a completed PDF job owned by user A
- **WHEN** the report's groups or live sections are reassigned after the job was
  created
- **THEN** user A can still download the completed artifact
- **AND** a different user cannot download it merely because their current
  report scope now includes the report

#### Scenario: Artifact access ends only with invalid owner identity

- **GIVEN** a completed PDF job whose `requestedBy` is user A
- **WHEN** user A's identity is no longer valid for session authentication
- **THEN** the download is rejected by the session/authentication boundary
- **AND** the handler does not substitute mutable report or group authorization

### Requirement: PDF artifact download resolves the completed generation's file

The authenticated download handler MUST keep the public URL
`/pdfs/{jobId}.pdf` and MUST resolve the physical file
`${jobId}-g${generation}.pdf` from the completed row's persisted generation.
It MUST serve bytes only when the row is `completed`, the stored artifact URL
is the canonical public one, and the caller is the immutable requester. It
MUST NOT serve a file whose generation differs from the completed row's
generation, and a missing generation file MUST answer 404. Generation
resolution is mandatory: the handler MUST NOT fall back to the legacy
un-suffixed `${jobId}.pdf` filename. Files left behind
by older generations are inert residue: they MUST NOT be served, adopted, or
deleted by the download or publication paths.

The artifact MUST be opened without following a symlink at the artifact path.
A symlink there MUST answer the same empty 404 as a missing file and MUST emit
one warning log, distinct from the missing-file case, carrying only the job id
and the errno code. Any other artifact open failure MUST answer 500 with an
error log carrying only the job id and the errno code.

#### Scenario: A completed export serves its own generation's bytes

- **GIVEN** a row `completed` at generation g
- **WHEN** the owner requests `/pdfs/{jobId}.pdf`
- **THEN** the handler streams `${jobId}-g${g}.pdf` after the ownership check

#### Scenario: An old generation file is never served

- **GIVEN** files for generations g and g+1 both on disk while the row
  completed at g+1
- **WHEN** the owner downloads the artifact
- **THEN** only the g+1 file is served
- **AND** the g file is never selected by path or fallback

#### Scenario: A missing generation file fails closed

- **WHEN** the completed row's generation file is absent from the artifact
  directory — including when only a legacy un-suffixed `${jobId}.pdf` exists
- **THEN** the download responds 404 rather than serving any other file

#### Scenario: A symlinked artifact is refused opaquely and logged

- **GIVEN** a completed row whose generation artifact path is a symlink
- **WHEN** the owner requests `/pdfs/{jobId}.pdf`
- **THEN** the response is an empty 404
- **AND** exactly one warning log names the job id and the code `ELOOP`
- **AND** no error log is emitted and no file path is logged

#### Scenario: A missing artifact stays silent

- **WHEN** the completed row's generation file is absent
- **THEN** the response is 404
- **AND** no warning or error log is emitted

### Requirement: Authorized PDF artifact responses declare a private no-storage cache policy

The authenticated `/pdfs/{jobId}.pdf` download handler MUST send `Cache-Control: private, no-store` before streaming an authorized artifact. The response MUST retain its PDF content type, attachment disposition, and completed-generation artifact bytes.

#### Scenario: Requester downloads a completed artifact

- **WHEN** an authenticated requester downloads their completed canonical PDF artifact
- **THEN** the response carries `Cache-Control: private, no-store`
- **AND** the response retains PDF content type, attachment disposition, and the authorized generation's bytes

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
