## ADDED Requirements

### Requirement: Jobs queues are named in the interface language with failure counts

The failed-jobs queue selector MUST show localized queue names with the failure
count of each queue when the count is available, and MUST sit in the tab header
next to the search field. The technical queue names MUST remain the option
values and the selected queue MUST NOT change when counts refresh.

#### Scenario: An admin opens the failed jobs tab

- **WHEN** the queue counts are loaded
- **THEN** every queue option shows its localized name and its failure count
- **AND** the selector is placed next to the search field

#### Scenario: Counts are still loading

- **WHEN** the queue counts have not arrived yet
- **THEN** the selector still shows localized names without inventing a count

### Requirement: Failed jobs keep raw identifiers in details

The failed-jobs table MUST NOT show raw job identifiers or job names as primary
row text. Each row MUST provide a details disclosure containing the raw job id,
job name, error and stack trace, and a copy action that copies that object. The
queue selector MUST show a visible localized caption and MUST NOT embed raw
identifiers in its accessible name. Retry, remove and details buttons MUST
include the job's formatted time in their accessible names. The removal
confirmation and the retry/removal notifications MUST name the job, its time
and its error instead of the internal job id.

#### Scenario: An admin opens a failed job row

- **WHEN** a failed job is listed in the jobs tab
- **THEN** the row shows the error, attempts, time and actions without the raw job id or name
- **AND** opening Details shows the raw id, name and stack trace and offers copy

#### Scenario: An admin removes a failed job

- **WHEN** an admin opens the removal confirmation and confirms it
- **THEN** the confirmation names the job, its time and error without the internal job id
- **AND** the success notification names the same job, time and error

#### Scenario: An admin moves through failed job actions

- **WHEN** the admin focuses retry, remove or details on a failed job
- **THEN** the accessible name includes the job's formatted time

### Requirement: Failed PDF exports are identified by report week and requester

The failed-export list response MUST include the report period start and end
and the requester name in addition to the existing allowlisted fields, without
widening access. The main row MUST show the report week and date range as a link
to the report, the requester name and the creation time. Raw job, report and
requester identifiers MUST NOT be primary row text; they MUST remain available
in a per-row details disclosure with a copy action. An empty requester name
MUST NOT fail the response or the list and MUST render a localized placeholder
instead.

#### Scenario: A failed export is listed

- **WHEN** a head or admin opens the failed-export list with one row
- **THEN** the row shows the report week as a link to the report and the requester name
- **AND** the raw identifiers are available in the row details and copy output

#### Scenario: A requester has an empty name

- **WHEN** a listed export's requester has an empty name
- **THEN** the list still loads and the row shows the "name not specified" placeholder

#### Scenario: The list is empty

- **WHEN** there are no failed exports
- **THEN** the empty state says there are no failed exports without claiming every export has finished

### Requirement: Feedback inbox separates empty and filtered states

The feedback page MUST distinguish an inbox with no records from a filtered
result with no matches. The no-record state MUST explain where feedback records
come from without promising a screenshot, and the page MUST NOT keep an
unreachable "annotation tool absent" branch. The no-match state MUST show a
reset action. Feedback surfaces MUST use shared color tokens and plain-language
copy.

#### Scenario: No feedback exists

- **WHEN** the inbox is empty
- **THEN** it explains that records come from the annotation tool without promising a screenshot
- **AND** it does not mention a build without the tool

#### Scenario: Filters match nothing

- **WHEN** records exist but the active filters match none
- **THEN** the page shows a no-match state with a reset action
- **AND** resetting restores the unfiltered list

### Requirement: Reopen controls fit narrow screens and use singular card statuses

The reopen filter MUST fit within 320 CSS pixels in both languages, wrapping
into a two-column grid on narrow screens, and every filter button MUST be at
least 44 CSS pixels tall on touch screens. Card status labels MUST be singular
and distinct from the plural filter labels. The card MUST format the report week
through the shared week formatter. On narrow screens the respond action MUST
appear after the reason and span the available width.

#### Scenario: An admin opens reopen requests at 320 px

- **WHEN** the reopen tab is rendered at 320 CSS pixels in Russian or English
- **THEN** the filter stays inside its border with 44 px targets
- **AND** a pending card shows the singular pending status and the respond action after the reason, full width

### Requirement: AI provider status is one line with an accessible step strip

The AI provider summary MUST show one status line and a step strip. The current
step MUST be marked with `aria-current="step"` and a distinguishing color;
completed steps MUST show a check mark. Duplicate status messages and the
`01`/`02` section numbering MUST NOT be shown. The "Next: …" guidance line MUST
be shown for the disabled and superseded states only, and unused next-step copy
keys MUST NOT remain in the dictionaries.

#### Scenario: An admin opens an unconfigured provider

- **WHEN** the provider has lifecycle `none`
- **THEN** the summary shows one status line and the configure step is marked current
- **AND** no duplicate status paragraph or numeric section eyebrow is rendered

#### Scenario: The provider is disabled or superseded

- **WHEN** the provider state is disabled or superseded
- **THEN** the summary shows the "Next: …" guidance line with that state's hint

### Requirement: Admin and PDF-export mutation failures use the shared error formatter

Mutation failures in the admin and PDF-export surfaces MUST be formatted through
the shared client error formatter with a localized phrase describing the failed
action, instead of showing a raw `error.message`. A refusal by a known rule
(such as deleting the signed-in administrator, attaching a non-lead or attaching
to an archived activity) MUST show its localized reason after the action prefix
instead of the generic invalid-link message; the reason texts MUST live in the
ru and en dictionaries.

#### Scenario: A mutation fails with a network error

- **WHEN** an admin mutation or failed-export retry fails
- **THEN** the toast starts with the localized action phrase and includes the formatted error detail

#### Scenario: A server rule refuses a user or activity change

- **WHEN** the server rejects deleting oneself, attaching a user without the lead role or attaching to an archived activity
- **THEN** the toast starts with the localized action phrase and shows the localized reason instead of "the link is invalid"
