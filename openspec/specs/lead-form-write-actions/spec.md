# lead-form-write-actions Specification

## Purpose

Route lead-form writes through one tested action boundary while preserving optimistic locking, conflict handling, and user-visible side effects.

## Requirements

### Requirement: Lead form write actions are isolated behind a tested hook

The lead report form at `/reporter/report/[reportId]` MUST keep submit, revoke,
reopen-request, and fill-from command orchestration behind a feature-local hook.
The hook MUST use the existing tRPC procedures and MUST NOT introduce new API
procedures, schemas, product UI strings, or write endpoints.

#### Scenario: LeadForm delegates write commands to the hook

- **WHEN** the lead report form renders
- **THEN** `LeadForm` obtains submit, revoke, reopen-request, and fill-from
  command handlers from the write-actions hook
- **AND** record merge handlers remain outside that hook

### Requirement: Write actions preserve optimistic-lock and conflict behavior

The write-actions hook MUST consume the draft orchestration hook's current
version and conflict APIs. Submit and fill-from MUST read the current
optimistic-lock version synchronously at command time, and stale-version
conflicts MUST use the same refetch/reload-message path as autosave.

#### Scenario: Submit reads the current version and updates it on success

- **WHEN** a lead confirms submit after autosave or refetch has advanced the
  section version
- **THEN** the submit mutation sends the current `versionRef.current`
- **AND** submit success updates the version owner from the saved read model

#### Scenario: Fill-from conflict uses the reload path

- **WHEN** fill-from fails with a stale-version conflict
- **THEN** the hook invokes the shared conflict handler
- **AND** it does not show the generic fill-from failure toast

### Requirement: Write action side effects preserve current invariants

The write-actions hook MUST preserve the existing invalidation families, dialog
state transitions, inline reopen error handling, and toast strings for submit,
revoke, reopen-request, and fill-from.

#### Scenario: Reopen request success resets dialog state

- **WHEN** `leadForm.requestReopen` succeeds
- **THEN** the reopen dialog closes
- **AND** the inline reopen error is cleared
- **AND** lead-form data is invalidated so `canRequestReopen` can refresh

#### Scenario: Revoke success refreshes all current consumers

- **WHEN** `leadForm.revoke` succeeds
- **THEN** the hook invalidates lead-form, dashboard, and lead-history data
- **AND** the submitted state becomes false

### Requirement: Revoke completion effects belong to the initiating form activation

The lead report form's revoke action MUST associate each started request with the exact committed form activation that initiated it. The transport and its cache invalidation MUST be allowed to finish after navigation or unmount. After the request settles, the React revoke action MUST invoke the unlock callback or show a success/error announcement only while that same activation remains current. It MUST NOT use report-section identity alone to authorize completion effects.

#### Scenario: Current revoke succeeds

- **GIVEN** a revoke request was started from the current form activation
- **WHEN** it succeeds while that activation remains current
- **THEN** the form invokes its unlock callback once
- **AND** it announces that the section was unlocked

#### Scenario: Current revoke fails

- **GIVEN** a revoke request was started from the current form activation
- **WHEN** it fails while that activation remains current
- **THEN** the form announces the error
- **AND** it does not invoke the unlock callback

#### Scenario: Revoke settles after another activation is current

- **GIVEN** activation A1 started a revoke request
- **WHEN** another activation is current or the form is unmounted before the request settles
- **THEN** the transport and cache invalidation may finish
- **AND** A1's completion invokes no unlock callback and shows no success or error announcement

#### Scenario: Returning to the same section creates a distinct owner

- **GIVEN** activation A1 started a revoke request
- **WHEN** navigation changes A1→B→A2 before that request settles
- **THEN** A2 is a distinct committed activation even though its generation string matches A1
- **AND** A1's completion invokes no callback and shows no announcement in A2

### Requirement: Successful plan writes refresh the lead Overview projection

The production lead-form write adapter MUST invalidate `leadForm.statusOverview` in its current QueryClient after successful `leadForm.resolvePlan`, `leadForm.restorePlan` and `leadForm.promotePlan` commands. Rejected plan commands MUST NOT trigger success refresh effects. The adapter MUST preserve existing lead-form invalidation, fire-and-forget refresh and invalidation rejection handling.

#### Scenario: Successful plan resolution refreshes a warm active Overview

- **GIVEN** the lead has a fresh active `leadForm.statusOverview` query at `/reporter/report/[reportId]` for a report ID that differs from the written report-section ID
- **WHEN** `leadForm.resolvePlan` succeeds through the production write adapter with the selected report ID unchanged
- **THEN** the existing lead-form query families are invalidated
- **AND** the Overview query refetches without waiting for its freshness interval to expire
- **AND** a successful projection response replaces the previously cached section data

#### Scenario: Successful plan restoration refreshes a warm active Overview

- **GIVEN** the lead has a fresh active `leadForm.statusOverview` query at `/reporter/report/[reportId]` for a report ID that differs from the written report-section ID
- **WHEN** `leadForm.restorePlan` succeeds through the production write adapter
- **THEN** the existing lead-form query families and the Overview projection are invalidated
- **AND** a successful projection refetch replaces the previously cached section data

#### Scenario: Successful plan promotion refreshes a warm active Overview

- **GIVEN** the lead has a fresh active `leadForm.statusOverview` query at `/reporter/report/[reportId]` for a report ID that differs from the written report-section ID
- **WHEN** `leadForm.promotePlan` succeeds through the production write adapter
- **THEN** the existing lead-form query families and the Overview projection are invalidated
- **AND** a successful projection refetch replaces the previously cached section data

#### Scenario: Rejected plan command preserves the warm projection

- **GIVEN** the lead has a fresh active Overview query
- **WHEN** resolve, restore or promote rejects through the production write adapter
- **THEN** the caller receives the normalized write error
- **AND** the adapter does not invalidate lead-form or Overview data as a success effect

#### Scenario: Plan refresh stays within the proven consumer boundary

- **WHEN** resolve, restore or promote succeeds
- **THEN** its new projection refresh does not expand to dashboard or `leadForm.openWork` families
- **AND** the existing cache behavior of request-reopen and other lead-form commands is preserved

### Requirement: An outcome source without a durable identity is an internal error

An item outcome command SHALL fail with the masked `INTERNAL_SERVER_ERROR`, not
`NOT_FOUND`, when the resolved source item has no `stableId`. It SHALL write
neither the item nor an outcome event. A missing or unavailable source SHALL
keep its existing not-found response.

#### Scenario: A source item without an identity

- **GIVEN** an outcome command whose resolved source item has no `stableId`
- **WHEN** the command runs
- **THEN** it fails with `INTERNAL_SERVER_ERROR` and the message
  "Unexpected error"
- **AND** no item or outcome event is written

### Requirement: Reopen feedback and admission measure its submitted payload

The reopen dialog MUST measure its existing trimmed payload in Unicode code points for both limit feedback and Send admission. Its raw editable draft MUST remain intact. The current maximum, optional whitespace-only payload, sending/error/discard behavior and server validation MUST remain unchanged. Other text fields MUST retain their existing normalization.

#### Scenario: Padding exceeds the cap but the normalized reason does not

- **WHEN** a reason has a valid trimmed payload with oversized whitespace padding
- **THEN** the counter and Send gate describe that normalized payload
- **AND** sending delivers the same trimmed payload without altering the visible draft beforehand

#### Scenario: The normalized reason itself exceeds the cap

- **WHEN** the trimmed payload contains 501 code points
- **THEN** Send remains blocked and the complete raw draft stays available

### Requirement: Revoke failure copy uses the shared mutation formatter

A failed revoke mutation MUST format its error through the shared mutation
error formatter with the action-specific "Revoke failed" fallback: recognized
bare transport or raw validation messages MUST be replaced by the action
copy, while curated domain or conflict messages MUST pass through unchanged.
The formatted reason MUST be shown in the revoke confirmation and MUST NOT also
appear as a toast. The activation guard, success copy and invalidation behavior
MUST remain as specified.

#### Scenario: A recognized transport failure reaches the revoke handler

- **WHEN** the current activation's revoke rejects with a bare transport error
- **THEN** the revoke confirmation names the action's failure copy
- **AND** the raw transport message is not shown

#### Scenario: A curated domain failure reaches the revoke handler

- **WHEN** the current activation's revoke rejects with a curated domain or
  conflict message
- **THEN** that message is shown unchanged

### Requirement: Reopen reason eligibility uses the existing router metric

The reopen reason length guard SHALL measure the trimmed payload in Unicode code points, matching the existing router maximum, and the raw draft SHALL stay intact. The numeric maximum, optional reason, trim-on-confirm, pending controls and success/failure dialog lifecycle SHALL remain unchanged.

#### Scenario: A boundary-valid non-BMP reopen reason

- **WHEN** a lead enters 500 non-BMP code points while the current request dialog is idle
- **THEN** Send is enabled and emits the existing trimmed reason

#### Scenario: An over-limit reopen reason

- **WHEN** a lead enters 501 non-BMP code points
- **THEN** neither button nor keyboard submit emits a request and the complete draft remains

### Requirement: The lead form revoke confirmation waits for its own activation

The revoke confirmation on `/lead/report/[reportId]` MUST follow the shared
confirmation outcome contract in `shared-confirm-delete-dialog` for the form
activation that opened it. A form activation that is no longer current MUST NOT
show, close or change a confirmation of the current one. The text MUST NOT
promise a notification, because no letter is sent.

#### Scenario: Revoke fails in the current activation

- **WHEN** the current activation's revoke fails
- **THEN** its confirmation stays open with the formatted reason and a Retry action

#### Scenario: Another report is opened while revoke is in flight

- **GIVEN** a revoke was confirmed on one report
- **WHEN** the user opens another report before the answer
- **THEN** the other report shows no confirmation from the first one, whatever the outcome
