## MODIFIED Requirements

### Requirement: PDF export eligibility excludes reopened periods

PDF export eligibility MUST require both companion `status: 'published'` and
`periodStatus: 'published'`. The repository MUST return `null`, the service
MUST raise `PdfExportDomainError` without creating or enqueueing a job. The web
report surfaces MUST NOT render the export control until the period is
published; an unavailable export control before publication MUST be absent
rather than shown disabled.

#### Scenario: A reopened report cannot be exported

- **GIVEN** a report with `status: 'published'` and `periodStatus: 'reopened'`
- **WHEN** PDF export is requested
- **THEN** the request raises `PdfExportDomainError`
- **AND** no export job is created or enqueued

#### Scenario: The web control agrees with backend eligibility

- **GIVEN** a report whose `periodStatus` is `'reopened'` or `'open'`
- **WHEN** the web report surface renders
- **THEN** no Export PDF control is rendered

#### Scenario: A genuinely published report remains exportable

- **GIVEN** a report with `status: 'published'` and `periodStatus: 'published'`
- **WHEN** PDF export is requested by an in-scope caller
- **THEN** the request proceeds normally
