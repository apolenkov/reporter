# reliable-reminder-delivery Specification

## Purpose

Prevent duplicate automatic reminder delivery under retries and concurrent
workers, while surfacing the irreducible SMTP-versus-database crash ambiguity
as an explicit terminal outcome. Exactly-once delivery is not claimed without
provider-side idempotency.

## Requirements

### Requirement: Reminder send is idempotent under retry

The email-reminder processor MUST perform an atomic compare-and-set on the
execution's status before dispatching any email, so a BullMQ retry, a duplicate
concurrent worker, or an admin manual `job.retry()` never delivers the same
reminder twice. The processor MUST attempt to transition the execution from
`queued` to `sending` and, when that transition does not succeed because the row
is not `queued` (already `sending`, `sent`, or `failed`), MUST short-circuit and
acknowledge the job without sending. Only the caller that wins the transition
MUST dispatch the email. On a successful send the execution MUST be written
`sent`. When SMTP dispatch fails and BullMQ still has a configured retry, the
processor MUST release the claim from `sending` back to `queued` and rethrow so
the next attempt can win the normal compare-and-set. Only the final configured
attempt MUST write `failed` with the error message. A failure after SMTP
succeeds but before `sent` is persisted MUST remain `sending`; it MUST NOT be
released, because retrying an email that may already have been delivered risks
a duplicate.

#### Scenario: Retry after a post-send write failure sends nothing

- **GIVEN** a reminder execution that a prior job attempt already transitioned
  to `sending` (or `sent`)
- **WHEN** BullMQ retries the job after the earlier attempt's post-send write
  threw
- **THEN** the compare-and-set from `queued` fails because the row is no longer
  `queued`
- **AND** the processor short-circuits and sends no second email

#### Scenario: At most one competing worker sends

- **GIVEN** two workers pick up jobs for the same `queued` execution
- **WHEN** both attempt the `queued → sending` transition
- **THEN** exactly one wins and dispatches the email
- **AND** the loser short-circuits without sending

#### Scenario: An admin manual retry does not re-send a completed reminder

- **GIVEN** an execution already marked `sent`
- **WHEN** an admin invokes the manual `job.retry()` action for its job
- **THEN** the re-run's compare-and-set from `queued` fails
- **AND** no duplicate email is dispatched

#### Scenario: An intermediate send error releases the claim for retry

- **WHEN** the SMTP dispatch throws for an execution the worker moved to
  `sending`
- **AND** the BullMQ job has another configured attempt remaining
- **THEN** the execution is returned to `queued`
- **AND** the error is rethrown so the next attempt can claim it

#### Scenario: The final send error records a terminal failure

- **WHEN** SMTP dispatch throws on the final configured attempt
- **THEN** the execution is written `failed` with the error message
- **AND** it is not left in `sending` or returned to `queued`

### Requirement: Claimed reminder rendering uses durable execution data

The `queued → sending` compare-and-set MUST return the execution row's
persisted recipient and validated queue payload from the same transaction. The
processor MUST render and address the email only from that durable result; the
BullMQ body is an execution locator and trace carrier, not renderer authority.
Payload validation MUST occur inside the claim transaction so invalid durable
state rolls the status update back.

#### Scenario: An old failed BullMQ job is retried after manual revival

- **GIVEN** failed job A contains an older valid recipient and renderer payload
- **AND** explicit manual revival has persisted current payload B on the same
  execution and returned it to `queued`
- **WHEN** job A is retried from the admin jobs surface and wins the claim
- **THEN** the email is addressed and rendered exclusively from durable payload
  B
- **AND** no recipient or renderer field from stale job A is used

### Requirement: `sending` is a first-class reminder-execution status

The reminder-execution status vocabulary MUST include a `sending` state
representing an in-flight send that has claimed the row but not yet completed.
The state MUST exist end-to-end: in the Prisma `ReminderExecutionStatus` enum, in
the shared `adminReminderExecutionStatusSchema`, and in both directions of the
domain/persistence status mapping, so the compare-and-set claim is durable and
observable rather than in-memory only.
Every persisted and recovery-facing lifecycle tuple MUST be coherent:
`queued`/`sending` carry neither `sentAt` nor an error; `sent` carries a
non-null `sentAt` and no error; `failed` carries no `sentAt` and a non-empty
non-whitespace error. Shared validation and the canonical PostgreSQL schema
MUST enforce the same current-only rule. Every application path that
terminalizes an execution MUST normalize an empty or whitespace-only thrown
message to the deterministic non-empty fallback `Unknown error` before the
write.

#### Scenario: The in-flight state round-trips through persistence

- **WHEN** an execution is transitioned to `sending` and later re-read
- **THEN** the persisted row carries the `sending` state
- **AND** the domain value read back is `sending`

#### Scenario: Every status consumer accepts `sending`

- **WHEN** a reminder execution in the `sending` state is parsed by the shared
  schema or rendered in the admin executions listing
- **THEN** it is accepted as a valid status rather than rejected or mislabeled

#### Scenario: Lifecycle outcome fields contradict status

- **WHEN** a reminder execution is written or restored with outcome fields
  that contradict its status
- **THEN** shared validation rejects it
- **AND** the canonical database lifecycle check rejects a direct invalid write

#### Scenario: An adapter throws without a useful message

- **WHEN** synchronous enqueue or the final SMTP attempt throws an error whose
  message is empty or contains only whitespace
- **THEN** the execution reaches `failed` with `Unknown error`
- **AND** it is not stranded in `queued` or `sending` by lifecycle validation

### Requirement: One dedupe-key shape across manual and automated dispatch

Every deadline reminder caller MUST use the same dedupe key builder, keyed by
`{ ruleId, cycleDate, recipientEmail }`, where `cycleDate` is the UTC date of the
rule's `fireAt`. Manual and scheduler requests MUST share that identity.

#### Scenario: Manual Remind after the automated reminder already fired

- **GIVEN** the cycle's execution is queued, sending or sent
- **WHEN** a head manually requests the same rule and recipient
- **THEN** no new execution or second queue job is created
- **AND** `alreadyRequested` includes that recipient, not `queued`

#### Scenario: Manual Remind before any automated reminder has fired

- **WHEN** a head successfully queues the first reminder for the rule and cycle
- **THEN** one execution and queue job are created
- **AND** a subsequent automatic tick deduplicates against that execution

#### Scenario: The dedupe key is internally consistent within one dispatch

- **WHEN** manual or automatic dispatch records an execution for the same rule,
  recipient and cycle
- **THEN** the shared builder derives the same dedupe key for both callers
- **AND** counting the returned outcome does not construct a second key or
  depend on execution timestamps

### Requirement: `dispatchPending` gates on the DB-resolved current editable report

The `dispatchPending` procedure MUST resolve the current editable report id
from the database (`weeklyReportService.getCurrentEditableId()`) and compare
the caller-supplied report id against that value. It MUST NOT rely on
`ctx.session.activeReportId`, a value computed once at login and baked into
the JWT, because a period rollover between login and the request leaves that
value stale.

#### Scenario: A legitimate Remind succeeds after a period rollover

- **GIVEN** a head logged in before a period rollover, whose JWT still carries
  the previous period's report id as `activeReportId`
- **WHEN** the head calls `dispatchPending` for the new, now-current editable
  report
- **THEN** the gate compares against the DB-resolved current editable report,
  not the stale session claim
- **AND** the call succeeds

#### Scenario: A request for a non-current report is still rejected

- **GIVEN** a report id that is not the current editable report
- **WHEN** `dispatchPending` is called with that report id
- **THEN** the procedure throws `FORBIDDEN "report-not-active"`

### Requirement: Every reminder queue payload is explicitly discriminated

Every email-reminder queue payload MUST include `contractVersion: 1`, a
supported `kind` discriminator, and the complete fields required by that kind's
renderer. No producer or worker may accept an unversioned payload or one without
its discriminator.

#### Scenario: Stuck queued execution is recovered with the current contract

- **GIVEN** a queued reminder execution whose original enqueue was interrupted
- **WHEN** the reaper re-enqueues that execution
- **THEN** the job reuses the exact validated payload persisted with the
  execution, including its discriminator, recipient, names, dates, brand,
  period label, late leads, and URL
- **AND** the worker renders the normal deadline template through the single
  current renderer

#### Scenario: Every execution always has a current payload

- **GIVEN** a new reminder execution in any lifecycle state
- **WHEN** it is persisted
- **THEN** it includes a complete current payload with `contractVersion: 1` and
  a supported `kind` discriminator
- **AND** the database rejects any execution whose payload is absent

### Requirement: Deactivated users never enter reminder recipient discovery

Every automated and manual reminder recipient query MUST require
`User.isActive: true`. This includes draft lead recipients, escalation source
leads and destination heads, manual lead targeting, manual draft-section
dispatch, and recipient allowlists. Deactivation MUST take effect from the next
query without relying on notification preferences.

#### Scenario: A draft lead is deactivated before dispatch

- **GIVEN** a user still owns a draft section but `isActive` is false
- **WHEN** automated or manual recipient discovery runs
- **THEN** the user is absent from the recipient set
- **AND** no reminder execution or email is created for that user

#### Scenario: A deactivated lead is targeted manually

- **GIVEN** a manual dispatch request names an inactive lead id
- **WHEN** scope and recipient discovery run
- **THEN** the target fails closed as out of scope
- **AND** no dispatch is attempted

### Requirement: Scheduled reminder and escalation emails respect EMAIL_LOCALE

The API environment configuration MUST accept an optional `EMAIL_LOCALE` variable restricted to `ru` or `en` and reject any other value at startup. When `EMAIL_LOCALE` is omitted, `EmailReminderProcessor` MUST render both deadline reminder and escalation digest emails in `ru`. When `EMAIL_LOCALE` is set to `en`, both handlers MUST render English emails.

#### Scenario: EMAIL_LOCALE=en renders English emails for both reminder kinds

- **GIVEN** `EMAIL_LOCALE=en` in the API environment configuration
- **WHEN** `EmailReminderProcessor` processes a deadline job and an escalation job
- **THEN** both calls to `renderEmail` receive `"en"` and emit English email content

#### Scenario: Invalid EMAIL_LOCALE is rejected at config validation

- **WHEN** `EMAIL_LOCALE` is set to a value other than `ru` or `en`
- **THEN** `envSchema` rejects the configuration

### Requirement: Letters name deadlines and periods in the reader's terms

A deadline reminder and an escalation digest MUST write every deadline in the
organization's default time zone with the zone named, and the report period as
dates of the letter's language. The subject and the heading of a digest MUST
name the reported period and no other day. Neither letter may contain an ISO
date. A period label of an unknown shape MUST be sent as stored.

#### Scenario: A digest lists a late lead

- **WHEN** a Russian digest is rendered for an organization in Europe/Moscow
- **THEN** the lead's deadline reads as "вс, 19 апр., 18:00 МСК"
- **AND** the period reads as "13–19 апреля 2026" in the subject, the heading
  and the body

### Requirement: Escalation email links to the review queue and each late section

The escalation digest email MUST contain an action button linking to the head dashboard review queue and one section link for every late lead. Both the queue URL and every section URL MUST be built from the same organization base URL and report-id encoding pattern as the deadline reminder email. The HTML part MUST escape every address and name through the existing safe-href and HTML-escape boundary. The plain-text part MUST contain the queue URL and every section URL.

#### Scenario: Head opens the escalation digest

- **WHEN** an escalation digest is rendered for a head with late leads
- **THEN** the HTML contains an "Open the queue" link to the head dashboard and a section link for each late lead
- **AND** the plain-text part contains the same queue and section URLs

#### Scenario: An execution stored before the links is delivered

- **WHEN** a persisted escalation execution carries no queue or section URL
- **THEN** its payload stays valid and the digest is rendered without links

#### Scenario: A hostile address or name reaches the digest

- **WHEN** a late lead name or an address contains HTML-sensitive characters
- **THEN** the rendered HTML escapes it and contains no raw markup

### Requirement: Reminder email buttons use the brand green and stay readable

The action button of both the deadline and escalation reminder emails MUST use the product's brand green from the palette with readable foreground text. The email HTML MUST stay readable at a 390 CSS pixel width and in a dark mail theme, and MUST keep all links in the plain-text part. Interpolated names, addresses and buttons MUST remain escaped.

#### Scenario: A reminder is opened on a phone width

- **WHEN** a reminder email HTML is rendered for a 390 CSS pixel viewport
- **THEN** the layout fits the viewport and the action button keeps the brand green color

#### Scenario: A reminder is opened in a dark mail theme

- **WHEN** the mail client applies a dark color scheme
- **THEN** the email declares a color scheme and provides dark-theme surface and text colors with sufficient contrast

### Requirement: Russian letters ask to send a section

Russian reminder and escalation letters MUST ask the reader to send the report
section and MUST call a missing one not sent, with the matching plural form.

#### Scenario: A deadline reminder

- **WHEN** a Russian deadline reminder is rendered
- **THEN** it asks to send the section by the deadline

#### Scenario: One section is missing

- **WHEN** a Russian escalation reports one missing section
- **THEN** its subject names "1 неотправленный раздел"
