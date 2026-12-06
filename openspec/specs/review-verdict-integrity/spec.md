## Purpose

Verdicts on a report section must be tied to the exact version the reviewer judged, and guarded against concurrent re-submits.

## Requirements

### Requirement: Verdict authorization is rechecked inside the write transaction

The verdict transaction MUST lock the parent report and re-read the current
section author and reporting group before the version compare-and-set or
`SectionReview` upsert. It MUST resolve the reviewer's current role,
group-entitlement, and viewer designation from the database in that same
transaction. A service-level reviewer precheck is advisory only; a concurrent
group move, role change, or designation revocation MUST reject the verdict and
write neither a verdict nor an un-submit transition.

#### Scenario: Revoked reviewer cannot persist a stale verdict

- **WHEN** a reviewer loses the current database designation after the
  application precheck but before the verdict transaction reaches the write
- **THEN** the verdict is rejected and no `SectionReview` row or section-state
  transition is written

#### Scenario: Group ownership is resolved at write time

- **WHEN** the section's author is moved to another reporting group after the
  reviewer precheck
- **THEN** the transaction evaluates the new group and rejects a reviewer who
  is not entitled to that group

### Requirement: A verdict records the version the reviewer judged

A reviewer's verdict MUST record `judgedVersion` from the reviewer-supplied
`input.version` — the `ReportSection.version` the reviewer actually saw and
judged — not from a version the server re-reads after the reviewer decided.
The verdict result returned to the caller MUST report the same
`judgedVersion` that is persisted. The `judgedVersion` value feeds the
section read model's advisory `isCurrent` signal (`isCurrent` is true only
when `judgedVersion` equals the section's current version), so recording the
re-read server version instead of the judged version would let the signal read
"current" for content the reviewer never reviewed.

#### Scenario: judged version comes from the reviewer's input

- **WHEN** a reviewer posts a verdict for a section whose current version
  matches the version they judged
- **THEN** the persisted `SectionReview.judgedVersion` equals the
  reviewer-supplied `input.version`
- **AND** the verdict result returned to the caller reports the same
  `judgedVersion`

### Requirement: The verdict write is guarded by an optimistic version lock for every verdict value

A verdict write MUST enforce an optimistic `version` lock for BOTH verdict
values (`approved` and `changes_requested`), not only the `changes_requested`
un-submit path. When the reviewer-supplied `input.version` no longer matches
the section's current version at write time, the verdict MUST be rejected as a
concurrency conflict and NO `SectionReview` row may be created or updated. The
version check MUST be enforced atomically within the verdict write transaction,
so a lead re-submit that commits between the service's context read and the
verdict write cannot slip a stale-version verdict through. The rejection MUST
surface to the client as a conflict (a `CONFLICT` / 409 tRPC error) distinct
from a validation failure, so the client can reload the current version and
re-decide.

#### Scenario: an approved verdict on a re-submitted section is rejected

- **WHEN** a lead re-submits a section between the reviewer opening the report
  and clicking Approve, bumping the section version so the reviewer's judged
  version is stale
- **THEN** the `approved` verdict is rejected as a version conflict
- **AND** no `SectionReview` row is created or updated
- **AND** the head-facing `isCurrent` signal is never stamped against a version
  the reviewer did not judge

#### Scenario: a changes_requested verdict on a re-submitted section is rejected

- **WHEN** a reviewer posts `changes_requested` with a `version` that no longer
  matches the section's current version
- **THEN** the verdict is rejected as a version conflict
- **AND** no `SectionReview` row is written and the section is not un-submitted

#### Scenario: a verdict on the current version is recorded

- **WHEN** a reviewer posts a verdict whose `input.version` matches the
  section's current version
- **THEN** the `SectionReview` row is written with
  `judgedVersion === input.version`
- **AND** a `changes_requested` verdict on a still-submitted section un-submits
  it exactly once via the existing revoke transition

### Requirement: Requesting changes carries a mandatory reason

A `changes_requested` verdict SHALL include a non-empty comment no longer than the review comment limit. An `approved` verdict SHALL NOT carry a comment. The comment SHALL be stored with the verdict in the same transaction as the verdict and any un-submit, and SHALL NOT change the section or period lifecycle.

#### Scenario: Head requests changes with a reason

- **WHEN** a reviewer sends `changes_requested` with a valid comment for a submitted section
- **THEN** the verdict, the comment and the return to draft are committed together
- **AND** the owning Lead's section read model lists that review with the comment

#### Scenario: Reason is missing or invalid

- **WHEN** `changes_requested` arrives with no comment, only whitespace, or text over the limit
- **THEN** the request is rejected and no verdict, comment or transition is written

#### Scenario: Later approval clears the reason

- **GIVEN** a stored `changes_requested` review with a comment
- **WHEN** the same reviewer approves the section
- **THEN** the review's comment is empty

### Requirement: The Lead sees the reason on the returned section

The Lead's "Reviewer feedback" panel SHALL show the current `changes_requested` comment with the reviewer's name. Verdicts recorded before the comment existed SHALL display no comment and no placeholder.

#### Scenario: Lead opens a returned section

- **WHEN** the Lead opens a section returned with a comment
- **THEN** the panel shows the reviewer name and the comment text as plain text

### Requirement: Request changes asks for the reason before mutating

Both Request changes entry points (review panel and dashboard queue) MUST open a comment dialog and MUST send the mutation only on submit with valid text. The dialog MUST move focus into the field, show an inline error for empty input, disable submit while pending, keep the explanatory reason hint visible next to any feedback, announce a rejected request in a separate alert, mark the reason field invalid only when its own value fails validation, and keep the typed text on rejection.

The dialog MUST accept a comment by its trimmed Unicode code-point length under the canonical review comment limit, without an additional raw UTF-16 cap or silent clipping, and MUST retain the entire editable raw draft on local or server rejection. An over-limit submit MUST show actionable inline feedback and MUST NOT send a mutation.

#### Scenario: Empty submit

- **WHEN** the Head submits the dialog with no text
- **THEN** an inline error is shown and no mutation is sent
- **AND** the reason field is marked invalid and the explanatory hint stays visible

#### Scenario: Reason value fails validation

- **WHEN** the Head submits an empty or over-limit reason
- **THEN** the reason field is marked invalid and the inline error explains the problem
- **AND** no mutation is sent and the typed text stays in the field

#### Scenario: Server rejects a valid reason

- **WHEN** the request for a validated reason fails with a version conflict or a transport failure
- **THEN** the reason field is not marked invalid and the explanatory hint stays visible
- **AND** the rejection is announced in a separate alert and the typed text is kept

#### Scenario: Padded valid reason exceeds the raw length limit

- **WHEN** a reviewer enters a padded reason whose trimmed code-point length is within the review comment limit but whose raw UTF-16 length exceeds it
- **THEN** the dialog retains the entire raw draft and displays the trimmed code-point count
- **AND** submitting sends the canonical trimmed reason

#### Scenario: Non-BMP reason reaches the canonical boundary

- **WHEN** a reviewer enters a reason containing non-BMP characters at the trimmed code-point limit
- **THEN** the dialog accepts it without imposing a UTF-16 length cap
- **AND** the counter and submitted comment agree with canonical validation

#### Scenario: Over-limit rejection

- **WHEN** a reviewer submits a reason exceeding the trimmed code-point limit
- **THEN** the dialog remains open with the exact raw draft and an associated inline error explaining the limit and the need to shorten the reason
- **AND** no mutation is sent

#### Scenario: Correction after an over-limit rejection

- **WHEN** the reviewer corrects the reason to a valid value
- **THEN** the error clears and a subsequent submit sends one valid trimmed command

#### Scenario: Server rejection retains padding

- **WHEN** the server rejects a valid padded reason
- **THEN** the dialog remains open with the entire raw draft including padding and the server error

### Requirement: Published snapshots exclude review comments

The published report snapshot SHALL NOT contain any section review comment.

#### Scenario: Publishing a report with a stored reason

- **GIVEN** a section with a `changes_requested` review carrying a comment
- **WHEN** the report snapshot is assembled for publication
- **THEN** the frozen section reviews carry no `comment`

### Requirement: Request changes validation failures use readable copy

The Request changes dialog SHALL validate the proposed verdict with reviewVerdictInputSchema before mutation and display "Enter a reason for the lead." without sending invisible-only input. It SHALL display readable action-specific copy for serialized validation issues returned by review.verdict, retain the typed reason, and remain open. It SHALL preserve meaningful domain rejection messages and MUST NOT expose the serialized issue array as dialog copy.

#### Scenario: Invisible-only text is blocked before a request

- **WHEN** the entered reason contains only invisible characters and fails reviewVerdictInputSchema
- **THEN** the dialog displays "Enter a reason for the lead." before making a request
- **AND** review.verdict is not called
- **AND** the original reason remains available for correction and the dialog stays open

#### Scenario: The section changes before the verdict is saved

- **WHEN** review.verdict returns a meaningful section-version conflict message
- **THEN** the dialog preserves that message and the typed reason without closing

### Requirement: Head verdict controls belong to the reviewed section

In Review on `/head/report/[reportId]`, Leads scope MUST place one eligible Approve / Request changes control beside each owning section heading, including Activity-only sections. Product scope MUST retain one section review roster with author links to the matching Leads section. No scope MUST present a second mutation control for the same section. Acknowledge MUST remain in its existing publish-header placement.

#### Scenario: A Lead contributes multiple Products and Activities

- **WHEN** Head reviews that submitted reviewable section in Leads scope
- **THEN** one verdict control names that author beside the section heading above all their Product and Activity content
- **AND** no verdict controls are repeated inside Product or Activity cards or in a separate top roster

#### Scenario: Product review roster navigates to the section

- **WHEN** Head activates an author's link in the Product-scope review roster
- **THEN** Leads scope opens the same displayed section, scrolls to it and focuses its heading region without a mutation
- **AND** reduced motion uses immediate scrolling instead of smooth scrolling
- **AND** switching scope uses the same section ID, judged version, verdict state and mutation pending state

#### Scenario: Section eligibility changes during review

- **WHEN** the section becomes draft, the report becomes published or archived, or review capability is withdrawn
- **THEN** its mutation controls disappear or become unavailable under the existing gates
- **AND** no verdict is sent merely because a scope, focus or eligibility changed
- **AND** after a successful Request changes removes a control, focus moves to the surviving section region only if focus was lost with that control

#### Scenario: A stale inline verdict is rejected

- **WHEN** Head approves or requests changes beside a section whose displayed version is stale
- **THEN** the existing version-conflict outcome is shown without stamping a verdict for unseen content
- **AND** Request changes retains its mandatory reason and existing dialog recovery behavior

#### Scenario: Two section controls appear on a phone

- **WHEN** two eligible section headings render at 375 CSS pixels
- **THEN** verdict actions have author-specific accessible names, remain keyboard reachable, wrap without clipping and meet existing touch-target rules

### Requirement: Request Changes reason counter follows the shared text metric

The Request Changes reason counter SHALL count Unicode code points in the existing trimmed reason, consistently with the shared review verdict comment schema. The existing numeric native `maxlength`, trimming, required reason, pending guard and error behavior SHALL remain unchanged.

#### Scenario: Admitted non-BMP reason below the existing native cap

- **WHEN** the reviewer enters 500 non-BMP Unicode points whose native code-unit length is below the existing 2,000 cap
- **THEN** the associated reason counter displays 500 / 2000
- **AND** submitting sends the unchanged schema-admitted trimmed reason and current section version

#### Scenario: Existing empty and pending controls

- **WHEN** the reason is empty or a request is already pending
- **THEN** the existing refusal and pending behavior is preserved

### Requirement: The reason dialog owns the section's next verdict write

While the Request changes reason dialog is open for a section, the review panel's section verdict control (`SectionVerdictControl`) MUST keep that section's Approve and Request changes buttons inactive: they MUST NOT arm or send a verdict, MUST expose the inactive state through `aria-disabled`, and MUST leave the section's verdict write to the dialog. The dialog's submit MUST be the only armed verdict write until it closes, after which the controls MUST return to their normal pending gating.

#### Scenario: The reason dialog owns the verdict write

- **WHEN** the reviewer opens the Request changes dialog for a section
- **THEN** that section's Approve and Request changes controls are inactive and activating them sends no verdict
- **AND** the dialog remains the section's only armed verdict writer

#### Scenario: Closing the dialog restores the controls

- **WHEN** the reviewer closes the reason dialog without submitting a verdict
- **THEN** the controls are active again unless a verdict is pending for the section
- **AND** no verdict was written by the closed dialog
