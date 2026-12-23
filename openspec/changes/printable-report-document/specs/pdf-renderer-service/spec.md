## MODIFIED Requirements

### Requirement: The renderer converts the print URL through a bounded HTTP contract

The `pdf-export` worker MUST obtain PDF bytes by POSTing the job's print URL
to the internal renderer's URL-conversion route
(`POST /forms/chromium/convert/url`) as `multipart/form-data`. The request
MUST carry the print URL built from the configured print base
(`{PDF_BASE_URL}/print/{reportId}?jobId={jobId}`), A4 page dimensions
(`paperWidth` 8.27in, `paperHeight` 11.7in), and `printBackground=true`.
The request MUST also carry `header.html` and `footer.html` files rendered on
every page: the header shows the report's ISO week and date range in the job's
locale, and the footer uses the `pageNumber` and `totalPages` classes to show
the localized page number. The request MUST ask for a tagged, accessible PDF
with `generateTaggedPdf=true`, supported by the pinned Gotenberg 8.39 image.
The response body on success MUST be the PDF byte stream consumed by the
existing artifact protocol.

#### Scenario: A render request describes the job's print page

- **WHEN** the worker submits a render request for job `J` of report `R`
- **THEN** the request URL field is `{PDF_BASE_URL}/print/{R}?jobId={J}`
- **AND** the request carries A4 dimensions and `printBackground=true`
- **AND** the request carries localized `header.html` and `footer.html` files
  with the week, dates, `pageNumber` and `totalPages`
- **AND** the request asks for `generateTaggedPdf=true`

#### Scenario: Renderer bytes feed the unchanged artifact protocol

- **WHEN** the renderer answers a render request with a PDF body
- **THEN** the worker treats the body as the artifact bytes and runs the
  existing attempt-owned publish, checksum, and completion path
